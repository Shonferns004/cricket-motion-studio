import { buildAllGraphics } from './graphics';
import { createTheme } from './themes';
import type { Archetype, EntityPalette, Theme, ThemeFonts } from './types';

export interface DiscoverPack {
  id: string;
  name: string;
  tagline: string;
  description: string;
  archetype: Archetype;
  palette: EntityPalette;
  fonts: ThemeFonts;
  tags: string[];
  coverColor: string;
  license: Theme['license'];
  price: number;
  disclaimer: string;
}

export const DISCOVER_PACKS: DiscoverPack[] = [
  {
    id: 'bharat-blue',
    name: 'Bharat Blue',
    tagline: 'Tricolour power for the international stage.',
    description:
      'A deep navy broadcast identity cut with saffron, green and clean white. Built for international limited-overs cricket, with compressed display type, bright score treatments and a disciplined tricolour accent system.',
    archetype: 'neon',
    palette: {
      bg: '#050b18',
      bgAlt: '#0b1a31',
      ink: '#f5f8ff',
      muted: '#91a5c3',
      accent: '#ff8a1e',
      accent2: '#1b9b55',
      line: '#1d355d',
      glow: '#ff9b3d',
    },
    fonts: { display: 'Barlow Condensed', body: 'Barlow', numeric: 'Bebas Neue' },
    tags: ['BCCI-inspired', 'India', 'tricolour', 'international', 'night match', 'broadcast'],
    coverColor: '#ff8a1e',
    license: 'Commercial',
    price: 0,
    disclaimer: 'Original, unofficial broadcast-inspired design. No BCCI, team, tournament or broadcaster marks are included.',
  },
  {
    id: 'tricolour-prime',
    name: 'Tricolour Prime',
    tagline: 'Ceremonial colour, stadium scale.',
    description:
      'A flagship navy identity with saffron and green used as structural colour rather than decoration. Heavy condensed headlines, ivory data type and bright tricolour rules give the package a premium international feel.',
    archetype: 'stadium',
    palette: {
      bg: '#070a16',
      bgAlt: '#11182b',
      ink: '#fff9e9',
      muted: '#bdb399',
      accent: '#ff9933',
      accent2: '#14884a',
      line: '#2a3149',
      glow: '#ffb04a',
    },
    fonts: { display: 'Anton', body: 'Barlow', numeric: 'Barlow Condensed' },
    tags: ['BCCI-inspired', 'India', 'saffron', 'green', 'flagship', 'broadcast'],
    coverColor: '#ff9933',
    license: 'Commercial',
    price: 0,
    disclaimer: 'Original, unofficial broadcast-inspired design. No BCCI, team, tournament or broadcaster marks are included.',
  },
  {
    id: 'night-match-india',
    name: 'Night Match India',
    tagline: 'Floodlit cricket with a sharp orange edge.',
    description:
      'A blue-black night-match system for T20 internationals. Technical type, green data rails and an orange signal colour keep scoreboards and event graphics readable over dark stadium footage.',
    archetype: 'arena',
    palette: {
      bg: '#030b11',
      bgAlt: '#081c28',
      ink: '#eefcff',
      muted: '#83a6b5',
      accent: '#ff7a1a',
      accent2: '#27c46a',
      line: '#143c4e',
      glow: '#ff8a2a',
    },
    fonts: { display: 'Chakra Petch', body: 'Barlow', numeric: 'Chakra Petch' },
    tags: ['BCCI-inspired', 'India', 'T20', 'night match', 'technical', 'broadcast'],
    coverColor: '#ff7a1a',
    license: 'Commercial',
    price: 0,
    disclaimer: 'Original, unofficial broadcast-inspired design. No BCCI, team, tournament or broadcaster marks are included.',
  },
];

export function buildDiscoverTheme(pack: DiscoverPack): Theme {
  const theme = createTheme({
    name: pack.name,
    archetype: pack.archetype,
    palette: pack.palette,
    description: `${pack.description} ${pack.disclaimer}`,
    author: 'Cricket Motion Studio',
  });
  theme.tagline = pack.tagline;
  theme.fonts = pack.fonts;
  theme.tags = pack.tags;
  theme.license = pack.license;
  theme.price = pack.price;
  theme.coverColor = pack.coverColor;
  theme.status = 'draft';
  theme.version = '1.0.0';
  theme.graphics = buildAllGraphics(theme);
  return theme;
}

export function discoverGraphicCategory(key: string): string {
  if (key === 'scoreboard' || key === 'compact-scoreboard' || key === 'replay') return 'Scoreboards';
  if (key === 'batting-summary' || key === 'bowling-summary') return 'Summaries';
  if (key === 'player-intro' || key === 'team-intro' || key === 'team-compare' || key === 'playing-xi') return 'Players & teams';
  if (key === 'points-table') return 'Standings';
  if (key.startsWith('event-')) return 'Events';
  return 'Breaks';
}

export const DISCOVER_CATEGORIES = ['All', 'Scoreboards', 'Summaries', 'Players & teams', 'Standings', 'Events', 'Breaks'];
