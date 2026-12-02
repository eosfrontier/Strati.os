import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormGroup, FormControl, Validators, FormBuilder } from '@angular/forms';
import { MissionService } from '../../../shared/services/mission.service';
import { ShuttleService } from '../../../shared/services/shuttle.service';
import { DateService } from '../../../shared/services/date.service';
import { PlayerService } from '../../../shared/services/player.service';
import { AdminMenuService } from '../../admin-menu.service';
import { ValidatorService } from '../../../shared/services/form/validator.service';
import { Shuttle } from 'src/app/shared/models/shuttle';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-mission-add',
  templateUrl: './add.component.html',
  styleUrls: ['./add.component.scss']
})
export class MissionsAddComponent implements OnInit, OnDestroy {
  shuttleList: Shuttle[];
  playerSuggestions: string[] = [];
  shuttleSubscription: Subscription;
  dateSubscription: Subscription;
  playerSubscription: Subscription;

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
    });
    this.playerSubscription = this.playerService.getPlayerNames().subscribe(names => {
      this.playerSuggestions = names;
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
  get shuttle() { return this.missionForm.controls.shuttle; }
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
      xo: new FormControl('', [Validators.required]),
    });
    return formGroup;
  }

  ngOnDestroy() {
    this.missionForm = null;
    if (this.dateSubscription) {
      this.dateSubscription.unsubscribe();
    }
    if (this.shuttleSubscription) {
      this.shuttleSubscription.unsubscribe();
    }
    if (this.playerSubscription) {
      this.playerSubscription.unsubscribe();
    }
  }
}
