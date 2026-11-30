-- Property setup RPCs: every new hotel receives its own department and
-- service catalogue. IDs are hotel-prefixed because the legacy tables use
-- globally unique text primary keys.
create or replace function public.nexora_provision_hotel_catalog(
  p_hotel_id uuid,
  p_departments jsonb,
  p_services jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_hotel_id is null
    or jsonb_typeof(p_departments) is distinct from 'array'
    or jsonb_typeof(p_services) is distinct from 'array'
    or jsonb_array_length(p_departments) = 0
    or jsonb_array_length(p_services) = 0 then
    raise exception 'Property department and service templates are required';
  end if;

  insert into public.departments (id, hotel_id, name, sort)
  select p_hotel_id::text || '-' || d.id, p_hotel_id, d.name, d.sort
  from jsonb_to_recordset(p_departments) as d(id text, name text, sort integer);

  insert into public.services (
    id, hotel_id, name, category, department_id, icon, action_verb,
    default_priority, response_target_min, resolution_target_min,
    has_quantity, max_quantity, ask_urgent, needs_note, guest_visible,
    featured, active, sort
  )
  select
    p_hotel_id::text || '-' || s.id,
    p_hotel_id,
    s.name,
    s.category,
    p_hotel_id::text || '-' || s.department_id,
    s.icon,
    coalesce(s.action_verb, 'Deliver'),
    coalesce(s.default_priority, 'normal'),
    coalesce(s.response_target_min, 10),
    coalesce(s.resolution_target_min, 30),
    coalesce(s.has_quantity, false),
    coalesce(s.max_quantity, 1),
    coalesce(s.ask_urgent, false),
    coalesce(s.needs_note, false),
    coalesce(s.guest_visible, true),
    coalesce(s.featured, false),
    coalesce(s.active, true),
    coalesce(s.sort, 0)
  from jsonb_to_recordset(p_services) as s(
    id text, name text, category text, department_id text, icon text,
    action_verb text, default_priority text, response_target_min integer,
    resolution_target_min integer, has_quantity boolean, max_quantity integer,
    ask_urgent boolean, needs_note boolean, guest_visible boolean,
    featured boolean, active boolean, sort integer
  );
end;
$$;

create or replace function public.nexora_create_organization_with_hotel_v2(
  p_user_id uuid,
  p_organization_name text,
  p_organization_slug text,
  p_hotel_name text,
  p_hotel_slug text,
  p_short_name text,
  p_address text,
  p_timezone text,
  p_currency text,
  p_departments jsonb,
  p_services jsonb
)
returns table (organization_id uuid, hotel_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_hotel_id uuid;
begin
  if p_user_id is null
    or nullif(trim(p_organization_name), '') is null
    or nullif(trim(p_hotel_name), '') is null
    or nullif(trim(p_organization_slug), '') is null
    or nullif(trim(p_hotel_slug), '') is null then
    raise exception 'Required owner onboarding details are missing';
  end if;

  insert into public.organizations (name, slug)
  values (trim(p_organization_name), p_organization_slug)
  returning id into v_organization_id;

  insert into public.hotels (
    organization_id, slug, name, short_name, address, timezone, currency
  )
  values (
    v_organization_id,
    p_hotel_slug,
    trim(p_hotel_name),
    coalesce(nullif(trim(p_short_name), ''), left(trim(p_hotel_name), 32)),
    nullif(trim(p_address), ''),
    coalesce(nullif(trim(p_timezone), ''), 'Africa/Lagos'),
    coalesce(nullif(upper(trim(p_currency)), ''), 'NGN')
  )
  returning id into v_hotel_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_organization_id, p_user_id, 'owner');

  perform public.nexora_provision_hotel_catalog(v_hotel_id, p_departments, p_services);

  insert into public.audit_logs (
    organization_id, hotel_id, actor_user_id, actor_type,
    action, resource_type, resource_id, metadata
  )
  values (
    v_organization_id, v_hotel_id, p_user_id, 'user',
    'organization.owner_onboarded', 'hotel', v_hotel_id::text,
    jsonb_build_object('hotelName', trim(p_hotel_name), 'organizationName', trim(p_organization_name))
  );

  return query select v_organization_id, v_hotel_id;
end;
$$;

create or replace function public.nexora_add_hotel_to_organization_v2(
  p_user_id uuid,
  p_organization_id uuid,
  p_hotel_name text,
  p_hotel_slug text,
  p_short_name text,
  p_address text,
  p_timezone text,
  p_currency text,
  p_departments jsonb,
  p_services jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hotel_id uuid;
  v_role text;
begin
  select role into v_role
  from public.organization_members
  where organization_id = p_organization_id and user_id = p_user_id;

  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'Only organisation owners and admins can add properties';
  end if;
  if nullif(trim(p_hotel_name), '') is null or nullif(trim(p_hotel_slug), '') is null then
    raise exception 'Hotel name and slug are required';
  end if;

  insert into public.hotels (
    organization_id, slug, name, short_name, address, timezone, currency
  )
  values (
    p_organization_id,
    p_hotel_slug,
    trim(p_hotel_name),
    coalesce(nullif(trim(p_short_name), ''), left(trim(p_hotel_name), 32)),
    nullif(trim(p_address), ''),
    coalesce(nullif(trim(p_timezone), ''), 'Africa/Lagos'),
    coalesce(nullif(upper(trim(p_currency)), ''), 'NGN')
  )
  returning id into v_hotel_id;

  perform public.nexora_provision_hotel_catalog(v_hotel_id, p_departments, p_services);

  insert into public.audit_logs (
    organization_id, hotel_id, actor_user_id, actor_type,
    action, resource_type, resource_id, metadata
  )
  values (
    p_organization_id, v_hotel_id, p_user_id, 'user',
    'organization.hotel_added', 'hotel', v_hotel_id::text,
    jsonb_build_object('hotelName', trim(p_hotel_name))
  );

  return v_hotel_id;
end;
$$;

revoke all on function public.nexora_provision_hotel_catalog(uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.nexora_provision_hotel_catalog(uuid, jsonb, jsonb)
  to service_role;

revoke all on function public.nexora_create_organization_with_hotel_v2(
  uuid, text, text, text, text, text, text, text, text, jsonb, jsonb
) from public, anon, authenticated;
grant execute on function public.nexora_create_organization_with_hotel_v2(
  uuid, text, text, text, text, text, text, text, text, jsonb, jsonb
) to service_role;

revoke all on function public.nexora_add_hotel_to_organization_v2(
  uuid, uuid, text, text, text, text, text, text, jsonb, jsonb
) from public, anon, authenticated;
grant execute on function public.nexora_add_hotel_to_organization_v2(
  uuid, uuid, text, text, text, text, text, text, jsonb, jsonb
) to service_role;
