import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { PlayerService, QualifiedPilot } from './player.service';
import { environment } from '../../../environments/environment';

describe('Service: PlayerService', () => {
  let service: PlayerService;
  let httpMock: HttpTestingController;
  let originalToken: string;
  let originalCharSkillsToken: string;

  beforeEach(() => {
    originalToken = environment.EVENT_PLAYERS.TOKEN;
    originalCharSkillsToken = environment.CHAR_SKILLS.TOKEN;
    environment.EVENT_PLAYERS.TOKEN = 'test-event-token';
    environment.CHAR_SKILLS.TOKEN = 'test-skills-token';

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [PlayerService]
    });

    service = TestBed.inject(PlayerService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    environment.EVENT_PLAYERS.TOKEN = originalToken;
    environment.CHAR_SKILLS.TOKEN = originalCharSkillsToken;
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

  it('should filter qualified pilots by native skills and active implants and handle 404 figurants', () => {
    let pilots: QualifiedPilot[];
    service.getQualifiedPilots(['Balance / Vliegbrevet', 'Dynamic Entry']).subscribe(res => pilots = res);

    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush([
      { characterID: '10', character_name: 'Alice Native', sheet_status: 'active' },
      { characterID: '20', character_name: 'Bob Implant', sheet_status: 'active' },
      { characterID: '30', character_name: 'Cara Partial', sheet_status: 'active' },
      { characterID: '40', character_name: 'Dan Figurant', sheet_status: 'active' }
    ]);

    const req10 = httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '10');
    expect(req10.request.headers.get('token')).toEqual('test-skills-token');
    req10.flush([
      {
        name: 'piloting',
        level: 3,
        specialty: false,
        sub_skills: [
          { name: 'Balance / Vliegbrevet', level: 1 },
          { name: 'Dynamic Entry', level: 2 }
        ]
      }
    ]);

    const req20 = httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '20');
    req20.flush([
      {
        name: 'piloting',
        level: 1,
        specialty: false,
        sub_skills: [
          { name: 'Balance / Vliegbrevet', level: 1 },
          { name: 'Cybernetic: Dynamic Entry', level: 2, source: 'cybernetic' }
        ]
      }
    ]);

    const req30 = httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '30');
    req30.flush([
      {
        name: 'piloting',
        level: 1,
        specialty: false,
        sub_skills: [{ name: 'Balance / Vliegbrevet', level: 1 }]
      }
    ]);

    const req40 = httpMock.expectOne(r => r.url === environment.CHAR_SKILLS.API_URL && r.headers.get('id') === '40');
    req40.flush({ error: 'No active player character found', status: 404 }, { status: 404, statusText: 'Not Found' });

    expect(pilots).toEqual([
      { id: '10', name: 'Alice Native', viaImplant: false },
      { id: '20', name: 'Bob Implant', viaImplant: true }
    ]);

    // Subsequent call uses cached character skills (including cached 404 figurant) with zero HTTP calls
    let cachedSingle: QualifiedPilot[];
    service.getQualifiedPilots(['Balance / Vliegbrevet']).subscribe(res => cachedSingle = res);
    expect(cachedSingle.map(p => p.name)).toEqual(['Alice Native', 'Bob Implant', 'Cara Partial']);
  });

  it('should return all active players without querying skills when shuttle has no required skill', () => {
    let pilots: QualifiedPilot[];
    service.getQualifiedPilots([]).subscribe(res => pilots = res);

    httpMock.expectOne(environment.EVENT_PLAYERS.API_URL).flush([
      { characterID: '1', character_name: 'Cmdr. Alex Vance', sheet_status: 'active' }
    ]);
    expect(pilots).toEqual([{ id: '1', name: 'Cmdr. Alex Vance', viaImplant: false }]);
  });
});
