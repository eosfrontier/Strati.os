import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, BehaviorSubject, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';
import { Mission, MissionShuttleAssignment } from '../models/mission';
import { environment } from '../../../environments/environment';
import { DateService } from './date.service';


const RETURNED_HIDE_AFTER_MS = 60 * 60 * 1000;
const PENDING_APPROVAL_STATUS = 'Being Planned/Pending Approval';

@Injectable({
  providedIn: 'root'
})
export class MissionService {

  apiSubscription: Subscription;
  archivedApiSubscription: Subscription;
  missionList: BehaviorSubject<Mission[]> = new BehaviorSubject(null);
  archivedMissionList: BehaviorSubject<Mission[]> = new BehaviorSubject([]);
  missionError: BehaviorSubject<string> = new BehaviorSubject(null);
  selectedMission: BehaviorSubject<Mission> = new BehaviorSubject(null);
  private archivedFromMainApi: Mission[] = [];
  private archivedEndpointLoaded = false;

  constructor(
    private http: HttpClient,
    private dateService: DateService
  ) {
    this.renewApiSubscription();
  }

  public getMissionList(): Observable<Mission[]> {
    return this.missionList.asObservable();
  }

  public getArchivedMissionList(): Observable<Mission[]> {
    return this.archivedMissionList.asObservable();
  }

  public getMissionError(): Observable<string> {
    return this.missionError.asObservable();
  }

  private setMissionList(list: Mission[]): void {
    if (!Array.isArray(list)) {
      this.missionList.next(list);
      return;
    }
    const active = list.filter(m => !this.isArchived(m));
    const archived = list.filter(m => this.isArchived(m));
    if (archived.length > 0) {
      this.archivedFromMainApi = archived;
      if (!this.archivedEndpointLoaded) {
        this.archivedMissionList.next(this.mergeArchivedLists(archived, this.archivedMissionList.getValue()));
      }
    }
    this.missionList.next(this.sortMissions(active));
  }

  /**
   * @description returns a new array sorted by IC date ascending, then departure time (HH:mm) ascending, then priority.
   */
  public sortMissions(missions: Mission[]): Mission[] {
    if (!missions) {
      return missions;
    }
    return [...missions].sort((a, b) => this.compareMissions(a, b));
  }

  private compareMissions(a: Mission, b: Mission): number {
    const dateDiff = this.compareNumbers(
      this.dateService.getIcDateSortKey(a && a.icdate),
      this.dateService.getIcDateSortKey(b && b.icdate)
    );
    if (dateDiff !== 0) {
      return dateDiff;
    }

    const timeDiff = this.compareNumbers(
      this.getDepartureTimeSortKey(a && a.departureTime),
      this.getDepartureTimeSortKey(b && b.departureTime)
    );
    if (timeDiff !== 0) {
      return timeDiff;
    }

    return this.compareNumbers(
      this.getPrioritySortKey(a && a.priority),
      this.getPrioritySortKey(b && b.priority)
    );
  }

  private getDepartureTimeSortKey(departureTime: Date | string): number {
    if (departureTime == null || departureTime === '') {
      return Infinity;
    }
    const date = new Date(departureTime);
    if (isNaN(date.getTime())) {
      return Infinity;
    }
    return date.getHours() * 60 + date.getMinutes();
  }

  private getPrioritySortKey(priority: number): number {
    if (priority == null || isNaN(Number(priority))) {
      return Infinity;
    }
    return Number(priority);
  }

  private compareNumbers(a: number, b: number): number {
    if (a === b) {
      return 0;
    }
    return a < b ? -1 : 1;
  }

  public selectMission(selected: Mission): void {
    this.selectedMission.next(selected);
  }

  public socketUpdateTrigger(): void {
    this.renewApiSubscription();
    if (this.archivedEndpointLoaded) {
      this.refreshArchivedMissions();
    }
  }

  public refreshArchivedMissions(): void {
    if (this.archivedApiSubscription) {
      this.archivedApiSubscription.unsubscribe();
    }
    this.archivedApiSubscription = this.getArchivedMissionsFromAPI().subscribe(
      (res) => {
        const list = this.extractMissionArray(res);
        this.archivedEndpointLoaded = true;
        this.archivedMissionList.next(list);
      },
      err => {
        if (err && err.status === 404) {
          this.archivedMissionList.next(
            this.mergeArchivedLists(this.archivedFromMainApi, this.archivedMissionList.getValue())
          );
          return;
        }
        console.error('Failed to load archived missions', err);
      }
    );
  }

  private renewApiSubscription(clearError = true): void {
    this.apiSubscription = this.getMissionsFromAPI().subscribe(
      (missions) => {
        if (clearError) {
          this.missionError.next(null);
        }
        this.setMissionList(missions);
      },
      err => {
        console.error('Failed to load missions', err);
        this.missionError.next(this.formatHttpError(err, 'load missions'));
      }
    );
  }

  /**
   * @description set the selected mission to NULL; this way the components will no longer detect a selected mission.
   */
  public unselectMission(): void {
    this.selectedMission.next(null);
  }

  public getSelectedMission(): Observable<Mission> {
    return this.selectedMission.asObservable();
  }

  private getMissionsFromAPI(): Observable<any> {
    return this.http.get(environment.MISSIONS.API_URL).pipe(
      map(res => {
        return res;
      })
    );
  }

  private getArchivedMissionsFromAPI(): Observable<any> {
    return this.http.get(environment.MISSIONS.API_URL + 'archived');
  }

  private extractMissionArray(res: any): Mission[] {
    if (Array.isArray(res)) {
      return res;
    }
    if (res && Array.isArray(res.missions)) {
      return res.missions;
    }
    if (res && Array.isArray(res.data)) {
      return res.data;
    }
    return [];
  }

  private mergeArchivedLists(primary: Mission[], secondary: Mission[]): Mission[] {
    const merged: Mission[] = [];
    const seenIds = new Set<string>();
    const pushUnique = (item: Mission) => {
      if (!item || !this.isArchived(item)) {
        return;
      }
      if (item._id) {
        if (seenIds.has(item._id)) {
          return;
        }
        seenIds.add(item._id);
      }
      merged.push(item);
    };
    (primary || []).forEach(pushUnique);
    (secondary || []).forEach(pushUnique);
    return merged;
  }

  public getTravelMethodKind(travelMethod: string): 'none' | 'walking' | 'portal' | 'dsv_madayag' | 'shuttle' {
    const normalized = (travelMethod || '').trim().toLowerCase();
    if (!normalized || normalized === 'none') {
      return 'none';
    }
    if (normalized === 'walking' || normalized === 'walk') {
      return 'walking';
    }
    if (normalized === 'portal') {
      return 'portal';
    }
    if (normalized === 'dsv madayag') {
      return 'dsv_madayag';
    }
    return 'shuttle';
  }

  public isShuttleTravelMethod(travelMethod: string): boolean {
    return this.getTravelMethodKind(travelMethod) === 'shuttle';
  }

  public getMissionShuttleAssignments(mission: Mission): MissionShuttleAssignment[] {
    if (!mission) {
      return [];
    }
    if (Array.isArray(mission.shuttles) && mission.shuttles.length > 0) {
      const seen = new Set<string>();
      const cleaned: MissionShuttleAssignment[] = [];
      mission.shuttles.forEach(entry => {
        if (!entry || !this.isShuttleTravelMethod(entry.shuttle)) {
          return;
        }
        const name = entry.shuttle.trim();
        const key = name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          cleaned.push({
            shuttle: name,
            pilot1: typeof entry.pilot1 === 'string' ? entry.pilot1.trim() : '',
            pilot2: typeof entry.pilot2 === 'string' ? entry.pilot2.trim() : ''
          });
        }
      });
      if (cleaned.length > 0) {
        return cleaned;
      }
    }

    if (!this.isShuttleTravelMethod(mission.shuttle)) {
      return [];
    }

    const names = mission.shuttle
      .split(/[,;]+/)
      .map(s => s.trim())
      .filter(s => this.isShuttleTravelMethod(s));
    const seenNames = new Set<string>();
    const fallback: MissionShuttleAssignment[] = [];
    names.forEach((name, idx) => {
      const key = name.toLowerCase();
      if (!seenNames.has(key)) {
        seenNames.add(key);
        fallback.push({
          shuttle: name,
          pilot1: idx === 0 && typeof mission.pilot1 === 'string' ? mission.pilot1.trim() : '',
          pilot2: idx === 0 && typeof mission.pilot2 === 'string' ? mission.pilot2.trim() : ''
        });
      }
    });
    return fallback;
  }

  public getTravelMethodDisplay(mission: Mission): string {
    if (!mission) {
      return 'none';
    }
    const assignments = this.getMissionShuttleAssignments(mission);
    if (assignments.length > 0) {
      return assignments.map(a => a.shuttle).join(', ');
    }
    return mission.shuttle || 'none';
  }

  public getReadyToDepartStatus(travelMethod: string, gatheringLocation?: string): string {
    switch (this.getTravelMethodKind(travelMethod)) {
      case 'walking':
        return 'Ready to Depart - Go to Main Entrance';
      case 'portal':
        return 'Ready to Depart - Go to Plaza';
      case 'dsv_madayag': {
        const location = (gatheringLocation || '').trim();
        return location ? `Ready to Depart - Go to ${location}` : 'Ready to Depart';
      }
      case 'shuttle':
        return 'Ready to Depart - Go to Shuttlebay';
      default:
        return 'Ready to Depart';
    }
  }

  public getBriefingStatus(time: string, location: string): string {
    return `Briefing Planned at ${(time || '').trim()} - Report to ${(location || '').trim()}`;
  }

  public getDisplayStatus(mission: Mission): string {
    if (!mission) {
      return '';
    }
    if (mission.status && mission.status.trim()) {
      return mission.status.trim();
    }
    return mission.authorised ? 'Planned' : PENDING_APPROVAL_STATUS;
  }

  public isArchived(mission: Mission): boolean {
    return Boolean(mission) && this.getDisplayStatus(mission).toLowerCase() === 'archived';
  }

  public isReturnedMoreThanOneHourAgo(mission: Mission, nowMs: number = Date.now()): boolean {
    if (!mission || this.getDisplayStatus(mission).toLowerCase() !== 'returned') {
      return false;
    }
    if (!mission.returnedTime) {
      return false;
    }
    const returnedMs = new Date(mission.returnedTime).getTime();
    if (isNaN(returnedMs)) {
      return false;
    }
    return (nowMs - returnedMs) > RETURNED_HIDE_AFTER_MS;
  }

  public updateMissionStatus(mission: Mission, status: string): Mission {
    const normalized = (status || '').trim().toLowerCase();
    const returnedTime = normalized === 'returned' ? new Date() : null;
    const updated = Object.assign(new Mission(), mission, { status, returnedTime });
    this.updateMission(updated);
    const currentList = this.missionList.getValue();
    if (Array.isArray(currentList)) {
      const nextList = currentList.map(item => (
        (updated._id && item._id === updated._id) || item === mission ? updated : item
      ));
      this.setMissionList(nextList);
    }
    return updated;
  }

  public generateMissionLogId(): string {
    const cryptoObj: any = typeof window !== 'undefined' ? window.crypto : null;
    if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
      return cryptoObj.randomUUID();
    }
    const bytes = new Uint8Array(16);
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      cryptoObj.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    // Set RFC 4122 version 4 and variant bits
    // tslint:disable-next-line:no-bitwise
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    // tslint:disable-next-line:no-bitwise
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => (b < 16 ? '0' : '') + b.toString(16)).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  public archiveMission(mission: Mission, aar: string = ''): Mission {
    const trimmedAar = typeof aar === 'string' ? aar.trim() : '';
    const archivedTime = new Date();
    const existingLogId = mission && typeof mission.missionLogId === 'string' ? mission.missionLogId.trim() : '';
    const missionLogId = existingLogId || this.generateMissionLogId();
    const updated = Object.assign(new Mission(), mission, {
      status: 'Archived',
      missionLogId,
      aar: trimmedAar,
      archivedTime
    });
    this.updateMission(updated);
    const currentList = this.missionList.getValue();
    if (Array.isArray(currentList)) {
      const nextList = currentList.filter(item => !(
        (updated._id && item._id === updated._id) || item === mission
      ));
      this.setMissionList(nextList);
    }
    const existingArchived = this.archivedMissionList.getValue() || [];
    const withoutDup = existingArchived.filter(item => !(
      (updated._id && item._id === updated._id) || item === mission
    ));
    this.archivedMissionList.next([updated, ...withoutDup]);
    const mainArchivedWithoutDup = this.archivedFromMainApi.filter(item => !(
      (updated._id && item._id === updated._id) || item === mission
    ));
    this.archivedFromMainApi = [updated, ...mainArchivedWithoutDup];
    return updated;
  }

  /** ******** FORM ********** */
  public convertFormDataToMission(formData: any, existing?: Mission): Mission {

    const departureTime = new Date();
      departureTime.setSeconds(0);
      departureTime.setMilliseconds(0);
      departureTime.setHours(formData.departureTime.split(':')[0]);
      departureTime.setMinutes(formData.departureTime.split(':')[1]);

    const rawIcDate = typeof formData.icdate === 'string' ? formData.icdate.trim() : '';
    const icdate = rawIcDate
      ? this.dateService.normalizeIcDate(rawIcDate)
      : this.dateService.getCurrentIcDateString();

    const mission = new Mission();
      mission._id = formData._id;
      mission.priority = formData.priority;
      mission.creationtimestamp = Date.now();
      mission.type = formData.type;
      mission.goal = formData.goal;
      mission.title = formData.title;
      mission.iccMissionCode = typeof formData.iccMissionCode === 'string' ? formData.iccMissionCode.trim() : '';
      mission.xo = formData.xo;
      mission.icdate = icdate;
      mission.colorcode = formData.colorcode;
      mission.authorised = formData.authorised;
      mission.authorisedby = formData.authorisedby;
      mission.departureTime = departureTime;
      const isShuttle = this.isShuttleTravelMethod(formData.shuttle);
      if (isShuttle) {
        const assignments: MissionShuttleAssignment[] = [];
        const seenShuttles = new Set<string>();
        const pushAssignment = (rawShuttle: any, rawPilot1: any, rawPilot2: any) => {
          const shuttleName = typeof rawShuttle === 'string' ? rawShuttle.trim() : '';
          if (!this.isShuttleTravelMethod(shuttleName)) {
            return;
          }
          const key = shuttleName.toLowerCase();
          if (seenShuttles.has(key)) {
            return;
          }
          seenShuttles.add(key);
          assignments.push({
            shuttle: shuttleName,
            pilot1: typeof rawPilot1 === 'string' ? rawPilot1.trim() : '',
            pilot2: typeof rawPilot2 === 'string' ? rawPilot2.trim() : ''
          });
        };

        pushAssignment(formData.shuttle, formData.pilot1, formData.pilot2);
        if (Array.isArray(formData.extraShuttles)) {
          formData.extraShuttles.forEach((extra: any) => {
            if (extra) {
              pushAssignment(extra.shuttle, extra.pilot1, extra.pilot2);
            }
          });
        }
        mission.shuttles = assignments;
        mission.shuttle = assignments.map(a => a.shuttle).join(', ');
        mission.pilot1 = assignments.length > 0 ? assignments[0].pilot1 : '';
        mission.pilot2 = assignments.length > 0 ? assignments[0].pilot2 : '';
      } else {
        mission.shuttle = formData.shuttle;
        mission.pilot1 = '';
        mission.pilot2 = '';
        mission.shuttles = [];
      }
      mission.status = this.resolveMissionStatus(formData, departureTime, existing);
      mission.missionLogId = existing && typeof existing.missionLogId === 'string' ? existing.missionLogId : undefined;
      mission.aar = existing && typeof existing.aar === 'string' ? existing.aar : '';
      mission.returnedTime = mission.status.toLowerCase() === 'returned' && existing
        ? existing.returnedTime
        : null;
      mission.archivedTime = existing && existing.archivedTime ? existing.archivedTime : null;
      mission.editcounter = 0;
      mission.delayed = false;
    return mission;
  }

  private resolveMissionStatus(formData: any, newDepartureTime: Date, existing?: Mission): string {
    if (!formData.authorised) {
      return PENDING_APPROVAL_STATUS;
    }
    if (!existing || !existing.authorised) {
      return 'Planned';
    }
    const previousTime = this.formatTimeOfDay(existing.departureTime);
    const nextTime = this.formatTimeOfDay(newDepartureTime);
    if (previousTime !== null && nextTime !== null && previousTime !== nextTime) {
      return 'Planned (time updated)';
    }
    const existingStatus = existing.status ? existing.status.trim() : '';
    if (!existingStatus) {
      return 'Planned';
    }
    if (existingStatus.indexOf('Ready to Depart') === 0) {
      if (this.getTravelMethodKind(formData.shuttle) === 'dsv_madayag'
        && this.getTravelMethodKind(existing.shuttle) === 'dsv_madayag') {
        return existingStatus;
      }
      return this.getReadyToDepartStatus(formData.shuttle);
    }
    return existingStatus;
  }

  private formatTimeOfDay(value: Date | string): string | null {
    if (value == null || value === '') {
      return null;
    }
    const date = new Date(value);
    if (isNaN(date.getTime())) {
      return null;
    }
    const hours = date.getHours() < 10 ? `0${date.getHours()}` : `${date.getHours()}`;
    const minutes = date.getMinutes() < 10 ? `0${date.getMinutes()}` : `${date.getMinutes()}`;
    return `${hours}:${minutes}`;
  }

  public createNewMission(mission: Mission): void {
    this.http.post(environment.MISSIONS.API_URL + 'new', mission).subscribe(
      data => {
        console.log(data);
        this.missionError.next(null);
        this.renewApiSubscription();
      },
      err => {
        if (err && err.status >= 200 && err.status < 300) {
          this.missionError.next(null);
          this.renewApiSubscription();
          return;
        }
        console.error('Failed to create mission', err);
        this.missionError.next(this.formatHttpError(err, 'create mission'));
        this.renewApiSubscription(false);
      }
    );
  }

  public deleteMission(mission: Mission): void {
    const payload = mission && mission._id ? { _id: mission._id } : mission;
    this.http.post(environment.MISSIONS.API_URL + 'delete', payload).subscribe(
      data => {
        console.log(data);
        if (this.isDeleteNoOpResponse(data)) {
          console.error('Delete mission matched no records', data);
          this.missionError.next('Failed to delete mission: no matching record was deleted on the server.');
          this.renewApiSubscription(false);
          return;
        }
        this.handleDeleteSuccess(mission);
      },
      err => {
        if (err && err.status >= 200 && err.status < 300) {
          this.handleDeleteSuccess(mission);
          return;
        }
        console.error('Failed to delete mission', err);
        this.missionError.next(this.formatHttpError(err, 'delete mission'));
        this.renewApiSubscription(false);
      }
    );
  }

  private isDeleteNoOpResponse(data: any): boolean {
    if (!data || typeof data !== 'object') {
      return false;
    }
    return data.deletedCount === 0 || data.n === 0 || data.ok === false;
  }

  public updateMission(mission: Mission): void {
    this.http.post(environment.MISSIONS.API_URL + 'update', mission).subscribe(
      data => {
        console.log(data);
        this.missionError.next(null);
      },
      err => {
        if (err && err.status >= 200 && err.status < 300) {
          this.missionError.next(null);
          return;
        }
        console.error('Failed to update mission', err);
        this.missionError.next(this.formatHttpError(err, 'update mission'));
      }
    );
  }

  private handleDeleteSuccess(mission: Mission): void {
    this.missionError.next(null);
    const currentList = this.missionList.getValue();
    if (Array.isArray(currentList)) {
      const nextList = currentList.filter(item => !(
        (mission && mission._id && item._id === mission._id) || item === mission
      ));
      this.setMissionList(nextList);
    }
    this.renewApiSubscription();
  }

  private formatHttpError(err: any, action: string): string {
    if (err && err.error) {
      if (typeof err.error === 'object' && typeof err.error.error === 'string' && err.error.error.trim()) {
        return `Failed to ${action}: ${err.error.error.trim()}`;
      }
      if (typeof err.error === 'object' && typeof err.error.message === 'string' && err.error.message.trim()) {
        return `Failed to ${action}: ${err.error.message.trim()}`;
      }
    }
    if (err && err.status) {
      const statusText = err.statusText ? ` ${err.statusText}` : '';
      return `Failed to ${action} (HTTP ${err.status}${statusText}).`;
    }
    return `Failed to ${action}. Check backend connectivity.`;
  }

}
