-- Attach invited property staff to a department, with a composite FK so
-- a department from another hotel cannot be assigned accidentally.
alter table public.departments
  add constraint departments_id_hotel_id_key unique (id, hotel_id);

alter table public.tenant_invitations
  add column department_id text;

alter table public.tenant_invitations
  add constraint tenant_invitations_department_hotel_fkey
  foreign key (department_id, hotel_id)
  references public.departments(id, hotel_id);

alter table public.tenant_invitations
  add constraint tenant_invitation_department_scope_check
  check (scope = 'hotel' or department_id is null);

create or replace function public.nexora_create_tenant_invitation_v2(
  p_organization_id uuid,
  p_hotel_id uuid,
  p_department_id text,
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
    if p_hotel_id is not null or p_department_id is not null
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
    if p_role in ('department_manager', 'receptionist', 'housekeeping', 'maintenance', 'service_staff')
      and p_department_id is null then
      raise exception 'This hotel role requires a department assignment';
    end if;

    if not exists (
      select 1 from public.hotels
      where id = p_hotel_id and organization_id = p_organization_id
    ) then
      raise exception 'Hotel does not belong to this organisation';
    end if;

    if p_department_id is not null and not exists (
      select 1 from public.departments
      where id = p_department_id and hotel_id = p_hotel_id
    ) then
      raise exception 'Selected department does not belong to this hotel';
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
    organization_id, hotel_id, department_id, email, scope, role, token_hash,
    invited_by, expires_at
  )
  values (
    p_organization_id, p_hotel_id, p_department_id, lower(trim(p_email)),
    p_scope, p_role, p_token_hash, p_invited_by, now() + interval '7 days'
  )
  returning id into v_invitation_id;

  insert into public.audit_logs (
    organization_id, hotel_id, actor_user_id, actor_type,
    action, resource_type, resource_id, metadata
  )
  values (
    p_organization_id, p_hotel_id, p_invited_by, 'user',
    'tenant.invitation.created', 'tenant_invitation', v_invitation_id::text,
    jsonb_build_object(
      'email', lower(trim(p_email)),
      'scope', p_scope,
      'role', p_role,
      'department_id', p_department_id
    )
  );

  return v_invitation_id;
end;
$$;

create or replace function public.nexora_accept_tenant_invitation(
  p_token_hash text,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitation public.tenant_invitations%rowtype;
  v_user_email text;
  v_user_name text;
  v_existing_staff public.staff%rowtype;
  v_email_staff public.staff%rowtype;
  v_has_staff boolean := false;
  v_has_email_staff boolean := false;
  v_existing_membership public.hotel_members%rowtype;
  v_has_membership boolean := false;
  v_legacy_role text;
begin
  if p_user_id is null or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invitation is invalid or expired';
  end if;

  select lower(u.email), nullif(trim(u.raw_user_meta_data ->> 'full_name'), '')
    into v_user_email, v_user_name
  from auth.users u
  where u.id = p_user_id
    and u.email_confirmed_at is not null;

  if v_user_email is null then
    raise exception 'A verified account is required to accept this invitation';
  end if;

  select *
    into v_invitation
  from public.tenant_invitations i
  where i.token_hash = p_token_hash
    and i.accepted_at is null
    and i.expires_at > now()
  for update;

  if not found or lower(v_invitation.email) <> v_user_email then
    raise exception 'Invitation is invalid or expired, or the email does not match';
  end if;

  if v_invitation.scope = 'organization' then
    insert into public.organization_members (organization_id, user_id, role)
    values (v_invitation.organization_id, p_user_id, v_invitation.role)
    on conflict (organization_id, user_id) do nothing;
  elsif v_invitation.scope = 'hotel' then
    v_legacy_role := case
      when v_invitation.role in ('hotel_manager', 'department_manager') then 'manager'
      when v_invitation.role = 'receptionist' then 'front_desk'
      else 'staff'
    end;

    select * into v_existing_staff
    from public.staff
    where user_id = p_user_id
    for update;
    v_has_staff := found;

    if v_has_staff and v_existing_staff.hotel_id <> v_invitation.hotel_id then
      raise exception 'This staff account is already assigned to a different hotel';
    end if;

    if not v_has_staff then
      select * into v_email_staff
      from public.staff
      where lower(email) = v_user_email
      for update;
      v_has_email_staff := found;

      if v_has_email_staff then
        if v_email_staff.hotel_id <> v_invitation.hotel_id
          or (v_email_staff.user_id is not null and v_email_staff.user_id <> p_user_id) then
          raise exception 'This email is already linked to a different hotel staff profile';
        end if;

        update public.staff
        set user_id = p_user_id,
            role = v_legacy_role,
            department_id = coalesce(v_invitation.department_id, v_email_staff.department_id),
            full_name = coalesce(v_user_name, v_email_staff.full_name)
        where id = v_email_staff.id;
      else
        insert into public.staff (
          hotel_id, user_id, full_name, email, role, department_id, on_duty
        )
        values (
          v_invitation.hotel_id,
          p_user_id,
          coalesce(v_user_name, split_part(v_user_email, '@', 1)),
          v_user_email,
          v_legacy_role,
          v_invitation.department_id,
          false
        );
      end if;
    else
      select * into v_existing_membership
      from public.hotel_members
      where hotel_id = v_invitation.hotel_id
        and user_id = p_user_id
      for update;
      v_has_membership := found;

      if not v_has_membership then
        update public.staff
        set role = v_legacy_role,
            department_id = coalesce(v_invitation.department_id, department_id)
        where id = v_existing_staff.id;
      end if;
    end if;

    insert into public.hotel_members (
      organization_id, hotel_id, user_id, role
    )
    values (
      v_invitation.organization_id,
      v_invitation.hotel_id,
      p_user_id,
      v_invitation.role
    )
    on conflict (hotel_id, user_id) do nothing;
  else
    raise exception 'Invitation scope is invalid';
  end if;

  update public.tenant_invitations
  set accepted_at = now()
  where id = v_invitation.id
    and accepted_at is null;

  insert into public.audit_logs (
    organization_id, hotel_id, actor_user_id, actor_type,
    action, resource_type, resource_id, metadata
  )
  values (
    v_invitation.organization_id,
    v_invitation.hotel_id,
    p_user_id,
    'user',
    'tenant.invitation.accepted',
    'tenant_invitation',
    v_invitation.id::text,
    jsonb_build_object(
      'scope', v_invitation.scope,
      'role', v_invitation.role,
      'department_id', v_invitation.department_id
    )
  );

  return jsonb_build_object(
    'accepted', true,
    'scope', v_invitation.scope,
    'organization_id', v_invitation.organization_id,
    'hotel_id', v_invitation.hotel_id
  );
end;
$$;

revoke all on function public.nexora_create_tenant_invitation_v2(
  uuid, uuid, text, text, text, text, text, uuid
) from public, anon, authenticated;
grant execute on function public.nexora_create_tenant_invitation_v2(
  uuid, uuid, text, text, text, text, text, uuid
) to service_role;

revoke all on function public.nexora_accept_tenant_invitation(text, uuid)
  from public, anon, authenticated;
grant execute on function public.nexora_accept_tenant_invitation(text, uuid)
  to service_role;
