-- Accept tenant invitations as one transaction. This prevents partial staff
-- provisioning and concurrent clicks from claiming the same invitation twice.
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
            full_name = coalesce(v_user_name, v_email_staff.full_name)
        where id = v_email_staff.id;
      else
        insert into public.staff (
          hotel_id, user_id, full_name, email, role, on_duty
        )
        values (
          v_invitation.hotel_id,
          p_user_id,
          coalesce(v_user_name, split_part(v_user_email, '@', 1)),
          v_user_email,
          v_legacy_role,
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
        set role = v_legacy_role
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
    jsonb_build_object('scope', v_invitation.scope, 'role', v_invitation.role)
  );

  return jsonb_build_object(
    'accepted', true,
    'scope', v_invitation.scope,
    'organization_id', v_invitation.organization_id,
    'hotel_id', v_invitation.hotel_id
  );
end;
$$;

revoke all on function public.nexora_accept_tenant_invitation(text, uuid)
  from public, anon, authenticated;
grant execute on function public.nexora_accept_tenant_invitation(text, uuid)
  to service_role;
