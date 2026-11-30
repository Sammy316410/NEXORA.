-- Add another property to an existing organisation, with explicit owner/admin check.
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

  return v_hotel_id;
end;
$$;

revoke all on function public.nexora_add_hotel_to_organization(
  uuid, uuid, text, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.nexora_add_hotel_to_organization(
  uuid, uuid, text, text, text, text, text, text
) to service_role;
