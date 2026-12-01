-- Atomically record a manager's AI proposal decision and its audit entry.
-- Tenant/role checks are performed by the authenticated server action first.
create or replace function public.nexora_decide_ai_approval(
  p_approval_id uuid,
  p_actor_user_id uuid,
  p_decision text,
  p_decision_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_approval public.ai_automation_approvals%rowtype;
  v_now timestamptz := now();
begin
  if p_decision is null or p_decision not in ('approved', 'rejected') or p_actor_user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'Invalid approval decision.');
  end if;

  select * into v_approval
  from public.ai_automation_approvals
  where id = p_approval_id
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'Approval record was not found.');
  end if;

  if v_approval.status <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', 'This proposal has already been reviewed.');
  end if;

  if v_approval.expires_at <= v_now then
    update public.ai_automation_approvals
    set status = 'expired', updated_at = v_now
    where id = v_approval.id;
    return jsonb_build_object('ok', false, 'reason', 'This proposal has expired.');
  end if;

  update public.ai_automation_approvals
  set status = p_decision,
      decided_by = p_actor_user_id,
      decided_at = v_now,
      decision_note = left(nullif(trim(coalesce(p_decision_note, '')), ''), 500),
      updated_at = v_now
  where id = v_approval.id;

  insert into public.audit_logs (
    organization_id, hotel_id, actor_user_id, actor_type,
    action, resource_type, resource_id, outcome, metadata
  ) values (
    v_approval.organization_id,
    v_approval.hotel_id,
    p_actor_user_id,
    'user',
    case when p_decision = 'approved' then 'ai.approval_approved' else 'ai.approval_rejected' end,
    'ai_automation_approval',
    v_approval.id::text,
    'success',
    jsonb_build_object(
      'proposedAction', v_approval.action,
      'resourceType', v_approval.resource_type,
      'resourceId', v_approval.resource_id,
      'decisionNote', left(nullif(trim(coalesce(p_decision_note, '')), ''), 500)
    )
  );

  return jsonb_build_object('ok', true, 'decision', p_decision);
end;
$$;

revoke all on function public.nexora_decide_ai_approval(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.nexora_decide_ai_approval(uuid, uuid, text, text) to service_role;
