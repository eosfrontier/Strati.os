import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { MissionService } from './mission.service';
import { DateService } from './date.service';
import { IcDate } from '../models/icdate';
import { Mission } from '../models/mission';
import { environment } from '../../../environments/environment';

function buildMission(overrides: Partial<Mission>): Mission {
  const mission = new Mission();
  mission._id = overrides._id || 'id';
  mission.title = overrides.title || 'Mission';
  mission.iccMissionCode = overrides.iccMissionCode;
  mission.priority = overrides.priority !== undefined ? overrides.priority : 5;
  mission.type = overrides.type || 'Recon';
  mission.goal = overrides.goal || 'Scout area';
  mission.colorcode = overrides.colorcode || 'gray';
  mission.authorised = overrides.authorised !== undefined ? overrides.authorised : true;
  mission.authorisedby = overrides.authorisedby || 'Command';
  mission.xo = overrides.xo || 'Commander';
  mission.icdate = overrides.icdate;
  mission.shuttle = overrides.shuttle || 'none';
  mission.pilot1 = overrides.pilot1;
  mission.pilot2 = overrides.pilot2;
  mission.shuttles = overrides.shuttles;
  mission.status = overrides.status;
  mission.departureTime = overrides.departureTime;
  mission.returnedTime = overrides.returnedTime;
  mission.delayed = false;
  mission.editcounter = 0;
  mission.creationtimestamp = 0;
  return mission;
}

function localTime(year: number, month: number, day: number, hours: number, minutes: number): Date {
  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

describe('Service: MissionService', () => {
  let service: MissionService;
  let dateService: DateService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [DateService, MissionService]
    });

    dateService = TestBed.inject(DateService);
    service = TestBed.inject(MissionService);
    httpMock = TestBed.inject(HttpTestingController);

    httpMock.match(environment.DATETIME.API_URL);
    httpMock.match(environment.MISSIONS.API_URL);
  });

  it('should attach and normalize icdate when converting form data', () => {
    const mission = service.convertFormDataToMission({
      priority: 3,
      icdate: '5.5.240nt',
      departureTime: '14:30',
      colorcode: 'blue',
      title: 'Operation Skyjack',
      iccMissionCode: '  A07  ',
      type: 'Combat',
      goal: 'Secure ridge',
      authorised: true,
      authorisedby: 'Cmdr',
      shuttle: 'none',
      xo: 'Lead'
    });

    expect(mission.icdate).toEqual('05.05.240NT');
    expect(mission.iccMissionCode).toEqual('A07');
    expect(mission.departureTime.getHours()).toEqual(14);
    expect(mission.departureTime.getMinutes()).toEqual(30);
  });

  it('should default icdate from DateService when omitted from form data', () => {
    const current = new IcDate();
    current.day = 18;
    current.month = 5;
    current.year = 240;
    current.yearAfter = 'NT';
    dateService.icDate.next(current);

    const mission = service.convertFormDataToMission({
      priority: 1,
      departureTime: '09:15',
      colorcode: 'green',
      title: 'Morning Patrol',
      type: 'Patrol',
      goal: 'Check perimeter',
      authorised: false,
      authorisedby: '',
      shuttle: 'none',
      xo: 'Lead'
    });

    expect(mission.icdate).toEqual('18.05.240NT');
  });

  it('should sort missions by IC date, then departure time of day, then priority without mutating input', () => {
    const mYearRollover = buildMission({
      title: 'New Year',
      icdate: '01.01.241NT',
      departureTime: localTime(2026, 11, 20, 6, 0),
      priority: 0
    });
    const mNextDayEarly = buildMission({
      title: 'Next Day Early',
      icdate: '19.05.240NT',
      departureTime: localTime(2026, 11, 20, 8, 0),
      priority: 1
    });
    const mSameDayLate = buildMission({
      title: 'Same Day Late',
      icdate: '18.05.240NT',
      departureTime: localTime(2026, 11, 20, 14, 30),
      priority: 1
    });
    const mSameDayEarlyEditedNextOcDay = buildMission({
      title: 'Same Day Early',
      icdate: '18.05.240NT',
      // Newer OC date portion (Nov 25) should not defeat earlier time-of-day (09:15)
      departureTime: localTime(2026, 11, 25, 9, 15),
      priority: 9
    });
    const mSameDayTieLowPriority = buildMission({
      title: 'Tie P5',
      icdate: '18.05.240NT',
      departureTime: localTime(2026, 11, 20, 9, 15),
      priority: 5
    });
    const mUnpaddedEarly = buildMission({
      title: 'Earlier Unpadded',
      icdate: '9.5.240NT',
      departureTime: localTime(2026, 11, 22, 22, 0),
      priority: 9
    });
    const mNoDateLate = buildMission({
      title: 'Legacy Late',
      icdate: undefined,
      departureTime: localTime(2026, 11, 20, 12, 0),
      priority: 1
    });
    const mNoDateEarly = buildMission({
      title: 'Legacy Early',
      icdate: '',
      departureTime: localTime(2026, 11, 20, 7, 0),
      priority: 2
    });

    const input = [
      mNoDateLate,
      mYearRollover,
      mSameDayLate,
      mSameDayEarlyEditedNextOcDay,
      mNextDayEarly,
      mNoDateEarly,
      mUnpaddedEarly,
      mSameDayTieLowPriority
    ];
    const snapshot = [...input];

    const sorted = service.sortMissions(input);

    expect(input).toEqual(snapshot);
    expect(sorted.map(m => m.title)).toEqual([
      'Earlier Unpadded',
      'Tie P5',
      'Same Day Early',
      'Same Day Late',
      'Next Day Early',
      'New Year',
      'Legacy Early',
      'Legacy Late'
    ]);
  });

  it('should handle null or empty mission lists safely', () => {
    expect(service.sortMissions(null)).toBeNull();
    expect(service.sortMissions([])).toEqual([]);
  });

  it('should set status to Planned when approved and Being Planned/Pending Approval when unapproved', () => {
    const approved = service.convertFormDataToMission({
      priority: 1,
      icdate: '18.05.240NT',
      departureTime: '09:00',
      colorcode: 'green',
      title: 'Approved Mission',
      type: 'Recon',
      goal: 'Goal',
      authorised: true,
      authorisedby: 'Cmdr',
      shuttle: 'Walking',
      xo: 'Lead'
    });
    expect(approved.status).toEqual('Planned');

    const unapproved = service.convertFormDataToMission({
      priority: 1,
      icdate: '18.05.240NT',
      departureTime: '09:00',
      colorcode: 'gray',
      title: 'Draft Mission',
      type: 'Recon',
      goal: 'Goal',
      authorised: false,
      authorisedby: '',
      shuttle: 'Portal',
      xo: 'Lead'
    });
    expect(unapproved.status).toEqual('Being Planned/Pending Approval');
    expect(service.getDisplayStatus(buildMission({ authorised: false, status: '' }))).toEqual('Being Planned/Pending Approval');
  });

  it('should update status to Planned (time updated) when an approved mission time is modified', () => {
    const existing = buildMission({
      _id: 'm1',
      authorised: true,
      status: 'Planned',
      shuttle: 'Walking',
      departureTime: localTime(2026, 11, 22, 9, 0)
    });

    const sameTime = service.convertFormDataToMission({
      _id: 'm1',
      priority: 5,
      icdate: '18.05.240NT',
      departureTime: '09:00',
      colorcode: 'gray',
      title: 'Mission',
      type: 'Recon',
      goal: 'Updated goal',
      authorised: true,
      authorisedby: 'Command',
      shuttle: 'Walking',
      xo: 'Commander'
    }, existing);
    expect(sameTime.status).toEqual('Planned');

    const changedTime = service.convertFormDataToMission({
      _id: 'm1',
      priority: 5,
      icdate: '18.05.240NT',
      departureTime: '11:30',
      colorcode: 'gray',
      title: 'Mission',
      type: 'Recon',
      goal: 'Updated goal',
      authorised: true,
      authorisedby: 'Command',
      shuttle: 'Walking',
      xo: 'Commander'
    }, existing);
    expect(changedTime.status).toEqual('Planned (time updated)');
  });

  it('should refresh Ready to Depart assembly point if travel method changes without a time change', () => {
    const existing = buildMission({
      _id: 'm2',
      authorised: true,
      status: 'Ready to Depart - Go to Main Entrance',
      shuttle: 'Walking',
      departureTime: localTime(2026, 11, 22, 10, 0)
    });

    const switchedToShuttle = service.convertFormDataToMission({
      _id: 'm2',
      priority: 5,
      icdate: '18.05.240NT',
      departureTime: '10:00',
      colorcode: 'gray',
      title: 'Mission',
      type: 'Recon',
      goal: 'Goal',
      authorised: true,
      authorisedby: 'Command',
      shuttle: 'Louisa',
      xo: 'Commander'
    }, existing);
    expect(switchedToShuttle.status).toEqual('Ready to Depart - Go to Shuttlebay');
  });

  it('should compute Ready to Depart status strings based on travel method', () => {
    expect(service.getReadyToDepartStatus('Walking')).toEqual('Ready to Depart - Go to Main Entrance');
    expect(service.getReadyToDepartStatus('Walk')).toEqual('Ready to Depart - Go to Main Entrance');
    expect(service.getReadyToDepartStatus('Portal')).toEqual('Ready to Depart - Go to Plaza');
    expect(service.getReadyToDepartStatus('DSV Madayag', ' Airlock 2 ')).toEqual('Ready to Depart - Go to Airlock 2');
    expect(service.getReadyToDepartStatus('DSV Madayag')).toEqual('Ready to Depart');
    expect(service.getReadyToDepartStatus('Ambrotos')).toEqual('Ready to Depart - Go to Shuttlebay');
    expect(service.getReadyToDepartStatus('none')).toEqual('Ready to Depart');
    expect(service.getReadyToDepartStatus('')).toEqual('Ready to Depart');
    expect(service.getBriefingStatus(' 14:15 ', ' CIC ')).toEqual('Briefing Planned at 14:15 - Report to CIC');
    expect(service.isShuttleTravelMethod('Walking')).toBeFalsy();
    expect(service.isShuttleTravelMethod('Portal')).toBeFalsy();
    expect(service.isShuttleTravelMethod('DSV Madayag')).toBeFalsy();
    expect(service.isShuttleTravelMethod('none')).toBeFalsy();
    expect(service.isShuttleTravelMethod('Ambrotos')).toBeTruthy();

    // Editing a DSV Madayag mission in Ready to Depart preserves its custom gathering location
    const existingDsv = buildMission({
      _id: 'dsv1',
      icdate: '18.05.240NT',
      departureTime: localTime(2026, 11, 22, 11, 0),
      shuttle: 'DSV Madayag',
      status: 'Ready to Depart - Go to Airlock 2'
    });
    const editedDsv = service.convertFormDataToMission({
      _id: 'dsv1',
      priority: 5,
      icdate: '18.05.240NT',
      departureTime: '11:00',
      colorcode: 'blue',
      title: 'Deep Space Op',
      type: 'Recon',
      goal: 'Updated goal',
      authorised: true,
      authorisedby: 'Command',
      shuttle: 'DSV Madayag',
      xo: 'Commander'
    }, existingDsv);
    expect(editedDsv.status).toEqual('Ready to Depart - Go to Airlock 2');
  });

  it('should update mission status via API and sync local missionList', () => {
    const mission = buildMission({
      _id: 'm3',
      title: 'Escort',
      icdate: '18.05.240NT',
      departureTime: localTime(2026, 11, 22, 12, 0),
      status: 'Planned'
    });
    service.missionList.next([mission]);

    const updated = service.updateMissionStatus(mission, 'Departed');
    expect(updated.status).toEqual('Departed');
    expect(service.missionList.getValue()[0].status).toEqual('Departed');

    const req = httpMock.expectOne(environment.MISSIONS.API_URL + 'update');
    expect(req.request.method).toEqual('POST');
    expect(req.request.body.status).toEqual('Departed');
    expect(req.request.body.returnedTime).toBeNull();
    req.flush({ ok: true });
  });

  it('should record returnedTime when marked Returned, clear it on other statuses, and preserve on edit', () => {
    const mission = buildMission({
      _id: 'm4',
      title: 'Supply Run',
      icdate: '18.05.240NT',
      departureTime: localTime(2026, 11, 22, 10, 0),
      status: 'Departed'
    });
    service.missionList.next([mission]);

    const before = Date.now();
    const returned = service.updateMissionStatus(mission, 'Returned');
    const after = Date.now();

    expect(returned.returnedTime instanceof Date).toBeTruthy();
    expect(returned.returnedTime.getTime()).toBeGreaterThanOrEqual(before);
    expect(returned.returnedTime.getTime()).toBeLessThanOrEqual(after);

    const retReq = httpMock.expectOne(environment.MISSIONS.API_URL + 'update');
    expect(retReq.request.body.returnedTime).toEqual(returned.returnedTime);
    retReq.flush({ ok: true });

    // Editing a returned mission without changing departure time preserves returnedTime
    const editedSameTime = service.convertFormDataToMission({
      _id: 'm4',
      priority: 5,
      icdate: '18.05.240NT',
      departureTime: '10:00',
      colorcode: 'gray',
      title: 'Supply Run',
      type: 'Recon',
      goal: 'Updated note',
      authorised: true,
      authorisedby: 'Command',
      shuttle: 'none',
      xo: 'Commander'
    }, returned);
    expect(editedSameTime.status).toEqual('Returned');
    expect(editedSameTime.returnedTime).toEqual(returned.returnedTime);

    // Changing status away from Returned clears returnedTime
    const reverted = service.updateMissionStatus(returned, 'Departed');
    expect(reverted.returnedTime).toBeNull();
    httpMock.expectOne(environment.MISSIONS.API_URL + 'update').flush({ ok: true });
  });

  it('should detect whether a returned mission returned more than 1 hour ago', () => {
    const now = new Date(2026, 11, 2, 15, 0, 0, 0).getTime();
    const returned30MinAgo = buildMission({
      status: 'Returned',
      returnedTime: new Date(now - 30 * 60 * 1000)
    });
    const returnedExactly1HourAgo = buildMission({
      status: 'Returned',
      returnedTime: new Date(now - 60 * 60 * 1000)
    });
    const returned61MinAgo = buildMission({
      status: 'Returned',
      returnedTime: new Date(now - 61 * 60 * 1000)
    });
    const returnedWithoutTimestamp = buildMission({
      status: 'Returned'
    });
    const departedOldTimestamp = buildMission({
      status: 'Departed',
      returnedTime: new Date(now - 120 * 60 * 1000)
    });

    expect(service.isReturnedMoreThanOneHourAgo(returned30MinAgo, now)).toBeFalsy();
    expect(service.isReturnedMoreThanOneHourAgo(returnedExactly1HourAgo, now)).toBeFalsy();
    expect(service.isReturnedMoreThanOneHourAgo(returned61MinAgo, now)).toBeTruthy();
    expect(service.isReturnedMoreThanOneHourAgo(returnedWithoutTimestamp, now)).toBeFalsy();
    expect(service.isReturnedMoreThanOneHourAgo(departedOldTimestamp, now)).toBeFalsy();
  });

  it('should save pilot1 and pilot2 only for shuttle travel methods', () => {
    const shuttleMission = service.convertFormDataToMission({
      priority: 2,
      icdate: '18.05.240NT',
      departureTime: '11:00',
      colorcode: 'blue',
      title: 'Shuttle Run',
      type: 'Transport',
      goal: 'Deliver cargo',
      authorised: true,
      authorisedby: 'Cmdr',
      shuttle: 'Ambrotos',
      pilot1: '  Alice Native  ',
      pilot2: 'Bob Implant',
      xo: 'Lead'
    });
    expect(shuttleMission.pilot1).toEqual('Alice Native');
    expect(shuttleMission.pilot2).toEqual('Bob Implant');

    const walkMission = service.convertFormDataToMission({
      priority: 2,
      icdate: '18.05.240NT',
      departureTime: '11:00',
      colorcode: 'blue',
      title: 'Foot Patrol',
      type: 'Patrol',
      goal: 'Walk perimeter',
      authorised: true,
      authorisedby: 'Cmdr',
      shuttle: 'Walking',
      pilot1: 'Alice Native',
      pilot2: 'Bob Implant',
      xo: 'Lead'
    });
    expect(walkMission.pilot1).toEqual('');
    expect(walkMission.pilot2).toEqual('');
    expect(walkMission.shuttles).toEqual([]);
  });

  it('should persist multiple shuttles with individual pilots and ignore blank extra rows', () => {
    const multi = service.convertFormDataToMission({
      priority: 1,
      icdate: '18.05.240NT',
      departureTime: '14:00',
      colorcode: 'green',
      title: 'Convoy',
      type: 'Transport',
      goal: 'Move platoon',
      authorised: true,
      authorisedby: 'Cmdr',
      shuttle: 'Ambrotos',
      pilot1: 'Alice Pilot',
      pilot2: 'Bob Implant',
      extraShuttles: [
        { shuttle: '', pilot1: 'Ignored', pilot2: '' },
        { shuttle: 'Mouse', pilot1: 'Cara Scout', pilot2: '' },
        { shuttle: 'Ambrotos', pilot1: 'Duplicate', pilot2: '' }
      ],
      xo: 'Lead'
    });

    expect(multi.shuttle).toEqual('Ambrotos, Mouse');
    expect(multi.pilot1).toEqual('Alice Pilot');
    expect(multi.pilot2).toEqual('Bob Implant');
    expect(multi.shuttles).toEqual([
      { shuttle: 'Ambrotos', pilot1: 'Alice Pilot', pilot2: 'Bob Implant' },
      { shuttle: 'Mouse', pilot1: 'Cara Scout', pilot2: '' }
    ]);
    expect(service.getTravelMethodDisplay(multi)).toEqual('Ambrotos, Mouse');

    // Legacy fallback when mission.shuttles is absent splits comma-separated shuttles
    const legacyMulti = buildMission({ shuttle: 'Ambrotos, Mouse', pilot1: 'Alice Pilot' });
    expect(service.getMissionShuttleAssignments(legacyMulti)).toEqual([
      { shuttle: 'Ambrotos', pilot1: 'Alice Pilot', pilot2: '' },
      { shuttle: 'Mouse', pilot1: '', pilot2: '' }
    ]);
  });

  it('should delete by _id, remove mission on success, and preserve errors on no-op or HTTP failure', () => {
    const m1 = buildMission({ _id: 'm1', title: 'Keep' });
    const m2 = buildMission({
      _id: 'm2',
      title: 'Delete Me',
      status: 'Returned',
      returnedTime: new Date(2026, 11, 11, 22, 0, 0, 0)
    });
    service.missionList.next([m1, m2]);

    service.deleteMission(m2);
    const delReq = httpMock.expectOne(environment.MISSIONS.API_URL + 'delete');
    expect(delReq.request.method).toEqual('POST');
    expect(delReq.request.body).toEqual({ _id: 'm2' });
    delReq.flush({ ok: true, deletedCount: 1 });

    expect(service.missionList.getValue().map(m => m._id)).toEqual(['m1']);
    expect(service.missionError.getValue()).toBeNull();
    httpMock.expectOne(environment.MISSIONS.API_URL).flush([m1]);

    // No-op 200 response surfaces an error and keeps it visible after re-sync
    service.deleteMission(m1);
    const noopReq = httpMock.expectOne(environment.MISSIONS.API_URL + 'delete');
    noopReq.flush({ ok: 1, deletedCount: 0 });
    expect(service.missionError.getValue()).toContain('no matching record was deleted');
    httpMock.expectOne(environment.MISSIONS.API_URL).flush([m1]);
    expect(service.missionError.getValue()).toContain('no matching record was deleted');

    // Non-2xx error surfaces missionError and preserves it after refreshing authoritative list
    service.deleteMission(m1);
    const failReq = httpMock.expectOne(environment.MISSIONS.API_URL + 'delete');
    failReq.flush('Proxy Error', { status: 502, statusText: 'Proxy Error' });
    expect(service.missionError.getValue()).toContain('502');
    httpMock.expectOne(environment.MISSIONS.API_URL).flush([m1]);
    expect(service.missionError.getValue()).toContain('502');
  });

  it('should archive mission with AAR via update API, remove from active list, and load archived logs', () => {
    const active = buildMission({ _id: 'a1', title: 'Keep Active', status: 'Planned' });
    const toArchive = buildMission({ _id: 'a2', title: 'Debriefed Op', status: 'Returned' });
    service.missionList.next([active, toArchive]);

    const archived = service.archiveMission(toArchive, '  Objective secured with minor casualties.  ');
    const uuidV4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(archived.status).toEqual('Archived');
    expect(archived.missionLogId).toMatch(uuidV4Regex);
    expect(archived.aar).toEqual('Objective secured with minor casualties.');
    expect(archived.archivedTime instanceof Date).toBeTruthy();
    expect(service.isArchived(archived)).toBeTruthy();

    const updateReq = httpMock.expectOne(environment.MISSIONS.API_URL + 'update');
    expect(updateReq.request.method).toEqual('POST');
    expect(updateReq.request.body.status).toEqual('Archived');
    expect(updateReq.request.body.missionLogId).toEqual(archived.missionLogId);
    expect(updateReq.request.body.aar).toEqual('Objective secured with minor casualties.');
    expect(updateReq.request.body.archivedTime).toEqual(archived.archivedTime);
    updateReq.flush({ ok: true });

    // Preserves existing missionLogId if re-archived, and generates unique IDs for distinct missions
    const reArchived = service.archiveMission(archived, 'Addendum');
    expect(reArchived.missionLogId).toEqual(archived.missionLogId);
    httpMock.expectOne(environment.MISSIONS.API_URL + 'update').flush({ ok: true });
    expect(service.generateMissionLogId()).not.toEqual(archived.missionLogId);

    expect(service.missionList.getValue().map(m => m._id)).toEqual(['a1']);
    expect(service.archivedMissionList.getValue().map(m => m._id)).toEqual(['a2']);

    // refreshArchivedMissions fetches from GET /missions/archived
    const serverArchived = buildMission({ _id: 'a3', title: 'Older Archive', status: 'Archived', aar: 'All clear.' });
    service.refreshArchivedMissions();
    const archReq = httpMock.expectOne(environment.MISSIONS.API_URL + 'archived');
    expect(archReq.request.method).toEqual('GET');
    archReq.flush([archived, serverArchived]);
    expect(service.archivedMissionList.getValue().map(m => m._id)).toEqual(['a2', 'a3']);
  });
});
