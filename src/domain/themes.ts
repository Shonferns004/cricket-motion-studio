import { buildAllGraphics } from './graphics';
import type { Archetype, EntityPalette, Graphic, Theme, ThemeFonts } from './types';

interface Preset {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  archetype: Archetype;
  palette: EntityPalette;
  fonts: ThemeFonts;
  tags: string[];
  license: Theme['license'];
  price: number;
  coverColor: string;
}

const PRESETS: Preset[] = [
  {
    slug: 'neon-strike',
    name: 'Neon Strike',
    tagline: 'Electric velocity for the short format.',
    description:
      'A high-velocity T20 identity built on angular cuts, electric cyan and a hot orange counterpoint. Score blocks snap into place, boundaries streak across the frame and wickets land with a hard data slam.',
    archetype: 'neon',
    palette: {
      bg: '#050c11',
      bgAlt: '#081a24',
      ink: '#eafcff',
      muted: '#8fb8c6',
      accent: '#00e5ff',
      accent2: '#ff7a1a',
      line: '#1d3a47',
      glow: '#00e5ff',
    },
    fonts: { display: 'Chakra Petch', body: 'Barlow', numeric: 'Chakra Petch' },
    tags: ['T20', 'angular', 'cyan', 'high-energy', 'broadcast'],
    license: 'Commercial',
    price: 149,
    coverColor: '#00e5ff',
  },
  {
    slug: 'royal-premier',
    name: 'Royal Premier',
    tagline: 'The ceremony of the long game.',
    description:
      'Deep navy, brushed gold and symmetrical ceremony. Built for flagship fixtures and player presentations, Royal Premier uses measured mask reveals, double rules and engraved serif letterforms.',
    archetype: 'royal',
    palette: {
      bg: '#070b1e',
      bgAlt: '#0d1433',
      ink: '#f4ecd8',
      muted: '#b8ac8a',
      accent: '#e7c56b',
      accent2: '#8ea0ff',
      line: '#333a63',
      glow: '#e7c56b',
    },
    fonts: { display: 'Cinzel', body: 'Barlow', numeric: 'Barlow Condensed' },
    tags: ['premium', 'gold', 'ceremony', 'serif', 'franchise'],
    license: 'Extended Commercial',
    price: 249,
    coverColor: '#e7c56b',
  },
  {
    slug: 'stadium-edge',
    name: 'Stadium Edge',
    tagline: 'Concrete, floodlights and a hard cut.',
    description:
      'Sports red, black and a brutal condensed scale. Stadium Edge is engineered for maximum legibility in a packed stadium bowl: slab panels, hazard stripes, stutter cuts and a ticker that never stops moving.',
    archetype: 'stadium',
    palette: {
      bg: '#08080a',
      bgAlt: '#17171b',
      ink: '#ffffff',
      muted: '#a1a1aa',
      accent: '#ff3b2f',
      accent2: '#ffd23f',
      line: '#2c2c31',
      glow: '#ff3b2f',
    },
    fonts: { display: 'Anton', body: 'Barlow Condensed', numeric: 'Anton' },
    tags: ['sports', 'red', 'bold', 'stadium', 'high-contrast'],
    license: 'Commercial',
    price: 179,
    coverColor: '#ff3b2f',
  },
  {
    slug: 't20-arena',
    name: 'T20 Arena',
    tagline: 'A stadium from the next decade.',
    description:
      'Violet haze, orbital light and a glass capsule scoreboard. T20 Arena pairs dimensional rings with particle bursts and a luminous chase equation, tuned for night matches and streaming-first productions.',
    archetype: 'arena',
    palette: {
      bg: '#080411',
      bgAlt: '#1a0c33',
      ink: '#f4ecff',
      muted: '#a998c9',
      accent: '#b43cff',
      accent2: '#29d3ff',
      line: '#32215a',
      glow: '#b43cff',
    },
    fonts: { display: 'Orbitron', body: 'Sora', numeric: 'Sora' },
    tags: ['future', 'purple', 'particles', 'night', 'streaming'],
    license: 'Commercial',
    price: 199,
    coverColor: '#b43cff',
  },
];

/**
 * Neutral starting point for a from-scratch theme. The graphics scaffold and
 * archetype layout stay the same; only the styling is intentionally generic so
 * the designer can build their own direction.
 */
export const FRESH_START = {
  name: 'Fresh start',
  tagline: 'A clean slate, ready for your own direction.',
  description:
    'One empty 1920×1080 canvas with neutral type and a cool blue accent. No preset graphics, layers or motion — draw everything yourself.',
  palette: {
    bg: '#0b0d12',
    bgAlt: '#141922',
    ink: '#f3f5f9',
    muted: '#8a93a3',
    accent: '#5b8cff',
    accent2: '#2dd4bf',
    line: '#242b38',
    glow: '#5b8cff',
  } satisfies EntityPalette,
  fonts: { display: 'Barlow Condensed', body: 'Barlow', numeric: 'Barlow Condensed' } satisfies ThemeFonts,
};

export function createBlankCanvas(theme: Theme): Graphic {
  return {
    id: `graphic-${theme.id}-blank`,
    key: 'custom-blank',
    name: 'Blank canvas',
    category: 'Custom',
    width: 1920,
    height: 1080,
    background: null,
    elements: [],
    animations: [],
    duration: 4,
    fps: 60,
    preset: 'custom',
    description: `Empty 1920×1080 canvas for ${theme.name}`,
    behavior: 'persistent',
  };
}

const THEME_IDS = ['theme-neon-strike', 'theme-royal-premier', 'theme-stadium-edge', 'theme-t20-arena'];
const AUTHORS = ['Cricket Motion Studio', 'Cricket Motion Studio', 'House of Edge', 'Cricket Motion Studio'];

export function makeStarterThemes(): Theme[] {
  return PRESETS.map((preset, i) => {
    const base: Theme = {
      id: THEME_IDS[i],
      slug: preset.slug,
      name: preset.name,
      tagline: preset.tagline,
      description: preset.description,
      author: AUTHORS[i],
      version: '1.0.0',
      license: preset.license,
      price: preset.price,
      status: 'published',
      archetype: preset.archetype,
      palette: preset.palette,
      fonts: preset.fonts,
      tags: preset.tags,
      graphics: [],
      createdAt: '2026-11-02T10:00:00.000Z',
      updatedAt: '2026-12-04T17:24:00.000Z',
      publishedAt: '2026-11-10T09:00:00.000Z',
      starred: i === 0,
      coverColor: preset.coverColor,
    };
    base.graphics = buildAllGraphics(base);
    return base;
  });
}

export function createTheme(input: {
  name: string;
  archetype?: Archetype;
  palette?: Partial<EntityPalette>;
  description?: string;
  author?: string;
  fresh?: boolean;
}): Theme {
  const archetype = input.archetype ?? 'neon';
  const preset = PRESETS.find((p) => p.archetype === archetype) ?? PRESETS[0];
  const base = input.fresh ? FRESH_START : preset;
  const slug =
    input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `theme-${Date.now()}`;
  const id = `theme-${slug}-${Math.random().toString(36).slice(2, 7)}`;
  const theme: Theme = {
    id,
    slug,
    name: input.name,
    tagline: base.tagline,
    description: input.description ?? base.description,
    author: input.author ?? 'You',
    version: '0.1.0',
    license: 'Commercial',
    price: 0,
    status: 'draft',
    archetype,
    palette: { ...base.palette, ...(input.palette ?? {}) },
    fonts: base.fonts,
    tags: input.fresh ? ['fresh', 'neutral', 'custom'] : [...preset.tags.slice(0, 4), 'custom'],
    graphics: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    coverColor: input.fresh ? FRESH_START.palette.accent : preset.coverColor,
  };
  theme.graphics = input.fresh ? [createBlankCanvas(theme)] : buildAllGraphics(theme);
  return theme;
}

export function duplicateTheme(theme: Theme, name?: string): Theme {
  const now = new Date().toISOString();
  return {
    ...structuredClone(theme),
    id: `theme-${theme.slug}-copy-${Math.random().toString(36).slice(2, 7)}`,
    name: name ?? `${theme.name} Copy`,
    slug: `${theme.slug}-copy-${Math.random().toString(36).slice(2, 5)}`,
    status: 'draft',
    version: '0.1.0',
    createdAt: now,
    updatedAt: now,
    publishedAt: undefined,
    graphics: theme.graphics.map((g) => ({
      ...structuredClone(g),
      id: `graphic-${Math.random().toString(36).slice(2, 9)}-${g.key}`,
    })),
  };
}

export const PRESET_PALETTES = PRESETS.map((p) => ({
  archetype: p.archetype,
  name: p.name,
  palette: p.palette,
  fonts: p.fonts,
}));
