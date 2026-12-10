-- HackerVally v2.0 Postgres & Realtime Schema
-- Multi-tenant & allowlist P2-ready; configured for single open event tonight.

create extension if not exists pgcrypto;

-- 1. Events table (P2 multi-tenant ready)
create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  venue_label text not null,
  sponsors jsonb not null default '[]'::jsonb,
  access_mode text not null default 'open' check (access_mode in ('open', 'allowlist')),
  theme_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 2. Event allowlist table (P2 Luma CSV / email gate ready)
create table if not exists event_allowlist (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  unique (event_id, email)
);

-- 3. Expo Booths table (starts at 4x6 = 24 slots, auto-expands infinitely for 100+ projects)
create table if not exists booths (
  id text primary key,
  event_id text not null default 'supabase-builder-day-sg',
  slot_index integer not null check (slot_index >= 0),
  owner_guest_id text not null,
  owner_name text not null,
  owner_email text,
  owner_avatar jsonb not null,
  project_name text not null,
  tagline text not null default '',
  tags text[] not null default '{}',
  demo_url text not null default '',
  theme text not null default 'hacker-green' check (theme in ('hacker-green', 'fintech-purple', 'cyber-orange', 'neon-pink')),
  likes_count integer not null default 0,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, slot_index)
);

-- 4. Moderated persistent comments
create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  booth_id text not null references booths(id) on delete cascade,
  author_guest_id text not null,
  author_name text not null,
  author_avatar jsonb not null,
  body text not null,
  created_at timestamptz not null default now()
);

-- 5. Anti-spam per-guest booth likes
create table if not exists booth_likes (
  booth_id text not null references booths(id) on delete cascade,
  guest_id text not null,
  created_at timestamptz not null default now(),
  primary key (booth_id, guest_id)
);

-- Permissive Hackathon RLS policies
alter table events enable row level security;
alter table event_allowlist enable row level security;
alter table booths enable row level security;
alter table comments enable row level security;
alter table booth_likes enable row level security;

drop policy if exists "Public read events" on events;
create policy "Public read events" on events for select using (true);

drop policy if exists "Public read booths" on booths;
create policy "Public read booths" on booths for select using (true);

drop policy if exists "Public insert booths" on booths;
create policy "Public insert booths" on booths for insert with check (true);

drop policy if exists "Public update booths" on booths;
create policy "Public update booths" on booths for update using (true);

drop policy if exists "Public read comments" on comments;
create policy "Public read comments" on comments for select using (true);

drop policy if exists "Public insert comments" on comments;
create policy "Public insert comments" on comments for insert with check (true);

drop policy if exists "Public read booth_likes" on booth_likes;
create policy "Public read booth_likes" on booth_likes for select using (true);

drop policy if exists "Public insert booth_likes" on booth_likes;
create policy "Public insert booth_likes" on booth_likes for insert with check (true);

-- Explicit table grants required for PostgREST anon/authenticated access
grant usage on schema public to anon, authenticated;
grant select on public.events to anon, authenticated;
grant select, insert, update on public.booths to anon, authenticated;
grant select, insert on public.comments, public.booth_likes to anon, authenticated;

-- Realtime publications
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'booths'
  ) then
    alter publication supabase_realtime add table booths;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'comments'
  ) then
    alter publication supabase_realtime add table comments;
  end if;
end $$;

-- Seed event & 4 cold-start DEMO booths (is_demo = true)
insert into events (slug, name, venue_label, sponsors, access_mode)
values (
  'supabase-builder-day-sg',
  'Supabase Builder Day · Singapore',
  'Lorong AI @ One-North',
  '["Supabase", "Codex", "Stripe"]'::jsonb,
  'open'
)
on conflict (slug) do nothing;

insert into booths (
  id, event_id, slot_index, owner_guest_id, owner_name, owner_email, owner_avatar,
  project_name, tagline, tags, demo_url, theme, likes_count, is_demo
) values
(
  'quqi-hackervally',
  'supabase-builder-day-sg',
  0,
  'builder-quqi-liu',
  'Quqi Liu',
  'cookielau677@gmail.com',
  '{"skinColor":"#ffdbac","hairColor":"#0f172a","hoodieColor":"#22c55e","accessory":"headphones","socialHandle":"@CookieLau","personalUrl":"https://github.com/CookieLau","websiteUrl":"https://supabase.com/builderday/city/singapore","githubUrl":"https://github.com/CookieLau/HackerVally"}'::jsonb,
  'HackerVally',
  'Multiplayer 2D pixel hackathon venue & App Store-style project archive built live at Lorong AI.',
  array['Next.js', 'Supabase', 'Pixel World'],
  'https://github.com/CookieLau/HackerVally',
  'hacker-green',
  24,
  false
),
(
  'demo-supapulse',
  'supabase-builder-day-sg',
  1,
  'demo-host-2',
  'SupaBot#01',
  'builders@supabase.io',
  '{"skinColor":"#ffdbac","hairColor":"#f97316","hoodieColor":"#0ea5e9","accessory":"headphones"}'::jsonb,
  'SupaPulse Realtime',
  'Sub-50ms Postgres change-data-capture telemetry for distributed edge apps.',
  array['Supabase', 'Realtime', 'Postgres'],
  'https://supabase.com/realtime',
  'cyber-orange',
  14,
  true
),
(
  'demo-codex-pilot',
  'supabase-builder-day-sg',
  2,
  'demo-host-3',
  'CodexRunner',
  'codex-sg@openai.com',
  '{"skinColor":"#c68642","hairColor":"#0f172a","hoodieColor":"#a855f7","accessory":"cap"}'::jsonb,
  'Codex Pair Pilot',
  'Autonomous spec-to-PR coding agent tuned for 90-minute hackathon sprints.',
  array['Codex', 'Agents', 'DevTools'],
  'https://openai.com/codex',
  'fintech-purple',
  11,
  true
),
(
  'demo-stripe-split',
  'supabase-builder-day-sg',
  3,
  'demo-host-4',
  'PayCraft#88',
  'devrel-sg@stripe.com',
  '{"skinColor":"#8d5524","hairColor":"#facc15","hoodieColor":"#ec4899","accessory":"crown"}'::jsonb,
  'Stripe Tap Split',
  'One-tap prize & API credit splitting for hackathon teams across ASEAN.',
  array['Stripe', 'Fintech', 'Payments'],
  'https://stripe.com',
  'neon-pink',
  9,
  true
)
on conflict (id) do nothing;
