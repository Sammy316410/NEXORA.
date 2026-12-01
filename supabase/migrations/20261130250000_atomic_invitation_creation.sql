-- Create invitations and their audit record atomically.
create or replace function public.nexora_create_tenant_invitation(
  p_organization_id uuid,
  p_hotel_id uuid,
  p_email text,
  p_scope text,
  p_role text,
  p_token_hash text,
  p_invited_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitation_id uuid;
  v_org_role text;
  v_hotel_role text;
begin
  if p_organization_id is null or p_invited_by is null
    or p_email is null or lower(trim(p_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invitation details are invalid';
  end if;

  select role into v_org_role
  from public.organization_members
  where organization_id = p_organization_id and user_id = p_invited_by;

  if p_scope = 'organization' then
    if p_hotel_id is not null
      or p_role not in ('admin', 'executive', 'finance_admin', 'auditor', 'property_manager')
      or v_org_role is null or v_org_role not in ('owner', 'admin') then
      raise exception 'You are not authorised to create this organisation invitation';
    end if;
  elsif p_scope = 'hotel' then
    if p_hotel_id is null
      or p_role not in ('hotel_manager', 'department_manager', 'receptionist',
        'housekeeping', 'maintenance', 'service_staff', 'finance_staff') then
      raise exception 'Hotel invitation details are invalid';
    end if;

    if not exists (
      select 1 from public.hotels
      where id = p_hotel_id and organization_id = p_organization_id
    ) then
      raise exception 'Hotel does not belong to this organisation';
    end if;

    select role into v_hotel_role
    from public.hotel_members
    where hotel_id = p_hotel_id and user_id = p_invited_by;

    if (v_org_role is null or v_org_role not in ('owner', 'admin'))
      and v_hotel_role is distinct from 'hotel_manager' then
      raise exception 'You are not authorised to invite hotel staff';
    end if;
  else
    raise exception 'Invitation scope is invalid';
  end if;

  insert into public.tenant_invitations (
    organization_id, hotel_id, email, scope, role, token_hash,
    invited_by, expires_at
  )
  values (
    p_organization_id, p_hotel_id, lower(trim(p_email)), p_scope, p_role,
    p_token_hash, p_invited_by, now() + interval '7 days'
  )
  returning id into v_invitation_id;

  insert into public.audit_logs (
    organization_id, hotel_id, actor_user_id, actor_type,
    action, resource_type, resource_id, metadata
  )
  values (
    p_organization_id, p_hotel_id, p_invited_by, 'user',
    'tenant.invitation.created', 'tenant_invitation', v_invitation_id::text,
    jsonb_build_object('email', lower(trim(p_email)), 'scope', p_scope, 'role', p_role)
  );

  return v_invitation_id;
end;
$$;

revoke all on function public.nexora_create_tenant_invitation(
  uuid, uuid, text, text, text, text, uuid
) from public, anon, authenticated;
grant execute on function public.nexora_create_tenant_invitation(
  uuid, uuid, text, text, text, text, uuid
) to service_role;
