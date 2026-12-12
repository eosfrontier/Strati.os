import { Component, OnInit, OnDestroy } from '@angular/core';
import { MissionService } from '../../shared/services/mission.service';
import { DateService } from '../../shared/services/date.service';
import { Subscription, interval } from 'rxjs';
import { Mission } from '../../shared/models/mission';
import { IcDate } from '../../shared/models/icdate';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';

@Component({
  selector: 'app-missions',
  templateUrl: './missions.component.html',
  styleUrls: ['./missions.component.scss']
})
export class MissionsComponent implements OnInit, OnDestroy {

  missionList: Mission[];
  private allMissions: Mission[];
  missionSubscription: Subscription;
  dateSubscription: Subscription;
  refreshSubscription: Subscription;
  currentIcDate: IcDate;

  faChevronDown = faChevronDown;

  constructor(
    private missionService: MissionService,
    private dateService: DateService
  ) { }

  ngOnInit(): void {
    this.missionSubscription = this.missionService.getMissionList().subscribe(missions => {
      this.allMissions = missions;
      this.updateVisibleMissions();
    });
    this.dateSubscription = this.dateService.getIcDate().subscribe(
      icDate => this.currentIcDate = icDate
    );
    this.refreshSubscription = interval(60000).subscribe(() => {
      this.updateVisibleMissions();
    });
  }

  private updateVisibleMissions(): void {
    if (!this.allMissions) {
      this.missionList = this.allMissions;
      return;
    }
    const now = Date.now();
    const visible = this.allMissions.filter(
      mission => !this.missionService.isArchived(mission)
        && !this.missionService.isReturnedMoreThanOneHourAgo(mission, now)
    );
    this.missionList = this.missionService.sortMissions(visible);
  }

  getDayOfWeek(icdate: string): string {
    return this.dateService.getIcDayOfWeek(icdate, this.currentIcDate);
  }

  getDisplayStatus(mission: Mission): string {
    return this.missionService.getDisplayStatus(mission);
  }

  getTravelMethodDisplay(mission: Mission): string {
    return this.missionService.getTravelMethodDisplay(mission);
  }

  isDepartingSoon(mission: Mission): boolean {
    const status = this.getDisplayStatus(mission).toLowerCase();
    return status.indexOf('ready to depart') === 0 || status.indexOf('departing soon') === 0;
  }

  getStatusClass(mission: Mission): string {
    const status = this.getDisplayStatus(mission).toLowerCase();
    if (status.indexOf('briefing planned') === 0) {
      return 'status--briefing';
    }
    if (status.indexOf('ready to depart') === 0) {
      return 'status--ready';
    }
    if (status === 'departed') {
      return 'status--departed';
    }
    if (status === 'returned') {
      return 'status--returned';
    }
    if (status === 'planned (time updated)') {
      return 'status--updated';
    }
    return '';
  }

  ngOnDestroy(): void {
    if (this.missionSubscription) {
      this.missionSubscription.unsubscribe();
    }
    if (this.dateSubscription) {
      this.dateSubscription.unsubscribe();
    }
    if (this.refreshSubscription) {
      this.refreshSubscription.unsubscribe();
    }
  }
}
