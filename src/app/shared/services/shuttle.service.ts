import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, Subscription, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Shuttle, ShuttleClass, FLYABLE_SHUTTLE_STATES, SHUTTLE_STATUS_OPTIONS } from '../models/shuttle';
import { environment } from '../../../environments/environment';


export interface ShuttleAssignment {
  assignedToId?: string | null;
  assignedToName?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class ShuttleService {

  apiSubscription: Subscription;
  shuttleList: BehaviorSubject<Shuttle[]> = new BehaviorSubject([]);
  selectedShuttle: BehaviorSubject<Shuttle> = new BehaviorSubject(null);
  shuttleError: BehaviorSubject<string> = new BehaviorSubject(null);
  private skillNameCache: Map<string, string> = new Map();

  constructor(private http: HttpClient) {
    this.renewApiSubscription();
  }

  public getShuttleList(): Observable<Shuttle[]> {
    return this.shuttleList.asObservable();
  }

  public getShuttleError(): Observable<string> {
    return this.shuttleError.asObservable();
  }

  public selectShuttle(selected: Shuttle): void {
    this.selectedShuttle.next(selected);
  }

  public unselectShuttle(): void {
    this.selectedShuttle.next(null);
  }

  public getSelectedShuttle(): Observable<Shuttle> {
    return this.selectedShuttle.asObservable();
  }

  public refreshShuttles(): void {
    this.renewApiSubscription();
  }

  public getShuttleClasses(): Observable<ShuttleClass[]> {
    return this.http.get<ShuttleClass[]>(environment.SHUTTLE.API_URL, {
      headers: this.authHeaders({ getClasses: 'true' })
    }).pipe(
      map(res => {
        const parsed = typeof res === 'string' ? this.safeJsonParse(res) : res;
        return Array.isArray(parsed) ? parsed : [];
      })
    );
  }

  public extractSkillIds(shuttleClass: ShuttleClass): string[] {
    if (!shuttleClass) {
      return [];
    }
    const fromId = this.parseNumericIdList(shuttleClass.required_skill_id);
    const fromSkill = this.parseNumericIdList(shuttleClass.required_skill);
    if (fromId.length === 0) {
      return fromSkill;
    }
    if (fromSkill.length === 0) {
      return fromId;
    }
    return Array.from(new Set([...fromId, ...fromSkill]));
  }

  public getSkillNameById(skillId: number | string): Observable<string | null> {
    const id = skillId !== null && skillId !== undefined ? String(skillId).trim() : '';
    if (!id) {
      return of(null);
    }
    if (this.skillNameCache.has(id)) {
      return of(this.skillNameCache.get(id));
    }
    return this.http.get<any>(environment.SKILL.API_URL, {
      headers: this.authHeaders({ skill_id: id }, environment.SKILL.TOKEN)
    }).pipe(
      map(res => {
        const parsed = typeof res === 'string' ? this.safeJsonParse(res) : res;
        const record = Array.isArray(parsed) ? parsed[0] : parsed;
        const name = record && record.name ? String(record.name).trim() : null;
        if (name) {
          this.skillNameCache.set(id, name);
        }
        return name;
      })
    );
  }

  public getSkillNamesForClass(shuttleClass: ShuttleClass): Observable<string[]> {
    const ids = this.extractSkillIds(shuttleClass);
    if (ids.length === 0) {
      return of([]);
    }
    return forkJoin(
      ids.map(id => this.getSkillNameById(id).pipe(catchError(() => of(null))))
    ).pipe(
      map(names => names.filter((name): name is string => Boolean(name)))
    );
  }

  public getRequiredSkillNames(shuttle: Pick<Shuttle, 'required_skill' | 'required_skill_id'>): Observable<string[]> {
    if (!shuttle) {
      return of([]);
    }
    const rawSkill = typeof shuttle.required_skill === 'string' ? shuttle.required_skill.trim() : '';
    const numericFromSkill = this.parseNumericIdList(rawSkill);
    if (rawSkill && numericFromSkill.length === 0) {
      // Split only on commas/semicolons so bilingual skill names like "Balance / Vliegbrevet" stay intact.
      const names = rawSkill
        .split(/[,;]+/)
        .map(part => part.trim())
        .filter(part => Boolean(part) && part.toLowerCase() !== 'none');
      return of(names);
    }

    const ids = numericFromSkill.length > 0
      ? numericFromSkill
      : this.parseNumericIdList(shuttle.required_skill_id);
    if (ids.length === 0) {
      return of([]);
    }
    return forkJoin(
      ids.map(id => this.getSkillNameById(id).pipe(catchError(() => of(null))))
    ).pipe(
      map(names => names.filter((name): name is string => Boolean(name)))
    );
  }

  public convertFormDataToShuttle(
    formData: any,
    existing?: Shuttle,
    selectedClass?: ShuttleClass,
    resolvedRequiredSkill?: string
  ): Shuttle {
    const shuttle = new Shuttle();
    const id = formData.id || (existing ? existing.id : undefined);
    if (id) {
      shuttle.id = String(id);
    }
    shuttle.name = (formData.name || '').trim();
    shuttle.serial_number = (formData.serial_number || '').trim();
    shuttle.class = selectedClass ? selectedClass.name : (formData.class || '').trim();
    const base = (formData.base || '').trim();
    if (base) {
      shuttle.base = base;
    }
    shuttle.state = (formData.state || '').trim();
    shuttle.status_name = (formData.status_name || '').trim();
    // Omit numeric `status` and `operable` when `state` is present so Orthanc resolves them
    // from its lookup tables without triggering paired-field conflict 400 errors (e.g. Destroyed = -1).
    if (!shuttle.state && formData.operable !== undefined && formData.operable !== null) {
      shuttle.operable = formData.operable ? '1' : '0';
    }

    if (selectedClass) {
      shuttle.class_id = selectedClass.id !== null && selectedClass.id !== undefined ? String(selectedClass.id) : undefined;
      shuttle.type = selectedClass.type || '';
      shuttle.capacity = selectedClass.capacity !== null && selectedClass.capacity !== undefined
        ? String(selectedClass.capacity)
        : '';
      shuttle.armor = selectedClass.armor !== undefined ? selectedClass.armor : null;
      shuttle.required_skill = resolvedRequiredSkill || selectedClass.required_skill || '';
      if (this.isPositiveIntString(selectedClass.required_skill_id)) {
        shuttle.required_skill_id = String(selectedClass.required_skill_id).trim();
      }
    } else if (existing) {
      if (!shuttle.class || shuttle.class.toLowerCase() === (existing.class || '').trim().toLowerCase()) {
        shuttle.class_id = existing.class_id;
      }
      shuttle.type = existing.type;
      shuttle.capacity = existing.capacity;
      shuttle.armor = existing.armor;
      shuttle.required_skill = existing.required_skill;
      if (this.isPositiveIntString(existing.required_skill_id)) {
        shuttle.required_skill_id = String(existing.required_skill_id).trim();
      }
    }

    if (existing) {
      shuttle.assigned_to_name = existing.assigned_to_name;
      shuttle.assigned_to_id = existing.assigned_to_id;
    }

    return shuttle;
  }

  public createNewShuttle(shuttle: Shuttle): void {
    this.http.post(environment.SHUTTLE.API_URL, shuttle, {
      headers: this.authHeaders({ 'Content-Type': 'application/json' })
    }).subscribe(
      () => {
        this.shuttleError.next(null);
        this.renewApiSubscription();
      },
      err => {
        console.error('Failed to create shuttle', err);
        this.shuttleError.next(this.formatHttpError(err, 'create shuttle'));
      }
    );
  }

  public updateShuttle(shuttle: Shuttle): void {
    if (!shuttle || !shuttle.id) {
      return;
    }
    this.http.put(
      `${environment.SHUTTLE.API_URL}${encodeURIComponent(shuttle.id)}`,
      shuttle,
      { headers: this.authHeaders({ 'Content-Type': 'application/json' }) }
    ).subscribe(
      () => {
        this.shuttleError.next(null);
        this.renewApiSubscription();
      },
      err => {
        console.error('Failed to update shuttle', err);
        this.shuttleError.next(this.formatHttpError(err, 'update shuttle'));
      }
    );
  }

  public isShuttleDeleted(shuttle: Pick<Shuttle, 'status' | 'status_name'>): boolean {
    if (!shuttle) {
      return false;
    }
    const statusName = (shuttle.status_name || '').trim().toLowerCase();
    const statusCode = shuttle.status !== undefined && shuttle.status !== null ? String(shuttle.status).trim() : '';
    return statusName === 'deleted' || statusCode === '-999';
  }

  public isShuttleFlyable(shuttle: Pick<Shuttle, 'state'>): boolean {
    if (!shuttle || !shuttle.state) {
      return false;
    }
    const normalized = shuttle.state.trim().toLowerCase();
    return FLYABLE_SHUTTLE_STATES.some(s => s.toLowerCase() === normalized);
  }

  public isShuttleSelectableForMission(shuttle: Shuttle): boolean {
    if (!shuttle) {
      return false;
    }
    return this.isShuttleFlyable(shuttle);
  }

  public updateShuttleStatus(
    shuttle: Shuttle,
    statusName: string,
    stateOverride?: string,
    assignment?: ShuttleAssignment
  ): void {
    if (!shuttle || !shuttle.id) {
      return;
    }
    const trimmed = (statusName || '').trim();
    const matched = SHUTTLE_STATUS_OPTIONS.find(
      name => name.toLowerCase() === trimmed.toLowerCase()
    );
    const nextName = matched || trimmed;
    const updated = Object.assign(new Shuttle(), shuttle, {
      status_name: nextName
    });
    // Omit numeric `status` so Orthanc resolves it authoritatively from `status_name`.
    delete updated.status;
    if (stateOverride !== undefined) {
      updated.state = stateOverride.trim();
      // Omit `operable` so Orthanc derives -1/0/1 from `esb_shuttle_conditions`.
      delete updated.operable;
    }
    if (assignment) {
      if (assignment.assignedToId && this.isPositiveIntString(assignment.assignedToId)) {
        updated.assigned_to_id = String(assignment.assignedToId).trim();
        // Omit companion field to prevent Orthanc 400 paired-field conflict with stale name.
        delete updated.assigned_to_name;
      } else if (assignment.assignedToName && assignment.assignedToName.trim()) {
        updated.assigned_to_name = assignment.assignedToName.trim();
        delete updated.assigned_to_id;
      } else if (assignment.assignedToId === null || assignment.assignedToName === null) {
        updated.assigned_to_id = null;
        updated.assigned_to_name = null;
      }
    }
    this.sanitizeReadOnlySkillId(updated);
    this.updateShuttle(updated);
  }

  public updateShuttleState(shuttle: Shuttle, stateName: string): void {
    if (!shuttle || !shuttle.id) {
      return;
    }
    const nextState = (stateName || '').trim();
    const updated = Object.assign(new Shuttle(), shuttle, {
      state: nextState
    });
    // Omit `operable` so Orthanc derives -1/0/1 from `esb_shuttle_conditions`.
    delete updated.operable;
    this.sanitizeReadOnlySkillId(updated);
    this.updateShuttle(updated);
  }

  public findShuttleByName(name: string): Shuttle | null {
    const normalized = (name || '').trim().toLowerCase();
    if (!normalized) {
      return null;
    }
    const list = this.shuttleList.getValue() || [];
    return list.find(s => (s.name || '').trim().toLowerCase() === normalized) || null;
  }

  public formatShuttleOptionLabel(shuttle: Shuttle): string {
    if (!shuttle) {
      return '';
    }
    const details: string[] = [];
    if (shuttle.type && shuttle.type.trim()) {
      details.push(shuttle.type.trim());
    }
    if (shuttle.capacity !== null && shuttle.capacity !== undefined && String(shuttle.capacity).trim() !== '') {
      details.push(`Capacity ${String(shuttle.capacity).trim()}`);
    }
    const baseLabel = details.length > 0 ? `${shuttle.name} (${details.join(' - ')})` : shuttle.name;
    if (shuttle.state && !this.isShuttleFlyable(shuttle)) {
      return `${baseLabel} [${shuttle.state.trim()}]`;
    }
    return baseLabel;
  }

  private isPositiveIntString(value: any): boolean {
    if (value === null || value === undefined) {
      return false;
    }
    return /^[1-9]\d*$/.test(String(value).trim());
  }

  private sanitizeReadOnlySkillId(shuttle: Shuttle): void {
    if (shuttle.required_skill_id !== undefined && shuttle.required_skill_id !== null
      && !this.isPositiveIntString(shuttle.required_skill_id)) {
      delete shuttle.required_skill_id;
    }
  }

  public deleteShuttle(shuttle: Shuttle): void {
    if (!shuttle || !shuttle.id) {
      return;
    }
    this.http.delete(
      `${environment.SHUTTLE.API_URL}${encodeURIComponent(shuttle.id)}`,
      { headers: this.authHeaders() }
    ).subscribe(
      () => {
        const selected = this.selectedShuttle.getValue();
        if (selected && selected.id === shuttle.id) {
          this.unselectShuttle();
        }
        this.shuttleError.next(null);
        this.renewApiSubscription();
      },
      err => {
        console.error('Failed to delete shuttle', err);
        this.shuttleError.next(this.formatHttpError(err, 'delete shuttle'));
      }
    );
  }

  private authHeaders(extra: { [key: string]: string } = {}, tokenOverride?: string): HttpHeaders {
    const rawToken = tokenOverride !== undefined ? tokenOverride : environment.SHUTTLE.TOKEN;
    const token = rawToken ? rawToken.trim() : '';
    const headerMap: { [key: string]: string } = { ...extra };
    if (token) {
      headerMap.token = token;
    }
    return new HttpHeaders(headerMap);
  }

  private parseNumericIdList(value: any): string[] {
    if (value === null || value === undefined || value === '') {
      return [];
    }
    const parts = Array.isArray(value)
      ? value.map(v => String(v).trim()).filter(Boolean)
      : String(value).split(/[,;/|\s]+/).map(v => v.trim()).filter(Boolean);

    if (parts.length === 0 || !parts.every(part => /^\d+$/.test(part))) {
      return [];
    }

    const seen = new Set<string>();
    const ids: string[] = [];
    parts.forEach(part => {
      if (part !== '0' && !seen.has(part)) {
        seen.add(part);
        ids.push(part);
      }
    });
    return ids;
  }

  private safeJsonParse(raw: string): any {
    try {
      return JSON.parse(raw);
    } catch (err) {
      console.error('Failed to parse Orthanc JSON response', err);
      return null;
    }
  }

  private extractApiErrorMessage(err: any): string | null {
    if (!err || err.error === undefined || err.error === null) {
      return null;
    }
    let body = err.error;
    if (typeof body === 'string') {
      const trimmed = body.trim();
      if (!trimmed) {
        return null;
      }
      if (trimmed.startsWith('{') || trimmed.startsWith('"')) {
        try {
          body = JSON.parse(trimmed);
        } catch {
          return trimmed;
        }
      } else {
        return trimmed;
      }
    }
    if (typeof body === 'string') {
      return body.trim() || null;
    }
    if (body && typeof body.error === 'string' && body.error.trim()) {
      return body.error.trim();
    }
    return null;
  }

  private formatHttpError(err: any, action: string): string {
    if (err && err.status === 401) {
      return 'Unauthorized (401): invalid or missing Orthanc API token.';
    }
    const apiMessage = this.extractApiErrorMessage(err);
    if (err && err.status === 400) {
      return apiMessage
        ? `Bad request (400): ${apiMessage}`
        : `Invalid request (400) while attempting to ${action}.`;
    }
    if (err && err.status === 404) {
      return apiMessage
        ? `Not found (404): ${apiMessage}`
        : `Not found (404) while attempting to ${action}.`;
    }
    return apiMessage
      ? `Failed to ${action}: ${apiMessage}`
      : `Failed to ${action}. Please verify connectivity to Orthanc.`;
  }

  private setShuttleList(list: any = []): void {
    const _shuttles: Shuttle[] = [];

    if (list) {
      const parsedList = typeof list === 'string' ? this.safeJsonParse(list) : list;
      if (parsedList === null) {
        return;
      }

      if (Array.isArray(parsedList)) {
        parsedList.forEach((shuttle) => {
          const _shuttle = new Shuttle();
          _shuttle.id = shuttle.id !== null && shuttle.id !== undefined ? String(shuttle.id) : shuttle.id;
          _shuttle.name = shuttle.name;
          _shuttle.serial_number = shuttle.serial_number;
          _shuttle.class = shuttle.class;
          _shuttle.class_id = shuttle.class_id !== null && shuttle.class_id !== undefined
            ? String(shuttle.class_id)
            : shuttle.class_id;
          _shuttle.type = shuttle.type;
          _shuttle.capacity = shuttle.capacity !== null && shuttle.capacity !== undefined
            ? String(shuttle.capacity)
            : shuttle.capacity;
          _shuttle.armor = shuttle.armor;
          _shuttle.base = shuttle.base;
          _shuttle.state = shuttle.state;
          _shuttle.operable = shuttle.operable !== null && shuttle.operable !== undefined
            ? String(shuttle.operable)
            : shuttle.operable;
          _shuttle.status_name = shuttle.status_name;
          _shuttle.status = shuttle.status !== null && shuttle.status !== undefined
            ? String(shuttle.status)
            : shuttle.status;
          _shuttle.assigned_to_name = shuttle.assigned_to_name;
          _shuttle.assigned_to_id = shuttle.assigned_to_id;
          _shuttle.required_skill = shuttle.required_skill;
          _shuttle.required_skill_id = shuttle.required_skill_id !== null && shuttle.required_skill_id !== undefined
            ? String(shuttle.required_skill_id)
            : shuttle.required_skill_id;
          _shuttles.push(_shuttle);
        });
      }
    }

    this.shuttleList.next(_shuttles);
    this.updateShuttleIfSelected(_shuttles);
  }

  private updateShuttleIfSelected(shuttles: Shuttle[]): void {
    const current = this.selectedShuttle.getValue();
    if (current) {
      const updated = shuttles.find(s => String(s.id) === String(current.id));
      if (updated) {
        this.selectShuttle(updated);
      }
    }
  }

  private getShuttlesFromAPI(): Observable<any> {
    const httpOptions: object = {
      headers: this.authHeaders({ getAll: 'true' }),
      responseType: 'text'
    };

    return this.http.get(environment.SHUTTLE.API_URL, httpOptions).pipe(map(res => res));
  }

  private renewApiSubscription(): void {
    if (this.apiSubscription) {
      this.apiSubscription.unsubscribe();
    }
    this.apiSubscription = this.getShuttlesFromAPI().subscribe(
      (shuttles) => {
        this.shuttleError.next(null);
        this.setShuttleList(shuttles);
      },
      (err) => {
        if (err && err.status === 404) {
          this.shuttleError.next(null);
          this.setShuttleList([]);
          return;
        }
        console.error('Failed to load shuttles', err);
        this.shuttleError.next(this.formatHttpError(err, 'load shuttles'));
      }
    );
  }
}
