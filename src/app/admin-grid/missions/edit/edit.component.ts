import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormGroup, FormControl, Validators, FormBuilder } from '@angular/forms';
import { Observable, Subscription } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { Mission } from '../../../shared/models/mission';
import { MissionService } from '../../../shared/services/mission.service';
import { IcDate } from '../../../shared/models/icdate';
import { AdminMenuService } from '../../admin-menu.service';
import { DateService } from '../../../shared/services/date.service';
import { PlayerService, QualifiedPilot } from '../../../shared/services/player.service';
import { ValidatorService } from '../../../shared/services/form/validator.service';
import { faExclamationTriangle, faTimes } from '@fortawesome/free-solid-svg-icons';
import { ShuttleService } from 'src/app/shared/services/shuttle.service';
import { Shuttle } from 'src/app/shared/models/shuttle';

@Component({
  selector: 'app-mission-edit',
  templateUrl: './edit.component.html',
  styleUrls: ['./edit.component.scss']
})
export class MissionsEditComponent implements OnInit, OnDestroy {
  missionSubscription: Subscription;
  shuttleSubscription: Subscription;
  shuttleChangeSubscription: Subscription;
  authorisedChangeSubscription: Subscription;
  pilotSubscription: Subscription;
  dateSubscription: Subscription;
  playerSubscription: Subscription;
  currentMission: Mission;
  shuttleList: Shuttle[];
  playerSuggestions: string[] = [];
  eligiblePilots: QualifiedPilot[] = [];
  requiredSkillLabels: string[] = [];
  loadingPilots = false;
  missionForm: FormGroup;
  private lastLoadedShuttleKey = '';

  faTimes = faTimes;
  faExclamationTriangle = faExclamationTriangle;

  constructor(
    private missionService: MissionService,
    private shuttleService: ShuttleService,
    private fb: FormBuilder,
    private dateService: DateService,
    private playerService: PlayerService,
    private adminRouter: AdminMenuService,
    private validator: ValidatorService
  ) { }

  // showConfirmDialog = false;

  ngOnInit() {
    this.missionSubscription = this.missionService.getSelectedMission().subscribe(mission => {
      this.currentMission = mission;
    });
    this.shuttleSubscription = this.shuttleService.getShuttleList().subscribe(shuttles => {
      this.shuttleList = (shuttles || []).filter(s => !this.shuttleService.isShuttleDeleted(s));
      if (this.missionForm && this.isShuttleSelected) {
        this.refreshEligiblePilots(this.shuttle.value, false);
      }
    });
    this.playerSubscription = this.playerService.getPlayerNames().subscribe(names => {
      this.playerSuggestions = names;
    });
    if (this.currentMission) {
      this.missionForm = this.generateMissionForm();
      this.updateAuthorisedByValidator(Boolean(this.authorised.value));
      this.authorisedChangeSubscription = this.authorised.valueChanges.subscribe(isAuthorised => {
        this.updateAuthorisedByValidator(Boolean(isAuthorised));
      });
      this.refreshEligiblePilots(this.shuttle.value, false);
      this.shuttleChangeSubscription = this.shuttle.valueChanges.subscribe(travelMethod => {
        this.refreshEligiblePilots(travelMethod, true);
      });
    }
    this.dateSubscription = this.dateService.getIcDate().subscribe(icDate => {
      if (icDate && this.missionForm) {
        const icdateControl = this.missionForm.controls.icdate;
        if (!icdateControl.dirty && !icdateControl.value) {
          icdateControl.setValue(this.dateService.formatIcDate(icDate));
        }
      }
    });
  }

  fieldCss(field: any): {} {
    return this.validator.displayFieldCss(field);
  }
  isValid(field: any): boolean {
    return this.validator.isFieldValid(field);
  }

  formatShuttleOption(shuttle: Shuttle): string {
    return this.shuttleService.formatShuttleOptionLabel(shuttle);
  }

  isShuttleDisabled(shuttle: Shuttle): boolean {
    return !this.shuttleService.isShuttleSelectableForMission(shuttle);
  }

  get isShuttleSelected(): boolean {
    return Boolean(this.missionForm) && this.missionService.isShuttleTravelMethod(this.shuttle.value);
  }

  formatPilotOption(pilot: QualifiedPilot): string {
    return pilot.viaImplant ? `${pilot.name} (implant)` : pilot.name;
  }

  isUnlistedPilot(value: string): boolean {
    const trimmed = (value || '').trim();
    return Boolean(trimmed) && !this.eligiblePilots.some(p => p.name === trimmed);
  }

  /**
  * @description getters for the validated input fields.
  */
  get title() { return this.missionForm.controls.title; }
  get iccMissionCode() { return this.missionForm.controls.iccMissionCode; }
  get priority() { return this.missionForm.controls.priority; }
  get goal() { return this.missionForm.controls.goal; }
  get type() { return this.missionForm.controls.type; }
  get colorcode() { return this.missionForm.controls.colorcode; }
  get xo() { return this.missionForm.controls.xo; }
  get authorised() { return this.missionForm.controls.authorised; }
  get authorisedby() { return this.missionForm.controls.authorisedby; }
  get shuttle() { return this.missionForm.controls.shuttle; }
  get pilot1() { return this.missionForm.controls.pilot1; }
  get pilot2() { return this.missionForm.controls.pilot2; }
  get icdate() { return this.missionForm.controls.icdate; }
  get departureTime() { return this.missionForm.controls.departureTime; }

  generateMissionForm(): FormGroup {
    const newDeparture = this.convertDateToTime(this.currentMission.departureTime);

    const formGroup = new FormGroup({
      _id: new FormControl(this.currentMission._id),
      priority: new FormControl(this.currentMission.priority, [Validators.required, Validators.max(9), Validators.min(0)]),
      icdate: new FormControl(this.currentMission.icdate || '', [Validators.required, this.dateService.icDateValidator()]),
      departureTime: new FormControl(newDeparture, [Validators.required]),
      colorcode: new FormControl(this.currentMission.colorcode),
      title: new FormControl(this.currentMission.title, [Validators.required]),
      iccMissionCode: new FormControl(this.currentMission.iccMissionCode || '', [Validators.maxLength(3)]),
      type: new FormControl(this.currentMission.type, [Validators.required, Validators.maxLength(32)]),
      goal: new FormControl(this.currentMission.goal, [Validators.required, Validators.maxLength(200)]),
      authorised: new FormControl(this.currentMission.authorised),
      authorisedby: new FormControl(this.currentMission.authorisedby),
      shuttle: new FormControl(this.currentMission.shuttle),
      pilot1: new FormControl(this.currentMission.pilot1 || ''),
      pilot2: new FormControl(this.currentMission.pilot2 || ''),
      xo: new FormControl(this.currentMission.xo, [Validators.required]),
    });

    return formGroup;
  }

  private updateAuthorisedByValidator(isAuthorised: boolean): void {
    if (!this.missionForm) {
      return;
    }
    const control = this.authorisedby;
    if (isAuthorised) {
      control.setValidators([Validators.required, Validators.pattern(/\S/)]);
    } else {
      control.clearValidators();
    }
    control.updateValueAndValidity({ emitEvent: false });
  }

  private refreshEligiblePilots(travelMethod: string, clearOnNonShuttle: boolean): void {
    if (!this.missionService.isShuttleTravelMethod(travelMethod)) {
      if (this.pilotSubscription) {
        this.pilotSubscription.unsubscribe();
        this.pilotSubscription = null;
      }
      this.lastLoadedShuttleKey = '';
      this.loadingPilots = false;
      this.eligiblePilots = [];
      this.requiredSkillLabels = [];
      if (clearOnNonShuttle && this.missionForm) {
        this.pilot1.setValue('', { emitEvent: false });
        this.pilot2.setValue('', { emitEvent: false });
      }
      return;
    }

    const normalized = (travelMethod || '').trim().toLowerCase();
    const selectedShuttle = (this.shuttleList || []).find(s => (s.name || '').trim().toLowerCase() === normalized)
      || this.shuttleService.findShuttleByName(travelMethod);
    if (!selectedShuttle) {
      this.lastLoadedShuttleKey = '';
      this.loadingPilots = false;
      this.eligiblePilots = [];
      this.requiredSkillLabels = [];
      return;
    }

    const key = [
      selectedShuttle.id || selectedShuttle.name,
      selectedShuttle.required_skill || '',
      selectedShuttle.required_skill_id || ''
    ].join('|');
    if (!clearOnNonShuttle && key === this.lastLoadedShuttleKey) {
      return;
    }
    this.lastLoadedShuttleKey = key;

    if (this.pilotSubscription) {
      this.pilotSubscription.unsubscribe();
    }
    this.loadingPilots = true;
    this.pilotSubscription = this.shuttleService.getRequiredSkillNames(selectedShuttle).pipe(
      switchMap(skillNames => {
        this.requiredSkillLabels = skillNames;
        return this.playerService.getQualifiedPilots(skillNames);
      })
    ).subscribe(pilots => {
      this.loadingPilots = false;
      this.eligiblePilots = pilots;
    });
  }

  convertDateToTime(date: Date): string {
    const oldDate = new Date(date);
    const hours = oldDate.getHours() > 9 ? oldDate.getHours() : '0' + oldDate.getHours();
    const minutes = oldDate.getMinutes() > 9 ? oldDate.getMinutes() : '0' + oldDate.getMinutes();
    return `${hours}:${minutes}`;
  }

  clickSubmit(): void {
    return this.submitMission()
  }

  submitMission(): void {
    const mission = this.missionService.convertFormDataToMission(this.missionForm.value, this.currentMission);
    mission.editcounter = (mission.editcounter + 1);
    this.missionService.updateMission(mission);
    this.adminRouter.setSelectedMenuItem('missionView');
  }

  // closeDialog(): void {
  //   this.showConfirmDialog = false;
  // }

  ngOnDestroy() {
    if (this.missionSubscription) {
      this.missionSubscription.unsubscribe();
    }
    if (this.shuttleSubscription) {
      this.shuttleSubscription.unsubscribe();
    }
    if (this.shuttleChangeSubscription) {
      this.shuttleChangeSubscription.unsubscribe();
    }
    if (this.authorisedChangeSubscription) {
      this.authorisedChangeSubscription.unsubscribe();
    }
    if (this.pilotSubscription) {
      this.pilotSubscription.unsubscribe();
    }
    if (this.dateSubscription) {
      this.dateSubscription.unsubscribe();
    }
    if (this.playerSubscription) {
      this.playerSubscription.unsubscribe();
    }
  }
}
