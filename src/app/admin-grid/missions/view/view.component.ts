import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { take } from 'rxjs/operators';
import { MissionService } from '../../../shared/services/mission.service';
import { ShuttleService } from '../../../shared/services/shuttle.service';
import { PlayerService } from '../../../shared/services/player.service';
import { Mission } from '../../../shared/models/mission';
import {
  Shuttle,
  FLYABLE_SHUTTLE_STATES,
  SHUTTLE_STATE_OPTIONS,
  SHUTTLE_STATUS_OPTIONS
} from '../../../shared/models/shuttle';
import { AdminMenuService } from '../../admin-menu.service';

@Component({
  selector: 'app-mission-view',
  templateUrl: './view.component.html',
  styleUrls: ['./view.component.scss']
})
export class MissionsViewComponent implements OnInit, OnDestroy {

  missionList: Mission[];
  missionSubscription: Subscription;
  shuttleSubscription: Subscription;
  shuttleList: Shuttle[] = [];

  returnStatusOptions: string[] = SHUTTLE_STATUS_OPTIONS.filter(
    name => name !== 'On Mission' && name !== 'Prep'
  );
  shuttleDialogMode: 'return' | 'delete' = 'return';
  returningMission: Mission = null;
  returningShuttle: Shuttle = null;
  selectedReturnStatus = 'Ready';
  selectedReturnState = 'Fully operational';

  briefingMission: Mission = null;
  briefingTime = '';
  briefingLocation = '';

  constructor(
    private missionService: MissionService,
    private shuttleService: ShuttleService,
    private playerService: PlayerService,
    private adminRouter: AdminMenuService
  ) { }

  ngOnInit() {
    this.missionSubscription = this.missionService.getMissionList().subscribe(missions => {
      this.missionList = this.missionService.sortMissions(missions);
    });
    this.shuttleSubscription = this.shuttleService.getShuttleList().subscribe(shuttles => {
      this.shuttleList = shuttles || [];
    });
  }

  getDisplayStatus(mission: Mission): string {
    return this.missionService.getDisplayStatus(mission);
  }

  getPilotsDisplay(mission: Mission): string {
    if (!mission) {
      return '';
    }
    return [mission.pilot1, mission.pilot2]
      .map(p => (p || '').trim())
      .filter(Boolean)
      .join(', ');
  }

  isStatusBriefing(mission: Mission): boolean {
    return this.getDisplayStatus(mission).toLowerCase().indexOf('briefing planned') === 0;
  }

  isStatusReadyToDepart(mission: Mission): boolean {
    return this.getDisplayStatus(mission).toLowerCase().indexOf('ready to depart') === 0;
  }

  isStatus(mission: Mission, expected: string): boolean {
    return this.getDisplayStatus(mission).toLowerCase() === expected.toLowerCase();
  }

  get canConfirmBriefing(): boolean {
    return Boolean(
      this.briefingTime && this.briefingTime.trim()
      && this.briefingLocation && this.briefingLocation.trim()
    );
  }

  openBriefingDialog(mission: Mission): void {
    this.briefingMission = mission;
    const match = /^Briefing Planned at\s+(.+?)\s+-\s+Report to\s+(.+)$/i.exec(
      this.getDisplayStatus(mission)
    );
    this.briefingTime = match ? match[1].trim() : '';
    this.briefingLocation = match ? match[2].trim() : '';
  }

  confirmBriefing(): void {
    if (!this.briefingMission || !this.canConfirmBriefing) {
      return;
    }
    const status = this.missionService.getBriefingStatus(this.briefingTime, this.briefingLocation);
    this.missionService.updateMissionStatus(this.briefingMission, status);
    this.cancelBriefing();
  }

  cancelBriefing(): void {
    this.briefingMission = null;
    this.briefingTime = '';
    this.briefingLocation = '';
  }

  markDepartingSoon(mission: Mission): void {
    const status = this.missionService.getReadyToDepartStatus(mission.shuttle);
    this.missionService.updateMissionStatus(mission, status);
    if (this.missionService.isShuttleTravelMethod(mission.shuttle)) {
      const shuttle = this.findMatchingShuttle(mission.shuttle);
      if (shuttle) {
        this.shuttleService.updateShuttleStatus(shuttle, 'Prep');
      }
    }
  }

  markDeparted(mission: Mission): void {
    this.missionService.updateMissionStatus(mission, 'Departed');
    if (this.missionService.isShuttleTravelMethod(mission.shuttle)) {
      const shuttle = this.findMatchingShuttle(mission.shuttle);
      if (shuttle) {
        const primaryPilot = ((mission.pilot1 || '').trim() || (mission.pilot2 || '').trim());
        if (!primaryPilot) {
          this.shuttleService.updateShuttleStatus(shuttle, 'On Mission');
          return;
        }
        // Orthanc `esb_shuttles.assigned_to` stores a single positive integer characterID.
        this.playerService.getPlayerByName(primaryPilot).pipe(take(1)).subscribe(player => {
          if (player && player.id && /^[1-9]\d*$/.test(player.id)) {
            this.shuttleService.updateShuttleStatus(shuttle, 'On Mission', undefined, { assignedToId: player.id });
          } else {
            this.shuttleService.updateShuttleStatus(shuttle, 'On Mission', undefined, { assignedToName: primaryPilot });
          }
        });
      }
    }
  }

  get shouldShowReturnCondition(): boolean {
    return (this.selectedReturnStatus || '').trim().toLowerCase() !== 'missing';
  }

  get availableReturnStateOptions(): string[] {
    const status = (this.selectedReturnStatus || '').trim().toLowerCase();
    if (status === 'missing') {
      return [];
    }
    if (status === 'ready') {
      return FLYABLE_SHUTTLE_STATES;
    }
    if (status === 'in-repair') {
      return SHUTTLE_STATE_OPTIONS.filter(s => s !== 'Fully operational');
    }
    return SHUTTLE_STATE_OPTIONS;
  }

  markReturned(mission: Mission): void {
    if (this.missionService.isShuttleTravelMethod(mission.shuttle)) {
      const shuttle = this.findMatchingShuttle(mission.shuttle);
      if (shuttle) {
        this.openShuttleReleaseDialog(mission, shuttle, 'return');
        return;
      }
    }
    this.missionService.updateMissionStatus(mission, 'Returned');
  }

  onReturnStatusChange(statusName: string): void {
    this.selectedReturnStatus = statusName;
    if (!this.shouldShowReturnCondition) {
      return;
    }
    const allowed = this.availableReturnStateOptions;
    if (allowed.indexOf(this.selectedReturnState) === -1) {
      const status = (statusName || '').trim().toLowerCase();
      this.selectedReturnState = status === 'in-repair' ? 'Undergoing repairs' : allowed[0];
    }
  }

  confirmReturn(): void {
    if (!this.returningMission) {
      return;
    }
    if (this.shuttleDialogMode === 'delete') {
      this.missionService.deleteMission(this.returningMission);
    } else {
      this.missionService.updateMissionStatus(this.returningMission, 'Returned');
    }
    if (this.returningShuttle) {
      const clearAssignment = { assignedToId: null, assignedToName: null };
      if (this.shouldShowReturnCondition) {
        this.shuttleService.updateShuttleStatus(
          this.returningShuttle,
          this.selectedReturnStatus,
          this.selectedReturnState,
          clearAssignment
        );
      } else {
        this.shuttleService.updateShuttleStatus(
          this.returningShuttle,
          this.selectedReturnStatus,
          undefined,
          clearAssignment
        );
      }
    }
    this.cancelReturn();
  }

  cancelReturn(): void {
    this.returningMission = null;
    this.returningShuttle = null;
    this.shuttleDialogMode = 'return';
  }

  deleteMission(mission: Mission): void {
    if (this.isStatus(mission, 'Departed') && this.missionService.isShuttleTravelMethod(mission.shuttle)) {
      const shuttle = this.findMatchingShuttle(mission.shuttle);
      if (shuttle) {
        this.openShuttleReleaseDialog(mission, shuttle, 'delete');
        return;
      }
    }
    this.missionService.deleteMission(mission);
  }

  private openShuttleReleaseDialog(mission: Mission, shuttle: Shuttle, mode: 'return' | 'delete'): void {
    this.shuttleDialogMode = mode;
    this.returningMission = mission;
    this.returningShuttle = shuttle;
    this.selectedReturnStatus = 'Ready';
    const matchedFlyable = shuttle.state
      ? FLYABLE_SHUTTLE_STATES.find(s => s.toLowerCase() === shuttle.state.trim().toLowerCase())
      : null;
    this.selectedReturnState = matchedFlyable || 'Fully operational';
  }

  selectMission(mission: Mission): void {
    this.missionService.selectMission(mission);
    this.adminRouter.setSelectedMenuItem('missionEdit');
  }

  private findMatchingShuttle(travelMethod: string): Shuttle | null {
    const normalized = (travelMethod || '').trim().toLowerCase();
    if (!normalized) {
      return null;
    }
    return this.shuttleList.find(s => (s.name || '').trim().toLowerCase() === normalized)
      || this.shuttleService.findShuttleByName(travelMethod);
  }

  ngOnDestroy() {
    if (this.missionSubscription) {
      this.missionSubscription.unsubscribe();
    }
    if (this.shuttleSubscription) {
      this.shuttleSubscription.unsubscribe();
    }
  }
}
