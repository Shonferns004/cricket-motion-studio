import { randomUUID } from 'node:crypto';
import { makeStarterThemes } from '../src/domain/themes';
import { makeStarterMatches } from '../src/domain/match';
import { DEFAULT_ASSETS } from '../src/domain/assets';
import type { Listing, Review, StudioDB } from '../src/domain/types';

function seedListings(): Listing[] {
  const themes = makeStarterThemes();
  const meta = [
    {
      summary: 'Electric cyan angular T20 package with 19 broadcast graphics and a hard-slam event kit.',
      category: 'T20',
      rating: 4.9,
      ratingCount: 48,
      sales: 214,
      featured: true,
    },
    {
      summary: 'Navy and gold ceremony package for flagship fixtures, player presentations and finals.',
      category: 'Premium',
      rating: 4.8,
      ratingCount: 31,
      sales: 126,
      featured: false,
    },
    {
      summary: 'Sports red, black slabs and maximum legibility. Built for stadium screens and club streams.',
      category: 'Stadium',
      rating: 4.7,
      ratingCount: 27,
      sales: 98,
      featured: false,
    },
    {
      summary: 'Purple orbital rings, particle bursts and a luminous capsule scoreboard for night cricket.',
      category: 'Streaming',
      rating: 4.9,
      ratingCount: 39,
      sales: 171,
      featured: false,
    },
  ];
  return themes.map((theme, i) => ({
    id: `listing-${theme.slug}`,
    themeId: theme.id,
    title: theme.name,
    slug: theme.slug,
    summary: meta[i].summary,
    description: theme.description,
    category: meta[i].category,
    price: theme.price,
    license: theme.license,
    author: theme.author,
    authorId: 'user-studio',
    rating: meta[i].rating,
    ratingCount: meta[i].ratingCount,
    sales: meta[i].sales,
    featured: meta[i].featured,
    status: 'published',
    version: theme.version,
    previews: [],
    tags: theme.tags,
    createdAt: '2026-11-10T09:00:00.000Z',
    updatedAt: theme.updatedAt,
  }));
}

function seedReviews(listings: Listing[]): Review[] {
  const bodies = [
    ['The event animations are the real deal. Six and wicket feel completely different.', 'Priya N.', 5],
    ['Exported cleanly into OBS at 1080 with alpha. Zero setup pain on match day.', 'Marcus D.', 5],
    ['Excellent type system. We retuned the gold and it still held together.', 'Elena V.', 4],
    ['Bought it for a club final. The match-control panel is faster than our old switcher macros.', 'Tom R.', 5],
  ];
  return listings.flatMap((listing, i) =>
    bodies.slice(0, i === 0 ? 3 : 2).map(([body, author, rating], j) => ({
      id: `review-${listing.slug}-${j + 1}`,
      listingId: listing.id,
      author: String(author),
      rating: Number(rating),
      body: String(body),
      createdAt: new Date(Date.now() - (i + j + 1) * 86400000 * 3).toISOString(),
    })),
  );
}

export function seedDB(): StudioDB {
  const themes = makeStarterThemes();
  const listings = seedListings();
  const reviews = seedReviews(listings);
  return {
    themes,
    versions: themes.map((theme) => ({
      id: randomUUID(),
      themeId: theme.id,
      version: theme.version,
      createdAt: theme.updatedAt,
      notes: 'Initial published release',
      snapshot: structuredClone(theme),
    })),
    listings,
    reviews,
    purchases: [
      {
        id: 'purchase-demo-1',
        listingId: 'listing-royal-premier',
        themeId: 'theme-royal-premier',
        buyerId: 'user-demo',
        buyerName: 'Northline Sports',
        price: 249,
        license: 'Extended Commercial',
        status: 'demo',
        createdAt: '2026-11-28T14:20:00.000Z',
      },
      {
        id: 'purchase-demo-2',
        listingId: 'listing-neon-strike',
        themeId: 'theme-neon-strike',
        buyerId: 'user-demo',
        buyerName: 'Coastal Cricket Live',
        price: 149,
        license: 'Commercial',
        status: 'demo',
        createdAt: '2026-11-30T09:05:00.000Z',
      },
    ],
    licenses: [],
    matches: makeStarterMatches(),
    assets: structuredClone(DEFAULT_ASSETS),
    exports: [
      {
        id: 'export-demo-1',
        themeId: 'theme-neon-strike',
        themeName: 'Neon Strike',
        version: '1.0.0',
        filename: 'neon-strike-1.0.0.zip',
        createdAt: '2026-12-03T16:42:00.000Z',
        size: '1.8 MB',
      },
    ],
    templates: [],
    reconstructions: [],
    rundowns: [],
    profiles: [],
    themeOwners: [],
    themeMembers: [],
    themeInvites: [],
    settings: {
      defaultThemeId: 'theme-neon-strike',
      defaultOutput: '1920x1080',
      autosave: true,
      autosaveDelay: 900,
      showSafeAreas: true,
      showGrid: true,
      reducedMotion: false,
      storage: 'local-json',
      paymentProvider: process.env.STRIPE_SECRET_KEY ? 'stripe' : 'unconfigured',
      workspaceName: 'Broadcast Studio',
      operatorName: 'Producer',
    },
  };
}
