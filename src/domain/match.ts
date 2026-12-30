import type {
  BatterState,
  BowlerState,
  GraphicKey,
  InningsState,
  MatchEvent,
  MatchState,
  Player,
  PointsRow,
  Team,
} from './types';
import { crestById, portraitDataUrl } from './assets';

const ROLES: Player['role'][] = [
  'Batter',
  'Batter',
  'Batter',
  'Wicketkeeper',
  'All-rounder',
  'All-rounder',
  'Bowler',
  'Bowler',
  'Bowler',
  'Bowler',
  'All-rounder',
];

const FIRST = [
  ['Arjun', 'Rehan'],
  ['Malik', 'Sarwar'],
  ['Rowan', 'Vale'],
  ['Sloane', 'Meyer'],
  ['Kade', 'Brookes'],
  ['Vance', 'Okoro'],
  ['Rafiq', 'Haddad'],
  ["O'Connor", 'Pike'],
  ['Dev', 'Rathore'],
  ['Noah', 'Fenn'],
  ['Ishan', 'Kale'],
  ['Zane', 'Mercer'],
  ['Tariq', 'Bakht'],
  ['Elliot', 'Stone'],
  ['Aarav', 'Menon'],
  ['Luca', 'Duarte'],
  ['Samir', 'Qureshi'],
  ['Finn', 'Harlow'],
  ['Rehan', 'Aziz'],
  ['Cole', 'Voss'],
  ['Nikhil', 'Bose'],
  ['Milo', 'Grant'],
];

function roster(teamId: string, offset: number, crestSeed: number): Player[] {
  return Array.from({ length: 11 }, (_, i) => {
    const [first, last] = FIRST[(offset + i) % FIRST.length];
    const role = ROLES[i];
    return {
      id: `${teamId}-p${i + 1}`,
      name: `${first} ${last}`,
      shortName: `${first[0]} ${last}`,
      teamId,
      role,
      country: i % 3 === 0 ? 'Overseas' : 'Domestic',
      battingStyle: i % 4 === 1 ? 'Left hand' : 'Right hand',
      bowlingStyle: role === 'Bowler' ? (i % 2 ? 'Left-arm fast' : 'Right-arm fast') : 'Right-arm offbreak',
      portrait: portraitDataUrl(crestSeed + i),
      jersey: [7, 18, 3, 22, 11, 9, 45, 5, 33, 14, 8][i],
      stats: {
        matches: 34 + i * 3,
        runs: 720 + 113 * (10 - i),
        average: Number((18 + ((i * 7) % 31) + 0.42).toFixed(2)),
        strikeRate: Number((104 + ((i * 11) % 46) + 0.3).toFixed(1)),
        wickets: role === 'Bowler' || role === 'All-rounder' ? 12 + i * 3 : i % 4,
        economy: Number((6.4 + ((i * 3) % 24) / 10).toFixed(2)),
        best: `${3 + (i % 4)}/${18 + i}`,
        fifties: 3 + (i % 5),
        hundreds: i % 3,
      },
      form: Array.from({ length: 5 }, (_, k) => (i * 13 + k * 17) % 60),
    };
  });
}

const TEAMS: [Team, Team][] = [
  [
    { id: 'nova', name: 'Nova Strikers', shortName: 'NOVA', color: '#00e0ff', color2: '#0455a8', logo: crestById('nova') },
    { id: 'titans', name: 'Titan Rising', shortName: 'TITANS', color: '#ff8a1f', color2: '#a02c05', logo: crestById('titans') },
  ],
  [
    { id: 'regal', name: 'Regal Monarchs', shortName: 'REGAL', color: '#e7c56b', color2: '#8a6416', logo: crestById('regal') },
    { id: 'crown', name: 'Crown Sovereign', shortName: 'CROWN', color: '#4b62db', color2: '#151f5c', logo: crestById('crown') },
  ],
  [
    { id: 'blaze', name: 'Blaze Union', shortName: 'BLAZE', color: '#ff4b34', color2: '#6e0d06', logo: crestById('blaze') },
    { id: 'iron', name: 'Iron Foundry', shortName: 'IRON', color: '#9aa4af', color2: '#2a3036', logo: crestById('iron') },
  ],
  [
    { id: 'vipers', name: 'Viper Collective', shortName: 'VIPERS', color: '#b43cff', color2: '#3d0a70', logo: crestById('vipers') },
    { id: 'comets', name: 'Comet Syndicate', shortName: 'COMETS', color: '#29b6ff', color2: '#0b2c74', logo: crestById('comets') },
  ],
];

const VENUES = [
  { venue: 'Meridian Oval', city: 'Mumbai' },
  { venue: 'The Sovereign Ground', city: 'London' },
  { venue: 'Foundry Park', city: 'Manchester' },
  { venue: 'Nebula Dome', city: 'Dubai' },
];

const TOURNAMENTS = ['Global T20 Series', 'Premier Cup 2026', 'Edge League', 'Arena Championship'];
const THEME_IDS = ['theme-neon-strike', 'theme-royal-premier', 'theme-stadium-edge', 'theme-t20-arena'];

function innings(
  number: number,
  battingTeamId: string,
  bowlingTeamId: string,
  runs: number,
  wickets: number,
  balls: number,
  batters: BatterState[],
  bowler: BowlerState,
  target?: number,
): InningsState {
  return {
    number,
    battingTeamId,
    bowlingTeamId,
    runs,
    wickets,
    balls,
    target,
    batters,
    bowler,
    extras: 6,
    partnershipRuns: 24,
    partnershipBalls: 17,
    recentBalls: ['1', '4', '0', '6', '1', 'W'],
  };
}

function makeMatch(index: number): MatchState {
  const [home, away] = TEAMS[index];
  const players = [...roster(home.id, index * 4, index * 2), ...roster(away.id, index * 4 + 6, index * 2 + 3)];
  const homePlayers = players.filter((p) => p.teamId === home.id);
  const awayPlayers = players.filter((p) => p.teamId === away.id);
  const scores = [
    { first: 184, firstWk: 4, second: 175, secondWk: 5, balls: 110 },
    { first: 164, firstWk: 6, second: 150, secondWk: 3, balls: 103 },
    { first: 192, firstWk: 7, second: 160, secondWk: 6, balls: 106 },
    { first: 201, firstWk: 5, second: 188, secondWk: 5, balls: 111 },
  ][index];

  const firstBatters: BatterState[] = homePlayers.slice(0, 3).map((p, i) => ({
    playerId: p.id,
    runs: [62, 44, 31][i],
    balls: [38, 29, 21][i],
    fours: [6, 4, 3][i],
    sixes: [3, 2, 1][i],
    onStrike: false,
  }));
  const secondBatters: BatterState[] = awayPlayers.slice(0, 3).map((p, i) => ({
    playerId: p.id,
    runs: [71, 38, 27][i],
    balls: [42, 26, 19][i],
    fours: [7, 3, 2][i],
    sixes: [4, 1, 1][i],
    onStrike: i === 1,
  }));
  const i1 = innings(1, home.id, away.id, scores.first, scores.firstWk, 120, firstBatters, {
    playerId: awayPlayers[7].id,
    overs: '4.0',
    maidens: 0,
    runs: 38,
    wickets: 2,
    dots: 9,
  });
  const target = scores.first + 1;
  const i2 = innings(2, away.id, home.id, scores.second, scores.secondWk, scores.balls, secondBatters, {
    playerId: homePlayers[8].id,
    overs: `${Math.floor(scores.balls / 6)}.${scores.balls % 6}`,
    maidens: 0,
    runs: 31,
    wickets: 3,
    dots: 7,
  }, target);

  const venue = VENUES[index];
  const tableTeams = [home, away, TEAMS[(index + 1) % 4][0], TEAMS[(index + 2) % 4][0], TEAMS[(index + 3) % 4][0]];
  const pointsTable: PointsRow[] = tableTeams.map((t, i) => ({
    position: i + 1,
    teamId: t.id,
    teamName: t.name,
    teamShort: t.shortName,
    teamColor: t.color,
    played: 10,
    won: [8, 7, 6, 5, 4][i],
    lost: [2, 3, 4, 5, 6][i],
    noResult: 0,
    points: [16, 14, 12, 10, 8][i],
    nrr: ['+1.482', '+0.914', '+0.302', '-0.185', '-0.722'][i],
    qualified: i < 2,
  }));

  const featured = awayPlayers[0];
  return {
    id: `match-${index + 1}`,
    themeId: THEME_IDS[index],
    tournament: TOURNAMENTS[index],
    format: 'T20 · 20 overs',
    venue: venue.venue,
    city: venue.city,
    date: '2026-12-05T18:30:00.000Z',
    status: 'live',
    statusText: '2nd innings · live',
    teams: [home, away],
    players,
    innings: [i1, i2],
    currentInnings: 2,
    tossWinnerId: index % 2 ? away.id : home.id,
    tossDecision: index % 2 ? 'bowl' : 'bat',
    target,
    powerplay: '52/1',
    featuredPlayerId: featured.id,
    pointsTable,
    recentEvents: [
      { type: 'FOUR', title: 'FOUR', subtitle: 'Cracked through cover', player: featured.name, detail: 'Boundary · 14.4', at: new Date(Date.now() - 90000).toISOString() },
      { type: 'WICKET', title: 'WICKET', subtitle: 'Caught at deep midwicket', player: secondBatters[2] ? awayPlayers[2].name : 'Batter', detail: 'Caught · 13.1', at: new Date(Date.now() - 260000).toISOString() },
      { type: 'SIX', title: 'SIX', subtitle: 'Over long-on', player: featured.name, detail: 'Six · 12.3', at: new Date(Date.now() - 410000).toISOString() },
    ],
    lastEvent: {
      type: 'FOUR',
      title: 'FOUR',
      subtitle: 'Cracked through cover',
      player: featured.name,
      detail: 'Boundary · 18.2',
      at: new Date().toISOString(),
    },
    officials: { umpires: ['R. Illingworth', 'N. Menon'], referee: 'A. Pycroft', thirdUmpire: 'M. Erasmus' },
    pitchReport: 'Hard surface, even bounce. Dew expected after 8pm; chasing side favoured.',
    scheduleNote: 'Match 24 · League stage',
    updatedAt: new Date().toISOString(),
  };
}

export const STARTER_MATCHES: MatchState[] = [0, 1, 2, 3].map(makeMatch);

export function makeStarterMatches(): MatchState[] {
  return [0, 1, 2, 3].map(makeMatch);
}

export const DEMO_MATCH = STARTER_MATCHES[0];

export function oversText(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

export function ballsFromOvers(overs: string): number {
  const [a, b] = overs.split('.');
  return Number(a || 0) * 6 + Number(b || 0);
}

export function teamById(match: MatchState, id: string): Team {
  return match.teams.find((t) => t.id === id) ?? match.teams[0];
}

export function playerById(match: MatchState, id?: string): Player | undefined {
  if (!id) return undefined;
  return match.players.find((p) => p.id === id);
}

export interface MatchView {
  [key: string]: unknown;
}

export function resolveBind(data: unknown, path?: string): unknown {
  if (!path) return undefined;
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc == null) return undefined;
    if (Array.isArray(acc)) return acc[Number(key)];
    if (typeof acc === 'object') {
      const record = acc as Record<string, unknown>;
      if (key in record) return record[key];
      const lower = key.toLowerCase();
      return lower in record ? record[lower] : undefined;
    }
    return undefined;
  }, data);
}

export function buildMatchView(match: MatchState): MatchView {
  const current = match.innings[match.currentInnings - 1] ?? match.innings[0];
  const battingTeam = teamById(match, current.battingTeamId);
  const bowlingTeam = teamById(match, current.bowlingTeamId);
  const first = match.innings[0];
  const firstTeam = teamById(match, first.battingTeamId);
  const target = match.target ?? (match.currentInnings > 1 ? first.runs + 1 : undefined);
  const ballsRemaining = Math.max(0, 120 - current.balls);
  const required = target ? Math.max(0, target - current.runs) : undefined;
  const rr = current.balls ? (current.runs / (current.balls / 6)) : 0;
  const rrr = required != null && ballsRemaining > 0 ? (required / (ballsRemaining / 6)) : 0;
  const oversLimit = /odi|50/i.test(match.format) ? 50 : /t10/i.test(match.format) ? 10 : 20;
  const projected = current.balls ? Math.round(rr * oversLimit) : 0;
  const striker = current.batters.find((b) => b.onStrike) ?? current.batters[0];
  const nonStriker = current.batters.find((b) => !b.onStrike) ?? current.batters[1];
  const strikerP = playerById(match, striker?.playerId);
  const nonStrikerP = playerById(match, nonStriker?.playerId);
  const bowlerP = playerById(match, current.bowler?.playerId);
  const featured = playerById(match, match.featuredPlayerId) ?? strikerP;

  const batter = (b?: BatterState, p?: Player) => ({
    name: p?.name ?? '—',
    short: p?.shortName ?? '—',
    runs: b?.runs ?? 0,
    balls: b?.balls ?? 0,
    fours: b?.fours ?? 0,
    sixes: b?.sixes ?? 0,
    sr: b && b.balls ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0',
    onStrike: !!b?.onStrike,
    jersey: p?.jersey ?? 0,
    portrait: p?.portrait ?? '',
    role: p?.role ?? '',
  });

  const teamRow = (t: Team, inn?: InningsState) => ({
    name: t.name,
    short: t.shortName,
    abbr: t.shortName.slice(0, 3),
    color: t.color,
    color2: t.color2,
    logo: t.logo ?? '',
    runs: inn?.runs ?? 0,
    wickets: inn?.wickets ?? 0,
    overs: inn ? oversText(inn.balls) : '0.0',
    score: inn ? `${inn.runs}/${inn.wickets}` : '—',
    rr: inn && inn.balls ? (inn.runs / (inn.balls / 6)).toFixed(2) : '0.00',
  });

  const homeInn = match.innings.find((i) => i.battingTeamId === match.teams[0].id);
  const awayInn = match.innings.find((i) => i.battingTeamId === match.teams[1].id);

  const points = match.pointsTable.map((r) => {
    const t = teamById(match, r.teamId);
    return {
      position: r.position,
      team: r.teamShort ?? t.shortName,
      fullName: r.teamName ?? t.name,
      color: r.teamColor ?? t.color,
      played: r.played,
      won: r.won,
      lost: r.lost,
      noResult: r.noResult,
      points: r.points,
      nrr: r.nrr,
      qualified: r.qualified ? 'Q' : '—',
    };
  });

  const statFor = (teamId: string) => {
    const row = match.pointsTable.find((r) => r.teamId === teamId);
    return {
      points: row?.points ?? 0,
      won: row?.won ?? 0,
      lost: row?.lost ?? 0,
      nrr: row?.nrr ?? '0.000',
      played: row?.played ?? 0,
    };
  };

  const winnerTeam = match.winnerId ? teamById(match, match.winnerId) : match.teams[1];
  const winnerInn = match.innings.find((i) => i.battingTeamId === winnerTeam.id);
  const event = match.lastEvent ?? match.recentEvents[0];

  return {
    home: teamRow(match.teams[0], homeInn),
    away: teamRow(match.teams[1], awayInn),
    batting: teamRow(battingTeam, current),
    bowling: teamRow(bowlingTeam),
    match: {
      tournament: match.tournament,
      format: match.format,
      venue: match.venue,
      city: match.city,
      status: match.statusText,
      date: match.date,
      result: match.result ?? '',
      won: target != null && required === 0,
      completed: match.status === 'complete',
      target: target ?? '',
      required: required ?? '',
      ballsRemaining,
      equation: target
        ? required === 0
          ? `${battingTeam.shortName} won`
          : `${battingTeam.shortName} need ${required} from ${ballsRemaining} balls`
        : `${firstTeam.shortName} set the total`,
      rr: rr.toFixed(2),
      rrr: rrr ? rrr.toFixed(2) : '—',
      projected,
      innings: current.number,
      inningsLabel: current.number === 1 ? '1st innings' : '2nd innings',
      powerplay: match.powerplay ?? '—',
      toss: match.tossWinnerId
        ? `${teamById(match, match.tossWinnerId).shortName} won the toss and chose to ${match.tossDecision}`
        : '',
      winner: match.winnerId ? teamById(match, match.winnerId).name : '',
      officials: match.officials,
      pitch: match.pitchReport ?? '',
      schedule: match.scheduleNote ?? '',
    },
    batter: batter(striker, strikerP),
    nonStriker: batter(nonStriker, nonStrikerP),
    rowBatters: [striker, nonStriker]
      .filter((b): b is BatterState => Boolean(b))
      .sort((a, b) => current.batters.indexOf(a) - current.batters.indexOf(b))
      .map((b) => batter(b, playerById(match, b.playerId))),
    bowler: {
      name: bowlerP?.name ?? '—',
      short: bowlerP?.shortName ?? '—',
      overs: current.bowler?.overs ?? '0.0',
      maidens: current.bowler?.maidens ?? 0,
      runs: current.bowler?.runs ?? 0,
      wickets: current.bowler?.wickets ?? 0,
      economy: current.bowler && ballsFromOvers(current.bowler.overs) ? (current.bowler.runs / (ballsFromOvers(current.bowler.overs) / 6)).toFixed(2) : '0.00',
      dots: current.bowler?.dots ?? 0,
      role: bowlerP?.role ?? '',
      portrait: bowlerP?.portrait ?? '',
    },
    partnership: { runs: current.partnershipRuns, balls: current.partnershipBalls },
    recentBalls: current.recentBalls,
    // Alias of recentBalls for the `this-over` chips element, which reads `thisOver`.
    thisOver: current.recentBalls,
    featured: {
      name: featured?.name ?? '—',
      short: featured?.shortName ?? '—',
      role: featured?.role ?? '—',
      country: featured?.country ?? '—',
      team: featured ? teamById(match, featured.teamId).shortName : '—',
      teamName: featured ? teamById(match, featured.teamId).name : '—',
      teamColor: featured ? teamById(match, featured.teamId).color : '#ffffff',
      portrait: featured?.portrait ?? '',
      jersey: featured?.jersey ?? 0,
      matches: featured?.stats?.matches ?? 0,
      runs: featured?.stats?.runs ?? 0,
      average: featured?.stats?.average ?? 0,
      sr: featured?.stats?.strikeRate ?? 0,
      wickets: featured?.stats?.wickets ?? 0,
      economy: featured?.stats?.economy ?? 0,
      best: featured?.stats?.best ?? '—',
      fifties: featured?.stats?.fifties ?? 0,
      hundreds: featured?.stats?.hundreds ?? 0,
    },
    homeXI: match.players.filter((p) => p.teamId === match.teams[0].id).map((p, i) => ({ ...p, index: i + 1 })),
    awayXI: match.players.filter((p) => p.teamId === match.teams[1].id).map((p, i) => ({ ...p, index: i + 1 })),
    battingXI: match.players.filter((p) => p.teamId === battingTeam.id).map((p, i) => ({ ...p, index: i + 1 })),
    bowlingXI: match.players.filter((p) => p.teamId === bowlingTeam.id).map((p, i) => ({ ...p, index: i + 1 })),
    homeStats: statFor(match.teams[0].id),
    awayStats: statFor(match.teams[1].id),
    winner: teamRow(winnerTeam, winnerInn),
    points,
    event: {
      title: event?.title ?? 'FOUR',
      subtitle: event?.subtitle ?? 'Cracked through cover',
      player: event?.player ?? featured?.name ?? '—',
      detail: event?.detail ?? '',
      kicker: event?.kicker ?? '',
      type: event?.type ?? 'FOUR',
      at: event?.at ?? '',
    },
    score: {
      home: `${homeInn?.runs ?? 0}/${homeInn?.wickets ?? 0}`,
      away: `${awayInn?.runs ?? 0}/${awayInn?.wickets ?? 0}`,
      runs: current.runs,
      wickets: current.wickets,
      overs: oversText(current.balls),
      runRate: rr.toFixed(2),
      target: target ?? '',
      required: required ?? '',
      ballsRemaining,
      wicketsLeft: Math.max(0, 10 - current.wickets),
    },
  };
}

export function defaultMatchForTheme(themeId: string, matches: MatchState[] = STARTER_MATCHES): MatchState {
  return matches.find((m) => m.themeId === themeId) ?? matches[0] ?? DEMO_MATCH;
}

export interface BallResult {
  match: MatchState;
  trigger?: GraphicKey;
  event?: MatchEvent;
  runs: number;
  label: string;
}

export function applyBall(match: MatchState, outcome: string, batterId?: string, bowlerId?: string): BallResult {
  const next = structuredClone(match);
  const inn = next.innings[next.currentInnings - 1];
  if (!inn) return { match, runs: 0, label: '—' };
  const striker = inn.batters.find((b) => b.onStrike) ?? inn.batters[0];
  const bowler = inn.bowler;
  const legal = !['WD', 'NB'].includes(outcome);
  let runs = 0;
  let wicket = false;
  switch (outcome) {
    case '4':
      runs = 4;
      break;
    case '6':
      runs = 6;
      break;
    case 'W':
      wicket = true;
      break;
    case 'WD':
    case 'NB':
      runs = 1;
      break;
    case '0':
    case '1':
    case '2':
    case '3':
      runs = Number(outcome);
      break;
    default:
      runs = 0;
  }
  inn.runs += runs;
  if (wicket) inn.wickets = Math.min(10, inn.wickets + 1);
  if (legal) {
    inn.balls += 1;
    inn.partnershipBalls += 1;
    if (striker) striker.balls += 1;
    if (bowler) {
      const balls = Math.round(Number(bowler.overs.split('.')[0] || 0) * 6 + Number(bowler.overs.split('.')[1] || 0)) + 1;
      bowler.overs = oversText(balls);
      if (bowler.overs.endsWith('.0')) bowler.maidens += 0;
    }
  }
  if (striker) {
    striker.runs += runs;
    if (outcome === '4') striker.fours += 1;
    if (outcome === '6') striker.sixes += 1;
  }
  if (bowler) {
    bowler.runs += runs + (outcome === 'WD' || outcome === 'NB' ? 0 : 0);
    if (wicket) bowler.wickets += 1;
    if (runs === 0 && legal) bowler.dots += 1;
  }
  inn.partnershipRuns += runs;
  inn.recentBalls = [outcome, ...inn.recentBalls].slice(0, 8);
  next.updatedAt = new Date().toISOString();

  if (legal && runs % 2 === 1) {
    inn.batters.forEach((b) => {
      b.onStrike = !b.onStrike;
    });
  }

  const battingTeam = teamById(next, inn.battingTeamId);
  const player = playerById(next, striker?.playerId);
  const labels: Record<string, string> = { '0': 'Dot ball', '1': 'Single', '2': 'Two runs', '3': 'Three runs', '4': 'FOUR', '6': 'SIX', W: 'WICKET', WD: 'Wide', NB: 'No ball' };
  const event: MatchEvent = {
    type: outcome === '6' ? 'SIX' : outcome === '4' ? 'FOUR' : wicket ? 'WICKET' : outcome === 'WD' ? 'WIDE' : outcome === 'NB' ? 'NO BALL' : runs >= 50 ? 'MILESTONE' : 'BALL',
    title: outcome === '4' ? 'FOUR' : outcome === '6' ? 'SIX' : wicket ? 'WICKET' : outcome === 'WD' ? 'WIDE' : outcome === 'NB' ? 'NO BALL' : `${runs} RUN${runs === 1 ? '' : 'S'}`,
    subtitle:
      outcome === '4' ? 'Cracked through the gap' : outcome === '6' ? 'Launched over long-on' : wicket ? 'Timber. The crowd erupts.' : outcome === 'WD' ? 'Down the leg side' : outcome === 'NB' ? 'Overstepped' : 'Worked into the gap',
    player: player?.name ?? '—',
    detail: `${battingTeam.shortName} · ${inn.runs}/${inn.wickets} (${oversText(inn.balls)})`,
    kicker:
      outcome === '4' ? 'BOUNDARY · 4 RUNS' : outcome === '6' ? 'MAXIMUM · 6 RUNS' : wicket ? 'BREAKTHROUGH' : outcome === 'WD' ? 'EXTRA · 1 RUN' : outcome === 'NB' ? 'EXTRA · FREE HIT NEXT' : 'LIVE CRICKET',
    at: new Date().toISOString(),
  };
  next.lastEvent = event;
  next.recentEvents = [event, ...next.recentEvents].slice(0, 12);
  next.pointsTable = next.pointsTable.map((r, i) =>
    r.teamId === inn.battingTeamId ? { ...r, points: r.points + (next.currentInnings === 2 ? 0 : 0) } : r,
  );

  let trigger: GraphicKey | undefined;
  if (outcome === '4') trigger = 'event-four';
  if (outcome === '6') trigger = 'event-six';
  if (outcome === 'W') trigger = 'event-wicket';
  if (striker && (striker.runs >= 50 || striker.runs >= 100) && striker.runs - runs < 50) trigger = 'event-milestone';
  if (trigger === 'event-milestone' && striker) {
    const milestoneTitle = striker.runs >= 200 ? 'DOUBLE CENTURY' : striker.runs >= 100 ? 'CENTURY' : 'FIFTY';
    event.type = 'MILESTONE';
    event.title = milestoneTitle;
    event.subtitle = milestoneTitle === 'FIFTY' ? 'Fifty up. The innings turns.' : 'A knock to remember.';
    event.kicker = milestoneTitle === 'FIFTY' ? 'HALF CENTURY' : milestoneTitle;
    event.detail = `${striker.runs} runs from ${striker.balls} balls`;
    next.lastEvent = event;
    next.recentEvents[0] = event;
  }

  if (next.target) {
    const requiredRuns = next.target - inn.runs;
    const ballsRemaining = 120 - inn.balls;
    if (inn.runs >= next.target) {
      next.status = 'complete';
      next.statusText = `${battingTeam.name} won`;
      next.result = `${battingTeam.name} won by ${10 - inn.wickets} wickets`;
      next.winnerId = battingTeam.id;
    } else if (ballsRemaining <= 0 || inn.wickets >= 10) {
      const other = teamById(next, inn.bowlingTeamId);
      next.status = 'complete';
      next.statusText = `${other.name} won`;
      next.result = `${other.name} won by ${Math.max(1, next.target - inn.runs - 1)} runs`;
      next.winnerId = other.id;
    } else {
      next.statusText = `${battingTeam.shortName} need ${requiredRuns} from ${ballsRemaining}`;
    }
  } else {
    next.statusText = `${battingTeam.shortName} ${inn.runs}/${inn.wickets} (${oversText(inn.balls)})`;
  }

  return { match: next, trigger, event, runs, label: labels[outcome] ?? outcome };
}

export function makePointsTable(match: MatchState): PointsRow[] {
  return match.pointsTable;
}
