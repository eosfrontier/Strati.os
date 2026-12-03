import { async, ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { OrderModule } from 'ngx-order-pipe';
import { MissionsEditComponent } from './edit.component';
import { FormErrorFieldComponent } from '../../../shared/components/form-error-field/form-error-field.component';
import { DateService } from '../../../shared/services/date.service';
import { MissionService } from '../../../shared/services/mission.service';
import { ShuttleService } from '../../../shared/services/shuttle.service';
import { IcDate } from '../../../shared/models/icdate';
import { Mission } from '../../../shared/models/mission';
import { environment } from '../../../../environments/environment';

describe('MissionsEditComponent', () => {
  let component: MissionsEditComponent;
  let fixture: ComponentFixture<MissionsEditComponent>;
  let dateService: DateService;
  let missionService: MissionService;
  let httpMock: HttpTestingController;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, ReactiveFormsModule, FontAwesomeModule, OrderModule],
      declarations: [MissionsEditComponent, FormErrorFieldComponent]
    }).compileComponents();
  }));

  beforeEach(() => {
    dateService = TestBed.inject(DateService);
    missionService = TestBed.inject(MissionService);
    TestBed.inject(ShuttleService);
    httpMock = TestBed.inject(HttpTestingController);
    httpMock.match(environment.DATETIME.API_URL);
    httpMock.match(environment.MISSIONS.API_URL);
    httpMock.match(environment.SHUTTLE.API_URL);
  });

  function buildMission(icdate?: string): Mission {
    const mission = new Mission();
    mission._id = 'm1';
    mission.title = 'Recon Alpha';
    mission.priority = 3;
    mission.icdate = icdate;
    mission.departureTime = new Date(2026, 10, 22, 10, 45, 0, 0);
    mission.colorcode = 'blue';
    mission.type = 'Recon';
    mission.goal = 'Check northern sector';
    mission.authorised = true;
    mission.authorisedby = 'Cmdr';
    mission.shuttle = 'none';
    mission.xo = 'Lead';
    mission.delayed = false;
    mission.editcounter = 0;
    return mission;
  }

  it('should preserve existing mission icdate instead of overwriting with current IC date', () => {
    const current = new IcDate();
    current.day = 20;
    current.month = 5;
    current.year = 240;
    current.yearAfter = 'NT';
    dateService.icDate.next(current);

    missionService.selectMission(buildMission('17.05.240NT'));

    fixture = TestBed.createComponent(MissionsEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.icdate.value).toEqual('17.05.240NT');
  });

  it('should default icdate from DateService when editing a legacy mission with no icdate', () => {
    const current = new IcDate();
    current.day = 18;
    current.month = 5;
    current.year = 240;
    current.yearAfter = 'NT';
    dateService.icDate.next(current);

    missionService.selectMission(buildMission(undefined));

    fixture = TestBed.createComponent(MissionsEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.icdate.value).toEqual('18.05.240NT');
  });

  it('should change an approved mission status to Planned (time updated) when departure time changes', () => {
    const existing = buildMission('18.05.240NT');
    existing.authorised = true;
    existing.status = 'Planned';
    existing.iccMissionCode = 'B02';
    missionService.selectMission(existing);

    fixture = TestBed.createComponent(MissionsEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(component.iccMissionCode.value).toEqual('B02');

    component.iccMissionCode.setValue('WXYZ');
    expect(component.iccMissionCode.valid).toBeFalsy();

    spyOn(missionService, 'updateMission');
    component.departureTime.setValue('12:00');
    component.iccMissionCode.setValue('C05');
    component.submitMission();

    expect(missionService.updateMission).toHaveBeenCalled();
    const updated = (missionService.updateMission as jasmine.Spy).calls.mostRecent().args[0];
    expect(updated.status).toEqual('Planned (time updated)');
    expect(updated.iccMissionCode).toEqual('C05');
  });

  it('should display shuttle type and capacity and disable non-flyable conditions in the Travel method dropdown', () => {
    const shuttleService = TestBed.inject(ShuttleService);
    shuttleService.shuttleList.next([
      {
        id: '5', name: 'Ambrotos', serial_number: 'AS-1498', class: 'Ammasarius',
        type: 'Personnel Carrier', capacity: '16', status_name: 'On Mission', state: 'Fully operational'
      },
      {
        id: '8', name: 'Weasel', serial_number: 'WS-1', class: 'Runner',
        type: 'Scout', capacity: '2', status_name: 'In-Repair', state: 'Destroyed'
      },
      {
        id: '9', name: 'Ghost', serial_number: 'GH-1', class: 'Runner',
        type: 'Scout', capacity: '2', status_name: 'Deleted', state: 'Fully operational'
      },
      {
        id: '10', name: 'Scrap', serial_number: 'SC-1', class: 'Runner',
        type: 'Scout', capacity: '2', status: '-999', status_name: 'Ready', state: 'Fully operational'
      }
    ]);
    missionService.selectMission(buildMission('18.05.240NT'));

    fixture = TestBed.createComponent(MissionsEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    const shuttleOpt: HTMLOptionElement = fixture.nativeElement.querySelector('select#shuttle option[value="Ambrotos"]');
    expect(shuttleOpt).toBeTruthy();
    expect(shuttleOpt.textContent.trim()).toEqual('Ambrotos (Personnel Carrier - Capacity 16)');
    expect(shuttleOpt.disabled).toBeFalsy();

    const disabledOpt: HTMLOptionElement = fixture.nativeElement.querySelector('select#shuttle option[value="Weasel"]');
    expect(disabledOpt).toBeTruthy();
    expect(disabledOpt.textContent.trim()).toEqual('Weasel (Scout - Capacity 2) [Destroyed]');
    expect(disabledOpt.disabled).toBeTruthy();

    expect(fixture.nativeElement.querySelector('select#shuttle option[value="Ghost"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('select#shuttle option[value="Scrap"]')).toBeNull();
  });

  it('should populate datalist suggestions for Mission Leader and Authorised by while allowing custom text', () => {
    missionService.selectMission(buildMission('18.05.240NT'));
    fixture = TestBed.createComponent(MissionsEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    const playersReq = httpMock.expectOne(environment.EVENT_PLAYERS.API_URL);
    playersReq.flush([
      { characterID: '10', character_name: 'Lt. Mira Solis', sheet_status: 'active' },
      { characterID: '11', character_name: 'Cmdr. Alex Vance', sheet_status: 'active' }
    ]);
    fixture.detectChanges();

    const xoInput: HTMLInputElement = fixture.nativeElement.querySelector('input#xo');
    const authInput: HTMLInputElement = fixture.nativeElement.querySelector('input#authorisedby');
    expect(xoInput.getAttribute('list')).toEqual('event-player-suggestions');
    expect(authInput.getAttribute('list')).toEqual('event-player-suggestions');

    component.authorised.setValue(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input#authorisedby')).toBeNull();
    expect(fixture.nativeElement.querySelector('.form__item--hidden-placeholder')).toBeTruthy();
    component.authorisedby.setValue('');
    expect(component.authorisedby.valid).toBeTruthy();

    component.authorised.setValue(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.form__item--hidden-placeholder')).toBeNull();
    expect(fixture.nativeElement.querySelector('input#authorisedby')).toBeTruthy();
    expect(component.authorisedby.valid).toBeFalsy();
    component.authorisedby.setValue('Cmdr');
    expect(component.authorisedby.valid).toBeTruthy();

    const datalistOptions: HTMLOptionElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('datalist#event-player-suggestions option')
    );
    expect(datalistOptions.map(o => o.value)).toEqual(['Cmdr. Alex Vance', 'Lt. Mira Solis']);

    component.missionForm.patchValue({
      xo: 'Unlisted Commander',
      authorisedby: 'Visiting Admiral'
    });
    expect(component.xo.value).toEqual('Unlisted Commander');
    expect(component.missionForm.controls.authorisedby.value).toEqual('Visiting Admiral');
  });

  it('should show and populate qualified pilots when editing a shuttle mission and hide on non-shuttle travel', () => {
    const shuttleService = TestBed.inject(ShuttleService);
    shuttleService.shuttleList.next([
      {
        id: '3', name: 'Mouse', serial_number: 'MS-1', class: 'AM-50',
        type: 'Scout', capacity: '2', status_name: 'Ready', state: 'Fully operational',
        required_skill: 'Dynamic Entry', required_skill_id: '31162'
      }
    ]);
    const existing = buildMission('18.05.240NT');
    existing.shuttle = 'Mouse';
    existing.pilot1 = 'Alice Pilot';
    existing.pilot2 = 'Offline Reserve';
    missionService.selectMission(existing);

    fixture = TestBed.createComponent(MissionsEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush([
      { characterID: '1', character_name: 'Alice Pilot', sheet_status: 'active' },
      { characterID: '2', character_name: 'No Skill', sheet_status: 'active' }
    ]);
    httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '1').flush([
      { name: 'tactics', level: 2, specialty: false, sub_skills: [{ name: 'Dynamic Entry', level: 2 }] }
    ]);
    httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '2').flush([]);
    fixture.detectChanges();

    expect(component.pilot1.value).toEqual('Alice Pilot');
    expect(component.pilot2.value).toEqual('Offline Reserve');
    const pilot2Opts: HTMLOptionElement[] = Array.from(fixture.nativeElement.querySelectorAll('select#pilot2 option'));
    expect(pilot2Opts.map(o => o.value)).toEqual(['', 'Offline Reserve', 'Alice Pilot']);

    component.shuttle.setValue('Walking');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('select#pilot1')).toBeNull();
    expect(component.pilot1.value).toEqual('');
    expect(component.pilot2.value).toEqual('');
  });

  it('should populate existing multi-shuttle assignments and support adding/removing extra shuttles on edit', () => {
    const shuttleService = TestBed.inject(ShuttleService);
    shuttleService.shuttleList.next([
      {
        id: '5', name: 'Ambrotos', serial_number: 'AS-1', class: 'Ammasarius',
        type: 'Personnel Carrier', capacity: '16', status_name: 'Ready', state: 'Fully operational',
        required_skill: ''
      },
      {
        id: '3', name: 'Mouse', serial_number: 'MS-1', class: 'AM-50',
        type: 'Scout', capacity: '2', status_name: 'Ready', state: 'Fully operational',
        required_skill: ''
      }
    ]);
    const existing = buildMission('18.05.240NT');
    existing.shuttle = 'Ambrotos, Mouse';
    existing.pilot1 = 'Alice Pilot';
    existing.shuttles = [
      { shuttle: 'Ambrotos', pilot1: 'Alice Pilot', pilot2: '' },
      { shuttle: 'Mouse', pilot1: 'Bob Scout', pilot2: '' }
    ];
    missionService.selectMission(existing);

    fixture = TestBed.createComponent(MissionsEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush([
      { characterID: '1', character_name: 'Alice Pilot', sheet_status: 'active' },
      { characterID: '2', character_name: 'Bob Scout', sheet_status: 'active' }
    ]);
    fixture.detectChanges();

    expect(component.shuttle.value).toEqual('Ambrotos');
    expect(component.pilot1.value).toEqual('Alice Pilot');
    expect(component.extraShuttles.length).toEqual(1);
    expect(component.extraShuttles.at(0).get('shuttle').value).toEqual('Mouse');
    expect(component.extraShuttles.at(0).get('pilot1').value).toEqual('Bob Scout');

    // Add blank 3rd shuttle and remove it via trash button
    component.addExtraShuttle();
    fixture.detectChanges();
    expect(component.extraShuttles.length).toEqual(2);
    component.removeExtraShuttle(1);
    fixture.detectChanges();
    expect(component.extraShuttles.length).toEqual(1);

    spyOn(missionService, 'updateMission');
    component.submitMission();
    const updated = (missionService.updateMission as jasmine.Spy).calls.mostRecent().args[0];
    expect(updated.shuttle).toEqual('Ambrotos, Mouse');
    expect(updated.shuttles).toEqual([
      { shuttle: 'Ambrotos', pilot1: 'Alice Pilot', pilot2: '' },
      { shuttle: 'Mouse', pilot1: 'Bob Scout', pilot2: '' }
    ]);
  });
});
