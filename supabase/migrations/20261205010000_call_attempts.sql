-- Record each outbound attempt once. Webhooks must not move the daily limit window.
create table if not exists call_attempts (
  job_id text not null references call_jobs(id) on delete cascade,
  attempt integer not null check (attempt > 0),
  recipient_id text not null,
  created_at bigint not null,
  primary key (job_id, attempt)
);
create index if not exists call_attempts_recipient_time on call_attempts(recipient_id,created_at);
alter table call_attempts enable row level security;
revoke all on table call_attempts from public;
do $$
begin
  if exists(select 1 from pg_roles where rolname='anon') then execute 'revoke all on table call_attempts from anon'; end if;
  if exists(select 1 from pg_roles where rolname='authenticated') then execute 'revoke all on table call_attempts from authenticated'; end if;
end $$;
-- Legacy rows do not retain individual attempt times. Use the last update
-- conservatively during migration, rather than forgetting calls already made.
insert into call_attempts(job_id,attempt,recipient_id,created_at)
select j.id,s.attempt,j.recipient_id,j.updated_at
from call_jobs j cross join lateral generate_series(1,j.attempts) as s(attempt)
on conflict do nothing;
