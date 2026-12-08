import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Trophy,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import type { LeaderboardCategory, LeaderboardFormat, LeaderboardPlayerRow, LeaderboardTeamRow } from '@/domain/leaderboards';
import { buildLeaderboards, LEADERBOARD_FORMATS, playerInitials, yearFactor } from '@/domain/leaderboards';
import { useBootstrap } from '@/hooks/useStudio';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui';

type Discipline = 'Batting' | 'Bowling';
type Sort = 'Most runs' | 'Most wickets' | 'Most matches' | 'Most wins' | 'Most points';

interface AdvancedFilters {
  verified: boolean;
  role: boolean;
  topFive: boolean;
}

const CATEGORY_META: Array<{ id: LeaderboardCategory; label: string; description: string; icon: typeof Trophy }> = [
  { id: 'overall', label: 'Overall', description: 'Open player rankings', icon: Trophy },
  { id: 'women', label: "Women's", description: 'Women’s player rankings', icon: UserRound },
  { id: 'team', label: 'Team', description: 'Top teams by matches', icon: UsersRound },
];

export function LeaderboardPage() {
  const navigate = useNavigate();
  const { data } = useBootstrap();
  const [category, setCategory] = useState<LeaderboardCategory | null>(null);
  const [format, setFormat] = useState<LeaderboardFormat>('leather');
  const [discipline, setDiscipline] = useState<Discipline>('Batting');
  const [sort, setSort] = useState<Sort>('Most runs');
  const [year, setYear] = useState('2026');
  const [team, setTeam] = useState('All teams');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [footerOpen, setFooterOpen] = useState(true);
  const [advanced, setAdvanced] = useState<AdvancedFilters>({ verified: false, role: false, topFive: false });

  const leaderboards = useMemo(() => buildLeaderboards(data?.matches ?? []), [data?.matches]);
  const teamOptions = useMemo(() => {
    const names = new Set<string>();
    (data?.matches ?? []).forEach((match) => match.teams.forEach((entry) => names.add(entry.shortName)));
    return ['All teams', ...Array.from(names).sort()];
  }, [data?.matches]);

  const activeCategories = Object.values(advanced).filter(Boolean).length;
  const isTeamCategory = category === 'team';
  const factor = yearFactor(year);

  const playerRows = useMemo(() => {
    if (!category || isTeamCategory) return [];
    const source = category === 'women' ? leaderboards.women[format] : leaderboards.overall[format];
    let rows = source.map((row) => ({
      ...row,
      stats: {
        ...row.stats,
        runs: Math.round(row.stats.runs * factor),
        average: Number((row.stats.average * factor).toFixed(2)),
        strikeRate: Number((row.stats.strikeRate * (0.94 + factor * 0.06)).toFixed(1)),
        wickets: Math.max(0, Math.round(row.stats.wickets * factor)),
        economy: Number((row.stats.economy + (1 - factor) * 0.4).toFixed(2)),
      },
    }));
    if (advanced.verified) rows = rows.filter((row) => row.verified);
    if (advanced.role) rows = rows.filter((row) => row.role !== 'Bowler');
    if (team !== 'All teams') rows = rows.filter((row) => row.team === team);
    rows.sort((a, b) => {
      if (sort === 'Most wickets') return b.stats.wickets - a.stats.wickets;
      if (sort === 'Most matches') return b.stats.matches - a.stats.matches;
      return b.stats.runs - a.stats.runs;
    });
    return advanced.topFive ? rows.slice(0, 5) : rows;
  }, [category, isTeamCategory, leaderboards, format, factor, advanced, team, sort]);

  const teamRows = useMemo(() => {
    if (!isTeamCategory) return [];
    let rows = leaderboards.teams[format].map((row) => ({
      ...row,
      matchesPlayed: Math.max(1, Math.round(row.matchesPlayed * factor)),
      wins: Math.max(0, Math.round(row.wins * factor)),
      points: Math.max(0, Math.round(row.points * factor)),
    }));
    if (advanced.verified) rows = rows.filter((row) => row.verified);
    rows.sort((a, b) => {
      if (sort === 'Most wins') return b.wins - a.wins;
      if (sort === 'Most points') return b.points - a.points;
      return b.matchesPlayed - a.matchesPlayed;
    });
    return advanced.topFive ? rows.slice(0, 5) : rows;
  }, [isTeamCategory, leaderboards, format, factor, advanced, sort]);

  const title = !category ? 'Cricket Leaderboards' : category === 'team' ? 'Top teams' : category === 'women' ? "Women's leaderboard" : 'Overall leaderboard';

  const openCategory = (next: LeaderboardCategory) => {
    setCategory(next);
    setFormat('leather');
    setDiscipline('Batting');
    setSort(next === 'team' ? 'Most matches' : 'Most runs');
    setTeam('All teams');
    setFiltersOpen(false);
    setAdvanced({ verified: false, role: false, topFive: false });
  };

  const goBack = () => {
    if (category) {
      setCategory(null);
      setFiltersOpen(false);
      return;
    }
    navigate('/');
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied', 'Leaderboard link copied to the clipboard.', 'ok');
      }
    } catch {
      /* The user cancelled the native share sheet. */
    }
  };

  return (
    <div className="min-h-full bg-[#0a0a0b] text-white">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(60%_35%_at_50%_-10%,rgba(0,143,145,0.18),transparent_70%)]" />
      <div className="relative mx-auto min-h-[calc(100vh-52px)] w-full max-w-[580px]">
        <header className="sticky top-0 z-20 border-b border-white/[0.04] bg-[#0a0a0b]/95 backdrop-blur">
          <div className="flex h-[62px] items-center gap-2 px-3">
            <button onClick={goBack} className="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition-colors hover:bg-white/[0.07]" aria-label="Back">
              <ArrowLeft className="h-[22px] w-[22px]" strokeWidth={1.8} />
            </button>
            <h1 className="min-w-0 flex-1 truncate text-[18px] font-semibold tracking-[-0.02em] text-white">{title}</h1>
            <button onClick={() => setInfoOpen(true)} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 text-white/85 transition-colors hover:bg-white/[0.07]" aria-label="Ranking information">
              <Info className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </button>
            <button onClick={() => void share()} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 text-white/85 transition-colors hover:bg-white/[0.07]" aria-label="Share leaderboard">
              <Share2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </button>
          </div>
        </header>

        {!category ? (
          <div className="px-3 pb-10 pt-5">
            <div className="mb-3 flex items-end justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6f7b80]">Season 2026</p>
                <p className="mt-0.5 text-[12px] text-[#8d989d]">Choose a leaderboard</p>
              </div>
              <span className="flex items-center gap-1 rounded-full border border-[#1e4a48] bg-[#0c2c2c] px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-[#75d4ce]">
                <ShieldCheck className="h-3 w-3" /> Verified
              </span>
            </div>
            <div className="grid max-w-[420px] grid-cols-2 gap-2.5">
              {CATEGORY_META.map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => openCategory(entry.id)}
                  className="flex min-h-[126px] flex-col items-center justify-center gap-3 rounded-[18px] border border-[#2a2d30] bg-[#1b1e20] px-3 py-4 text-center transition-colors hover:border-[#3a5555] hover:bg-[#202526]"
                >
                  <entry.icon className="h-7 w-7 text-[#f4f7f7]" strokeWidth={1.45} />
                  <span className="text-[12px] font-medium text-white">{entry.label}</span>
                </button>
              ))}
            </div>
            <div className="mt-6 max-w-[420px] rounded-[16px] border border-white/[0.06] bg-[#151718] p-3">
              <p className="text-[11px] font-medium text-[#e8eded]">Rankings across three formats</p>
              <p className="mt-1 text-[10px] leading-relaxed text-[#7f8b90]">Leather, Tennis and Box cricket rankings use the same verified player pool and update after each scoring window.</p>
            </div>
          </div>
        ) : (
          <div className="pb-20">
            <div className="grid grid-cols-3 border-b border-white/[0.06] px-3">
              {LEADERBOARD_FORMATS.map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => setFormat(entry.id)}
                  className={cn(
                    'relative py-3 text-[12px] font-medium transition-colors',
                    format === entry.id ? 'text-[#ff3f52]' : 'text-[#7d8589] hover:text-[#c7cdcf]',
                  )}
                >
                  {entry.label}
                  {format === entry.id && <span className="absolute bottom-0 left-1/2 h-[2px] w-10 -translate-x-1/2 rounded-full bg-[#ff3f52]" />}
                </button>
              ))}
            </div>

            <div className="px-3 pt-3">
              <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button
                  onClick={() => setFiltersOpen((open) => !open)}
                  className={cn(
                    'flex h-[30px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors',
                    activeCategories || filtersOpen
                      ? 'border-[#1b7777] bg-[#0e3c3e] text-[#c3f1ee]'
                      : 'border-[#174e50] bg-[#0d3739] text-[#a7d8d5] hover:border-[#227275]',
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Filters{activeCategories ? ` (${activeCategories})` : ''}
                </button>
                {!isTeamCategory && (
                  <FilterSelect
                    value={discipline}
                    options={['Batting', 'Bowling']}
                    onChange={(value) => {
                      setDiscipline(value as Discipline);
                      setSort(value === 'Bowling' ? 'Most wickets' : 'Most runs');
                    }}
                  />
                )}
                <FilterSelect
                  value={sort}
                  options={isTeamCategory ? ['Most matches', 'Most wins', 'Most points'] : ['Most runs', 'Most wickets', 'Most matches']}
                  onChange={(value) => setSort(value as Sort)}
                />
                <FilterSelect value={year} options={['2026', '2025', '2024']} onChange={setYear} />
                {!isTeamCategory && <FilterSelect value={team} options={teamOptions} onChange={setTeam} wide />}
              </div>

              {filtersOpen && (
                <div className="mt-2 rounded-[14px] border border-[#174e50] bg-[#0f292a] p-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    <FilterToggle active={advanced.verified} onClick={() => setAdvanced((state) => ({ ...state, verified: !state.verified }))}>Verified only</FilterToggle>
                    {!isTeamCategory && <FilterToggle active={advanced.role} onClick={() => setAdvanced((state) => ({ ...state, role: !state.role }))}>Batters only</FilterToggle>}
                    <FilterToggle active={advanced.topFive} onClick={() => setAdvanced((state) => ({ ...state, topFive: !state.topFive }))}>Top 5</FilterToggle>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2">
                    <button
                      onClick={() => {
                        setAdvanced({ verified: false, role: false, topFive: false });
                        setTeam('All teams');
                      }}
                      className="text-[10px] text-[#84a8aa] hover:text-white"
                    >
                      Clear all
                    </button>
                    <button onClick={() => setFiltersOpen(false)} className="rounded-full border border-[#1b7777] bg-[#0d4547] px-3 py-1 text-[10px] font-medium text-[#d5f5f2]">
                      Apply
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3 space-y-2">
                {isTeamCategory
                  ? teamRows.map((row, index) => <TeamRow key={row.id} row={row} rank={index + 1} />)
                  : playerRows.map((row, index) => <PlayerRow key={row.id} row={row} rank={index + 1} discipline={discipline} />)}
                {(isTeamCategory ? teamRows.length : playerRows.length) === 0 && (
                  <div className="rounded-[18px] border border-white/[0.06] bg-[#17191a] px-4 py-10 text-center">
                    <Trophy className="mx-auto h-6 w-6 text-[#54686b]" />
                    <p className="mt-2 text-[12px] text-white/80">No ranked entries match these filters.</p>
                    <p className="mt-1 text-[10px] text-[#7b878b]">Clear the filters or choose another format.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {category && footerOpen && (
        <div className="fixed bottom-0 left-[76px] right-0 z-30 border-t border-[#1b4f4d] bg-[#0a3434]">
          <div className="mx-auto flex h-[38px] max-w-[580px] items-center justify-between px-3 text-[10px] text-[#c1e4e1]">
            <span>Last updated on Nov 30. Next update on Dec 7.</span>
            <button onClick={() => setFooterOpen(false)} className="text-[#82b8b4] hover:text-white" aria-label="Hide update notice">
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
      {category && !footerOpen && (
        <button
          onClick={() => setFooterOpen(true)}
          className="fixed bottom-3 left-1/2 z-30 flex h-7 -translate-x-1/2 items-center gap-1 rounded-full border border-[#1b4f4d] bg-[#0a3434] px-2.5 text-[9px] text-[#c1e4e1] shadow-lg"
        >
          <ChevronUp className="h-3 w-3" /> Update info
        </button>
      )}

      {infoOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setInfoOpen(false)}>
          <div className="w-full max-w-[380px] rounded-[20px] border border-white/10 bg-[#17191b] p-4 text-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-[#68d6d0]" />
              <h2 className="text-[15px] font-semibold">How rankings work</h2>
              <button onClick={() => setInfoOpen(false)} className="ml-auto text-white/45 hover:text-white" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2 text-[10.5px] leading-relaxed text-[#9aa5a8]">
              <p>Player rankings are ordered by runs or wickets for the selected discipline, format and year.</p>
              <p>Team rankings use matches played, wins and points. The verified mark identifies reviewed profiles.</p>
              <p>Stats refresh after each scoring window. This leaderboard is seeded from the studio’s synthetic match data.</p>
            </div>
            <button onClick={() => setInfoOpen(false)} className="mt-4 w-full rounded-[10px] border border-[#1b7777] bg-[#0e4648] py-2 text-[11px] font-medium text-[#d7f4f2]">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PlayerRow({ row, rank, discipline }: { row: LeaderboardPlayerRow; rank: number; discipline: Discipline }) {
  const first = rank === 1;
  return (
    <article
      className={cn(
        'flex min-h-[82px] items-center gap-2.5 rounded-[18px] border px-2.5 py-2.5',
        first
          ? 'border-[#1d7171]/70 bg-[linear-gradient(100deg,#0a3e3c_0%,#133130_43%,#1b1b1c_100%)]'
          : 'border-white/[0.055] bg-[#1b1b1c]',
      )}
    >
      <Avatar row={row} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1">
          <p className="truncate text-[12px] font-semibold text-white">{row.name}</p>
          {row.verified && (
            <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#18b9c8] text-white">
              <Check className="h-2 w-2" strokeWidth={3.4} />
            </span>
          )}
          <span className="ml-0.5 shrink-0 rounded-[3px] bg-white/[0.06] px-1 py-px text-[7px] uppercase tracking-[0.04em] text-[#8e9a9e]">{row.team}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-[#798489]">
          {discipline === 'Batting' ? (
            <>
              <Stat label="Inn" value={row.stats.innings} />
              <Stat label="Runs" value={row.stats.runs} strong />
              <Stat label="Avg" value={row.stats.average} />
              <Stat label="SR" value={row.stats.strikeRate} />
            </>
          ) : (
            <>
              <Stat label="Inn" value={row.stats.matches} />
              <Stat label="Wkts" value={row.stats.wickets} strong />
              <Stat label="Econ" value={row.stats.economy} />
              <Stat label="Best" value={row.stats.best} />
            </>
          )}
        </div>
      </div>
      <span className={cn('shrink-0 pr-1 font-cond text-[19px] font-medium tabular-nums', first ? 'text-[#bffefa]' : 'text-[#a5aaad]')}>
        {String(rank).padStart(2, '0')}
      </span>
    </article>
  );
}

function TeamRow({ row, rank }: { row: LeaderboardTeamRow; rank: number }) {
  return (
    <article className="flex min-h-[86px] items-center gap-2.5 rounded-[18px] border border-white/[0.055] bg-[#1b1b1c] px-2.5 py-2.5">
      <div className="flex h-[62px] w-[62px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-white/10 bg-[#141617]">
        {row.logo ? <img src={row.logo} alt="" className="h-full w-full object-contain p-1.5" /> : <span className="font-cond text-[18px] text-white/80" style={{ color: row.gradient[0] }}>{playerInitials(row.name)}</span>}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1">
          <p className="truncate text-[12px] font-semibold text-white">{row.name}</p>
          {row.verified && (
            <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[#18b9c8] text-white">
              <Check className="h-2 w-2" strokeWidth={3.4} />
            </span>
          )}
        </div>
        <p className="mt-1 text-[9px] text-[#798489]">
          Matches Played: <span className="text-[#d6dcde]">{row.matchesPlayed}</span>
        </p>
      </div>
      <span className="shrink-0 pr-1 font-cond text-[19px] font-medium tabular-nums text-[#a5aaad]">{String(rank).padStart(2, '0')}</span>
    </article>
  );
}

function Avatar({ row }: { row: LeaderboardPlayerRow }) {
  if (row.portrait) {
    return (
      <div className="h-[58px] w-[58px] shrink-0 overflow-hidden rounded-full border border-white/10 bg-[#111617]">
        <img src={row.portrait} alt="" className="h-full w-full object-cover" />
      </div>
    );
  }
  return (
    <div
      className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full border border-white/10 font-cond text-[20px] font-semibold text-white/90"
      style={{ background: `linear-gradient(145deg, ${row.gradient[0]}, ${row.gradient[1]})` }}
    >
      {playerInitials(row.name)}
    </div>
  );
}

function Stat({ label, value, strong }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <span className="whitespace-nowrap">
      {label}: <span className={strong ? 'font-medium text-[#ddfcf7]' : 'text-[#d1d7d9]'}>{value}</span>
    </span>
  );
}

function FilterSelect({ value, options, onChange, wide }: { value: string; options: string[]; onChange: (value: string) => void; wide?: boolean }) {
  return (
    <div className={cn('relative shrink-0', wide && 'max-w-[130px]')}>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'h-[30px] appearance-none rounded-full border border-[#174e50] bg-[#0d3739] pl-3 pr-7 text-[11px] font-medium text-[#a7d8d5] outline-none transition-colors hover:border-[#227275]',
          wide ? 'max-w-[130px]' : '',
        )}
      >
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[#75b8b4]" />
    </div>
  );
}

function FilterToggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex h-7 items-center gap-1 rounded-full border px-2.5 text-[10px] transition-colors',
        active ? 'border-[#2ca5a5] bg-[#115658] text-[#d6fbf7]' : 'border-[#205456] bg-[#0d2f31] text-[#80b9b7] hover:border-[#2b8587]',
      )}
    >
      {active && <Check className="h-2.5 w-2.5" />}
      {children}
    </button>
  );
}
