-- Checkout is atomic: revoke guest access, move the room to Cleaning,
-- create the housekeeping request and write the audit trail together.
create or replace function public.nexora_check_out_reservation(
  p_reservation_id uuid,
  p_user_id uuid,
  p_actor_name text
)
returns table (reservation_id uuid, request_id uuid, request_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.reservations%rowtype;
  v_room public.rooms%rowtype;
  v_service public.services%rowtype;
  v_organization_id uuid;
  v_organization_role text;
  v_hotel_role text;
  v_request_id uuid;
  v_request_code text;
  v_actor_name text := coalesce(nullif(trim(p_actor_name), ''), 'NEXORA');
begin
  if p_reservation_id is null then
    raise exception 'Reservation is required';
  end if;

  select * into v_reservation
  from public.reservations
  where id = p_reservation_id
  for update;

  if not found or v_reservation.status <> 'checked_in' then
    raise exception 'Reservation is not checked in';
  end if;

  select * into v_room
  from public.rooms
  where id = v_reservation.room_id
    and hotel_id = v_reservation.hotel_id
  for update;

  if not found then
    raise exception 'Reservation room could not be found';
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
      raise exception 'User is not authorised to check out guests';
    end if;
  end if;

  select * into v_service
  from public.services
  where hotel_id = v_reservation.hotel_id
    and name = 'Room cleaning'
    and active = true
  order by sort
  limit 1;

  if not found then
    raise exception 'Room cleaning service is not configured';
  end if;

  update public.reservations
  set status = 'checked_out',
      access_revoked_at = now()
  where id = v_reservation.id;

  update public.rooms
  set status = 'cleaning',
      status_note = 'Checkout clean',
      updated_at = now()
  where id = v_room.id;

  insert into public.requests (
    hotel_id, reservation_id, room_id, guest_id, service_id, title,
    quantity, note, priority, status, department_id, source, due_at, updated_at
  )
  values (
    v_reservation.hotel_id,
    v_reservation.id,
    v_reservation.room_id,
    v_reservation.guest_id,
    v_service.id,
    v_service.name,
    1,
    'Checkout clean: prepare the room for the next guest',
    v_service.default_priority,
    'pending',
    v_service.department_id,
    'system',
    now() + make_interval(mins => v_service.response_target_min),
    now()
  )
  returning id, code into v_request_id, v_request_code;

  insert into public.request_events (
    request_id, hotel_id, kind, from_status, to_status,
    actor_type, actor_id, actor_name, message
  )
  values (
    v_request_id,
    v_reservation.hotel_id,
    'created',
    null,
    'pending',
    'system',
    p_user_id,
    v_actor_name,
    'Housekeeping task created automatically after guest checkout.'
  );

  insert into public.audit_logs (
    organization_id, hotel_id, actor_user_id, actor_type,
    action, resource_type, resource_id, metadata
  )
  values (
    v_organization_id,
    v_reservation.hotel_id,
    p_user_id,
    case when p_user_id is null then 'system' else 'user' end,
    'reservation.check_out',
    'reservation',
    v_reservation.id::text,
    jsonb_build_object(
      'bookingRef', v_reservation.booking_ref,
      'roomNumber', v_room.number,
      'housekeepingRequest', v_request_code
    )
  );

  return query select v_reservation.id, v_request_id, v_request_code;
end;
$$;

revoke all on function public.nexora_check_out_reservation(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.nexora_check_out_reservation(uuid, uuid, text)
  to service_role;
