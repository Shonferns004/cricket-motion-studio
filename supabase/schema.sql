-- Cricket Motion Studio — Supabase schema
-- Run this once in the Supabase SQL editor (or `npx supabase db push`).
-- It creates the document store used by server/store.ts, the realtime event
-- log that fans commands out to every studio/output client, and the RLS and
-- publication settings those two need.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Workspace records
-- One row per entity (theme, match, listing, asset, ...). The server keeps the
-- same StudioDB shapes in memory and mirrors each collection here, so existing
-- REST contracts do not change.
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- Realtime event log
-- The API inserts one row per broadcast (match:update, theme:update,
-- graphics:command, data:invalidate). Clients subscribe to INSERTs on this
-- table, which is far more reliable than holding a server websocket and works
-- for remote OBS machines, phones and tablet control surfaces.
-- ---------------------------------------------------------------------------
create table if not exists public.studio_events (
  id         bigint      generated always as identity primary key,
  topic      text        not null,
  payload    jsonb       not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists studio_events_created_idx
  on public.studio_events (created_at desc);

-- Keep the log small. The API also prunes on boot and hourly, but pg_cron
-- makes the database self-cleaning if it is enabled on the project.
create or replace function public.prune_studio_events()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.studio_events
  where created_at < now() - interval '15 minutes';
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- Workspace rows are service-role only: the browser never reads themes, assets
-- or matches directly, it goes through the API. The event log is read-only for
-- anon/authenticated because Realtime postgres_changes is authorized by RLS.
-- Writes happen exclusively through the service role, which bypasses RLS.
-- ---------------------------------------------------------------------------
alter table public.studio_records enable row level security;
alter table public.studio_events  enable row level security;

drop policy if exists "studio records are readable" on public.studio_records;
drop policy if exists "studio events are readable" on public.studio_events;

create policy "studio events are readable"
  on public.studio_events for select
  to anon, authenticated
  using (true);

revoke all on public.studio_records from anon, authenticated;
grant select on public.studio_events to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime publication
-- Only the compact event log is published. Theme and match documents stay in
-- studio_records and are fetched through the API, so multi-megabyte graphics
-- never travel through Realtime.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'studio_events'
    ) then
      alter publication supabase_realtime add table public.studio_events;
    end if;
  end if;
end
$$;

-- Optional: schedule the prune job when pg_cron is available.
-- select cron.schedule('prune-studio-events', '*/10 * * * *', 'select public.prune_studio_events()');

-- Ask PostgREST to reload its schema cache so the new tables are visible to the
-- REST API immediately (Supabase usually does this automatically on DDL).
notify pgrst, 'reload schema';
