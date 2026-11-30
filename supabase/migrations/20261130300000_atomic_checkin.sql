-- Check-in is one transaction: lock the reservation and room, verify
-- readiness, issue guest access, occupy the room and write the audit record.
create or replace function public.nexora_check_in_reservation(
  p_reservation_id uuid,
  p_user_id uuid,
  p_access_token text,
  p_access_code text,
  p_access_expires_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.reservations%rowtype;
  v_room public.rooms%rowtype;
  v_organization_id uuid;
  v_organization_role text;
  v_hotel_role text;
begin
  if p_reservation_id is null
    or p_access_token is null or length(p_access_token) < 20
    or p_access_code is null or p_access_code !~ '^[0-9]{6}$'
    or p_access_expires_at is null or p_access_expires_at <= now() then
    raise exception 'Guest access details are invalid';
  end if;

  select * into v_reservation
  from public.reservations
  where id = p_reservation_id
  for update;

  if not found or v_reservation.status <> 'confirmed' then
    raise exception 'Reservation is not confirmed';
  end if;

  select * into v_room
  from public.rooms
  where id = v_reservation.room_id
    and hotel_id = v_reservation.hotel_id
  for update;

  if not found or v_room.status <> 'available' then
    raise exception 'Room is not available for check-in';
  end if;

  select organization_id into v_organization_id
  from public.hotels
  where id = v_reservation.hotel_id;

  if p_user_id is not null then
    select role into v_organization_role
    from public.organization_members
    where organization_id = v_organization_id and user_id = p_user_id;

    select role into v_hotel_role
    from public.hotel_members
    where hotel_id = v_reservation.hotel_id and user_id = p_user_id;

    if (v_organization_role is null or v_organization_role not in ('owner', 'admin', 'executive', 'property_manager'))
      and (v_hotel_role is null or v_hotel_role not in ('hotel_manager', 'receptionist')) then
      raise exception 'User is not authorised to check in guests';
    end if;
  end if;

  update public.reservations
  set status = 'checked_in',
      access_token = p_access_token,
      access_code = p_access_code,
      access_expires_at = p_access_expires_at,
      access_revoked_at = null
  where id = v_reservation.id;

  update public.rooms
  set status = 'occupied',
      status_note = null,
      updated_at = now()
  where id = v_room.id;

  insert into public.audit_logs (
    organization_id, hotel_id, actor_user_id, actor_type,
    action, resource_type, resource_id, metadata
  )
  values (
    v_organization_id,
    v_reservation.hotel_id,
    p_user_id,
    case when p_user_id is null then 'system' else 'user' end,
    'reservation.check_in',
    'reservation',
    v_reservation.id::text,
    jsonb_build_object('bookingRef', v_reservation.booking_ref, 'roomNumber', v_room.number)
  );

  return true;
end;
$$;

revoke all on function public.nexora_check_in_reservation(
  uuid, uuid, text, text, timestamptz
) from public, anon, authenticated;
grant execute on function public.nexora_check_in_reservation(
  uuid, uuid, text, text, timestamptz
) to service_role;
