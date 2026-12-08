import type { MatchState, Team } from './types';

export type LeaderboardFormat = 'leather' | 'tennis' | 'box';
export type LeaderboardCategory = 'overall' | 'women' | 'team';

export interface LeaderboardStatLine {
  innings: number;
  runs: number;
  average: number;
  strikeRate: number;
  wickets: number;
  economy: number;
  best: string;
  matches: number;
}

export interface LeaderboardPlayerRow {
  id: string;
  name: string;
  verified: boolean;
  role: string;
  team: string;
  portrait?: string;
  gradient: [string, string];
  stats: LeaderboardStatLine;
}

export interface LeaderboardTeamRow {
  id: string;
  name: string;
  shortName: string;
  verified: boolean;
  logo?: string;
  gradient: [string, string];
  matchesPlayed: number;
  wins: number;
  points: number;
}

export interface LeaderboardSet {
  overall: Record<LeaderboardFormat, LeaderboardPlayerRow[]>;
  women: Record<LeaderboardFormat, LeaderboardPlayerRow[]>;
  teams: Record<LeaderboardFormat, LeaderboardTeamRow[]>;
}

export const LEADERBOARD_FORMATS: Array<{ id: LeaderboardFormat; label: string }> = [
  { id: 'leather', label: 'Leather' },
  { id: 'tennis', label: 'Tennis' },
  { id: 'box', label: 'Box cricket' },
];

const FORMAT_FACTOR: Record<LeaderboardFormat, number> = { leather: 1, tennis: 0.84, box: 0.63 };
const FORMAT_ROTATION: Record<LeaderboardFormat, number> = { leather: 0, tennis: 2, box: 4 };
const GRADIENTS: Array<[string, string]> = [
  ['#0b5f63', '#14252a'],
  ['#5a3a14', '#1b1a17'],
  ['#6b1f2a', '#1e1518'],
  ['#1f4d46', '#121f1e'],
  ['#2b3c66', '#151823'],
  ['#5b2c55', '#1b141c'],
  ['#57461b', '#1c1912'],
  ['#224a5e', '#111a20'],
];

const WOMEN_PLAYERS = [
  ['Aanya Kapoor', 'Batter', 48, 1712, 42.7, 138.2],
  ['Meera Rathore', 'All-rounder', 51, 1626, 37.9, 145.8],
  ['Sana Iqbal', 'Batter', 44, 1498, 35.6, 131.4],
  ['Priya Nair', 'Wicketkeeper', 46, 1372, 31.8, 128.9],
  ['Nisha Patel', 'Batter', 39, 1244, 29.3, 122.6],
  ['Tara Menon', 'All-rounder', 42, 1118, 27.5, 119.8],
  ['Riya Singh', 'Bowler', 37, 986, 24.2, 116.4],
  ['Zoya Khan', 'Bowler', 35, 874, 21.8, 112.9],
  ['Anika Bose', 'Batter', 33, 762, 20.4, 108.3],
  ['Kavya Rao', 'Bowler', 31, 684, 18.9, 104.7],
] as const;

function uniquePlayers(matches: MatchState[]) {
  const seen = new Set<string>();
  const rows: Array<{
    name: string;
    role: string;
    team: string;
    portrait?: string;
    runs: number;
    matches: number;
    average: number;
    strikeRate: number;
    wickets: number;
    economy: number;
    best: string;
  }> = [];
  const teamById = new Map<string, Team>();
  matches.forEach((match) => match.teams.forEach((team) => teamById.set(team.id, team)));
  matches.forEach((match) => {
    match.players.forEach((player) => {
      if (seen.has(player.name)) return;
      seen.add(player.name);
      rows.push({
        name: player.name,
        role: player.role,
        team: teamById.get(player.teamId)?.shortName ?? '—',
        portrait: player.portrait,
        runs: player.stats?.runs ?? 700,
        matches: player.stats?.matches ?? 30,
        average: player.stats?.average ?? 26,
        strikeRate: player.stats?.strikeRate ?? 124,
        wickets: player.stats?.wickets ?? 12,
        economy: player.stats?.economy ?? 7.4,
        best: player.stats?.best ?? '3/18',
      });
    });
  });
  return rows.sort((a, b) => b.runs - a.runs);
}

function playerRowsForFormat(
  pool: ReturnType<typeof uniquePlayers>,
  format: LeaderboardFormat,
): LeaderboardPlayerRow[] {
  const factor = FORMAT_FACTOR[format];
  const rotation = FORMAT_ROTATION[format];
  const rotated = pool.length ? pool.map((_, index) => pool[(index + rotation) % pool.length]) : [];
  return rotated.slice(0, 10).map((player, index) => {
    const innings = Math.max(7, Math.round(player.matches * (0.72 + index * 0.008)));
    const runs = Math.round(player.runs * factor + index * 13);
    const wickets = Math.max(1, Math.round(player.wickets * factor) + ((index * 3) % 17));
    return {
      id: `${format}-${player.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: player.name,
      verified: index < 7,
      role: player.role,
      team: player.team,
      portrait: player.portrait,
      gradient: GRADIENTS[index % GRADIENTS.length],
      stats: {
        innings,
        runs,
        average: Number(player.average.toFixed(2)),
        strikeRate: Number((player.strikeRate * (format === 'tennis' ? 1.05 : format === 'box' ? 0.93 : 1)).toFixed(1)),
        wickets,
        economy: Number((player.economy + (format === 'tennis' ? 0.12 : format === 'box' ? -0.18 : 0)).toFixed(2)),
        best: player.best,
        matches: player.matches,
      },
    };
  });
}

function womenRowsForFormat(format: LeaderboardFormat): LeaderboardPlayerRow[] {
  const factor = FORMAT_FACTOR[format];
  return WOMEN_PLAYERS.map(([name, role, matches, runs, average, strikeRate], index) => ({
    id: `women-${format}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    verified: index < 6,
    role,
    team: ['NOVA', 'TITANS', 'REGAL', 'CROWN', 'BLAZE', 'IRON', 'VIPERS', 'COMETS'][index % 8],
    gradient: GRADIENTS[(index + 3) % GRADIENTS.length],
    stats: {
      innings: matches,
      runs: Math.round(runs * factor + index * 9),
      average: Number((average * (format === 'tennis' ? 1.03 : format === 'box' ? 0.94 : 1)).toFixed(2)),
      strikeRate: Number((strikeRate * (format === 'tennis' ? 1.02 : format === 'box' ? 0.91 : 1)).toFixed(1)),
      wickets: Math.round((18 + index * 5) * factor),
      economy: Number((7.1 + index * 0.17).toFixed(2)),
      best: `${3 + (index % 3)}/${16 + index * 2}`,
      matches,
    },
  }));
}

function teamRowsForFormat(matches: MatchState[], format: LeaderboardFormat): LeaderboardTeamRow[] {
  const seen = new Set<string>();
  const teams: LeaderboardTeamRow[] = [];
  const factor = FORMAT_FACTOR[format];
  matches.forEach((match) => {
    match.teams.forEach((team) => {
      if (seen.has(team.shortName)) return;
      seen.add(team.shortName);
      const row = match.pointsTable.find((entry) => entry.teamId === team.id);
      const baseMatches = 48 + (teams.length * 11) % 46;
      teams.push({
        id: `team-${team.shortName.toLowerCase()}`,
        name: team.name,
        shortName: team.shortName,
        verified: teams.length < 6,
        logo: team.logo,
        gradient: GRADIENTS[teams.length % GRADIENTS.length],
        matchesPlayed: Math.max(18, Math.round(baseMatches * factor)),
        wins: Math.max(4, Math.round((row?.won ?? 8) * (4 + factor * 3))),
        points: Math.max(12, Math.round((row?.points ?? 12) * (3 + factor * 2.2))),
      });
    });
  });
  return teams.sort((a, b) => b.matchesPlayed - a.matchesPlayed).slice(0, 10);
}

export function buildLeaderboards(matches: MatchState[]): LeaderboardSet {
  const pool = uniquePlayers(matches);
  const formats: LeaderboardFormat[] = ['leather', 'tennis', 'box'];
  return {
    overall: Object.fromEntries(formats.map((format) => [format, playerRowsForFormat(pool, format)])) as Record<LeaderboardFormat, LeaderboardPlayerRow[]>,
    women: Object.fromEntries(formats.map((format) => [format, womenRowsForFormat(format)])) as Record<LeaderboardFormat, LeaderboardPlayerRow[]>,
    teams: Object.fromEntries(formats.map((format) => [format, teamRowsForFormat(matches, format)])) as Record<LeaderboardFormat, LeaderboardTeamRow[]>,
  };
}

export function yearFactor(year: string): number {
  if (year === '2024') return 0.83;
  if (year === '2025') return 0.92;
  return 1;
}

export function playerInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}
