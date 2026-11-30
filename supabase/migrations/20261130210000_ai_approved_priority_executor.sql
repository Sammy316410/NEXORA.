-- Execute only manager-approved AI priority escalations.
-- This RPC is deliberately narrow: no assignment, check-in/out, messaging,
-- room changes, payments, staff permissions, or tenant settings.
create or replace function public.nexora_execute_approved_ai_proposals(p_limit integer default 10)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_approval public.ai_automation_approvals%rowtype;
  v_request public.requests%rowtype;
  v_next_priority text;
  v_expected_priority text;
  v_next_rank integer;
  v_expected_rank integer;
  v_processed integer := 0;
  v_executed integer := 0;
  v_cancelled integer := 0;
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 25));
begin
  for v_approval in
    select *
    from public.ai_automation_approvals
    where status = 'approved'
      and action = 'escalate_priority'
      and resource_type = 'request'
      and decided_at is not null
      and decided_at <= expires_at
    order by decided_at asc, created_at asc
    for update skip locked
    limit v_limit
  loop
    v_processed := v_processed + 1;

    begin
      v_next_priority := v_approval.proposed_payload ->> 'priority';
      v_expected_priority := v_approval.proposed_payload ->> 'current_priority';

      v_next_rank := case v_next_priority
        when 'low' then 0 when 'normal' then 1 when 'high' then 2 when 'urgent' then 3 else -1 end;
      v_expected_rank := case v_expected_priority
        when 'low' then 0 when 'normal' then 1 when 'high' then 2 when 'urgent' then 3 else -1 end;

      if v_next_rank < 0 or v_expected_rank < 0 or v_next_rank <= v_expected_rank then
        update public.ai_automation_approvals
        set status = 'cancelled',
            execution_result = jsonb_build_object('ok', false, 'reason', 'Invalid or non-escalating priority proposal.'),
            updated_at = now()
        where id = v_approval.id;
        v_cancelled := v_cancelled + 1;
        continue;
      end if;

      select * into v_request
      from public.requests
      where id = v_approval.resource_id::uuid
        and hotel_id = v_approval.hotel_id
      for update;

      if not found
        or v_request.status in ('completed', 'cancelled')
        or v_request.priority <> v_expected_priority then
        update public.ai_automation_approvals
        set status = 'cancelled',
            execution_result = jsonb_build_object('ok', false, 'reason', 'Request changed or is no longer active; manager review is required again.'),
            updated_at = now()
        where id = v_approval.id;
        v_cancelled := v_cancelled + 1;
        continue;
      end if;

      update public.requests
      set priority = v_next_priority,
          updated_at = now()
      where id = v_request.id
        and hotel_id = v_approval.hotel_id
        and priority = v_expected_priority
        and status not in ('completed', 'cancelled');

      if not found then
        update public.ai_automation_approvals
        set status = 'cancelled',
            execution_result = jsonb_build_object('ok', false, 'reason', 'Request changed during execution.'),
            updated_at = now()
        where id = v_approval.id;
        v_cancelled := v_cancelled + 1;
        continue;
      end if;

      insert into public.request_events (
        request_id, hotel_id, kind, actor_type, actor_id, actor_name, message
      ) values (
        v_request.id, v_approval.hotel_id, 'priority_changed',
        'nexora_ai', v_approval.decided_by, 'NEXORA AI',
        'Priority changed from ' || v_expected_priority || ' to ' || v_next_priority ||
        ' after manager approval.'
      );

      insert into public.audit_logs (
        organization_id, hotel_id, actor_user_id, actor_type,
        action, resource_type, resource_id, outcome, metadata
      ) values (
        v_approval.organization_id, v_approval.hotel_id, v_approval.decided_by,
        'nexora_ai', 'request.priority_change', 'request', v_request.id::text, 'success',
        jsonb_build_object(
          'approvalId', v_approval.id,
          'approvedBy', v_approval.decided_by,
          'previousPriority', v_expected_priority,
          'newPriority', v_next_priority,
          'execution', 'manager_approved_ai_proposal'
        )
      );

      update public.ai_automation_approvals
      set status = 'executed',
          executed_at = now(),
          execution_result = jsonb_build_object(
            'ok', true,
            'previousPriority', v_expected_priority,
            'newPriority', v_next_priority
          ),
          updated_at = now()
      where id = v_approval.id;

      v_executed := v_executed + 1;
    exception when others then
      update public.ai_automation_approvals
      set status = 'cancelled',
          execution_result = jsonb_build_object('ok', false, 'reason', 'Execution failed safely; human review is required.'),
          updated_at = now()
      where id = v_approval.id;
      v_cancelled := v_cancelled + 1;
    end;
  end loop;

  return jsonb_build_object(
    'processed', v_processed,
    'executed', v_executed,
    'cancelled', v_cancelled
  );
end;
$$;

revoke all on function public.nexora_execute_approved_ai_proposals(integer) from public, anon, authenticated;
grant execute on function public.nexora_execute_approved_ai_proposals(integer) to service_role;
