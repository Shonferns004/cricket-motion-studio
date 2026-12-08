import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Download,
  ExternalLink,
  ImagePlus,
  Layers,
  Package,
  PenTool,
  Play,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Upload,
  X,
} from 'lucide-react';
import type { Listing, Review, Theme } from '@/domain/types';
import { useBootstrap, useInvalidateAll } from '@/hooks/useStudio';
import { api, ApiError } from '@/lib/api';
import { buildMatchView, defaultMatchForTheme } from '@/domain/match';
import { BroadcastBackdrop, ScaledStage } from '@/renderer/GraphicsRenderer';
import { coverDataUrl } from '@/lib/covers';
import { downloadThemePackage, importThemePackage } from '@/lib/packageIO';
import { validateTheme } from '@/domain/packageSchema';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Modal,
  NumberField,
  Select,
  Tabs,
  Textarea,
  toast,
} from '@/components/ui';
import { cn, formatDate, relativeTime } from '@/lib/utils';

function Stars({ rating, size = 11 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn(i <= Math.round(rating) ? 'fill-[#c9971f] text-[#c9971f]' : 'text-ink-500')} style={{ width: size, height: size }} />
      ))}
    </span>
  );
}

function ListingPreview({ theme, listing }: { theme?: Theme; listing: Listing }) {
  const { data } = useBootstrap();
  const match = theme ? defaultMatchForTheme(theme.id, data?.matches) : data?.matches[0];
  const view = useMemo(() => (match ? buildMatchView(match) : {}), [match]);
  const graphic = theme?.graphics.find((g) => g.key === 'scoreboard') ?? theme?.graphics[0];
  return (
    <div className="relative aspect-video overflow-hidden">
      <BroadcastBackdrop />
      {graphic ? (
        <ScaledStage graphic={graphic} data={view} playing={false} loop={false} mode="preview" className="absolute inset-0" />
      ) : (
        <img src={listing.previews[0] ?? ''} alt={listing.title} className="absolute inset-0 h-full w-full object-cover" />
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-between p-2">
        <Badge tone="neutral" className="bg-black/60 text-white/90 border-white/15">{listing.category}</Badge>
        {listing.price === 0 ? <Badge tone="ok" className="bg-black/60 text-white/90 border-white/15">Free</Badge> : <Badge tone="gold" className="bg-black/60 text-white/90 border-white/15">${listing.price}</Badge>}
      </div>
    </div>
  );
}

function ListingCard({ listing, theme, onOpen }: { listing: Listing; theme?: Theme; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="group overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850 text-left transition-colors hover:border-ink-600"
    >
      <ListingPreview listing={listing} theme={theme} />
      <div className="px-3 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-semibold text-paper">{listing.title}</p>
            <p className="mt-0.5 truncate text-[9.5px] text-muted">{listing.summary}</p>
          </div>
          <span className="shrink-0 font-cond text-[20px] font-semibold leading-none tabular-nums text-paper">{listing.price === 0 ? 'Free' : `$${listing.price}`}</span>
        </div>
        <div className="mt-2 flex items-center gap-2 text-[9px] text-muted">
          <Stars rating={listing.rating} size={9} />
          <span className="tabular-nums">{listing.rating ? listing.rating.toFixed(1) : 'New'}</span>
          <span>·</span>
          <span>{listing.sales} sales</span>
          <span className="ml-auto flex items-center gap-1 text-muted"><BadgeCheck className="h-2.5 w-2.5" /> {listing.author}</span>
        </div>
      </div>
    </button>
  );
}

export function MarketplacePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data } = useBootstrap();
  const invalidate = useInvalidateAll();
  const qc = useQueryClient();
  const [tab, setTab] = useState(searchParams.get('theme') ? 'creator' : 'browse');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [open, setOpen] = useState<Listing | null>(null);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewAuthor, setReviewAuthor] = useState('Verified buyer');
  const [evalMode, setEvalMode] = useState(false);

  const listings = data?.listings ?? [];
  const themes = data?.themes ?? [];
  const themeOf = (l: Listing) => themes.find((t) => t.id === l.themeId);

  const featured = listings.find((l) => l.featured) ?? listings[0];
  const featuredTheme = featured ? themeOf(featured) : undefined;
  const featuredMatch = featuredTheme ? defaultMatchForTheme(featuredTheme.id, data?.matches) : data?.matches[0];
  const featuredView = useMemo(() => (featuredMatch ? buildMatchView(featuredMatch) : {}), [featuredMatch]);

  const categories = useMemo(() => ['All', ...Array.from(new Set(listings.map((l) => l.category)))], [listings]);
  const filtered = useMemo(() => {
    let list = [...listings].filter((l) => l.status === 'published');
    if (category !== 'All') list = list.filter((l) => l.category === category);
    if (priceFilter === 'free') list = list.filter((l) => l.price === 0);
    if (priceFilter === 'paid') list = list.filter((l) => l.price > 0);
    if (search.trim()) list = list.filter((l) => `${l.title} ${l.summary} ${l.tags.join(' ')} ${l.author}`.toLowerCase().includes(search.toLowerCase()));
    return list.sort((a, b) => Number(b.featured) - Number(a.featured) || b.sales - a.sales);
  }, [listings, category, priceFilter, search]);

  const openListing = (listing: Listing) => {
    setOpen(listing);
    setReviewBody('');
    setReviewRating(5);
    setEvalMode(false);
  };

  const acquire = async (listing: Listing, demo?: boolean) => {
    try {
      const purchase = await api.purchase(listing.id, demo ? 'demo' : undefined, 'You');
      await invalidate();
      toast(
        demo ? 'Evaluation licence issued' : 'Licence issued',
        demo ? 'Evaluation only — not cleared for broadcast.' : `${listing.title} added to your purchases.`,
        'ok',
      );
      setEvalMode(false);
      void purchase;
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PAYMENT_PROVIDER_REQUIRED') {
        setEvalMode(true);
        toast('Payment provider not configured', 'Paid checkout needs Stripe. You can still issue an evaluation licence.', 'error');
      } else {
        toast('Could not acquire licence', err instanceof Error ? err.message : 'Unknown error', 'error');
      }
    }
  };

  const submitReview = async () => {
    if (!open || !reviewBody.trim()) return;
    try {
      await api.createReview(open.id, { author: reviewAuthor, rating: reviewRating, body: reviewBody });
      await invalidate();
      setReviewBody('');
      toast('Review posted', 'Thank you — it is live on the listing.', 'ok');
    } catch (err) {
      toast('Review failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const downloadPurchase = async (themeId: string) => {
    const theme = themes.find((t) => t.id === themeId);
    if (!theme) return;
    const match = defaultMatchForTheme(theme.id, data?.matches);
    try {
      const result = await downloadThemePackage(theme, match);
      await api.createExport({ themeId, themeName: theme.name, version: theme.version, filename: result.filename, size: `${(result.size / 1024 / 1024).toFixed(2)} MB` });
      await invalidate();
      toast('Download started', result.filename, 'ok');
    } catch (err) {
      toast('Download failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const openReviews = data?.reviews.filter((r) => r.listingId === open?.id) ?? [];
  const openTheme = open ? themeOf(open) : undefined;
  const openMatch = openTheme ? defaultMatchForTheme(openTheme.id, data?.matches) : data?.matches[0];
  const openView = useMemo(() => (openMatch ? buildMatchView(openMatch) : {}), [openMatch]);
  const openGraphic = openTheme?.graphics.find((g) => g.key === 'scoreboard') ?? openTheme?.graphics[0];

  return (
    <div className="mx-auto w-full max-w-[1600px] p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-cond text-[34px] font-semibold leading-none tracking-[-0.01em] text-paper">Theme Marketplace</h1>
          <p className="mt-1.5 text-[11.5px] text-muted">Complete cricket identities from independent motion designers. Every listing is a validated package.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="md" variant="outline" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => navigate('/packages?import=1')}>Upload package</Button>
          <Button size="md" variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => setTab('creator')}>Sell a theme</Button>
        </div>
      </div>

      <Tabs
        className="mt-4"
        tabs={[
          { value: 'browse', label: 'Browse', count: listings.filter((l) => l.status === 'published').length },
          { value: 'creator', label: 'Creator studio' },
          { value: 'purchases', label: 'Purchases & licences', count: data?.purchases.length ?? 0 },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'browse' && (
        <>
          {featured && featuredTheme && (
            <section className="mt-4 grid overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850 lg:grid-cols-[1.5fr_1fr]">
              <div className="relative min-h-[300px] border-b border-ink-700 lg:border-b-0 lg:border-r">
                <BroadcastBackdrop />
                {featuredTheme.graphics.find((g) => g.key === 'scoreboard') && (
                  <ScaledStage
                    graphic={featuredTheme.graphics.find((g) => g.key === 'scoreboard')!}
                    data={featuredView}
                    playing
                    loop={false}
                    mode="preview"
                    className="absolute inset-0"
                  />
                )}
                <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5">
                  <Badge tone="accent"><Sparkles className="h-2.5 w-2.5" /> Featured package</Badge>
                  <Badge tone="neutral" className="bg-black/60 text-white/90 border-white/15">Animated preview</Badge>
                </div>
              </div>
              <div className="flex flex-col p-4">
                <h2 className="font-cond text-[34px] font-semibold leading-none text-paper">{featured.title}</h2>
                <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{featured.summary}</p>
                <div className="mt-3 flex items-center gap-2">
                  <Stars rating={featured.rating} />
                  <span className="text-[10px] text-paper">{featured.rating.toFixed(1)}</span>
                  <span className="text-[9px] text-muted">({featured.ratingCount} reviews · {featured.sales} sales)</span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 border-y border-ink-700 py-2.5">
                  {[
                    ['Graphics', featuredTheme.graphics.length],
                    ['Layers', featuredTheme.graphics.reduce((n, g) => n + g.elements.length, 0)],
                    ['Motion tracks', featuredTheme.graphics.reduce((n, g) => n + g.animations.length, 0)],
                  ].map(([label, value]) => (
                    <div key={String(label)}>
                      <p className="text-[8.5px] uppercase tracking-[0.08em] text-muted">{label}</p>
                      <p className="mt-0.5 font-cond text-[20px] font-semibold leading-none tabular-nums text-paper">{value}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <div>
                    <p className="text-[8.5px] uppercase tracking-[0.08em] text-muted">Licence</p>
                    <p className="text-[11px] text-paper">{featured.license}</p>
                  </div>
                  <p className="font-cond text-[36px] font-semibold leading-none text-paper">${featured.price}</p>
                </div>
                <div className="mt-auto flex items-center gap-2 pt-3">
                  <Button size="md" variant="primary" icon={<ShoppingBag className="h-4 w-4" />} onClick={() => openListing(featured)}>Acquire package</Button>
                  <Button size="md" variant="outline" icon={<ExternalLink className="h-3.5 w-3.5" />} onClick={() => window.open(`/output/${featuredTheme.id}`, '_blank')}>Live preview</Button>
                </div>
              </div>
            </section>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {categories.map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={cn(
                    'rounded-[4px] border px-2 py-1 text-[9.5px] transition-colors',
                    category === c ? 'border-accent/40 bg-accent/10 text-paper' : 'border-ink-700 text-muted hover:border-ink-600 hover:text-paper',
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-[4px] border border-ink-700 p-0.5">
                {[['all', 'Any price'], ['free', 'Free'], ['paid', 'Paid']].map(([v, label]) => (
                  <button key={v} onClick={() => setPriceFilter(v as 'all')} className={cn('rounded-[2px] px-1.5 py-0.5 text-[9px]', priceFilter === v ? 'bg-ink-700 text-paper' : 'text-muted hover:text-paper')}>{label}</button>
                ))}
              </div>
              <div className="relative w-[220px]">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search the market" className="h-7 pl-7 text-[11px]" />
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((listing) => (
              <ListingCard key={listing.id} listing={listing} theme={themeOf(listing)} onOpen={() => openListing(listing)} />
            ))}
          </div>
          {filtered.length === 0 && (
            <EmptyState icon={<ShoppingBag className="h-6 w-6" />} title="No listings match" description="Try another category or clear the search." />
          )}
        </>
      )}

      {tab === 'creator' && <CreatorStudio themes={themes} initialThemeId={searchParams.get('theme') ?? undefined} onDone={() => setTab('browse')} />}

      {tab === 'purchases' && (
        <div className="mt-4 space-y-4">
          <section className="overflow-hidden rounded-[8px] border border-ink-700 bg-ink-850">
            <div className="flex items-center justify-between border-b border-ink-700 px-3 py-2">
              <div>
                <h2 className="text-[12px] font-semibold text-paper">Purchase history</h2>
                <p className="text-[9.5px] text-muted">Demo licences are marked clearly and are not cleared for broadcast.</p>
              </div>
              <Badge tone="accent">Demo ledger</Badge>
            </div>
            <div className="divide-y divide-ink-800">
              {(data?.purchases ?? []).map((p) => {
                const license = data?.licenses.find((l) => l.purchaseId === p.id);
                const listing = listings.find((l) => l.id === p.listingId);
                return (
                  <div key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-ink-600 bg-ink-800"><Package className="h-3.5 w-3.5 text-muted" /></div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] text-paper">{listing?.title ?? p.listingId}</p>
                      <p className="text-[9px] text-muted">{p.buyerName} · {p.license} · {formatDate(p.createdAt)}</p>
                    </div>
                    <span className={cn('text-[9px]', p.status === 'demo' ? 'text-[#b45309]' : 'text-ok')}>{p.status === 'demo' ? 'Evaluation' : 'Paid'}</span>
                    <span className="font-mono text-[8.5px] text-muted">{license?.key ?? '—'}</span>
                    <Button size="xs" variant="outline" icon={<Download className="h-3 w-3" />} onClick={() => void downloadPurchase(p.themeId)}>Download</Button>
                  </div>
                );
              })}
              {(data?.purchases ?? []).length === 0 && <div className="px-3 py-6 text-center text-[10.5px] text-muted">No purchases yet. Acquire a package to generate a licence.</div>}
            </div>
          </section>
          <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-ok" />
              <h2 className="text-[12px] font-semibold text-paper">Payments boundary</h2>
            </div>
            <p className="mt-1 max-w-3xl text-[10px] leading-relaxed text-muted">
              Paid checkout is not faked. Configure <code className="text-select">STRIPE_SECRET_KEY</code> and <code className="text-select">STRIPE_WEBHOOK_SECRET</code>, then implement <code className="text-select">POST /api/checkout</code> against your Stripe account. Until then, paid listings can issue a clearly labelled evaluation licence.
            </p>
          </section>
        </div>
      )}

      <Modal
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.title ?? 'Listing'}
        description={open ? `${open.category} · ${open.license} · v${open.version}` : ''}
        width="max-w-[960px]"
        footer={
          open ? (
            <>
              <Button variant="ghost" onClick={() => setOpen(null)}>Close</Button>
              {openTheme && <Button variant="outline" icon={<PenTool className="h-3.5 w-3.5" />} onClick={() => navigate(`/studio/${openTheme.id}`)}>Open in studio</Button>}
              {open.price === 0 ? (
                <Button variant="primary" icon={<Download className="h-3.5 w-3.5" />} onClick={() => void acquire(open)}>Acquire free licence</Button>
              ) : (
                <Button variant="primary" icon={<ShoppingBag className="h-3.5 w-3.5" />} onClick={() => void acquire(open)}>Buy for ${open.price}</Button>
              )}
            </>
          ) : null
        }
      >
        {open && (
          <div className="space-y-4">
            <div className="grid overflow-hidden rounded-[6px] border border-ink-700 lg:grid-cols-[1.5fr_1fr]">
              <div className="relative aspect-video border-b border-ink-700 lg:border-b-0 lg:border-r">
                <BroadcastBackdrop />
                {openGraphic ? (
                  <ScaledStage graphic={openGraphic} data={openView} playing loop={false} mode="preview" className="absolute inset-0" />
                ) : (
                  <img src={open.previews[0] ?? ''} alt="" className="absolute inset-0 h-full w-full object-cover" />
                )}
              </div>
              <div className="p-3">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.08em] text-muted">Package</p>
                    <p className="mt-0.5 text-[13px] font-semibold text-paper">{open.title}</p>
                    <p className="mt-0.5 text-[9.5px] text-muted">by {open.author}</p>
                  </div>
                  <p className="font-cond text-[28px] font-semibold leading-none text-paper">{open.price === 0 ? 'Free' : `$${open.price}`}</p>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Stars rating={open.rating} />
                  <span className="text-[10px] text-paper">{open.rating ? open.rating.toFixed(1) : 'New'}</span>
                  <span className="text-[9px] text-muted">({open.ratingCount})</span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-ink-700 pt-2 text-[9.5px]">
                  <span className="text-muted">Sales</span><span className="text-right text-paper">{open.sales}</span>
                  <span className="text-muted">Licence</span><span className="text-right text-paper">{open.license}</span>
                  <span className="text-muted">Version</span><span className="text-right font-mono text-paper">{open.version}</span>
                  <span className="text-muted">Graphics</span><span className="text-right text-paper">{openTheme?.graphics.length ?? '—'}</span>
                </div>
                {evalMode && (
                  <div className="mt-2 rounded-[4px] border border-[#ffb020]/30 bg-[#ffb020]/5 p-1.5">
                    <p className="text-[9px] leading-relaxed text-[#92400e]">Payment provider is not configured. Issue an evaluation licence for review only.</p>
                    <Button size="xs" variant="outline" className="mt-1" onClick={() => void acquire(open, true)}>Issue evaluation licence</Button>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">About this package</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">{open.description}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {open.tags.map((t) => <Badge key={t} tone="neutral">{t}</Badge>)}
              </div>
            </div>

            {openTheme && (
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Included graphics</h3>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {openTheme.graphics.map((g) => <span key={g.key} className="rounded-[3px] border border-ink-700 bg-ink-850 px-1.5 py-0.5 text-[9px] text-muted">{g.name}</span>)}
                </div>
              </div>
            )}

            <div className="grid gap-3 lg:grid-cols-2">
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">Reviews</h3>
                <div className="mt-1.5 max-h-[180px] space-y-2 overflow-y-auto pr-1">
                  {openReviews.map((r) => (
                    <div key={r.id} className="rounded-[4px] border border-ink-700 bg-ink-850 p-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-medium text-paper">{r.author}</span>
                        <Stars rating={r.rating} size={8} />
                        <span className="ml-auto text-[8px] text-muted">{relativeTime(r.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-[9.5px] leading-relaxed text-muted">{r.body}</p>
                    </div>
                  ))}
                  {openReviews.length === 0 && <p className="text-[10px] text-muted">No reviews yet. Be the first.</p>}
                </div>
              </div>
              <div className="rounded-[4px] border border-ink-700 bg-ink-850 p-2">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">Write a review</h3>
                <div className="mt-1.5 flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} onClick={() => setReviewRating(n)} aria-label={`${n} stars`}>
                      <Star className={cn('h-4 w-4', n <= reviewRating ? 'fill-[#c9971f] text-[#c9971f]' : 'text-ink-500')} />
                    </button>
                  ))}
                  <Input value={reviewAuthor} onChange={(e) => setReviewAuthor(e.target.value)} className="ml-auto h-6 w-[130px] text-[10px]" placeholder="Your name" />
                </div>
                <Textarea value={reviewBody} onChange={(e) => setReviewBody(e.target.value)} placeholder="What did you broadcast with it? Be specific." className="mt-1.5 min-h-[58px] text-[10.5px]" />
                <Button size="xs" variant="secondary" className="mt-1.5" onClick={() => void submitReview()} disabled={!reviewBody.trim()}>Post review</Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function CreatorStudio({ themes, initialThemeId, onDone }: { themes: Theme[]; initialThemeId?: string; onDone: () => void }) {
  const { data } = useBootstrap();
  const invalidate = useInvalidateAll();
  const qc = useQueryClient();
  const [themeId, setThemeId] = useState(initialThemeId ?? themes[0]?.id ?? '');
  const [title, setTitle] = useState(themes[0]?.name ?? '');
  const [summary, setSummary] = useState(themes[0]?.tagline ?? '');
  const [description, setDescription] = useState(themes[0]?.description ?? '');
  const [category, setCategory] = useState('T20');
  const [price, setPrice] = useState(themes[0]?.price ?? 49);
  const [license, setLicense] = useState<Theme['license']>(themes[0]?.license ?? 'Commercial');
  const [previews, setPreviews] = useState<string[]>([]);
  const [validation, setValidation] = useState<ReturnType<typeof validateTheme> | null>(null);
  const [version, setVersion] = useState('1.0.1');
  const [notes, setNotes] = useState('Marketplace release');
  const [importing, setImporting] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const packageRef = useRef<HTMLInputElement>(null);

  const theme = themes.find((t) => t.id === themeId);
  const existingListings = data?.listings.filter((l) => l.themeId === themeId) ?? [];
  const versions = data?.versions.filter((v) => v.themeId === themeId) ?? [];
  const sales = data?.purchases.filter((p) => existingListings.some((l) => l.id === p.listingId)) ?? [];
  const cover = theme ? coverDataUrl(theme, buildMatchView(defaultMatchForTheme(theme.id, data?.matches))) : '';

  useEffect(() => {
    if (!theme) return;
    setTitle(theme.name);
    setSummary(theme.tagline);
    setDescription(theme.description);
    setPrice(theme.price || 49);
    setLicense(theme.license);
    setValidation(validateTheme(theme));
  }, [themeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const publish = async () => {
    if (!theme) return;
    try {
      const listing = await api.createListing({
        themeId: theme.id,
        title,
        summary,
        description,
        category,
        price,
        license,
        previews: previews.length ? previews : [cover],
      });
      await invalidate();
      toast('Listing published', `${listing.title} is live in the marketplace.`, 'ok');
      onDone();
    } catch (err) {
      if (err instanceof ApiError) toast('Package rejected', err.message, 'error');
      else toast('Publish failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const snapshot = async () => {
    if (!theme) return;
    try {
      await api.createVersion(theme.id, { version, notes });
      await invalidate();
      toast('Version snapshot saved', `${theme.name} v${version}`, 'ok');
    } catch (err) {
      toast('Version failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    }
  };

  const importPackage = async (file: File) => {
    setImporting(true);
    try {
      const result = await importThemePackage(file);
      if (!result.validation.ok) {
        toast('Package failed validation', result.validation.errors[0]?.message ?? 'See package manager.', 'error');
        setImporting(false);
        return;
      }
      const imported = { ...result.theme, id: `theme-${Date.now()}`, status: 'draft' as const, updatedAt: new Date().toISOString() };
      await api.createTheme(imported);
      await invalidate();
      setThemeId(imported.id);
      toast('Package imported', `${imported.name} added as a draft theme.`, 'ok');
    } catch (err) {
      toast('Import failed', err instanceof Error ? err.message : 'Unknown error', 'error');
    } finally {
      setImporting(false);
    }
  };

  const uploadPreviews = (files: FileList) => {
    Array.from(files).slice(0, 4).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => setPreviews((p) => [...p, String(reader.result)].slice(0, 4));
      reader.readAsDataURL(file);
    });
  };

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[12px] font-semibold text-paper">Publish a package</h2>
              <p className="text-[9.5px] text-muted">Validate a complete theme, then list it on the marketplace.</p>
            </div>
            <Badge tone={validation?.ok ? 'ok' : 'live'}>{validation?.ok ? 'Ready to publish' : 'Needs attention'}</Badge>
          </div>
          <div className="mt-3 grid gap-2.5 md:grid-cols-2">
            <Field label="Theme">
              <Select value={themeId} onChange={(e) => setThemeId(e.target.value)}>
                {themes.map((t) => <option key={t.id} value={t.id}>{t.name} · v{t.version}</option>)}
              </Select>
            </Field>
            <Field label="Category">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {['T20', 'Premium', 'Stadium', 'Streaming', 'Domestic', 'Training'].map((c) => <option key={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Listing title" className="md:col-span-2"><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Short summary" className="md:col-span-2"><Input value={summary} onChange={(e) => setSummary(e.target.value)} /></Field>
            <Field label="Description" className="md:col-span-2"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-[72px] text-[10.5px]" /></Field>
            <Field label="Price (USD)"><NumberField value={price} min={0} onChange={setPrice} suffix="$" /></Field>
            <Field label="License">
              <Select value={license} onChange={(e) => setLicense(e.target.value as Theme['license'])}>
                {['CC-BY-4.0', 'Commercial', 'Extended Commercial'].map((l) => <option key={l}>{l}</option>)}
              </Select>
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" icon={<Check className="h-3.5 w-3.5" />} onClick={() => theme && setValidation(validateTheme(theme))}>Validate package</Button>
            <Button size="sm" variant="outline" icon={<ImagePlus className="h-3.5 w-3.5" />} onClick={() => uploadRef.current?.click()}>Add screenshots</Button>
            <input ref={uploadRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => e.target.files && uploadPreviews(e.target.files)} />
            <Button size="sm" variant="outline" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => packageRef.current?.click()} loading={importing}>Import ZIP</Button>
            <input
              ref={packageRef}
              type="file"
              accept=".zip"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void importPackage(file);
                e.target.value = '';
              }}
            />
            <Button size="sm" variant="primary" className="ml-auto" icon={<ShoppingBag className="h-3.5 w-3.5" />} onClick={() => void publish()} disabled={!theme}>Publish listing</Button>
          </div>
          {validation && (
            <div className="mt-2.5 rounded-[4px] border border-ink-700 bg-ink-900/60 p-2">
              <p className="text-[9px] uppercase tracking-[0.08em] text-muted">Validation report</p>
              <div className="mt-1 space-y-0.5">
                {[...validation.errors, ...validation.warnings, ...validation.info].slice(0, 6).map((issue, i) => (
                  <p key={i} className={cn('text-[9px] leading-relaxed', issue.level === 'error' ? 'text-[#b42318]' : issue.level === 'warning' ? 'text-[#92400e]' : 'text-ok')}>
                    {issue.level.toUpperCase()} · {issue.message}
                  </p>
                ))}
              </div>
            </div>
          )}
          <div className="mt-2.5 flex items-center gap-2">
            <img src={cover} alt="Generated cover" className="h-14 w-24 rounded-[3px] border border-ink-700 object-cover" />
            {previews.map((p, i) => (
              <div key={i} className="relative">
                <img src={p} alt={`Preview ${i + 1}`} className="h-14 w-24 rounded-[3px] border border-ink-700 object-cover" />
                <button onClick={() => setPreviews((ps) => ps.filter((_, idx) => idx !== i))} className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-black text-white"><X className="h-2.5 w-2.5" /></button>
              </div>
            ))}
            <p className="text-[9px] text-muted">Auto cover is generated. Upload up to 4 production stills.</p>
          </div>
        </section>

        <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[12px] font-semibold text-paper">Manage listings</h2>
            <span className="text-[9px] text-muted">{existingListings.length} for this theme</span>
          </div>
          <div className="mt-2 divide-y divide-ink-800">
            {existingListings.map((l) => (
              <div key={l.id} className="flex items-center gap-2 py-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-ok" />
                <span className="min-w-0 flex-1 truncate text-[10.5px] text-paper">{l.title}</span>
                <span className="text-[9px] text-muted">${l.price}</span>
                <Badge tone={l.status === 'published' ? 'ok' : 'neutral'}>{l.status}</Badge>
                <span className="text-[9px] text-muted">{l.sales} sales</span>
              </div>
            ))}
            {existingListings.length === 0 && <p className="py-2 text-[10px] text-muted">Not listed yet.</p>}
          </div>
        </section>
      </div>

      <div className="space-y-4">
        <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
          <div className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-select" />
            <h2 className="text-[12px] font-semibold text-paper">Version manager</h2>
          </div>
          <p className="mt-1 text-[9.5px] leading-relaxed text-muted">Snapshot the current theme before a release. Version history is stored with the workspace.</p>
          <div className="mt-2 flex items-center gap-1.5">
            <Input value={version} onChange={(e) => setVersion(e.target.value)} className="h-7 w-[80px] font-mono text-[10px]" />
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="h-7 flex-1 text-[10px]" placeholder="Release notes" />
            <Button size="xs" variant="secondary" onClick={() => void snapshot()}>Save</Button>
          </div>
          <div className="mt-2 divide-y divide-ink-800">
            {versions.slice(0, 5).map((v) => (
              <div key={v.id} className="flex items-center gap-2 py-1">
                <span className="font-mono text-[9px] text-select">v{v.version}</span>
                <span className="min-w-0 flex-1 truncate text-[9px] text-muted">{v.notes}</span>
                <span className="text-[8px] text-muted">{formatDate(v.createdAt)}</span>
              </div>
            ))}
            {versions.length === 0 && <p className="py-1.5 text-[9px] text-muted">No snapshots yet.</p>}
          </div>
        </section>

        <section className="rounded-[8px] border border-ink-700 bg-ink-850 p-3">
          <h2 className="text-[12px] font-semibold text-paper">Sales</h2>
          <p className="mt-1 text-[9.5px] text-muted">Demo ledger · payment provider not configured.</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-cond text-[28px] font-semibold leading-none text-paper">${sales.reduce((n, p) => n + p.price, 0).toLocaleString()}</span>
            <span className="text-[9px] text-muted">{sales.length} licences</span>
          </div>
          <div className="mt-2 space-y-1">
            {sales.slice(0, 4).map((p) => (
              <div key={p.id} className="flex items-center gap-2 text-[9px]">
                <span className="min-w-0 flex-1 truncate text-muted">{p.buyerName}</span>
                <span className="text-paper">${p.price}</span>
                <span className="text-muted">{formatDate(p.createdAt)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
