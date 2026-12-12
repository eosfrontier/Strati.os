import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subscription, interval } from 'rxjs';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { Shuttle, SHUTTLE_STATE_OPTIONS, SHUTTLE_STATUS_OPTIONS } from '../../shared/models/shuttle';
import { Mission } from '../../shared/models/mission';
import { ShuttleService } from '../../shared/services/shuttle.service';
import { MissionService } from '../../shared/services/mission.service';

export const SHUTTLE_POLL_INTERVAL_MS = 5000;

export interface ShuttleConditionGroup {
  condition: string;
  isFlyable: boolean;
  shuttles: Shuttle[];
}

export interface ShuttleStatusGroup {
  status: string;
  accentClass: string;
  count: number;
  conditions: ShuttleConditionGroup[];
}

export interface ShuttleBaseGroup {
  base: string;
  count: number;
  statuses: ShuttleStatusGroup[];
}

@Component({
  selector: 'app-shuttle-status',
  templateUrl: './shuttle-status.component.html',
  styleUrls: ['./shuttle-status.component.scss']
})
export class ShuttleStatusComponent implements OnInit, OnDestroy {

  baseGroups: ShuttleBaseGroup[] = [];
  shuttleError: string = null;
  faChevronDown = faChevronDown;

  private shuttleSubscription: Subscription;
  private missionSubscription: Subscription;
  private errorSubscription: Subscription;
  private pollSubscription: Subscription;
  private missionList: Mission[] = [];

  constructor(
    private shuttleService: ShuttleService,
    private missionService: MissionService
  ) { }

  ngOnInit(): void {
    this.shuttleSubscription = this.shuttleService.getShuttleList().subscribe(shuttles => {
      this.baseGroups = this.buildGroups(shuttles || []);
    });
    this.missionSubscription = this.missionService.getMissionList().subscribe(missions => {
      this.missionList = missions || [];
    });
    this.errorSubscription = this.shuttleService.getShuttleError().subscribe(err => {
      this.shuttleError = err;
    });
    this.shuttleService.refreshShuttles();
    this.pollSubscription = interval(SHUTTLE_POLL_INTERVAL_MS).subscribe(() => {
      this.shuttleService.refreshShuttles();
    });
  }

  getAssignedPilotsDisplay(shuttle: Shuttle): string {
    if (!shuttle) {
      return '-';
    }
    const seen = new Set<string>();
    const names: string[] = [];
    const addName = (raw: string) => {
      const trimmed = (raw || '').trim();
      if (!trimmed) {
        return;
      }
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        names.push(trimmed);
      }
    };

    const status = (shuttle.status_name || '').trim().toLowerCase();
    const shuttleName = (shuttle.name || '').trim().toLowerCase();
    if (status === 'on mission' && shuttleName) {
      for (const mission of this.missionList) {
        if (this.missionService.getDisplayStatus(mission).toLowerCase() !== 'departed') {
          continue;
        }
        const matchedAssignment = this.missionService.getMissionShuttleAssignments(mission).find(
          a => a.shuttle.toLowerCase() === shuttleName
        );
        if (matchedAssignment) {
          addName(matchedAssignment.pilot1);
          addName(matchedAssignment.pilot2);
          break;
        }
      }
    }

    if (shuttle.assigned_to_name) {
      shuttle.assigned_to_name.split(/[,;]+/).forEach(part => addName(part));
    }

    return names.length > 0 ? names.join(', ') : '-';
  }

  getRowAccentClass(shuttle: Shuttle): string {
    if (!shuttle) {
      return '';
    }
    const status = (shuttle.status_name || '').trim().toLowerCase();
    if (shuttle.operable === '0' || shuttle.operable === '-1' || status === 'missing'
      || (shuttle.state && !this.shuttleService.isShuttleFlyable(shuttle))) {
      return 'red';
    }
    return this.getStatusAccentClass(shuttle.status_name);
  }

  getStatusAccentClass(statusName: string): string {
    const status = (statusName || '').trim().toLowerCase();
    if (status === 'ready') {
      return 'green';
    }
    if (status === 'prep') {
      return 'yellow';
    }
    if (status === 'on mission') {
      return 'blue';
    }
    if (status === 'missing' || status === 'deleted') {
      return 'red';
    }
    if (status) {
      return 'orange';
    }
    return '';
  }

  private buildGroups(shuttles: Shuttle[]): ShuttleBaseGroup[] {
    const visible = shuttles.filter(s => s && !this.shuttleService.isShuttleDeleted(s));
    const baseMap = new Map<string, Map<string, Map<string, Shuttle[]>>>();

    visible.forEach(shuttle => {
      const baseKey = (shuttle.base || '').trim() || 'Unassigned Base';
      const statusKey = (shuttle.status_name || '').trim() || 'Unknown';
      const conditionKey = (shuttle.state || '').trim() || 'Unknown';

      if (!baseMap.has(baseKey)) {
        baseMap.set(baseKey, new Map());
      }
      const statusMap = baseMap.get(baseKey);
      if (!statusMap.has(statusKey)) {
        statusMap.set(statusKey, new Map());
      }
      const conditionMap = statusMap.get(statusKey);
      if (!conditionMap.has(conditionKey)) {
        conditionMap.set(conditionKey, []);
      }
      conditionMap.get(conditionKey).push(shuttle);
    });

    const groups: ShuttleBaseGroup[] = [];
    Array.from(baseMap.keys())
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
      .forEach(base => {
        const statusMap = baseMap.get(base);
        const statuses: ShuttleStatusGroup[] = [];
        let baseCount = 0;

        Array.from(statusMap.keys())
          .sort((a, b) => this.compareByOrder(a, b, SHUTTLE_STATUS_OPTIONS))
          .forEach(status => {
            const conditionMap = statusMap.get(status);
            const conditions: ShuttleConditionGroup[] = [];
            let statusCount = 0;

            Array.from(conditionMap.keys())
              .sort((a, b) => this.compareByOrder(a, b, SHUTTLE_STATE_OPTIONS))
              .forEach(condition => {
                const items = [...conditionMap.get(condition)].sort((a, b) =>
                  (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
                );
                statusCount += items.length;
                conditions.push({
                  condition,
                  isFlyable: this.shuttleService.isShuttleFlyable({ state: condition }),
                  shuttles: items
                });
              });

            baseCount += statusCount;
            statuses.push({
              status,
              accentClass: this.getStatusAccentClass(status),
              count: statusCount,
              conditions
            });
          });

        groups.push({
          base,
          count: baseCount,
          statuses
        });
      });

    return groups;
  }

  private compareByOrder(a: string, b: string, preferredOrder: string[]): number {
    const idxA = preferredOrder.findIndex(item => item.toLowerCase() === a.toLowerCase());
    const idxB = preferredOrder.findIndex(item => item.toLowerCase() === b.toLowerCase());
    if (idxA !== -1 && idxB !== -1) {
      return idxA - idxB;
    }
    if (idxA !== -1) {
      return -1;
    }
    if (idxB !== -1) {
      return 1;
    }
    return a.localeCompare(b, undefined, { sensitivity: 'base' });
  }

  ngOnDestroy(): void {
    if (this.shuttleSubscription) {
      this.shuttleSubscription.unsubscribe();
    }
    if (this.missionSubscription) {
      this.missionSubscription.unsubscribe();
    }
    if (this.errorSubscription) {
      this.errorSubscription.unsubscribe();
    }
    if (this.pollSubscription) {
      this.pollSubscription.unsubscribe();
    }
  }
}
