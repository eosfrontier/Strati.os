import { async, ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { MissionLogsComponent } from './logs.component';
import { MissionService } from '../../../shared/services/mission.service';
import { DateService } from '../../../shared/services/date.service';
import { Mission } from '../../../shared/models/mission';
import { environment } from '../../../../environments/environment';

function createArchivedMission(overrides: Partial<Mission>): Mission {
  const m = new Mission();
  m._id = overrides._id || 'id';
  m.title = overrides.title || 'Mission';
  m.iccMissionCode = overrides.iccMissionCode || '';
  m.type = overrides.type || 'Recon';
  m.goal = overrides.goal || 'Scout area';
  m.colorcode = overrides.colorcode || 'blue';
  m.xo = overrides.xo || 'Commander';
  m.authorised = overrides.authorised !== undefined ? overrides.authorised : true;
  m.authorisedby = overrides.authorisedby || 'Command';
  m.icdate = overrides.icdate || '18.05.240NT';
  m.departureTime = overrides.departureTime || new Date(2026, 11, 12, 10, 0, 0, 0);
  m.shuttle = overrides.shuttle || 'Walking';
  m.shuttles = overrides.shuttles;
  m.pilot1 = overrides.pilot1;
  m.pilot2 = overrides.pilot2;
  m.status = overrides.status || 'Archived';
  m.missionLogId = overrides.missionLogId;
  m.aar = overrides.aar;
  m.archivedTime = overrides.archivedTime;
  m.priority = overrides.priority !== undefined ? overrides.priority : 5;
  m.delayed = false;
  m.editcounter = 0;
  m.creationtimestamp = overrides.creationtimestamp || 1000;
  return m;
}

describe('MissionLogsComponent', () => {
  let component: MissionLogsComponent;
  let fixture: ComponentFixture<MissionLogsComponent>;
  let missionService: MissionService;
  let httpMock: HttpTestingController;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, FormsModule, FontAwesomeModule],
      declarations: [MissionLogsComponent],
      providers: [DateService, MissionService]
    }).compileComponents();
  }));

  beforeEach(() => {
    missionService = TestBed.inject(MissionService);
    httpMock = TestBed.inject(HttpTestingController);
    httpMock.match(environment.DATETIME.API_URL);
    httpMock.match(environment.MISSIONS.API_URL);

    fixture = TestBed.createComponent(MissionLogsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    httpMock.expectOne(environment.MISSIONS.API_URL + 'archived').flush([]);
  });

  it('should display archived mission rows and open full details including AAR on click', () => {
    const withAar = createArchivedMission({
      _id: 'log1',
      missionLogId: '11111111-2222-4333-8444-555555555555',
      title: 'Operation Aurora',
      iccMissionCode: 'A12',
      type: 'Recon',
      xo: 'Cmdr Vega',
      authorisedby: 'Admiral Chen',
      goal: 'Survey northern crater.',
      shuttle: 'Ambrotos, Mouse',
      shuttles: [
        { shuttle: 'Ambrotos', pilot1: 'Alice Pilot', pilot2: 'Bob Co' },
        { shuttle: 'Mouse', pilot1: 'Cara Scout', pilot2: '' }
      ],
      aar: 'Site secured.\nRecovered data core.',
      archivedTime: new Date(2026, 11, 12, 14, 30, 0, 0)
    });
    const withoutAar = createArchivedMission({
      _id: 'log2',
      title: 'Supply Drop',
      iccMissionCode: 'B04',
      type: 'Logistics',
      xo: 'Lt Pike',
      shuttle: 'DSV Madayag',
      aar: '',
      archivedTime: new Date(2026, 11, 12, 12, 0, 0, 0)
    });

    missionService.archivedMissionList.next([withoutAar, withAar]);
    fixture.detectChanges();

    const rows: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.mission-logs__entry');
    expect(rows.length).toEqual(2);
    // Default sort is archivedTime descending (newest first)
    expect(rows[0].textContent).toContain('Operation Aurora');
    expect(rows[0].textContent).toContain('A12');
    expect(rows[0].querySelector('.aar-badge')).toBeTruthy();
    expect(rows[1].textContent).toContain('Supply Drop');
    expect(rows[1].querySelector('.aar-badge')).toBeNull();

    // Clicking first row opens the detail modal with full details, shuttles/pilots, and AAR
    rows[0].click();
    fixture.detectChanges();
    const modal: HTMLElement = fixture.nativeElement.querySelector('.log-detail-dialog');
    expect(modal).toBeTruthy();
    expect(modal.textContent).toContain('Operation Aurora');
    expect(modal.querySelector('.log-detail-dialog__log-id').textContent.trim())
      .toEqual('11111111-2222-4333-8444-555555555555');
    expect(modal.textContent).toContain('Admiral Chen');
    expect(modal.textContent).toContain('Survey northern crater.');
    expect(modal.textContent).toContain('Ambrotos: Alice Pilot, Bob Co');
    expect(modal.textContent).toContain('Mouse: Cara Scout');
    expect(modal.querySelector('.log-detail-dialog__aar-body').textContent).toContain('Recovered data core.');

    component.closeLog();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.log-detail-dialog')).toBeNull();
  });

  it('should filter by search text (including AAR), type, travel method, and Has AAR, and sort by columns', () => {
    const m1 = createArchivedMission({
      _id: 'f1',
      title: 'Alpha Sweep',
      type: 'Combat',
      xo: 'Zara',
      shuttle: 'Walking',
      icdate: '19.05.240NT',
      aar: 'Hostiles repelled near ridge.',
      archivedTime: new Date(2026, 11, 12, 10, 0, 0, 0)
    });
    const m2 = createArchivedMission({
      _id: 'f2',
      title: 'Beta Survey',
      type: 'Recon',
      xo: 'Aaron',
      shuttle: 'Ambrotos',
      icdate: '18.05.240NT',
      aar: '',
      archivedTime: new Date(2026, 11, 12, 11, 0, 0, 0)
    });
    const m3 = createArchivedMission({
      _id: 'f3',
      title: 'Gamma Escort',
      type: 'Combat',
      xo: 'Mira',
      shuttle: 'Ambrotos',
      icdate: '20.05.240NT',
      aar: 'Convoy arrived intact.',
      archivedTime: new Date(2026, 11, 12, 12, 0, 0, 0)
    });

    missionService.archivedMissionList.next([m1, m2, m3]);
    fixture.detectChanges();

    expect(component.availableTypes).toEqual(['Combat', 'Recon']);
    expect(component.availableTravelMethods).toEqual(['Ambrotos', 'Walking']);

    // Filter by missionLogId
    m1.missionLogId = 'aaaa1111-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    component.searchTerm = 'aaaa1111-bbbb';
    component.onFilterChange();
    expect(component.filteredLogs.map(m => m._id)).toEqual(['f1']);

    // Filter by AAR text
    component.searchTerm = 'hostiles';
    component.onFilterChange();
    expect(component.filteredLogs.map(m => m._id)).toEqual(['f1']);

    // Clear filters
    component.clearFilters();
    expect(component.filteredLogs.length).toEqual(3);

    // Filter by type + travel method + Has AAR
    component.selectedType = 'Combat';
    component.selectedTravelMethod = 'Ambrotos';
    component.onlyWithAar = true;
    component.onFilterChange();
    expect(component.filteredLogs.map(m => m._id)).toEqual(['f3']);

    // Clear and test column sorting
    component.clearFilters();
    component.sortByColumn('xo');
    expect(component.sortDirection).toEqual('asc');
    expect(component.filteredLogs.map(m => m.xo)).toEqual(['Aaron', 'Mira', 'Zara']);

    component.sortByColumn('xo');
    expect(component.sortDirection).toEqual('desc');
    expect(component.filteredLogs.map(m => m.xo)).toEqual(['Zara', 'Mira', 'Aaron']);

    component.sortByColumn('icdate');
    expect(component.sortDirection).toEqual('desc');
    expect(component.filteredLogs.map(m => m._id)).toEqual(['f3', 'f1', 'f2']);
  });

  it('should paginate archived mission logs across multiple pages and support changing page size', () => {
    const logs: Mission[] = [];
    for (let i = 1; i <= 15; i++) {
      logs.push(createArchivedMission({
        _id: `p${i}`,
        title: `Mission ${i < 10 ? '0' + i : i}`,
        archivedTime: new Date(2026, 11, 12, 0, i, 0, 0)
      }));
    }

    missionService.archivedMissionList.next(logs);
    fixture.detectChanges();

    expect(component.totalPages).toEqual(2);
    expect(component.currentPage).toEqual(1);
    expect(component.pagedLogs.length).toEqual(10);
    expect(component.pageStartIndex).toEqual(1);
    expect(component.pageEndIndex).toEqual(10);

    component.goToPage(2);
    expect(component.currentPage).toEqual(2);
    expect(component.pagedLogs.length).toEqual(5);
    expect(component.pageStartIndex).toEqual(11);
    expect(component.pageEndIndex).toEqual(15);

    component.pageSize = 25;
    component.onPageSizeChange();
    expect(component.currentPage).toEqual(1);
    expect(component.totalPages).toEqual(1);
    expect(component.pagedLogs.length).toEqual(15);
  });
});
