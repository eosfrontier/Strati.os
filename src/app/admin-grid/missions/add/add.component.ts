import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormGroup, FormControl, Validators, FormBuilder } from '@angular/forms';
import { MissionService } from '../../../shared/services/mission.service';
import { ShuttleService } from '../../../shared/services/shuttle.service';
import { DateService } from '../../../shared/services/date.service';
import { PlayerService, QualifiedPilot } from '../../../shared/services/player.service';
import { AdminMenuService } from '../../admin-menu.service';
import { ValidatorService } from '../../../shared/services/form/validator.service';
import { Shuttle } from 'src/app/shared/models/shuttle';
import { Subscription } from 'rxjs';
import { switchMap } from 'rxjs/operators';

@Component({
  selector: 'app-mission-add',
  templateUrl: './add.component.html',
  styleUrls: ['./add.component.scss']
})
export class MissionsAddComponent implements OnInit, OnDestroy {
  shuttleList: Shuttle[];
  playerSuggestions: string[] = [];
  eligiblePilots: QualifiedPilot[] = [];
  requiredSkillLabels: string[] = [];
  loadingPilots = false;
  shuttleSubscription: Subscription;
  shuttleChangeSubscription: Subscription;
  authorisedChangeSubscription: Subscription;
  pilotSubscription: Subscription;
  dateSubscription: Subscription;
  playerSubscription: Subscription;
  private lastLoadedShuttleKey = '';

  constructor(
    private missionService: MissionService,
    private shuttleService: ShuttleService,
    private dateService: DateService,
    private playerService: PlayerService,
    private fb: FormBuilder,
    private adminRouter: AdminMenuService,
    private validator: ValidatorService
  ) { }

  missionForm: FormGroup;

  ngOnInit() {
    this.missionForm = this.generateMissionFormGroup();
    this.dateSubscription = this.dateService.getIcDate().subscribe(icDate => {
      if (icDate && this.missionForm) {
        const icdateControl = this.missionForm.controls.icdate;
        if (!icdateControl.dirty && !icdateControl.value) {
          icdateControl.setValue(this.dateService.formatIcDate(icDate));
        }
      }
    });
    this.shuttleSubscription = this.shuttleService.getShuttleList().subscribe(shuttles => {
      this.shuttleList = (shuttles || []).filter(s => !this.shuttleService.isShuttleDeleted(s));
      if (this.missionForm && this.isShuttleSelected) {
        this.refreshEligiblePilots(this.shuttle.value, false);
      }
    });
    this.shuttleChangeSubscription = this.shuttle.valueChanges.subscribe(travelMethod => {
      this.refreshEligiblePilots(travelMethod, true);
    });
    this.updateAuthorisedByValidator(Boolean(this.authorised.value));
    this.authorisedChangeSubscription = this.authorised.valueChanges.subscribe(isAuthorised => {
      this.updateAuthorisedByValidator(Boolean(isAuthorised));
    });
    this.playerSubscription = this.playerService.getPlayerNames().subscribe(names => {
      this.playerSuggestions = names;
    });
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

  submitMission(): void {
    const mission = this.missionService.convertFormDataToMission(this.missionForm.value);
    this.missionService.createNewMission(mission);
    this.adminRouter.setSelectedMenuItem('adminStatus');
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

  generateMissionFormGroup(): FormGroup {
    const formGroup = new FormGroup({
      priority: new FormControl(9, [Validators.required, Validators.max(9), Validators.min(0)]),
      icdate: new FormControl('', [Validators.required, this.dateService.icDateValidator()]),
      departureTime: new FormControl('00:00', [Validators.required]),
      colorcode: new FormControl('gray'),
      title: new FormControl('', [Validators.required]),
      iccMissionCode: new FormControl('', [Validators.maxLength(3)]),
      type: new FormControl('', [Validators.required, Validators.maxLength(32)]),
      goal: new FormControl('', [Validators.required, Validators.maxLength(200)]),
      authorised: new FormControl(false),
      authorisedby: new FormControl(''),
      shuttle: new FormControl('none'),
      pilot1: new FormControl(''),
      pilot2: new FormControl(''),
      xo: new FormControl('', [Validators.required]),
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

  private refreshEligiblePilots(travelMethod: string, clearOnChange: boolean): void {
    if (!this.missionService.isShuttleTravelMethod(travelMethod)) {
      if (this.pilotSubscription) {
        this.pilotSubscription.unsubscribe();
        this.pilotSubscription = null;
      }
      this.lastLoadedShuttleKey = '';
      this.loadingPilots = false;
      this.eligiblePilots = [];
      this.requiredSkillLabels = [];
      if (clearOnChange && this.missionForm) {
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
    if (!clearOnChange && key === this.lastLoadedShuttleKey) {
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
      if (clearOnChange && this.missionForm) {
        if (this.pilot1.value && !pilots.some(p => p.name === this.pilot1.value)) {
          this.pilot1.setValue('', { emitEvent: false });
        }
        if (this.pilot2.value && !pilots.some(p => p.name === this.pilot2.value)) {
          this.pilot2.setValue('', { emitEvent: false });
        }
      }
    });
  }

  ngOnDestroy() {
    this.missionForm = null;
    if (this.dateSubscription) {
      this.dateSubscription.unsubscribe();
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
    if (this.playerSubscription) {
      this.playerSubscription.unsubscribe();
    }
  }
}
