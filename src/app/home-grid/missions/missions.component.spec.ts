import { async, ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { MissionsComponent } from './missions.component';
import { MissionService } from '../../shared/services/mission.service';
import { DateService } from '../../shared/services/date.service';
import { Mission } from '../../shared/models/mission';
import { IcDate } from '../../shared/models/icdate';
import { environment } from '../../../environments/environment';

function createMission(title: string, icdate: string, hour: number, minute: number, priority: number): Mission {
  const mission = new Mission();
  mission._id = title;
  mission.title = title;
  mission.type = 'Recon';
  mission.xo = 'Lead';
  mission.goal = 'Goal';
  mission.authorised = true;
  mission.authorisedby = 'Cmd';
  mission.shuttle = 'none';
  mission.colorcode = 'green';
  mission.icdate = icdate;
  mission.departureTime = new Date(2026, 10, 22, hour, minute, 0, 0);
  mission.priority = priority;
  mission.delayed = false;
  mission.editcounter = 0;
  mission.creationtimestamp = 0;
  return mission;
}

describe('MissionsComponent', () => {
  let fixture: ComponentFixture<MissionsComponent>;
  let missionService: MissionService;
  let dateService: DateService;
  let httpMock: HttpTestingController;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, FontAwesomeModule],
      declarations: [MissionsComponent],
      providers: [DateService, MissionService]
    }).compileComponents();
  }));

  beforeEach(() => {
    dateService = TestBed.inject(DateService);
    missionService = TestBed.inject(MissionService);
    httpMock = TestBed.inject(HttpTestingController);
    httpMock.match(environment.DATETIME.API_URL);
    httpMock.match(environment.MISSIONS.API_URL);

    fixture = TestBed.createComponent(MissionsComponent);
  });

  it('should display each mission IC date and calculated day of week sorted by date then departure time', () => {
    missionService.missionList.next([
      createMission('Second Day', '19.05.240NT', 8, 0, 0),
      createMission('First Day Late', '18.05.240NT', 16, 30, 1),
      createMission('Previous Day', '17.05.240NT', 20, 0, 2),
      createMission('Legacy Undated', undefined, 7, 0, 0),
      createMission('First Day Early', '18.05.240NT', 9, 0, 9)
    ]);

    // Before the current IC date arrives from the API, show raw IC dates with no stray day label
    fixture.detectChanges();
    let rows: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.missions__entry');
    expect(Array.from(rows).map(r => r.querySelector('.ic-date').textContent.trim())).toEqual([
      '17.05.240NT',
      '18.05.240NT',
      '18.05.240NT',
      '19.05.240NT',
      '-'
    ]);

    // Once the current IC date is set (Friday 18.05.240NT), show calculated IC day of week
    const current = new IcDate();
    current.day = 18;
    current.dayName = 'fri';
    current.month = 5;
    current.monthName = 'May';
    current.year = 240;
    current.yearAfter = 'NT';
    dateService.icDate.next(current);
    fixture.detectChanges();

    rows = fixture.nativeElement.querySelectorAll('.missions__entry');
    expect(rows.length).toEqual(5);

    const titles = Array.from(rows).map(r => r.querySelector('.missions__rows').textContent.trim());
    const dates = Array.from(rows).map(r => r.querySelector('.ic-date').textContent.trim());
    const times = Array.from(rows).map(r => r.querySelector('.departure-time').textContent.trim());

    expect(titles).toEqual([
      'Previous Day',
      'First Day Early',
      'First Day Late',
      'Second Day',
      'Legacy Undated'
    ]);
    expect(dates).toEqual([
      'THU 17.05.240NT',
      'FRI 18.05.240NT',
      'FRI 18.05.240NT',
      'SAT 19.05.240NT',
      '-'
    ]);
    expect(times).toEqual([
      '20:00',
      '09:00',
      '16:30',
      '08:00',
      '07:00'
    ]);
    expect(fixture.nativeElement.querySelector('.missions__header').textContent).toContain('ICC Code');
    expect(fixture.nativeElement.querySelector('.missions__header').textContent).toContain('Travel Method');
    expect(fixture.nativeElement.querySelector('.missions__header').textContent).toContain('Status');
  });

  it('should display mission statuses, ICC mission codes, and status accent classes on the summary screen', () => {
    const boarding = createMission('Boarding', '18.05.240NT', 9, 0, 1);
    boarding.status = 'Ready to Depart - Go to Shuttlebay';
    boarding.iccMissionCode = 'K12';
    const timeChanged = createMission('Rescheduled', '18.05.240NT', 10, 0, 1);
    timeChanged.status = 'Planned (time updated)';
    const legacyApproved = createMission('Legacy', '18.05.240NT', 11, 0, 1);
    legacyApproved.authorised = true;
    legacyApproved.status = '';
    const literalDeparting = createMission('Literal', '18.05.240NT', 12, 0, 1);
    literalDeparting.status = 'Departing Soon';
    const briefing = createMission('Briefing', '18.05.240NT', 13, 0, 1);
    briefing.status = 'Briefing Planned at 12:30 - Report to CIC';

    missionService.missionList.next([boarding, timeChanged, legacyApproved, literalDeparting, briefing]);
    fixture.detectChanges();

    const iccCells: HTMLElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('.missions__entry .icc-code')
    );
    expect(iccCells.map(c => c.textContent.trim())).toEqual(['K12', '-', '-', '-', '-']);

    const entryRows: HTMLElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('.missions__entry')
    );
    expect(entryRows[0].classList).toContain('entry--departing-soon');
    expect(entryRows[1].classList).not.toContain('entry--departing-soon');
    expect(entryRows[2].classList).not.toContain('entry--departing-soon');
    expect(entryRows[3].classList).toContain('entry--departing-soon');
    expect(entryRows[4].classList).not.toContain('entry--departing-soon');

    const statusCells: HTMLElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('.missions__entry .mission-status')
    );
    expect(statusCells.map(c => c.textContent.trim())).toEqual([
      'Ready to Depart - Go to Shuttlebay',
      'Planned (time updated)',
      'Planned',
      'Departing Soon',
      'Briefing Planned at 12:30 - Report to CIC'
    ]);
    expect(statusCells[0].classList).toContain('status--ready');
    expect(statusCells[1].classList).toContain('status--updated');
    expect(statusCells[4].classList).toContain('status--briefing');
  });

  it('should hide missions returned more than 1 hour ago while keeping recently returned missions visible', () => {
    const now = Date.now();
    const recentReturn = createMission('Recent Return', '18.05.240NT', 9, 0, 1);
    recentReturn.status = 'Returned';
    recentReturn.returnedTime = new Date(now - 30 * 60 * 1000);

    const oldReturn = createMission('Old Return', '18.05.240NT', 8, 0, 1);
    oldReturn.status = 'Returned';
    oldReturn.returnedTime = new Date(now - 65 * 60 * 1000);

    const activeMission = createMission('Active', '18.05.240NT', 10, 0, 1);
    activeMission.status = 'Departed';

    const archivedMission = createMission('Archived Op', '18.05.240NT', 11, 0, 1);
    archivedMission.status = 'Archived';

    missionService.missionList.next([oldReturn, recentReturn, activeMission, archivedMission]);
    fixture.detectChanges();

    const titles = Array.from(fixture.nativeElement.querySelectorAll('.missions__entry'))
      .map((r: HTMLElement) => r.querySelector('.missions__rows').textContent.trim());
    expect(titles).toEqual(['Recent Return', 'Active']);
  });
});
