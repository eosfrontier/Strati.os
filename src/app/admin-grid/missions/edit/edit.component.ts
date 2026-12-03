import { Component, OnInit, OnDestroy } from '@angular/core';
import { AbstractControl, FormArray, FormGroup, FormControl, Validators, FormBuilder } from '@angular/forms';
import { Observable, Subscription } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { Mission } from '../../../shared/models/mission';
import { MissionService } from '../../../shared/services/mission.service';
import { IcDate } from '../../../shared/models/icdate';
import { AdminMenuService } from '../../admin-menu.service';
import { DateService } from '../../../shared/services/date.service';
import { PlayerService, QualifiedPilot } from '../../../shared/services/player.service';
import { ValidatorService } from '../../../shared/services/form/validator.service';
import { faExclamationTriangle, faPlus, faTimes, faTrashAlt } from '@fortawesome/free-solid-svg-icons';
import { ShuttleService } from 'src/app/shared/services/shuttle.service';
import { Shuttle } from 'src/app/shared/models/shuttle';

interface ExtraShuttleRowState {
  eligiblePilots: QualifiedPilot[];
  requiredSkillLabels: string[];
  loadingPilots: boolean;
  lastLoadedKey: string;
  valueSub: Subscription;
  pilotSub: Subscription;
}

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
  extraShuttleStates: ExtraShuttleRowState[] = [];
  missionForm: FormGroup;
  private lastLoadedShuttleKey = '';

  faTimes = faTimes;
  faExclamationTriangle = faExclamationTriangle;
  faPlus = faPlus;
  faTrashAlt = faTrashAlt;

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
        this.refreshAllExtraShuttlePilots();
      }
    });
    this.playerSubscription = this.playerService.getPlayerNames().subscribe(names => {
      this.playerSuggestions = names;
    });
    if (this.currentMission) {
      this.missionForm = this.generateMissionForm();
      const assignments = this.missionService.getMissionShuttleAssignments(this.currentMission);
      assignments.slice(1).forEach(extra => {
        this.addExtraShuttle(extra.shuttle, extra.pilot1 || '', extra.pilot2 || '');
      });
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

  isUnlistedPilot(value: string, pilots: QualifiedPilot[] = this.eligiblePilots): boolean {
    const trimmed = (value || '').trim();
    return Boolean(trimmed) && !pilots.some(p => p.name === trimmed);
  }

  isShuttleOptionDisabled(shuttle: Shuttle, excludeExtraIndex = -1): boolean {
    if (this.isShuttleDisabled(shuttle)) {
      return true;
    }
    const candidate = (shuttle && shuttle.name ? shuttle.name : '').trim().toLowerCase();
    if (!candidate || !this.missionForm) {
      return false;
    }
    if (excludeExtraIndex !== -1) {
      const primary = (this.shuttle.value || '').trim().toLowerCase();
      if (primary === candidate) {
        return true;
      }
    }
    return this.extraShuttles.controls.some((ctrl, idx) => {
      if (idx === excludeExtraIndex) {
        return false;
      }
      const val = ((ctrl as FormGroup).controls.shuttle.value || '').trim().toLowerCase();
      return val === candidate;
    });
  }

  isPilotOptionDisabled(pilotName: string, currentControl: AbstractControl): boolean {
    const target = (pilotName || '').trim().toLowerCase();
    if (!target || !this.missionForm) {
      return false;
    }
    const controls: AbstractControl[] = [this.pilot1, this.pilot2];
    this.extraShuttles.controls.forEach(ctrl => {
      const group = ctrl as FormGroup;
      controls.push(group.controls.pilot1, group.controls.pilot2);
    });
    return controls.some(ctrl =>
      ctrl !== currentControl && ((ctrl.value || '').trim().toLowerCase() === target)
    );
  }

  addExtraShuttle(shuttleName = '', pilot1 = '', pilot2 = ''): void {
    const group = new FormGroup({
      shuttle: new FormControl(shuttleName),
      pilot1: new FormControl(pilot1),
      pilot2: new FormControl(pilot2)
    });
    const state: ExtraShuttleRowState = {
      eligiblePilots: [],
      requiredSkillLabels: [],
      loadingPilots: false,
      lastLoadedKey: '',
      valueSub: null,
      pilotSub: null
    };
    state.valueSub = group.controls.shuttle.valueChanges.subscribe(val => {
      this.refreshExtraShuttlePilots(group, state, val, true);
    });
    this.extraShuttles.push(group);
    this.extraShuttleStates.push(state);
    if (shuttleName) {
      this.refreshExtraShuttlePilots(group, state, shuttleName, false);
    }
  }

  removeExtraShuttle(index: number): void {
    if (index < 0 || index >= this.extraShuttles.length) {
      return;
    }
    const state = this.extraShuttleStates[index];
    if (state) {
      if (state.valueSub) {
        state.valueSub.unsubscribe();
      }
      if (state.pilotSub) {
        state.pilotSub.unsubscribe();
      }
    }
    this.extraShuttleStates.splice(index, 1);
    this.extraShuttles.removeAt(index);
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
  get extraShuttles(): FormArray { return this.missionForm.controls.extraShuttles as FormArray; }
  get icdate() { return this.missionForm.controls.icdate; }
  get departureTime() { return this.missionForm.controls.departureTime; }

  generateMissionForm(): FormGroup {
    const newDeparture = this.convertDateToTime(this.currentMission.departureTime);
    const assignments = this.missionService.getMissionShuttleAssignments(this.currentMission);
    const primaryShuttle = assignments.length > 0 ? assignments[0].shuttle : this.currentMission.shuttle;
    const primaryPilot1 = assignments.length > 0 ? (assignments[0].pilot1 || '') : (this.currentMission.pilot1 || '');
    const primaryPilot2 = assignments.length > 0 ? (assignments[0].pilot2 || '') : (this.currentMission.pilot2 || '');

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
      shuttle: new FormControl(primaryShuttle),
      pilot1: new FormControl(primaryPilot1),
      pilot2: new FormControl(primaryPilot2),
      extraShuttles: new FormArray([]),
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
        this.clearExtraShuttles();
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

  private refreshAllExtraShuttlePilots(): void {
    this.extraShuttles.controls.forEach((ctrl, idx) => {
      const group = ctrl as FormGroup;
      const state = this.extraShuttleStates[idx];
      if (state && group.controls.shuttle.value) {
        this.refreshExtraShuttlePilots(group, state, group.controls.shuttle.value, false);
      }
    });
  }

  private refreshExtraShuttlePilots(
    group: FormGroup,
    state: ExtraShuttleRowState,
    shuttleName: string,
    clearOnNonShuttle: boolean
  ): void {
    if (!this.missionService.isShuttleTravelMethod(shuttleName)) {
      if (state.pilotSub) {
        state.pilotSub.unsubscribe();
        state.pilotSub = null;
      }
      state.lastLoadedKey = '';
      state.loadingPilots = false;
      state.eligiblePilots = [];
      state.requiredSkillLabels = [];
      if (clearOnNonShuttle) {
        group.controls.pilot1.setValue('', { emitEvent: false });
        group.controls.pilot2.setValue('', { emitEvent: false });
      }
      return;
    }

    const normalized = (shuttleName || '').trim().toLowerCase();
    const selectedShuttle = (this.shuttleList || []).find(s => (s.name || '').trim().toLowerCase() === normalized)
      || this.shuttleService.findShuttleByName(shuttleName);
    if (!selectedShuttle) {
      state.lastLoadedKey = '';
      state.loadingPilots = false;
      state.eligiblePilots = [];
      state.requiredSkillLabels = [];
      return;
    }

    const key = [
      selectedShuttle.id || selectedShuttle.name,
      selectedShuttle.required_skill || '',
      selectedShuttle.required_skill_id || ''
    ].join('|');
    if (!clearOnNonShuttle && key === state.lastLoadedKey) {
      return;
    }
    state.lastLoadedKey = key;

    if (state.pilotSub) {
      state.pilotSub.unsubscribe();
    }
    state.loadingPilots = true;
    state.pilotSub = this.shuttleService.getRequiredSkillNames(selectedShuttle).pipe(
      switchMap(skillNames => {
        state.requiredSkillLabels = skillNames;
        return this.playerService.getQualifiedPilots(skillNames);
      })
    ).subscribe(pilots => {
      state.loadingPilots = false;
      state.eligiblePilots = pilots;
    });
  }

  private clearExtraShuttles(): void {
    while (this.missionForm && this.extraShuttles && this.extraShuttles.length > 0) {
      this.removeExtraShuttle(this.extraShuttles.length - 1);
    }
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
    this.clearExtraShuttles();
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
