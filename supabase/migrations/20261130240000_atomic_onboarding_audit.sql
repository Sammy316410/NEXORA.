-- Keep tenant creation and its audit record in the same transaction.
-- Replaces the earlier RPC bodies without changing their signatures.
create or replace function public.nexora_create_organization_with_hotel(
  p_user_id uuid,
  p_organization_name text,
  p_organization_slug text,
  p_hotel_name text,
  p_hotel_slug text,
  p_short_name text,
  p_address text,
  p_timezone text,
  p_currency text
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

create or replace function public.nexora_add_hotel_to_organization(
  p_user_id uuid,
  p_organization_id uuid,
  p_hotel_name text,
  p_hotel_slug text,
  p_short_name text,
  p_address text,
  p_timezone text,
  p_currency text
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

revoke all on function public.nexora_create_organization_with_hotel(
  uuid, text, text, text, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.nexora_create_organization_with_hotel(
  uuid, text, text, text, text, text, text, text, text
) to service_role;

revoke all on function public.nexora_add_hotel_to_organization(
  uuid, uuid, text, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.nexora_add_hotel_to_organization(
  uuid, uuid, text, text, text, text, text, text
) to service_role;
