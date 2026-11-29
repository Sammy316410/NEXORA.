-- PROPOSAL ONLY. NOT APPLIED. NOT USED BY ANY CODE.
--
-- This file is deliberately outside supabase/migrations/ so that `supabase db push`
-- and `supabase db reset` cannot pick it up. If it is approved, copy it to
-- supabase/migrations/<timestamp>_rate_limits.sql in a reviewed commit.
--
-- Additive only: creates one table and two functions. It does not alter, drop or read
-- any existing object or row. Rollback: rate-limits.rollback.sql.
--
-- Design: a fixed-window counter. Each call to rate_limit_hit() increments one row
-- (bucket, window_start) with a single INSERT ... ON CONFLICT DO UPDATE. Postgres takes
-- the row lock for that statement, so concurrent calls are serialised and no increment
-- is lost. A bucket is an opaque string built by the server (a keyed hash of an email
-- or IP address, never the raw value).

begin;

create table public.rate_limits (
  bucket       text        not null check (char_length(bucket) between 1 and 200),
  window_start timestamptz not null,
  hit_count    integer     not null default 1 check (hit_count > 0),
  primary key (bucket, window_start)
);

comment on table public.rate_limits is
  'Fixed-window request counters. Server-only. Buckets are keyed hashes, never raw emails or IPs. Safe to purge rows older than a day.';

-- Lets rate_limit_purge() find expired windows without scanning the table.
create index rate_limits_window_start_idx on public.rate_limits (window_start);

-- Same posture as every other NEXORA table: RLS on, and NO policies, so anon and
-- authenticated can do nothing. Privileges are also revoked, which is a second lock.
-- The server uses the service-role key, which bypasses RLS.
alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from public, anon, authenticated;

-- Counts one hit and says whether it is within the limit.
--   allowed             true while hit_count <= p_limit. Denied calls still count.
--   hit_count           the count in the current window, including this call
--   retry_after_seconds seconds until the current window ends (at least 1)
-- SECURITY INVOKER (the default) on purpose: it runs with the caller's rights, and only
-- service_role is allowed to call it. The search_path is pinned.
create or replace function public.rate_limit_hit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
returns table (allowed boolean, hit_count integer, retry_after_seconds integer)
language plpgsql
set search_path = pg_catalog, public
as $$
#variable_conflict use_column
declare
  v_now   timestamptz := clock_timestamp();
  v_start timestamptz;
  v_hits  integer;
begin
  if p_bucket is null or char_length(p_bucket) not between 1 and 200 then
    raise exception 'rate_limit_hit: invalid bucket' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100000 then
    raise exception 'rate_limit_hit: invalid limit' using errcode = '22023';
  end if;
  if p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'rate_limit_hit: invalid window' using errcode = '22023';
  end if;

  v_start := to_timestamp(
    (floor(extract(epoch from v_now)::double precision / p_window_seconds) * p_window_seconds)::double precision
  );

  insert into public.rate_limits as r (bucket, window_start, hit_count)
  values (p_bucket, v_start, 1)
  on conflict (bucket, window_start)
  do update set hit_count = r.hit_count + 1
  returning r.hit_count into v_hits;

  return query select
    v_hits <= p_limit,
    v_hits,
    greatest(
      1,
      ceil(extract(epoch from (v_start + make_interval(secs => p_window_seconds) - v_now)))::integer
    );
end;
$$;

-- Deletes counters for windows that ended long ago. The minimum age is one day, which is
-- the longest window rate_limit_hit() accepts, so a live window can never be deleted.
create or replace function public.rate_limit_purge(p_older_than interval default interval '1 day')
returns integer
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_deleted integer;
begin
  if p_older_than is null or p_older_than < interval '1 day' then
    raise exception 'rate_limit_purge: p_older_than must be at least 1 day' using errcode = '22023';
  end if;
  delete from public.rate_limits where window_start < clock_timestamp() - p_older_than;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- Supabase grants execute on new functions to anon and authenticated by default.
-- Take that away, then allow the server only.
revoke all on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
revoke all on function public.rate_limit_purge(interval) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
grant execute on function public.rate_limit_purge(interval) to service_role;

commit;
