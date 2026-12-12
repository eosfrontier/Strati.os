import { async, ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { MissionsViewComponent } from './view.component';
import { MissionService } from '../../../shared/services/mission.service';
import { ShuttleService } from '../../../shared/services/shuttle.service';
import { DateService } from '../../../shared/services/date.service';
import { Mission } from '../../../shared/models/mission';
import { Shuttle } from '../../../shared/models/shuttle';
import { environment } from '../../../../environments/environment';

function createMission(
  title: string,
  icdate: string,
  hour: number,
  minute: number,
  priority: number,
  shuttle?: string,
  status?: string
): Mission {
  const mission = new Mission();
  mission._id = title;
  mission.title = title;
  mission.type = 'Recon';
  mission.goal = 'Goal';
  mission.colorcode = 'blue';
  mission.icdate = icdate;
  mission.shuttle = shuttle;
  mission.status = status;
  mission.authorised = true;
  mission.departureTime = new Date(2026, 10, 22, hour, minute, 0, 0);
  mission.priority = priority;
  return mission;
}

function createShuttle(id: string, name: string): Shuttle {
  const shuttle = new Shuttle();
  shuttle.id = id;
  shuttle.name = name;
  shuttle.serial_number = `SN-${id}`;
  shuttle.class = 'Vespa-class multirole shuttle';
  shuttle.status_name = 'Ready';
  shuttle.status = '0';
  shuttle.operable = '1';
  shuttle.state = 'Fully operational';
  return shuttle;
}

describe('MissionsViewComponent', () => {
  let component: MissionsViewComponent;
  let fixture: ComponentFixture<MissionsViewComponent>;
  let missionService: MissionService;
  let shuttleService: ShuttleService;
  let httpMock: HttpTestingController;

  beforeEach(async(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, FormsModule],
      declarations: [MissionsViewComponent],
      providers: [DateService, MissionService, ShuttleService]
    }).compileComponents();
  }));

  beforeEach(() => {
    missionService = TestBed.inject(MissionService);
    shuttleService = TestBed.inject(ShuttleService);
    httpMock = TestBed.inject(HttpTestingController);
    httpMock.match(environment.DATETIME.API_URL);
    httpMock.match(environment.MISSIONS.API_URL);
    httpMock.match(environment.SHUTTLE.API_URL);

    fixture = TestBed.createComponent(MissionsViewComponent);
    component = fixture.componentInstance;
  });

  it('should display missions sorted by IC date then departure time with ICC code, travel method, and status shown', () => {
    const early = createMission('Same Day Early', '18.05.240NT', 9, 30, 5, 'Louisa', 'Planned (time updated)');
    early.iccMissionCode = 'M09';
    early.pilot1 = 'Alice Pilot';
    early.pilot2 = 'Bob Implant';
    missionService.missionList.next([
      createMission('Later Day', '19.05.240NT', 8, 0, 0, 'Portal', 'Planned'),
      createMission('Same Day Late', '18.05.240NT', 15, 0, 1, undefined, ''),
      early
    ]);

    fixture.detectChanges();

    const rows: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.missions__row');
    expect(rows.length).toEqual(3);
    expect(rows[0].textContent).toContain('Same Day Early');
    expect(rows[0].querySelector('.icc-code-col').textContent).toContain('ICC Mission Code:');
    expect(rows[0].querySelector('.icc-code-col').textContent).toContain('M09');
    expect(rows[0].textContent).toContain('18.05.240NT');
    expect(rows[0].textContent).toContain('09:30');
    expect(rows[0].querySelector('.shuttle-col').textContent).toContain('Travel method:');
    expect(rows[0].querySelector('.shuttle-col').textContent).toContain('Shuttle(s):');
    const singleShuttleEntries: NodeListOf<HTMLElement> = rows[0].querySelectorAll('.shuttle-list__entry');
    expect(singleShuttleEntries.length).toEqual(1);
    expect(singleShuttleEntries[0].querySelector('strong.shuttle-list__name').textContent.trim()).toEqual('Louisa');
    expect(singleShuttleEntries[0].textContent.trim()).toEqual('Louisa: Alice Pilot, Bob Implant');
    expect(rows[0].querySelector('.status-col').textContent).toContain('Planned (time updated)');
    expect(rows[1].textContent).toContain('Same Day Late');
    expect(rows[1].querySelector('.icc-code-col').textContent).toContain('-');
    const actionLabels = Array.from(rows[0].querySelectorAll('.missions__row__actions button'))
      .map(b => b.textContent.trim());
    expect(actionLabels).toEqual(['BRIEFING', 'DEPARTING SOON', 'DEPARTED', 'RETURNED']);
    expect(rows[1].textContent).toContain('15:00');
    expect(rows[1].querySelector('.shuttle-col').textContent).toContain('none');
    expect(rows[1].querySelectorAll('.shuttle-list__entry').length).toEqual(0);
    expect(rows[1].querySelector('.status-col').textContent).toContain('Planned');
    expect(rows[2].textContent).toContain('Later Day');
    expect(rows[2].querySelector('.shuttle-col').textContent).toContain('Portal');
    expect(rows[2].querySelectorAll('.shuttle-list__entry').length).toEqual(0);
  });

  it('should set Ready to Depart status and switch shuttle to Prep when clicking Departing Soon', () => {
    const louisa = createShuttle('1', 'Louisa');
    shuttleService.shuttleList.next([louisa]);
    fixture.detectChanges();

    spyOn(missionService, 'updateMissionStatus');
    spyOn(shuttleService, 'updateShuttleStatus');

    component.markDepartingSoon(createMission('Walk Mission', '18.05.240NT', 9, 0, 1, 'Walking'));
    expect(missionService.updateMissionStatus).toHaveBeenCalledWith(
      jasmine.objectContaining({ title: 'Walk Mission' }),
      'Ready to Depart - Go to Main Entrance'
    );
    expect(shuttleService.updateShuttleStatus).not.toHaveBeenCalled();

    component.markDepartingSoon(createMission('Portal Mission', '18.05.240NT', 10, 0, 1, 'Portal'));
    expect(missionService.updateMissionStatus).toHaveBeenCalledWith(
      jasmine.objectContaining({ title: 'Portal Mission' }),
      'Ready to Depart - Go to Plaza'
    );
    expect(shuttleService.updateShuttleStatus).not.toHaveBeenCalled();

    component.markDepartingSoon(createMission('Shuttle Mission', '18.05.240NT', 11, 0, 1, 'Louisa'));
    expect(missionService.updateMissionStatus).toHaveBeenCalledWith(
      jasmine.objectContaining({ title: 'Shuttle Mission' }),
      'Ready to Depart - Go to Shuttlebay'
    );
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(louisa, 'Prep');
  });

  it('should mark mission Departed and update shuttle status to On Mission only for shuttle travel', () => {
    const louisa = createShuttle('1', 'Louisa');
    shuttleService.shuttleList.next([louisa]);
    fixture.detectChanges();

    spyOn(missionService, 'updateMissionStatus');
    spyOn(shuttleService, 'updateShuttleStatus');

    component.markDeparted(createMission('Walk Mission', '18.05.240NT', 9, 0, 1, 'Walking'));
    expect(missionService.updateMissionStatus).toHaveBeenCalledWith(
      jasmine.objectContaining({ title: 'Walk Mission' }),
      'Departed'
    );
    expect(shuttleService.updateShuttleStatus).not.toHaveBeenCalled();

    component.markDeparted(createMission('Shuttle Mission', '18.05.240NT', 11, 0, 1, 'Louisa'));
    expect(missionService.updateMissionStatus).toHaveBeenCalledWith(
      jasmine.objectContaining({ title: 'Shuttle Mission' }),
      'Departed'
    );
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(louisa, 'On Mission');

    // With pilots assigned, resolves primary pilot characterID and populates assignedToId
    const piloted = createMission('Piloted Mission', '18.05.240NT', 12, 0, 1, 'Louisa');
    piloted.pilot1 = 'Alice Pilot';
    piloted.pilot2 = 'Bob Implant';
    component.markDeparted(piloted);
    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush([
      { characterID: '42', character_name: 'Alice Pilot', sheet_status: 'active' },
      { characterID: '77', character_name: 'Bob Implant', sheet_status: 'active' }
    ]);
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      louisa,
      'On Mission',
      undefined,
      { assignedToId: '42' }
    );

    // Falls back to assignedToName if pilot is not in current-event players list
    const unlisted = createMission('Reserve Pilot Mission', '18.05.240NT', 13, 0, 1, 'Louisa');
    unlisted.pilot1 = 'Offline Reserve';
    component.markDeparted(unlisted);
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      louisa,
      'On Mission',
      undefined,
      { assignedToName: 'Offline Reserve' }
    );
  });

  it('should immediately mark non-shuttle missions Returned, and prompt for shuttle status on shuttle return', () => {
    const louisa = createShuttle('1', 'Louisa');
    shuttleService.shuttleList.next([louisa]);
    fixture.detectChanges();

    spyOn(missionService, 'updateMissionStatus');
    spyOn(shuttleService, 'updateShuttleStatus');

    // Non-shuttle mission updates right away without dialog
    component.markReturned(createMission('Portal Mission', '18.05.240NT', 9, 0, 1, 'Portal'));
    expect(component.returningMission).toBeNull();
    expect(missionService.updateMissionStatus).toHaveBeenCalledWith(
      jasmine.objectContaining({ title: 'Portal Mission' }),
      'Returned'
    );

    // Shuttle mission opens prompt dialog
    const shuttleMission = createMission('Shuttle Mission', '18.05.240NT', 11, 0, 1, 'Louisa');
    component.markReturned(shuttleMission);
    fixture.detectChanges();

    expect(component.returningMission).toBe(shuttleMission);
    expect(component.selectedReturnStatus).toEqual('Ready');
    expect(component.selectedReturnState).toEqual('Fully operational');
    expect(fixture.nativeElement.querySelector('.return-dialog')).toBeTruthy();

    const statusOptions: HTMLOptionElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('select#return-shuttle-status option')
    );
    expect(statusOptions.map(o => o.value)).toEqual(['Ready', 'Returned from Mission', 'In-Repair', 'Missing']);

    // Default Ready status restricts condition dropdown to flyable states
    const readyStateOptions: HTMLOptionElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('select#return-shuttle-state option')
    );
    expect(readyStateOptions.map(o => o.value)).toEqual(['Fully operational', 'Light Damage (Can still fly)']);

    // Returned from Mission displays all 10 valid conditions
    component.onReturnStatusChange('Returned from Mission');
    fixture.detectChanges();
    const stateOptions: HTMLOptionElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('select#return-shuttle-state option')
    );
    expect(stateOptions.length).toEqual(10);

    // Missing hides the condition dropdown entirely
    component.onReturnStatusChange('Missing');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('select#return-shuttle-state')).toBeNull();

    // In-Repair excludes Fully operational and defaults away from it
    component.onReturnStatusChange('In-Repair');
    fixture.detectChanges();
    const repairStateOptions: HTMLOptionElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('select#return-shuttle-state option')
    );
    expect(repairStateOptions.length).toEqual(9);
    expect(repairStateOptions.map(o => o.value)).not.toContain('Fully operational');
    expect(component.selectedReturnState).toEqual('Undergoing repairs');

    component.selectedReturnState = 'Severe Damage (Extensive Repairs) (1 day)';
    component.confirmReturn();

    expect(missionService.updateMissionStatus).toHaveBeenCalledWith(shuttleMission, 'Returned');
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      louisa,
      'In-Repair',
      'Severe Damage (Extensive Repairs) (1 day)',
      { assignedToId: null, assignedToName: null }
    );
    expect(component.returningMission).toBeNull();

    // Confirming return as Missing omits condition override and clears assignee
    const missingMission = createMission('Lost Shuttle Mission', '18.05.240NT', 12, 0, 1, 'Louisa');
    component.markReturned(missingMission);
    component.onReturnStatusChange('Missing');
    component.confirmReturn();
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      louisa,
      'Missing',
      undefined,
      { assignedToId: null, assignedToName: null }
    );
  });

  it('should prompt for briefing time and location and set Briefing Planned status', () => {
    const mission = createMission('Briefing Mission', '18.05.240NT', 14, 0, 1, 'Walking', 'Planned');
    spyOn(missionService, 'updateMissionStatus');

    component.openBriefingDialog(mission);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.briefing-dialog')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('label[for="briefing-time"]').textContent.trim())
      .toEqual('What time will the briefing begin?');
    expect(fixture.nativeElement.querySelector('label[for="briefing-location"]').textContent.trim())
      .toEqual('Where will the briefing be held?');
    expect(component.canConfirmBriefing).toBeFalsy();

    component.briefingTime = '13:30';
    expect(component.canConfirmBriefing).toBeFalsy();
    component.briefingLocation = 'Briefing Room A';
    expect(component.canConfirmBriefing).toBeTruthy();

    component.confirmBriefing();
    expect(missionService.updateMissionStatus).toHaveBeenCalledWith(
      mission,
      'Briefing Planned at 13:30 - Report to Briefing Room A'
    );
    expect(component.briefingMission).toBeNull();

    // Re-opening pre-populates existing briefing time and location
    mission.status = 'Briefing Planned at 13:30 - Report to Briefing Room A';
    expect(component.isStatusBriefing(mission)).toBeTruthy();
    component.openBriefingDialog(mission);
    expect(component.briefingTime).toEqual('13:30');
    expect(component.briefingLocation).toEqual('Briefing Room A');
    component.cancelBriefing();
    expect(component.briefingMission).toBeNull();
  });

  it('should open AAR archive dialog for missions and prompt shuttle status/condition for Departed shuttle missions', () => {
    const louisa = createShuttle('1', 'Louisa');
    louisa.status_name = 'On Mission';
    shuttleService.shuttleList.next([louisa]);
    fixture.detectChanges();

    spyOn(missionService, 'archiveMission');
    spyOn(shuttleService, 'updateShuttleStatus');

    // Planned shuttle mission opens AAR dialog without shuttle release controls
    const plannedShuttle = createMission('Planned Shuttle', '18.05.240NT', 9, 0, 1, 'Louisa', 'Planned');
    component.openArchiveDialog(plannedShuttle);
    fixture.detectChanges();
    expect(component.archivingMission).toBe(plannedShuttle);
    expect(component.archivingShuttleEntries.length).toEqual(0);
    expect(component.archivingAutoResetShuttles.length).toEqual(0);
    expect(fixture.nativeElement.querySelector('textarea#archive-aar')).toBeTruthy();

    component.archiveAar = 'Cancelled due to solar flare.';
    component.confirmArchive();
    expect(missionService.archiveMission).toHaveBeenCalledWith(plannedShuttle, 'Cancelled due to solar flare.');
    expect(shuttleService.updateShuttleStatus).not.toHaveBeenCalled();
    expect(component.archivingMission).toBeNull();

    // Departed shuttle mission opens AAR dialog WITH warning and shuttle status/condition defaulting to Ready
    const departedShuttle = createMission('Departed Shuttle', '18.05.240NT', 11, 0, 1, 'Louisa', 'Departed');
    (missionService.archiveMission as jasmine.Spy).calls.reset();
    component.openArchiveDialog(departedShuttle);
    fixture.detectChanges();

    expect(missionService.archiveMission).not.toHaveBeenCalled();
    expect(component.archivingMission).toBe(departedShuttle);
    expect(component.archivingShuttleEntries.length).toEqual(1);
    expect(component.archivingShuttleEntries[0].status).toEqual('Ready');
    expect(component.archivingShuttleEntries[0].state).toEqual('Fully operational');
    const dialog: HTMLElement = fixture.nativeElement.querySelector('.archive-dialog.return-dialog--delete');
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain('Departed');
    expect(dialog.textContent).toContain('Louisa');

    // Cancel aborts archive and leaves shuttle unchanged
    component.cancelArchive();
    expect(missionService.archiveMission).not.toHaveBeenCalled();
    expect(shuttleService.updateShuttleStatus).not.toHaveBeenCalled();

    // Re-open, enter AAR, and confirm releases shuttle and archives mission
    component.openArchiveDialog(departedShuttle);
    component.archiveAar = 'Returned safely after perimeter sweep.';
    component.confirmArchive();
    expect(missionService.archiveMission).toHaveBeenCalledWith(
      departedShuttle,
      'Returned safely after perimeter sweep.'
    );
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      louisa,
      'Ready',
      'Fully operational',
      { assignedToId: null, assignedToName: null }
    );
    expect(component.archivingMission).toBeNull();
  });

  it('should update and release all shuttles for a multi-shuttle mission across Prep, Departed, and Returned', () => {
    const ambrotos = createShuttle('5', 'Ambrotos');
    const mouse = createShuttle('3', 'Mouse');
    shuttleService.shuttleList.next([ambrotos, mouse]);
    fixture.detectChanges();

    const convoy = createMission('Convoy', '18.05.240NT', 14, 0, 1, 'Ambrotos, Mouse', 'Planned');
    convoy.shuttles = [
      { shuttle: 'Ambrotos', pilot1: 'Alice Pilot', pilot2: 'Second Pilot' },
      { shuttle: 'Mouse', pilot1: 'Bob Scout', pilot2: '' }
    ];
    expect(component.getTravelMethodDisplay(convoy)).toEqual('Ambrotos, Mouse');
    expect(component.getShuttleDisplayEntries(convoy)).toEqual([
      { shuttle: 'Ambrotos', pilots: 'Alice Pilot, Second Pilot' },
      { shuttle: 'Mouse', pilots: 'Bob Scout' }
    ]);

    const unpiloted = createMission('Unpiloted Shuttle', '18.05.240NT', 15, 0, 1, 'Ambrotos', 'Planned');
    missionService.missionList.next([convoy, unpiloted]);
    fixture.detectChanges();
    const convoyRows: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.missions__row');
    const convoyEntries: NodeListOf<HTMLElement> = convoyRows[0].querySelectorAll('.shuttle-list__entry');
    expect(convoyEntries.length).toEqual(2);
    expect(convoyEntries[0].querySelector('strong.shuttle-list__name').textContent.trim()).toEqual('Ambrotos');
    expect(convoyEntries[0].textContent.trim()).toEqual('Ambrotos: Alice Pilot, Second Pilot');
    expect(convoyEntries[1].querySelector('strong.shuttle-list__name').textContent.trim()).toEqual('Mouse');
    expect(convoyEntries[1].textContent.trim()).toEqual('Mouse: Bob Scout');
    const unpilotedEntries: NodeListOf<HTMLElement> = convoyRows[1].querySelectorAll('.shuttle-list__entry');
    expect(unpilotedEntries.length).toEqual(1);
    expect(unpilotedEntries[0].querySelector('strong.shuttle-list__name').textContent.trim()).toEqual('Ambrotos');
    expect(unpilotedEntries[0].textContent.trim()).toEqual('Ambrotos');

    spyOn(missionService, 'updateMissionStatus');
    spyOn(shuttleService, 'updateShuttleStatus');

    component.markDepartingSoon(convoy);
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(ambrotos, 'Prep');
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(mouse, 'Prep');

    (shuttleService.updateShuttleStatus as jasmine.Spy).calls.reset();
    component.markDeparted(convoy);
    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush([
      { characterID: '42', character_name: 'Alice Pilot', sheet_status: 'active' },
      { characterID: '77', character_name: 'Bob Scout', sheet_status: 'active' }
    ]);
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      ambrotos, 'On Mission', undefined, { assignedToId: '42' }
    );
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      mouse, 'On Mission', undefined, { assignedToId: '77' }
    );

    (shuttleService.updateShuttleStatus as jasmine.Spy).calls.reset();
    component.markReturned(convoy);
    fixture.detectChanges();
    expect(component.returningShuttleEntries.length).toEqual(2);
    expect(component.returningShuttleEntries[0].status).toEqual('Ready');
    expect(component.returningShuttleEntries[1].status).toEqual('Ready');

    component.onEntryStatusChange(component.returningShuttleEntries[1], 'In-Repair');
    component.returningShuttleEntries[1].state = 'Moderate Damage (Quick Fix) (1 hour)';
    component.confirmReturn();

    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      ambrotos, 'Ready', 'Fully operational', { assignedToId: null, assignedToName: null }
    );
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      mouse, 'In-Repair', 'Moderate Damage (Quick Fix) (1 hour)', { assignedToId: null, assignedToName: null }
    );
  });

  it('should reset shuttles to Ready/Fully operational on Briefing or Departing Soon archive, and archive Returned via button', () => {
    const ambrotos = createShuttle('5', 'Ambrotos');
    ambrotos.status_name = 'Prep';
    const mouse = createShuttle('3', 'Mouse');
    mouse.status_name = 'Prep';
    shuttleService.shuttleList.next([ambrotos, mouse]);
    fixture.detectChanges();

    spyOn(missionService, 'archiveMission');
    spyOn(shuttleService, 'updateShuttleStatus');

    // Briefing with multiple shuttles notes auto-reset and resets every shuttle on confirm
    const briefingMission = createMission(
      'Briefing Convoy',
      '18.05.240NT',
      13,
      0,
      1,
      'Ambrotos, Mouse',
      'Briefing Planned at 12:30 - Report to Room A'
    );
    briefingMission.shuttles = [
      { shuttle: 'Ambrotos', pilot1: 'Alice Pilot', pilot2: '' },
      { shuttle: 'Mouse', pilot1: 'Bob Scout', pilot2: '' }
    ];
    component.openArchiveDialog(briefingMission);
    fixture.detectChanges();
    expect(component.getArchivingAutoResetShuttleNames()).toEqual('Ambrotos, Mouse');
    component.archiveAar = 'Stood down after briefing.';
    component.confirmArchive();
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      ambrotos, 'Ready', 'Fully operational', { assignedToId: null, assignedToName: null }
    );
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      mouse, 'Ready', 'Fully operational', { assignedToId: null, assignedToName: null }
    );
    expect(missionService.archiveMission).toHaveBeenCalledWith(briefingMission, 'Stood down after briefing.');

    // Departing Soon resets assigned shuttle to Ready / Fully operational on confirm
    (shuttleService.updateShuttleStatus as jasmine.Spy).calls.reset();
    (missionService.archiveMission as jasmine.Spy).calls.reset();
    const departingSoonMission = createMission(
      'Prep Run',
      '18.05.240NT',
      14,
      0,
      1,
      'Ambrotos',
      'Ready to Depart - Go to Shuttlebay'
    );
    component.openArchiveDialog(departingSoonMission);
    component.confirmArchive();
    expect(shuttleService.updateShuttleStatus).toHaveBeenCalledWith(
      ambrotos, 'Ready', 'Fully operational', { assignedToId: null, assignedToName: null }
    );
    expect(missionService.archiveMission).toHaveBeenCalledWith(departingSoonMission, '');

    // Returned opens AAR dialog via ARCHIVE TO MISSION LOG button without altering shuttle status
    (shuttleService.updateShuttleStatus as jasmine.Spy).calls.reset();
    (missionService.archiveMission as jasmine.Spy).calls.reset();
    const returnedMission = createMission('Finished Run', '18.05.240NT', 15, 0, 1, 'Ambrotos', 'Returned');
    returnedMission.returnedTime = new Date(2026, 11, 11, 22, 0, 0, 0);
    const archivedMission = createMission('Already Archived', '18.05.240NT', 16, 0, 1, 'Walking', 'Archived');
    missionService.missionList.next([returnedMission, archivedMission]);
    fixture.detectChanges();
    expect(component.missionList.length).toEqual(1);
    const archiveButtons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.btn--archive'));
    expect(archiveButtons.length).toEqual(1);
    expect(archiveButtons[0].textContent.trim()).toEqual('ARCHIVE TO MISSION LOG');
    archiveButtons[0].click();
    fixture.detectChanges();
    expect(component.archivingMission).toBe(returnedMission);
    component.archiveAar = 'Full success.';
    component.confirmArchive();
    expect(shuttleService.updateShuttleStatus).not.toHaveBeenCalled();
    expect(missionService.archiveMission).toHaveBeenCalledWith(returnedMission, 'Full success.');

    // Surfaces mission API errors in the admin view
    missionService.missionError.next('Failed to update mission (HTTP 502 Proxy Error).');
    fixture.detectChanges();
    const errorEl: HTMLElement = fixture.nativeElement.querySelector('.missions__error');
    expect(errorEl).toBeTruthy();
    expect(errorEl.textContent).toContain('502 Proxy Error');
  });

  it('should prompt for gathering location when marking a DSV Madayag mission Departing Soon', () => {
    const mission = createMission('DSV Op', '18.05.240NT', 16, 0, 1, 'DSV Madayag', 'Planned');
    spyOn(missionService, 'updateMissionStatus');
    spyOn(shuttleService, 'updateShuttleStatus');

    component.markDepartingSoon(mission);
    fixture.detectChanges();

    expect(missionService.updateMissionStatus).not.toHaveBeenCalled();
    expect(shuttleService.updateShuttleStatus).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.departing-soon-dialog')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('label[for="departing-soon-location"]').textContent.trim())
      .toEqual('Where should the mission participants gather?');
    expect(component.canConfirmDepartingSoon).toBeFalsy();

    component.departingSoonLocation = '   ';
    expect(component.canConfirmDepartingSoon).toBeFalsy();
    component.departingSoonLocation = 'Airlock 2';
    expect(component.canConfirmDepartingSoon).toBeTruthy();

    component.confirmDepartingSoon();
    expect(missionService.updateMissionStatus).toHaveBeenCalledWith(
      mission,
      'Ready to Depart - Go to Airlock 2'
    );
    expect(shuttleService.updateShuttleStatus).not.toHaveBeenCalled();
    expect(component.departingSoonMission).toBeNull();

    // Re-opening pre-populates the existing gathering location and cancel closes cleanly
    mission.status = 'Ready to Depart - Go to Airlock 2';
    expect(component.isStatusReadyToDepart(mission)).toBeTruthy();
    component.markDepartingSoon(mission);
    expect(component.departingSoonLocation).toEqual('Airlock 2');
    component.cancelDepartingSoon();
    expect(component.departingSoonMission).toBeNull();
  });
});
