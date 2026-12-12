import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { take } from 'rxjs/operators';
import { MissionService } from '../../../shared/services/mission.service';
import { ShuttleService } from '../../../shared/services/shuttle.service';
import { PlayerService } from '../../../shared/services/player.service';
import { Mission, MissionShuttleAssignment } from '../../../shared/models/mission';
import {
  Shuttle,
  FLYABLE_SHUTTLE_STATES,
  SHUTTLE_STATE_OPTIONS,
  SHUTTLE_STATUS_OPTIONS
} from '../../../shared/models/shuttle';
import { AdminMenuService } from '../../admin-menu.service';

export interface ShuttleReleaseEntry {
  shuttle: Shuttle;
  status: string;
  state: string;
}

export interface MissionShuttleDisplayEntry {
  shuttle: string;
  pilots: string;
}

@Component({
  selector: 'app-mission-view',
  templateUrl: './view.component.html',
  styleUrls: ['./view.component.scss']
})
export class MissionsViewComponent implements OnInit, OnDestroy {

  missionList: Mission[];
  missionError: string;
  missionSubscription: Subscription;
  missionErrorSubscription: Subscription;
  shuttleSubscription: Subscription;
  shuttleList: Shuttle[] = [];

  returnStatusOptions: string[] = SHUTTLE_STATUS_OPTIONS.filter(
    name => name !== 'On Mission' && name !== 'Prep'
  );
  returningMission: Mission = null;
  returningShuttleEntries: ShuttleReleaseEntry[] = [];

  archivingMission: Mission = null;
  archiveAar = '';
  archivingShuttleEntries: ShuttleReleaseEntry[] = [];
  archivingAutoResetShuttles: Shuttle[] = [];

  briefingMission: Mission = null;
  briefingTime = '';
  briefingLocation = '';

  departingSoonMission: Mission = null;
  departingSoonLocation = '';

  constructor(
    private missionService: MissionService,
    private shuttleService: ShuttleService,
    private playerService: PlayerService,
    private adminRouter: AdminMenuService
  ) { }

  ngOnInit() {
    this.missionSubscription = this.missionService.getMissionList().subscribe(missions => {
      const active = Array.isArray(missions)
        ? missions.filter(m => !this.missionService.isArchived(m))
        : missions;
      this.missionList = this.missionService.sortMissions(active);
    });
    this.missionErrorSubscription = this.missionService.getMissionError().subscribe(err => {
      this.missionError = err;
    });
    this.shuttleSubscription = this.shuttleService.getShuttleList().subscribe(shuttles => {
      this.shuttleList = shuttles || [];
    });
  }

  getDisplayStatus(mission: Mission): string {
    return this.missionService.getDisplayStatus(mission);
  }

  getTravelMethodDisplay(mission: Mission): string {
    return this.missionService.getTravelMethodDisplay(mission);
  }

  getShuttleDisplayEntries(mission: Mission): MissionShuttleDisplayEntry[] {
    if (!mission) {
      return [];
    }
    return this.missionService.getMissionShuttleAssignments(mission).map(assignment => {
      const pilots = [assignment.pilot1, assignment.pilot2]
        .map(p => (p || '').trim())
        .filter(Boolean)
        .join(', ');
      return {
        shuttle: assignment.shuttle,
        pilots
      };
    });
  }

  trackByShuttleName(_index: number, entry: MissionShuttleDisplayEntry): string {
    return entry.shuttle;
  }

  isStatusBriefing(mission: Mission): boolean {
    return this.getDisplayStatus(mission).toLowerCase().indexOf('briefing') === 0;
  }

  isStatusReadyToDepart(mission: Mission): boolean {
    const status = this.getDisplayStatus(mission).toLowerCase();
    return status.indexOf('ready to depart') === 0 || status.indexOf('departing soon') === 0;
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

  get canConfirmDepartingSoon(): boolean {
    return Boolean(this.departingSoonLocation && this.departingSoonLocation.trim());
  }

  openDepartingSoonDialog(mission: Mission): void {
    this.departingSoonMission = mission;
    const match = /^Ready to Depart\s*-\s*Go to\s+(.+)$/i.exec(
      this.getDisplayStatus(mission)
    );
    this.departingSoonLocation = match ? match[1].trim() : '';
  }

  confirmDepartingSoon(): void {
    if (!this.departingSoonMission || !this.canConfirmDepartingSoon) {
      return;
    }
    const status = this.missionService.getReadyToDepartStatus(
      this.departingSoonMission.shuttle,
      this.departingSoonLocation
    );
    this.missionService.updateMissionStatus(this.departingSoonMission, status);
    this.cancelDepartingSoon();
  }

  cancelDepartingSoon(): void {
    this.departingSoonMission = null;
    this.departingSoonLocation = '';
  }

  markDepartingSoon(mission: Mission): void {
    if (this.missionService.getTravelMethodKind(mission.shuttle) === 'dsv_madayag') {
      this.openDepartingSoonDialog(mission);
      return;
    }
    const assignments = this.missionService.getMissionShuttleAssignments(mission);
    const travelRef = assignments.length > 0 ? assignments[0].shuttle : mission.shuttle;
    const status = this.missionService.getReadyToDepartStatus(travelRef);
    this.missionService.updateMissionStatus(mission, status);
    this.findMatchingShuttles(assignments).forEach(({ shuttle }) => {
      this.shuttleService.updateShuttleStatus(shuttle, 'Prep');
    });
  }

  markDeparted(mission: Mission): void {
    this.missionService.updateMissionStatus(mission, 'Departed');
    const assignments = this.missionService.getMissionShuttleAssignments(mission);
    this.findMatchingShuttles(assignments).forEach(({ assignment, shuttle }) => {
      const primaryPilot = ((assignment.pilot1 || '').trim() || (assignment.pilot2 || '').trim());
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
    });
  }

  get returningShuttle(): Shuttle {
    return this.returningShuttleEntries.length > 0 ? this.returningShuttleEntries[0].shuttle : null;
  }

  get selectedReturnStatus(): string {
    return this.returningShuttleEntries.length > 0 ? this.returningShuttleEntries[0].status : 'Ready';
  }

  set selectedReturnStatus(statusName: string) {
    if (this.returningShuttleEntries.length > 0) {
      this.returningShuttleEntries[0].status = statusName;
    }
  }

  get selectedReturnState(): string {
    return this.returningShuttleEntries.length > 0 ? this.returningShuttleEntries[0].state : 'Fully operational';
  }

  set selectedReturnState(stateName: string) {
    if (this.returningShuttleEntries.length > 0) {
      this.returningShuttleEntries[0].state = stateName;
    }
  }

  get shouldShowReturnCondition(): boolean {
    return this.returningShuttleEntries.length > 0
      ? this.shouldShowConditionFor(this.returningShuttleEntries[0])
      : false;
  }

  get availableReturnStateOptions(): string[] {
    return this.returningShuttleEntries.length > 0
      ? this.getAvailableStateOptionsFor(this.returningShuttleEntries[0])
      : [];
  }

  shouldShowConditionFor(entry: ShuttleReleaseEntry): boolean {
    return Boolean(entry) && (entry.status || '').trim().toLowerCase() !== 'missing';
  }

  getAvailableStateOptionsFor(entry: ShuttleReleaseEntry): string[] {
    if (!entry) {
      return [];
    }
    const status = (entry.status || '').trim().toLowerCase();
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
    const matched = this.findMatchingShuttles(this.missionService.getMissionShuttleAssignments(mission));
    if (matched.length > 0) {
      this.returningMission = mission;
      this.returningShuttleEntries = this.buildShuttleReleaseEntries(matched.map(m => m.shuttle));
      return;
    }
    this.missionService.updateMissionStatus(mission, 'Returned');
  }

  onReturnStatusChange(statusName: string): void {
    if (this.returningShuttleEntries.length > 0) {
      this.onEntryStatusChange(this.returningShuttleEntries[0], statusName);
    }
  }

  onEntryStatusChange(entry: ShuttleReleaseEntry, statusName: string): void {
    if (!entry) {
      return;
    }
    entry.status = statusName;
    if (!this.shouldShowConditionFor(entry)) {
      return;
    }
    const allowed = this.getAvailableStateOptionsFor(entry);
    if (allowed.indexOf(entry.state) === -1) {
      const status = (statusName || '').trim().toLowerCase();
      entry.state = status === 'in-repair' ? 'Undergoing repairs' : allowed[0];
    }
  }

  confirmReturn(): void {
    if (!this.returningMission) {
      return;
    }
    this.missionService.updateMissionStatus(this.returningMission, 'Returned');
    this.releaseShuttleEntries(this.returningShuttleEntries);
    this.cancelReturn();
  }

  cancelReturn(): void {
    this.returningMission = null;
    this.returningShuttleEntries = [];
  }

  openArchiveDialog(mission: Mission): void {
    this.archivingMission = mission;
    this.archiveAar = mission && typeof mission.aar === 'string' ? mission.aar : '';
    const matched = this.findMatchingShuttles(this.missionService.getMissionShuttleAssignments(mission));
    if (this.isStatus(mission, 'Departed') && matched.length > 0) {
      this.archivingShuttleEntries = this.buildShuttleReleaseEntries(matched.map(m => m.shuttle));
      this.archivingAutoResetShuttles = [];
    } else if ((this.isStatusBriefing(mission) || this.isStatusReadyToDepart(mission)) && matched.length > 0) {
      this.archivingShuttleEntries = [];
      this.archivingAutoResetShuttles = matched.map(m => m.shuttle);
    } else {
      this.archivingShuttleEntries = [];
      this.archivingAutoResetShuttles = [];
    }
  }

  getArchivingAutoResetShuttleNames(): string {
    return this.archivingAutoResetShuttles.map(s => s.name).join(', ');
  }

  confirmArchive(): void {
    if (!this.archivingMission) {
      return;
    }
    this.missionService.archiveMission(this.archivingMission, this.archiveAar);
    if (this.archivingShuttleEntries.length > 0) {
      this.releaseShuttleEntries(this.archivingShuttleEntries);
    } else if (this.archivingAutoResetShuttles.length > 0) {
      const clearAssignment = { assignedToId: null, assignedToName: null };
      this.archivingAutoResetShuttles.forEach(shuttle => {
        this.shuttleService.updateShuttleStatus(
          shuttle,
          'Ready',
          'Fully operational',
          clearAssignment
        );
      });
    }
    this.cancelArchive();
  }

  cancelArchive(): void {
    this.archivingMission = null;
    this.archiveAar = '';
    this.archivingShuttleEntries = [];
    this.archivingAutoResetShuttles = [];
  }

  private releaseShuttleEntries(entries: ShuttleReleaseEntry[]): void {
    const clearAssignment = { assignedToId: null, assignedToName: null };
    entries.forEach(entry => {
      if (this.shouldShowConditionFor(entry)) {
        this.shuttleService.updateShuttleStatus(
          entry.shuttle,
          entry.status,
          entry.state,
          clearAssignment
        );
      } else {
        this.shuttleService.updateShuttleStatus(
          entry.shuttle,
          entry.status,
          undefined,
          clearAssignment
        );
      }
    });
  }

  private buildShuttleReleaseEntries(shuttles: Shuttle[]): ShuttleReleaseEntry[] {
    return shuttles.map(shuttle => {
      const matchedFlyable = shuttle.state
        ? FLYABLE_SHUTTLE_STATES.find(s => s.toLowerCase() === shuttle.state.trim().toLowerCase())
        : null;
      return {
        shuttle,
        status: 'Ready',
        state: matchedFlyable || 'Fully operational'
      };
    });
  }

  private findMatchingShuttles(
    assignments: MissionShuttleAssignment[]
  ): Array<{ assignment: MissionShuttleAssignment; shuttle: Shuttle }> {
    const matched: Array<{ assignment: MissionShuttleAssignment; shuttle: Shuttle }> = [];
    (assignments || []).forEach(assignment => {
      const shuttle = this.findMatchingShuttle(assignment.shuttle);
      if (shuttle) {
        matched.push({ assignment, shuttle });
      }
    });
    return matched;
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
    if (this.missionErrorSubscription) {
      this.missionErrorSubscription.unsubscribe();
    }
    if (this.shuttleSubscription) {
      this.shuttleSubscription.unsubscribe();
    }
  }
}
