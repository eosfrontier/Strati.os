import { async, ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { OrderModule } from 'ngx-order-pipe';
import { MissionsAddComponent } from './add.component';
import { FormErrorFieldComponent } from '../../../shared/components/form-error-field/form-error-field.component';
import { DateService } from '../../../shared/services/date.service';
import { MissionService } from '../../../shared/services/mission.service';
import { ShuttleService } from '../../../shared/services/shuttle.service';
import { IcDate } from '../../../shared/models/icdate';
import { environment } from '../../../../environments/environment';

describe('MissionsAddComponent', () => {
  let component: MissionsAddComponent;
  let fixture: ComponentFixture<MissionsAddComponent>;
  let dateService: DateService;
  let missionService: MissionService;
  let httpMock: HttpTestingController;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, ReactiveFormsModule, FontAwesomeModule, OrderModule],
      declarations: [MissionsAddComponent, FormErrorFieldComponent]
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

    fixture = TestBed.createComponent(MissionsAddComponent);
    component = fixture.componentInstance;
  });

  it('should pre-fill icdate from DateService without overwriting manual edits', () => {
    fixture.detectChanges();
    expect(component.icdate.value).toEqual('');

    const apiDate = new IcDate();
    apiDate.day = 18;
    apiDate.month = 5;
    apiDate.year = 240;
    apiDate.yearAfter = 'NT';
    dateService.icDate.next(apiDate);

    expect(component.icdate.value).toEqual('18.05.240NT');
    expect(component.icdate.valid).toBeTruthy();

    component.icdate.setValue('19.05.240NT');
    component.icdate.markAsDirty();

    const laterDate = new IcDate();
    laterDate.day = 20;
    laterDate.month = 5;
    laterDate.year = 240;
    laterDate.yearAfter = 'NT';
    dateService.icDate.next(laterDate);

    expect(component.icdate.value).toEqual('19.05.240NT');
  });

  it('should reject invalid icdate format and submit normalized icdate when valid', () => {
    fixture.detectChanges();
    spyOn(missionService, 'createNewMission');

    component.missionForm.patchValue({
      title: 'Operation Skyjack',
      icdate: 'not-a-date',
      departureTime: '14:30',
      priority: 2,
      type: 'Combat',
      goal: 'Secure ridge',
      xo: 'Lead'
    });
    expect(component.missionForm.valid).toBeFalsy();

    component.icdate.setValue('5.5.240nt');
    expect(component.missionForm.valid).toBeTruthy();

    component.iccMissionCode.setValue('ABCD');
    expect(component.iccMissionCode.valid).toBeFalsy();
    component.iccMissionCode.setValue('A01');
    expect(component.missionForm.valid).toBeTruthy();

    component.submitMission();
    expect(missionService.createNewMission).toHaveBeenCalled();
    const submitted = (missionService.createNewMission as jasmine.Spy).calls.mostRecent().args[0];
    expect(submitted.icdate).toEqual('05.05.240NT');
    expect(submitted.iccMissionCode).toEqual('A01');
  });

  it('should label the field Travel method, format shuttles, and disable only non-flyable conditions', () => {
    const shuttleService = TestBed.inject(ShuttleService);
    shuttleService.shuttleList.next([
      {
        id: '5', name: 'Ambrotos', serial_number: 'AS-1498', class: 'Ammasarius',
        type: 'Personnel Carrier', capacity: '16', status_name: 'Ready', state: 'Fully operational'
      },
      {
        id: '6', name: 'Louisa', serial_number: 'LS-1', class: 'Vespa',
        type: 'Scout', capacity: '4', status_name: 'Prep', state: 'Light Damage (Can still fly)'
      },
      {
        id: '7', name: 'Najat', serial_number: 'NJ-1', class: 'Runner',
        type: 'Cargo', capacity: '8', status_name: 'On Mission', state: 'Fully operational'
      },
      {
        id: '9', name: 'Pod', serial_number: 'PD-1', class: 'Pod',
        type: '', capacity: '4', status_name: 'Ready', state: 'Fully operational'
      },
      {
        id: '10', name: 'Weasel', serial_number: 'WS-1', class: 'Runner',
        type: 'Scout', capacity: '2', status_name: 'In-Repair', state: 'Undergoing repairs'
      },
      {
        id: '11', name: 'Ghost', serial_number: 'GH-1', class: 'Runner',
        type: 'Scout', capacity: '2', status_name: 'Deleted', state: 'Fully operational'
      },
      {
        id: '12', name: 'Scrap', serial_number: 'SC-1', class: 'Runner',
        type: 'Scout', capacity: '2', status: '-999', status_name: 'Ready', state: 'Fully operational'
      }
    ]);
    fixture.detectChanges();
    const label = fixture.nativeElement.querySelector('label[for="shuttle"]');
    expect(label.textContent.trim()).toEqual('Travel method');
    const options: HTMLOptionElement[] = Array.from(fixture.nativeElement.querySelectorAll('select#shuttle option'));
    expect(options.map(opt => opt.value)).toEqual([
      'none', 'Walking', 'Portal', 'DSV Madayag', 'Ambrotos', 'Louisa', 'Najat', 'Pod', 'Weasel'
    ]);
    expect(options.map(opt => opt.value)).not.toContain('Ghost');
    expect(options.map(opt => opt.value)).not.toContain('Scrap');
    expect(options[3].textContent.trim()).toEqual('DSV Madayag');
    expect(options[3].disabled).toBeFalsy();
    expect(options[4].textContent.trim()).toEqual('Ambrotos (Personnel Carrier - Capacity 16)');
    expect(options[4].disabled).toBeFalsy();
    expect(options[5].disabled).toBeFalsy();
    expect(options[6].disabled).toBeFalsy();
    expect(options[7].textContent.trim()).toEqual('Pod (Capacity 4)');
    expect(options[7].disabled).toBeFalsy();
    expect(options[8].textContent.trim()).toEqual('Weasel (Scout - Capacity 2) [Undergoing repairs]');
    expect(options[8].disabled).toBeTruthy();
  });

  it('should populate datalist suggestions for Mission Leader and Authorised by while keeping free-text entry', () => {
    fixture.detectChanges();
    const playersReq = httpMock.expectOne(environment.EVENT_PLAYERS.API_URL);
    playersReq.flush([
      { characterID: '2', character_name: 'Sergei Konstantinova', sheet_status: 'active' },
      { characterID: '1', character_name: 'Cmdr. Alex Vance', sheet_status: 'active' }
    ]);
    fixture.detectChanges();

    const xoInput: HTMLInputElement = fixture.nativeElement.querySelector('input#xo');
    expect(xoInput.getAttribute('list')).toEqual('event-player-suggestions');
    // Authorised by stays hidden inside an invisible placeholder slot until Authorised? is checked
    expect(fixture.nativeElement.querySelector('input#authorisedby')).toBeNull();
    expect(fixture.nativeElement.querySelector('.form__item--hidden-placeholder')).toBeTruthy();
    expect(component.authorisedby.valid).toBeTruthy();

    component.authorised.setValue(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.form__item--hidden-placeholder')).toBeNull();
    expect(component.authorisedby.valid).toBeFalsy();
    component.authorisedby.setValue('   ');
    expect(component.authorisedby.valid).toBeFalsy();
    component.authorisedby.setValue('Cmdr. Alex Vance');
    expect(component.authorisedby.valid).toBeTruthy();

    const authInput: HTMLInputElement = fixture.nativeElement.querySelector('input#authorisedby');
    expect(authInput).toBeTruthy();
    expect(authInput.getAttribute('list')).toEqual('event-player-suggestions');

    const datalistOptions: HTMLOptionElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('datalist#event-player-suggestions option')
    );
    expect(datalistOptions.map(o => o.value)).toEqual(['Cmdr. Alex Vance', 'Sergei Konstantinova']);

    // Free-text values not in the suggestion list remain valid
    component.missionForm.patchValue({
      xo: 'Custom External Leader',
      authorisedby: 'Ad-hoc Officer'
    });
    expect(component.xo.value).toEqual('Custom External Leader');
    expect(component.missionForm.controls.authorisedby.value).toEqual('Ad-hoc Officer');
  });

  it('should hide pilot fields until a shuttle is selected and list only qualified pilots (skills or implants)', () => {
    const shuttleService = TestBed.inject(ShuttleService);
    shuttleService.shuttleList.next([
      {
        id: '5', name: 'Ambrotos', serial_number: 'AS-1498', class: 'Ammasarius',
        type: 'Personnel Carrier', capacity: '16', status_name: 'Ready', state: 'Fully operational',
        required_skill: 'Balance / Vliegbrevet', required_skill_id: '31152'
      }
    ]);
    fixture.detectChanges();

    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush([
      { characterID: '1', character_name: 'Alice Pilot', sheet_status: 'active' },
      { characterID: '2', character_name: 'Bob Implant', sheet_status: 'active' },
      { characterID: '3', character_name: 'Cara Grunt', sheet_status: 'active' }
    ]);

    // Hidden for none / Walking / Portal
    expect(fixture.nativeElement.querySelector('select#pilot1')).toBeNull();
    expect(fixture.nativeElement.querySelector('select#pilot2')).toBeNull();
    component.shuttle.setValue('Walking');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('select#pilot1')).toBeNull();

    // Selecting a shuttle reveals Pilot 1 & Pilot 2 and checks character skills/implants
    component.shuttle.setValue('Ambrotos');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('select#pilot1')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('select#pilot2')).toBeTruthy();

    httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '1').flush([
      { name: 'piloting', level: 2, specialty: false, sub_skills: [{ name: 'Balance / Vliegbrevet', level: 1 }] }
    ]);
    httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '2').flush([
      {
        name: 'piloting', level: 0, specialty: false,
        sub_skills: [{ name: 'Balance / Vliegbrevet', level: 1, source: 'cybernetic' }]
      }
    ]);
    httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '3').flush([]);
    fixture.detectChanges();

    const pilot1Opts: HTMLOptionElement[] = Array.from(fixture.nativeElement.querySelectorAll('select#pilot1 option'));
    expect(pilot1Opts.map(o => o.value)).toEqual(['', 'Alice Pilot', 'Bob Implant']);
    expect(pilot1Opts[2].textContent.trim()).toEqual('Bob Implant (implant)');

    component.pilot1.setValue('Alice Pilot');
    fixture.detectChanges();
    const pilot2Alice: HTMLOptionElement = fixture.nativeElement.querySelector('select#pilot2 option[value="Alice Pilot"]');
    expect(pilot2Alice.disabled).toBeTruthy();

    // Switching back to Portal hides and clears pilots
    component.shuttle.setValue('Portal');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('select#pilot1')).toBeNull();
    expect(component.pilot1.value).toEqual('');
    expect(component.pilot2.value).toEqual('');
  });

  it('should allow dynamically adding and removing extra shuttles with their own qualified pilot dropdowns', () => {
    const shuttleService = TestBed.inject(ShuttleService);
    shuttleService.shuttleList.next([
      {
        id: '5', name: 'Ambrotos', serial_number: 'AS-1498', class: 'Ammasarius',
        type: 'Personnel Carrier', capacity: '16', status_name: 'Ready', state: 'Fully operational',
        required_skill: 'Balance / Vliegbrevet', required_skill_id: '31152'
      },
      {
        id: '3', name: 'Mouse', serial_number: 'MS-1', class: 'AM-50',
        type: 'Scout', capacity: '2', status_name: 'Ready', state: 'Fully operational',
        required_skill: 'Dynamic Entry', required_skill_id: '31162'
      }
    ]);
    fixture.detectChanges();

    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush([
      { characterID: '1', character_name: 'Alice Pilot', sheet_status: 'active' },
      { characterID: '2', character_name: 'Bob Scout', sheet_status: 'active' }
    ]);

    // + Add Shuttle button hidden before selecting a shuttle
    expect(fixture.nativeElement.querySelector('.btn--add-shuttle')).toBeNull();

    component.shuttle.setValue('Ambrotos');
    fixture.detectChanges();
    httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '1').flush([
      {
        name: 'piloting', level: 2, specialty: false,
        sub_skills: [
          { name: 'Balance / Vliegbrevet', level: 1 },
          { name: 'Dynamic Entry', level: 2 }
        ]
      }
    ]);
    httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '2').flush([
      { name: 'tactics', level: 2, specialty: false, sub_skills: [{ name: 'Dynamic Entry', level: 2 }] }
    ]);
    fixture.detectChanges();
    component.pilot1.setValue('Alice Pilot');

    // Click + button to add blank Shuttle 2 row with trash button
    const addBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.btn--add-shuttle');
    expect(addBtn).toBeTruthy();
    addBtn.click();
    fixture.detectChanges();

    expect(component.extraShuttles.length).toEqual(1);
    expect(fixture.nativeElement.querySelector('select#extra-shuttle-0')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('select#extra-pilot1-0')).toBeNull();
    const ambrotosOptInExtra: HTMLOptionElement = fixture.nativeElement.querySelector(
      'select#extra-shuttle-0 option[value="Ambrotos"]'
    );
    expect(ambrotosOptInExtra.disabled).toBeTruthy();

    // Trash button removes blank row cleanly
    const removeBtn: HTMLButtonElement = fixture.nativeElement.querySelector('.btn--remove-shuttle');
    expect(removeBtn).toBeTruthy();
    removeBtn.click();
    fixture.detectChanges();
    expect(component.extraShuttles.length).toEqual(0);

    // Add again and select Mouse -> loads its own pilot dropdowns with Alice disabled (already on Ambrotos)
    addBtn.click();
    fixture.detectChanges();
    component.extraShuttles.at(0).get('shuttle').setValue('Mouse');
    fixture.detectChanges();

    const extraPilot1Opts: HTMLOptionElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('select#extra-pilot1-0 option')
    );
    expect(extraPilot1Opts.map(o => o.value)).toEqual(['', 'Alice Pilot', 'Bob Scout']);
    expect(extraPilot1Opts[1].disabled).toBeTruthy();
    expect(extraPilot1Opts[2].disabled).toBeFalsy();

    component.extraShuttles.at(0).get('pilot1').setValue('Bob Scout');
    component.missionForm.patchValue({
      title: 'Multi-Shuttle Drop',
      icdate: '18.05.240NT',
      departureTime: '14:30',
      priority: 1,
      type: 'Assault',
      goal: 'Drop two squads',
      xo: 'Lead'
    });

    spyOn(missionService, 'createNewMission');
    component.submitMission();
    const submitted = (missionService.createNewMission as jasmine.Spy).calls.mostRecent().args[0];
    expect(submitted.shuttle).toEqual('Ambrotos, Mouse');
    expect(submitted.shuttles).toEqual([
      { shuttle: 'Ambrotos', pilot1: 'Alice Pilot', pilot2: '' },
      { shuttle: 'Mouse', pilot1: 'Bob Scout', pilot2: '' }
    ]);

    // Switching primary travel method to Walking clears extra rows
    component.shuttle.setValue('Walking');
    fixture.detectChanges();
    expect(component.extraShuttles.length).toEqual(0);
  });
});
