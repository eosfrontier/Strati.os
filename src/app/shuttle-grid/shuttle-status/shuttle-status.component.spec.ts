import { async, ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { SHUTTLE_POLL_INTERVAL_MS, ShuttleStatusComponent } from './shuttle-status.component';
import { ShuttleService } from '../../shared/services/shuttle.service';
import { MissionService } from '../../shared/services/mission.service';
import { DateService } from '../../shared/services/date.service';
import { Shuttle } from '../../shared/models/shuttle';
import { Mission } from '../../shared/models/mission';
import { environment } from '../../../environments/environment';

function buildShuttle(overrides: Partial<Shuttle>): Shuttle {
  const shuttle = new Shuttle();
  shuttle.id = overrides.id || '1';
  shuttle.name = overrides.name || 'Ambrotos';
  shuttle.serial_number = overrides.serial_number || 'AS-01';
  shuttle.class = overrides.class || 'Ammasarius-class multirole shuttle';
  shuttle.type = overrides.type || 'Personnel Carrier';
  shuttle.capacity = overrides.capacity || '16';
  shuttle.base = overrides.base !== undefined ? overrides.base : 'Bastion';
  shuttle.status_name = overrides.status_name || 'Ready';
  shuttle.status = overrides.status;
  shuttle.state = overrides.state || 'Fully operational';
  shuttle.operable = overrides.operable !== undefined ? overrides.operable : '1';
  shuttle.assigned_to_name = overrides.assigned_to_name;
  return shuttle;
}

describe('ShuttleStatusComponent', () => {
  let component: ShuttleStatusComponent;
  let fixture: ComponentFixture<ShuttleStatusComponent>;
  let shuttleService: ShuttleService;
  let missionService: MissionService;
  let httpMock: HttpTestingController;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, FontAwesomeModule],
      declarations: [ShuttleStatusComponent],
      providers: [DateService, MissionService, ShuttleService]
    }).compileComponents();
  }));

  beforeEach(() => {
    shuttleService = TestBed.inject(ShuttleService);
    missionService = TestBed.inject(MissionService);
    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ShuttleStatusComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    httpMock.match(environment.DATETIME.API_URL);
    httpMock.match(environment.MISSIONS.API_URL);
    httpMock.match(environment.SHUTTLE.API_URL);
  });

  it('should group shuttles by base, status, and condition, excluding deleted shuttles', () => {
    shuttleService.shuttleList.next([
      buildShuttle({ id: '1', name: 'Najat', base: 'FOB Wyvern', status_name: 'On Mission', state: 'Fully operational' }),
      buildShuttle({ id: '2', name: 'Weasel', base: 'Bastion', status_name: 'In-Repair', state: 'Undergoing repairs', operable: '0' }),
      buildShuttle({ id: '3', name: 'Louisa', base: 'Bastion', status_name: 'Ready', state: 'Light Damage (Can still fly)' }),
      buildShuttle({ id: '4', name: 'Ambrotos', base: 'Bastion', status_name: 'Ready', state: 'Fully operational' }),
      buildShuttle({ id: '5', name: 'Zephyr', base: 'Bastion', status_name: 'Prep', state: 'Fully operational' }),
      buildShuttle({ id: '6', name: 'Ghost', base: 'Bastion', status_name: 'Deleted', state: 'Fully operational' }),
      buildShuttle({ id: '7', name: 'Scrap', base: 'Bastion', status: '-999', status_name: 'Ready', state: 'Fully operational' }),
      buildShuttle({ id: '8', name: 'Drifter', base: '', status_name: 'Missing', state: 'Destroyed', operable: '-1' })
    ]);
    fixture.detectChanges();

    expect(component.baseGroups.map(g => g.base)).toEqual(['Bastion', 'FOB Wyvern', 'Unassigned Base']);

    const bastion = component.baseGroups[0];
    expect(bastion.count).toEqual(4);
    expect(bastion.statuses.map(s => s.status)).toEqual(['Ready', 'Prep', 'In-Repair']);
    expect(bastion.statuses[0].conditions.map(c => c.condition)).toEqual([
      'Fully operational',
      'Light Damage (Can still fly)'
    ]);
    expect(bastion.statuses[0].conditions[0].shuttles.map(s => s.name)).toEqual(['Ambrotos']);
    expect(bastion.statuses[0].conditions[1].shuttles.map(s => s.name)).toEqual(['Louisa']);
    expect(bastion.statuses[2].conditions[0].isFlyable).toBeFalsy();

    const baseHeaders: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.base-group__title'));
    expect(baseHeaders.map(h => h.textContent.trim())).toEqual(['Bastion', 'FOB Wyvern', 'Unassigned Base']);
    expect(fixture.nativeElement.textContent).not.toContain('Ghost');
    expect(fixture.nativeElement.textContent).not.toContain('Scrap');

    const entries: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.shuttles__entry'));
    expect(entries.length).toEqual(6);
    expect(entries[0].classList).toContain('green');
    expect(entries[2].classList).toContain('yellow');
    expect(entries[3].classList).toContain('red');
    expect(entries[4].classList).toContain('blue');
    expect(entries[5].classList).toContain('red');
  });

  it('should display empty state when no shuttles are registered and error banner on error', () => {
    shuttleService.shuttleList.next([]);
    shuttleService.shuttleError.next(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.shuttles__null').textContent).toContain('NO SHUTTLES REGISTERED.');

    shuttleService.shuttleError.next('Failed to load shuttles.');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.shuttles__error').textContent).toContain('Failed to load shuttles.');
  });

  it('should display both assigned pilot names for an On Mission shuttle without duplicating Pilot 1', () => {
    const activeMission = new Mission();
    activeMission._id = 'm1';
    activeMission.title = 'Recon';
    activeMission.shuttle = 'Najat, Mouse';
    activeMission.status = 'Departed';
    activeMission.pilot1 = 'Alice Pilot';
    activeMission.pilot2 = 'Bob Implant';
    activeMission.shuttles = [
      { shuttle: 'Najat', pilot1: 'Alice Pilot', pilot2: 'Bob Implant' },
      { shuttle: 'Mouse', pilot1: 'Cara Scout', pilot2: '' }
    ];
    activeMission.icdate = '18.05.240NT';
    activeMission.departureTime = new Date(2026, 10, 22, 10, 0, 0, 0);
    activeMission.priority = 1;

    missionService.missionList.next([activeMission]);
    shuttleService.shuttleList.next([
      buildShuttle({
        id: '1', name: 'Najat', base: 'Bastion', status_name: 'On Mission',
        state: 'Fully operational', assigned_to_id: '42', assigned_to_name: 'Alice Pilot'
      }),
      buildShuttle({
        id: '3', name: 'Mouse', base: 'Bastion', status_name: 'On Mission',
        state: 'Fully operational', assigned_to_id: '77', assigned_to_name: 'Cara Scout'
      }),
      buildShuttle({
        id: '2', name: 'Ambrotos', base: 'Bastion', status_name: 'Ready',
        state: 'Fully operational', assigned_to_name: null
      })
    ]);
    fixture.detectChanges();

    const assignedCells: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.shuttle-assigned'));
    expect(assignedCells.map(c => c.textContent.trim())).toEqual(['-', 'Cara Scout', 'Alice Pilot, Bob Implant']);
  });

  it('should poll ShuttleService every 5 seconds and stop polling on destroy', fakeAsync(() => {
    fixture.destroy();
    const refreshSpy = spyOn(shuttleService, 'refreshShuttles');

    const polledFixture = TestBed.createComponent(ShuttleStatusComponent);
    polledFixture.detectChanges();
    expect(refreshSpy.calls.count()).toEqual(1);

    tick(SHUTTLE_POLL_INTERVAL_MS);
    expect(refreshSpy.calls.count()).toEqual(2);

    tick(SHUTTLE_POLL_INTERVAL_MS);
    expect(refreshSpy.calls.count()).toEqual(3);

    polledFixture.destroy();
    tick(SHUTTLE_POLL_INTERVAL_MS * 2);
    expect(refreshSpy.calls.count()).toEqual(3);
  }));
});
