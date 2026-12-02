import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { PlayerService } from './player.service';
import { environment } from '../../../environments/environment';

describe('Service: PlayerService', () => {
  let service: PlayerService;
  let httpMock: HttpTestingController;
  let originalToken: string;

  beforeEach(() => {
    originalToken = environment.EVENT_PLAYERS.TOKEN;
    environment.EVENT_PLAYERS.TOKEN = 'test-event-token';

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [PlayerService]
    });

    service = TestBed.inject(PlayerService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    environment.EVENT_PLAYERS.TOKEN = originalToken;
    httpMock.verify();
  });

  it('should GET current event players with token header, extract/sort active character_name values, and cache', () => {
    let result: string[];
    service.getPlayerNames().subscribe(names => result = names);

    const req = httpMock.expectOne(environment.EVENT_PLAYERS.API_URL);
    expect(req.request.method).toEqual('GET');
    expect(req.request.headers.get('token')).toEqual('test-event-token');
    req.flush([
      { characterID: '2', character_name: 'Sergei Konstantinova', sheet_status: 'active', status: 'active' },
      { characterID: '1', character_name: 'Cmdr. Alex Vance', sheet_status: 'active', status: 'active' },
      { characterID: '3', character_name: 'cmdr. alex vance', sheet_status: 'active', status: 'active' },
      { characterID: '4', character_name: 'Deleted Sheet', sheet_status: 'deleted', status: 'active' },
      { characterID: '5', character_name: 'Deleted Status', sheet_status: 'active', status: 'deleted' },
      { characterID: '6', character_name: '   ', sheet_status: 'active' }
    ]);

    expect(result).toEqual(['Cmdr. Alex Vance', 'Sergei Konstantinova']);

    // Subsequent call uses cached result with no new HTTP request
    let cached: string[];
    service.getPlayerNames().subscribe(names => cached = names);
    expect(cached).toEqual(['Cmdr. Alex Vance', 'Sergei Konstantinova']);
  });

  it('should return an empty list on 500 or 401 without caching the failure', () => {
    let first: string[];
    service.getPlayerNames().subscribe(names => first = names);
    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush(
      'SQL syntax error',
      { status: 500, statusText: 'Internal Server Error' }
    );
    expect(first).toEqual([]);

    // Next call retries because failures are not cached
    let second: string[];
    service.getPlayerNames().subscribe(names => second = names);
    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush([
      { characterID: '9', character_name: 'Lt. Mira Solis', sheet_status: 'active' }
    ]);
    expect(second).toEqual(['Lt. Mira Solis']);
  });

  it('should omit the token header when no token is configured', () => {
    environment.EVENT_PLAYERS.TOKEN = '';

    let result: string[];
    service.getPlayerNames().subscribe(names => result = names);
    const req = httpMock.expectOne(environment.EVENT_PLAYERS.API_URL);
    expect(req.request.headers.has('token')).toBeFalsy();
    req.flush([]);
    expect(result).toEqual([]);
  });
});
