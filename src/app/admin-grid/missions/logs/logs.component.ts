import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { faTimes } from '@fortawesome/free-solid-svg-icons';
import { Mission } from '../../../shared/models/mission';
import { IcDate } from '../../../shared/models/icdate';
import { MissionService } from '../../../shared/services/mission.service';
import { DateService } from '../../../shared/services/date.service';

export type MissionLogSortField =
  'archivedTime' | 'icdate' | 'title' | 'iccMissionCode' | 'type' | 'xo' | 'travelMethod';

export interface MissionLogShuttleEntry {
  shuttle: string;
  pilots: string;
}

@Component({
  selector: 'app-mission-logs',
  templateUrl: './logs.component.html',
  styleUrls: ['./logs.component.scss']
})
export class MissionLogsComponent implements OnInit, OnDestroy {

  allLogs: Mission[] = [];
  filteredLogs: Mission[] = [];
  pagedLogs: Mission[] = [];
  selectedLog: Mission = null;
  currentIcDate: IcDate = null;

  searchTerm = '';
  selectedType = '';
  selectedTravelMethod = '';
  onlyWithAar = false;

  availableTypes: string[] = [];
  availableTravelMethods: string[] = [];

  sortField: MissionLogSortField = 'archivedTime';
  sortDirection: 'asc' | 'desc' = 'desc';

  readonly pageSizeOptions: number[] = [10, 25, 50];
  pageSize = 10;
  currentPage = 1;
  totalPages = 1;

  faTimes = faTimes;

  private archivedSubscription: Subscription;
  private dateSubscription: Subscription;

  constructor(
    private missionService: MissionService,
    private dateService: DateService
  ) { }

  ngOnInit(): void {
    this.archivedSubscription = this.missionService.getArchivedMissionList().subscribe(missions => {
      this.allLogs = Array.isArray(missions)
        ? missions.filter(m => this.missionService.isArchived(m))
        : [];
      this.refreshFilterOptions();
      this.applyFiltersAndSort(false);
    });
    this.dateSubscription = this.dateService.getIcDate().subscribe(icDate => {
      this.currentIcDate = icDate;
    });
    this.missionService.refreshArchivedMissions();
  }

  get hasActiveFilters(): boolean {
    return Boolean(
      (this.searchTerm && this.searchTerm.trim())
      || this.selectedType
      || this.selectedTravelMethod
      || this.onlyWithAar
    );
  }

  get pageStartIndex(): number {
    if (this.filteredLogs.length === 0) {
      return 0;
    }
    return (this.currentPage - 1) * this.pageSize + 1;
  }

  get pageEndIndex(): number {
    return Math.min(this.currentPage * this.pageSize, this.filteredLogs.length);
  }

  onFilterChange(): void {
    this.applyFiltersAndSort(true);
  }

  clearFilters(): void {
    this.searchTerm = '';
    this.selectedType = '';
    this.selectedTravelMethod = '';
    this.onlyWithAar = false;
    this.applyFiltersAndSort(true);
  }

  onSortFieldChange(): void {
    this.applyFiltersAndSort(true);
  }

  toggleSortDirection(): void {
    this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    this.applyFiltersAndSort(true);
  }

  sortByColumn(field: MissionLogSortField): void {
    if (this.sortField === field) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortField = field;
      this.sortDirection = (field === 'archivedTime' || field === 'icdate') ? 'desc' : 'asc';
    }
    this.applyFiltersAndSort(true);
  }

  getSortIndicator(field: MissionLogSortField): string {
    if (this.sortField !== field) {
      return '';
    }
    return this.sortDirection === 'asc' ? ' ▲' : ' ▼';
  }

  onPageSizeChange(): void {
    this.pageSize = Number(this.pageSize) || 10;
    this.currentPage = 1;
    this.updatePagination();
  }

  goToPage(page: number): void {
    if (page < 1) {
      this.currentPage = 1;
    } else if (page > this.totalPages) {
      this.currentPage = this.totalPages;
    } else {
      this.currentPage = page;
    }
    this.updatePagination();
  }

  openLog(mission: Mission): void {
    this.selectedLog = mission;
  }

  closeLog(): void {
    this.selectedLog = null;
  }

  hasAar(mission: Mission): boolean {
    return Boolean(mission && typeof mission.aar === 'string' && mission.aar.trim().length > 0);
  }

  getDayOfWeek(icdate: string): string {
    return this.dateService.getIcDayOfWeek(icdate, this.currentIcDate);
  }

  getTravelMethodDisplay(mission: Mission): string {
    return this.missionService.getTravelMethodDisplay(mission);
  }

  getShuttleEntries(mission: Mission): MissionLogShuttleEntry[] {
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

  private refreshFilterOptions(): void {
    const types = new Set<string>();
    const travelMethods = new Set<string>();
    this.allLogs.forEach(mission => {
      if (mission.type && mission.type.trim()) {
        types.add(mission.type.trim());
      }
      const assignments = this.missionService.getMissionShuttleAssignments(mission);
      if (assignments.length > 0) {
        assignments.forEach(a => travelMethods.add(a.shuttle));
      } else {
        const display = this.getTravelMethodDisplay(mission);
        if (display && display !== 'none') {
          travelMethods.add(display);
        }
      }
    });
    this.availableTypes = Array.from(types).sort((a, b) => a.localeCompare(b));
    this.availableTravelMethods = Array.from(travelMethods).sort((a, b) => a.localeCompare(b));
  }

  private applyFiltersAndSort(resetPage: boolean): void {
    const query = (this.searchTerm || '').trim().toLowerCase();
    const typeFilter = (this.selectedType || '').trim().toLowerCase();
    const travelFilter = (this.selectedTravelMethod || '').trim().toLowerCase();

    const filtered = this.allLogs.filter(mission => {
      if (typeFilter && (mission.type || '').trim().toLowerCase() !== typeFilter) {
        return false;
      }
      if (travelFilter && !this.matchesTravelMethod(mission, travelFilter)) {
        return false;
      }
      if (this.onlyWithAar && !this.hasAar(mission)) {
        return false;
      }
      if (query && !this.matchesSearchQuery(mission, query)) {
        return false;
      }
      return true;
    });

    const dir = this.sortDirection === 'asc' ? 1 : -1;
    filtered.sort((a, b) => this.compareLogs(a, b) * dir);

    this.filteredLogs = filtered;
    if (resetPage) {
      this.currentPage = 1;
    }
    this.updatePagination();
  }

  private matchesTravelMethod(mission: Mission, filterLower: string): boolean {
    const assignments = this.missionService.getMissionShuttleAssignments(mission);
    if (assignments.length > 0) {
      return assignments.some(a => a.shuttle.toLowerCase() === filterLower);
    }
    return this.getTravelMethodDisplay(mission).trim().toLowerCase() === filterLower;
  }

  private matchesSearchQuery(mission: Mission, query: string): boolean {
    const shuttleText = this.missionService.getMissionShuttleAssignments(mission)
      .map(a => [a.shuttle, a.pilot1, a.pilot2].filter(Boolean).join(' '))
      .join(' ');
    const haystack = [
      mission.missionLogId,
      mission._id,
      mission.title,
      mission.iccMissionCode,
      mission.type,
      mission.goal,
      mission.xo,
      mission.authorisedby,
      mission.icdate,
      mission.shuttle,
      mission.pilot1,
      mission.pilot2,
      shuttleText,
      mission.aar
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.indexOf(query) !== -1;
  }

  private compareLogs(a: Mission, b: Mission): number {
    switch (this.sortField) {
      case 'archivedTime': {
        const diff = this.compareNumbers(this.getArchivedTimestamp(a), this.getArchivedTimestamp(b));
        return diff !== 0 ? diff : this.compareIcDateTime(a, b);
      }
      case 'icdate':
        return this.compareIcDateTime(a, b);
      case 'title':
        return this.compareStrings(a.title, b.title);
      case 'iccMissionCode':
        return this.compareStrings(a.iccMissionCode, b.iccMissionCode);
      case 'type':
        return this.compareStrings(a.type, b.type);
      case 'xo':
        return this.compareStrings(a.xo, b.xo);
      case 'travelMethod':
        return this.compareStrings(this.getTravelMethodDisplay(a), this.getTravelMethodDisplay(b));
      default:
        return 0;
    }
  }

  private getArchivedTimestamp(mission: Mission): number {
    if (mission && mission.archivedTime) {
      const ms = new Date(mission.archivedTime).getTime();
      if (!isNaN(ms)) {
        return ms;
      }
    }
    if (mission && mission.returnedTime) {
      const ms = new Date(mission.returnedTime).getTime();
      if (!isNaN(ms)) {
        return ms;
      }
    }
    if (mission && mission.creationtimestamp) {
      return Number(mission.creationtimestamp) || 0;
    }
    return 0;
  }

  private compareIcDateTime(a: Mission, b: Mission): number {
    const keyA = this.dateService.getIcDateSortKey(a && a.icdate);
    const keyB = this.dateService.getIcDateSortKey(b && b.icdate);
    const dateDiff = this.compareNumbers(isFinite(keyA) ? keyA : 0, isFinite(keyB) ? keyB : 0);
    if (dateDiff !== 0) {
      return dateDiff;
    }
    const timeA = this.getDepartureMinutes(a && a.departureTime);
    const timeB = this.getDepartureMinutes(b && b.departureTime);
    return this.compareNumbers(timeA, timeB);
  }

  private getDepartureMinutes(value: Date | string): number {
    if (!value) {
      return 0;
    }
    const d = new Date(value);
    if (isNaN(d.getTime())) {
      return 0;
    }
    return d.getHours() * 60 + d.getMinutes();
  }

  private compareNumbers(a: number, b: number): number {
    if (a === b) {
      return 0;
    }
    return a < b ? -1 : 1;
  }

  private compareStrings(a: string, b: string): number {
    return (a || '').trim().toLowerCase().localeCompare((b || '').trim().toLowerCase());
  }

  private updatePagination(): void {
    this.totalPages = Math.max(1, Math.ceil(this.filteredLogs.length / this.pageSize));
    if (this.currentPage > this.totalPages) {
      this.currentPage = this.totalPages;
    }
    const start = (this.currentPage - 1) * this.pageSize;
    this.pagedLogs = this.filteredLogs.slice(start, start + this.pageSize);
  }

  ngOnDestroy(): void {
    if (this.archivedSubscription) {
      this.archivedSubscription.unsubscribe();
    }
    if (this.dateSubscription) {
      this.dateSubscription.unsubscribe();
    }
  }
}
