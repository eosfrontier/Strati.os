import { Component, OnInit, OnDestroy } from '@angular/core';
import { AbstractControl, FormArray, FormGroup, FormControl, Validators, FormBuilder } from '@angular/forms';
import { faPlus, faTrashAlt } from '@fortawesome/free-solid-svg-icons';
import { MissionService } from '../../../shared/services/mission.service';
import { ShuttleService } from '../../../shared/services/shuttle.service';
import { DateService } from '../../../shared/services/date.service';
import { PlayerService, QualifiedPilot } from '../../../shared/services/player.service';
import { AdminMenuService } from '../../admin-menu.service';
import { ValidatorService } from '../../../shared/services/form/validator.service';
import { Shuttle } from 'src/app/shared/models/shuttle';
import { Subscription } from 'rxjs';
import { switchMap } from 'rxjs/operators';

interface ExtraShuttleRowState {
  eligiblePilots: QualifiedPilot[];
  requiredSkillLabels: string[];
  loadingPilots: boolean;
  lastLoadedKey: string;
  valueSub: Subscription;
  pilotSub: Subscription;
}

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
  extraShuttleStates: ExtraShuttleRowState[] = [];
  faPlus = faPlus;
  faTrashAlt = faTrashAlt;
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
        this.refreshAllExtraShuttlePilots();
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
  get extraShuttles(): FormArray { return this.missionForm.controls.extraShuttles as FormArray; }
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
      extraShuttles: new FormArray([]),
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
    clearOnChange: boolean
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
      if (clearOnChange) {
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
    if (!clearOnChange && key === state.lastLoadedKey) {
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
      if (clearOnChange) {
        if (group.controls.pilot1.value && !pilots.some(p => p.name === group.controls.pilot1.value)) {
          group.controls.pilot1.setValue('', { emitEvent: false });
        }
        if (group.controls.pilot2.value && !pilots.some(p => p.name === group.controls.pilot2.value)) {
          group.controls.pilot2.setValue('', { emitEvent: false });
        }
      }
    });
  }

  private clearExtraShuttles(): void {
    while (this.extraShuttles && this.extraShuttles.length > 0) {
      this.removeExtraShuttle(this.extraShuttles.length - 1);
    }
  }

  ngOnDestroy() {
    this.clearExtraShuttles();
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
