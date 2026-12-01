-- Atomic owner onboarding: create an organisation, its first hotel, and owner membership.
-- The caller must authenticate the user before invoking this service-role-only RPC.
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

  return query select v_organization_id, v_hotel_id;
end;
$$;

revoke all on function public.nexora_create_organization_with_hotel(
  uuid, text, text, text, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.nexora_create_organization_with_hotel(
  uuid, text, text, text, text, text, text, text, text
) to service_role;
