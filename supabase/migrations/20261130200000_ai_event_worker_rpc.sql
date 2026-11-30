-- Service-role-only queue primitives for the NEXORA AI event worker.
-- These functions lease events safely across concurrent workers. They do not
-- execute business actions; each worker must still apply AI policy and normal
-- tenant/role/business-rule checks before creating an approval or mutation.

create or replace function public.nexora_claim_ai_automation_events(p_limit integer default 10)
returns setof public.ai_automation_events
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidates as (
    select e.id
    from public.ai_automation_events e
    where e.attempts < 8
      and (
        (e.status in ('pending', 'failed') and e.available_at <= now())
        or (e.status = 'processing' and e.locked_at < now() - interval '5 minutes')
      )
    order by e.available_at asc, e.created_at asc
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 10), 50))
  )
  update public.ai_automation_events e
  set status = 'processing',
      attempts = e.attempts + 1,
      locked_at = now(),
      last_error = null
  from candidates c
  where e.id = c.id
  returning e.*;
end;
$$;

create or replace function public.nexora_finish_ai_automation_event(
  p_event_id uuid,
  p_status text,
  p_error text default null,
  p_retry_after_seconds integer default 120
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  if p_status is null or p_status not in ('processed', 'failed', 'ignored') then
    raise exception 'Invalid AI event terminal status';
  end if;

  update public.ai_automation_events
  set status = p_status,
      locked_at = null,
      processed_at = case when p_status in ('processed', 'ignored') then now() else null end,
      available_at = case
        when p_status = 'failed' then now() + make_interval(secs => greatest(30, least(coalesce(p_retry_after_seconds, 120), 3600)))
        else available_at
      end,
      last_error = case when p_status = 'failed' then left(coalesce(p_error, 'Worker failed'), 500) else null end
  where id = p_event_id
    and status = 'processing';

  get diagnostics v_updated = row_count;
  return v_updated = 1;
end;
$$;

revoke all on function public.nexora_claim_ai_automation_events(integer) from public, anon, authenticated;
revoke all on function public.nexora_finish_ai_automation_event(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.nexora_claim_ai_automation_events(integer) to service_role;
grant execute on function public.nexora_finish_ai_automation_event(uuid, text, text, integer) to service_role;
