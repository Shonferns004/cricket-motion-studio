-- Cricket Motion Studio — PostgreSQL schema (direct connection)
--
-- Used when DATABASE_URL (and no Supabase project) is configured. The server
-- talks to PostgreSQL directly through server/postgres.ts, using the same
-- document-store shapes as supabase/schema.sql:
--
--   studio_records  one row per entity (theme, match, listing, asset, ...)
--   studio_events   append-only log of broadcasts (kept small, pruned to 15m)
--
-- Unlike the Supabase schema this file needs no RLS, PostgREST roles or
-- realtime publication — the browser only ever talks to the Studio API.
--
-- Apply with:
--   psql "$DATABASE_URL" -f server/sql/postgres.sql

create table if not exists public.studio_records (
  collection text        not null,
  id         text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  constraint studio_records_pkey primary key (collection, id)
);

create index if not exists studio_records_collection_idx
  on public.studio_records (collection);

create index if not exists studio_records_updated_idx
  on public.studio_records (updated_at desc);

create table if not exists public.studio_events (
  id         bigint      generated always as identity primary key,
  topic      text        not null,
  payload    jsonb       not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists studio_events_created_idx
  on public.studio_events (created_at desc);

create or replace function public.prune_studio_events()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.studio_events
  where created_at < now() - interval '15 minutes';
$$;
