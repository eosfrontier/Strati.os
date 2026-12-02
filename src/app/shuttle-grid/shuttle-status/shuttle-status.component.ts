import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons';
import { Shuttle, SHUTTLE_STATE_OPTIONS, SHUTTLE_STATUS_OPTIONS } from '../../shared/models/shuttle';
import { ShuttleService } from '../../shared/services/shuttle.service';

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
  private errorSubscription: Subscription;

  constructor(private shuttleService: ShuttleService) { }

  ngOnInit(): void {
    this.shuttleSubscription = this.shuttleService.getShuttleList().subscribe(shuttles => {
      this.baseGroups = this.buildGroups(shuttles || []);
    });
    this.errorSubscription = this.shuttleService.getShuttleError().subscribe(err => {
      this.shuttleError = err;
    });
    this.shuttleService.refreshShuttles();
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
    if (this.errorSubscription) {
      this.errorSubscription.unsubscribe();
    }
  }
}
