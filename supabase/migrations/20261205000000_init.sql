-- Ayllo schema for Supabase Postgres.
--
-- Conventions (see docs/rebuild-plan.md):
--   ids are text, timestamps are bigint milliseconds since the epoch, flags are integer 0/1,
--   user ids are text (the Supabase Auth uid) with no foreign key to auth.users.
--
-- Only the server reaches these tables, over the direct database connection.
-- Row level security is enabled on every table with no policy, and the Data API roles
-- (anon, authenticated) have no privileges, so the public API keys cannot read or write anything.
--
-- The same file is applied by PGlite for local development and tests.

create table listings (
  id text primary key,
  owner_id text not null,
  name text not null,
  title text not null,
  description text not null,
  category text not null,
  kind text not null,
  condition text not null,
  area text not null,
  pickup text not null,
  attributes text not null default '{}',
  call_opt_in integer not null default 0,
  photos text not null default '[]',
  status text not null default 'available',
  recipient_id text,
  recipient_need_id text,
  handoff_notes text,
  created_at bigint not null,
  updated_at bigint not null,
  constraint listing_status_valid check (status in ('available', 'reserved', 'given')),
  constraint listing_kind_valid check (kind in ('offer', 'request', 'time'))
);
create index listings_public_status on listings (status, created_at);
create index listings_owner on listings (owner_id);

create table needs (
  id text primary key,
  user_id text not null,
  title text not null,
  category text not null,
  area text not null default '',
  description text not null default '',
  attributes text not null default '{}',
  call_opt_in integer not null default 0,
  source_listing_id text,
  status text not null default 'open',
  reserved_listing_id text,
  created_at bigint not null,
  updated_at bigint not null,
  constraint need_status_valid check (status in ('open', 'reserved', 'fulfilled', 'cancelled'))
);
create index needs_user on needs (user_id);
create index needs_source_listing on needs (source_listing_id);

create table requests (
  id text primary key,
  listing_id text not null references listings (id),
  requester_id text not null,
  need_id text references needs (id),
  expires_at bigint not null default 0,
  withdrawn integer not null default 0,
  name text not null,
  message text not null,
  created_at bigint not null
);
create unique index one_request_per_person on requests (listing_id, requester_id);
create index requests_requester on requests (requester_id);
create index requests_need on requests (need_id);

create table pledges (
  id text primary key,
  user_id text not null,
  target text not null,
  amount_cents integer not null,
  created_at bigint not null
);
create index pledges_user on pledges (user_id);

create table phone_profiles (
  user_id text primary key,
  first_name text not null,
  phone_cipher text,
  verified_at bigint,
  last_called_at bigint,
  pending_cipher text,
  verification_started_at bigint,
  verification_count integer not null default 0,
  verification_day integer not null default 0,
  code_attempts integer not null default 0,
  recipient_consent integer not null default 0,
  giver_consent integer not null default 0,
  paused integer not null default 1,
  consent_at bigint,
  updated_at bigint not null
);

create table call_jobs (
  id text primary key,
  listing_id text not null references listings (id),
  need_id text not null references needs (id),
  giver_id text not null,
  recipient_id text not null,
  score integer not null,
  match_reason text not null,
  status text not null default 'queued',
  provider_call_id text,
  control_cipher text,
  attempts integer not null default 0,
  hold_until bigint,
  decision text,
  outcome text,
  transfer_started_at bigint,
  ended_at bigint,
  created_at bigint not null,
  updated_at bigint not null
);
create unique index call_jobs_pair on call_jobs (listing_id, need_id);
create unique index call_jobs_provider on call_jobs (provider_call_id);
create index call_jobs_dispatch on call_jobs (status, score, created_at);
create index call_jobs_recipient on call_jobs (recipient_id, created_at);
create index call_jobs_need on call_jobs (need_id);

create table need_matches (
  id text primary key,
  listing_id text not null references listings (id),
  need_id text not null references needs (id),
  recipient_id text not null,
  score integer not null,
  reason text not null,
  read_at bigint,
  dismissed_at bigint,
  created_at bigint not null,
  updated_at bigint not null
);
create unique index need_matches_pair on need_matches (listing_id, need_id);
create index need_matches_recipient on need_matches (recipient_id, created_at);
create index need_matches_need on need_matches (need_id);

create table user_blocks (
  id text primary key,
  blocker_id text not null,
  blocked_id text not null,
  label text not null,
  created_at bigint not null
);
create unique index user_blocks_pair on user_blocks (blocker_id, blocked_id);
create index user_blocks_reverse on user_blocks (blocked_id, blocker_id);

create table reports (
  id text primary key,
  reporter_id text not null,
  target_type text not null,
  target_id text not null,
  reason text not null,
  details text not null,
  created_at bigint not null
);
create unique index reports_duplicate on reports (reporter_id, target_type, target_id, reason);

create table ai_usage (
  id text primary key,
  user_id text not null,
  day integer not null,
  count integer not null
);

create table profiles (
  user_id text primary key,
  area text not null,
  radius_miles integer not null default 0,
  updated_at bigint not null
);

-- Photo bytes when Supabase Storage is not configured (SUPABASE_SECRET_KEY unset).
create table photo_blobs (
  key text primary key,
  content_type text not null,
  bytes bytea not null,
  created_at bigint not null
);

alter table listings enable row level security;
alter table needs enable row level security;
alter table requests enable row level security;
alter table pledges enable row level security;
alter table phone_profiles enable row level security;
alter table call_jobs enable row level security;
alter table need_matches enable row level security;
alter table user_blocks enable row level security;
alter table reports enable row level security;
alter table ai_usage enable row level security;
alter table profiles enable row level security;
alter table photo_blobs enable row level security;

-- The Data API roles exist on Supabase only. PGlite (local development, tests) skips this block.
do $$
declare
  api_role text;
begin
  foreach api_role in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = api_role) then
      execute format(
        'revoke all on table listings, needs, requests, pledges, phone_profiles, call_jobs, need_matches, user_blocks, reports, ai_usage, profiles, photo_blobs from %I',
        api_role
      );
    end if;
  end loop;
end
$$;
