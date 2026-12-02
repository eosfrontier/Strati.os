import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class PlayerService {

  private cachedNames: string[] = null;
  private inFlight$: Observable<string[]> = null;

  constructor(private http: HttpClient) { }

  public getPlayerNames(forceRefresh = false): Observable<string[]> {
    if (!forceRefresh && this.cachedNames !== null) {
      return of(this.cachedNames);
    }
    if (!forceRefresh && this.inFlight$) {
      return this.inFlight$;
    }

    const token = environment.EVENT_PLAYERS.TOKEN ? environment.EVENT_PLAYERS.TOKEN.trim() : '';
    const headers = token ? new HttpHeaders({ token }) : new HttpHeaders();

    this.inFlight$ = this.http.get<any>(environment.EVENT_PLAYERS.API_URL, { headers }).pipe(
      map(res => {
        const names = this.extractCharacterNames(res);
        this.cachedNames = names;
        this.inFlight$ = null;
        return names;
      }),
      catchError(err => {
        this.inFlight$ = null;
        console.error('Failed to load current event players from Orthanc', err);
        return of([]);
      }),
      shareReplay(1)
    );

    return this.inFlight$;
  }

  public clearCache(): void {
    this.cachedNames = null;
    this.inFlight$ = null;
  }

  private extractCharacterNames(raw: any): string[] {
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
    const names: string[] = [];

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
        names.push(name);
      }
    });

    return names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  }
}
