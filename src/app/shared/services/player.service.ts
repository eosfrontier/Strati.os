import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, from, of } from 'rxjs';
import { catchError, map, mergeMap, shareReplay, switchMap, toArray } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface EventPlayer {
  id: string;
  name: string;
}

export interface CharacterSkillEntry {
  name: string;
  group: string;
  level: number;
  isImplant: boolean;
  source?: string;
}

export interface QualifiedPilot {
  id: string;
  name: string;
  viaImplant: boolean;
}

const MAX_CONCURRENT_SKILL_REQUESTS = 6;

@Injectable({
  providedIn: 'root'
})
export class PlayerService {

  private cachedPlayers: EventPlayer[] = null;
  private inFlightPlayers$: Observable<EventPlayer[]> = null;
  private skillCache: Map<string, CharacterSkillEntry[]> = new Map();
  private inFlightSkills: Map<string, Observable<CharacterSkillEntry[]>> = new Map();

  constructor(private http: HttpClient) { }

  public getPlayers(forceRefresh = false): Observable<EventPlayer[]> {
    if (!forceRefresh && this.cachedPlayers !== null) {
      return of(this.cachedPlayers);
    }
    if (!forceRefresh && this.inFlightPlayers$) {
      return this.inFlightPlayers$;
    }

    const token = environment.EVENT_PLAYERS.TOKEN ? environment.EVENT_PLAYERS.TOKEN.trim() : '';
    const headers = token ? new HttpHeaders({ token }) : new HttpHeaders();

    this.inFlightPlayers$ = this.http.get<any>(environment.EVENT_PLAYERS.API_URL, { headers }).pipe(
      map(res => {
        const players = this.extractPlayers(res);
        this.cachedPlayers = players;
        this.inFlightPlayers$ = null;
        return players;
      }),
      catchError(err => {
        this.inFlightPlayers$ = null;
        console.error('Failed to load current event players from Orthanc', err);
        return of([]);
      }),
      shareReplay(1)
    );

    return this.inFlightPlayers$;
  }

  public getPlayerNames(forceRefresh = false): Observable<string[]> {
    return this.getPlayers(forceRefresh).pipe(
      map(players => players.map(player => player.name))
    );
  }

  public getPlayerByName(name: string): Observable<EventPlayer | null> {
    const normalized = (name || '').trim().toLowerCase();
    if (!normalized) {
      return of(null);
    }
    return this.getPlayers().pipe(
      map(players => players.find(player => player.name.toLowerCase() === normalized) || null)
    );
  }

  public getCharacterSkills(characterId: number | string): Observable<CharacterSkillEntry[]> {
    const id = characterId !== null && characterId !== undefined ? String(characterId).trim() : '';
    if (!id) {
      return of([]);
    }
    if (this.skillCache.has(id)) {
      return of(this.skillCache.get(id));
    }
    if (this.inFlightSkills.has(id)) {
      return this.inFlightSkills.get(id);
    }

    const token = environment.CHAR_SKILLS.TOKEN ? environment.CHAR_SKILLS.TOKEN.trim() : '';
    const headerMap: { [key: string]: string } = { id };
    if (token) {
      headerMap.token = token;
    }

    const req$ = this.http.get<any>(environment.CHAR_SKILLS.API_URL, {
      headers: new HttpHeaders(headerMap)
    }).pipe(
      map(res => {
        const entries = this.extractCharacterSkills(res);
        this.skillCache.set(id, entries);
        this.inFlightSkills.delete(id);
        return entries;
      }),
      catchError(err => {
        this.inFlightSkills.delete(id);
        if (err && err.status === 404) {
          // Figurant character rejected by endpoint guard; cache empty so it is not re-queried.
          this.skillCache.set(id, []);
        } else {
          console.error(`Failed to load skills for character ${id}`, err);
        }
        return of([]);
      }),
      shareReplay(1)
    );

    this.inFlightSkills.set(id, req$);
    return req$;
  }

  public getQualifiedPilots(requiredSkills: string[]): Observable<QualifiedPilot[]> {
    const normalizedRequired = (requiredSkills || [])
      .map(s => (s || '').trim().toLowerCase())
      .filter(s => Boolean(s) && s !== 'none');

    return this.getPlayers().pipe(
      switchMap(players => {
        if (!players || players.length === 0) {
          return of([]);
        }
        if (normalizedRequired.length === 0) {
          return of(players.map(p => ({ id: p.id, name: p.name, viaImplant: false })));
        }

        const playersWithId = players.filter(p => Boolean(p.id));
        if (playersWithId.length === 0) {
          return of([]);
        }

        return from(playersWithId).pipe(
          mergeMap(
            player => this.getCharacterSkills(player.id).pipe(
              map(entries => {
                const evaluation = this.evaluateQualification(entries, normalizedRequired);
                return evaluation.qualified
                  ? { id: player.id, name: player.name, viaImplant: evaluation.viaImplant }
                  : null;
              })
            ),
            MAX_CONCURRENT_SKILL_REQUESTS
          ),
          toArray(),
          map(results => results
            .filter((pilot): pilot is QualifiedPilot => Boolean(pilot))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
          )
        );
      })
    );
  }

  public clearCache(): void {
    this.cachedPlayers = null;
    this.inFlightPlayers$ = null;
    this.skillCache.clear();
    this.inFlightSkills.clear();
  }

  private evaluateQualification(
    entries: CharacterSkillEntry[],
    normalizedRequired: string[]
  ): { qualified: boolean; viaImplant: boolean } {
    let usedImplant = false;

    for (const req of normalizedRequired) {
      const hasNativeSkill = entries.some(entry =>
        !entry.isImplant && (
          entry.name.toLowerCase() === req || entry.group.toLowerCase() === req
        )
      );
      if (hasNativeSkill) {
        continue;
      }

      const hasImplantSkill = entries.some(entry =>
        entry.isImplant && (
          entry.name.toLowerCase() === req
          || (req.length >= 3 && entry.name.toLowerCase().indexOf(req) !== -1)
        )
      );
      if (hasImplantSkill) {
        usedImplant = true;
        continue;
      }

      return { qualified: false, viaImplant: false };
    }

    return { qualified: true, viaImplant: usedImplant };
  }

  private extractPlayers(raw: any): EventPlayer[] {
    let parsed = raw;
    if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        console.error('Failed to parse Orthanc players JSON response', err);
        return [];
      }
    }
    if (!Array.isArray(parsed)) {
      return [];
    }

    const seen = new Set<string>();
    const players: EventPlayer[] = [];

    parsed.forEach(record => {
      if (!record || typeof record !== 'object') {
        return;
      }
      // Endpoint does not filter by sheet_status; skip deleted character sheets.
      const sheetStatus = typeof record.sheet_status === 'string' ? record.sheet_status.trim().toLowerCase() : '';
      const status = typeof record.status === 'string' ? record.status.trim().toLowerCase() : '';
      if (sheetStatus === 'deleted' || status === 'deleted') {
        return;
      }
      const name = typeof record.character_name === 'string' ? record.character_name.trim() : '';
      if (!name) {
        return;
      }
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        const rawId = record.characterID !== undefined && record.characterID !== null ? record.characterID : record.id;
        const id = rawId !== undefined && rawId !== null ? String(rawId).trim() : '';
        players.push({ id, name });
      }
    });

    return players.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }

  private extractCharacterSkills(raw: any): CharacterSkillEntry[] {
    let parsed = raw;
    if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        console.error('Failed to parse Orthanc character skills JSON response', err);
        return [];
      }
    }
    if (!Array.isArray(parsed)) {
      return [];
    }

    const entries: CharacterSkillEntry[] = [];
    parsed.forEach(group => {
      if (!group || typeof group !== 'object') {
        return;
      }
      const groupName = typeof group.name === 'string' ? group.name.trim() : '';
      const subSkills = Array.isArray(group.sub_skills) ? group.sub_skills : [];
      subSkills.forEach((sub: any) => {
        if (!sub || typeof sub !== 'object') {
          return;
        }
        const subName = typeof sub.name === 'string' ? sub.name.trim() : '';
        if (!subName) {
          return;
        }
        const source = typeof sub.source === 'string' && sub.source.trim() ? sub.source.trim() : undefined;
        entries.push({
          name: subName,
          group: groupName,
          level: typeof sub.level === 'number' ? sub.level : Number(sub.level) || 0,
          isImplant: Boolean(source),
          source
        });
      });
    });

    return entries;
  }
}
