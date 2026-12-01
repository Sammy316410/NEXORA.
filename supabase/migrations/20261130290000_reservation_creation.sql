-- Front-desk reservation creation with room-level locking and overlap checks.
-- Folio balances are stored in major currency units; use bigint for long stays/high rates.
alter table public.reservations
  alter column balance type bigint using balance::bigint;

create unique index if not exists reservations_booking_ref_unique
  on public.reservations (booking_ref);

create or replace function public.nexora_create_reservation(
  p_user_id uuid,
  p_hotel_id uuid,
  p_room_id uuid,
  p_first_name text,
  p_last_name text,
  p_email text,
  p_phone text,
  p_check_in date,
  p_check_out date,
  p_adults integer
)
returns table (reservation_id uuid, booking_ref text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_organization_id uuid;
  v_organization_role text;
  v_hotel_role text;
  v_room public.rooms%rowtype;
  v_guest_id uuid;
  v_reservation_id uuid;
  v_booking_ref text;
  v_nights integer;
begin
  if p_user_id is null or p_hotel_id is null or p_room_id is null
    or nullif(trim(p_first_name), '') is null
    or nullif(trim(p_last_name), '') is null
    or length(trim(p_first_name)) > 80
    or length(trim(p_last_name)) > 80
    or (p_email is not null and lower(trim(p_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
    or (p_phone is not null and length(trim(p_phone)) > 32)
    or p_check_in is null or p_check_out is null
    or p_check_out <= p_check_in
    or p_adults is null or p_adults < 1 or p_adults > 10 then
    raise exception 'Reservation details are invalid';
  end if;

  v_nights := p_check_out - p_check_in;
  if v_nights > 365 then
    raise exception 'A reservation cannot exceed 365 nights';
  end if;

  select h.organization_id into v_organization_id
  from public.hotels h
  where h.id = p_hotel_id;

  if v_organization_id is null then
    raise exception 'Hotel does not exist';
  end if;

  select role into v_organization_role
  from public.organization_members
  where organization_id = v_organization_id and user_id = p_user_id;

  select role into v_hotel_role
  from public.hotel_members
  where hotel_id = p_hotel_id and user_id = p_user_id;

  if (v_organization_role is null or v_organization_role not in ('owner', 'admin', 'executive', 'property_manager'))
    and (v_hotel_role is null or v_hotel_role not in ('hotel_manager', 'receptionist')) then
    raise exception 'You are not authorised to create reservations for this hotel';
  end if;

  select * into v_room
  from public.rooms
  where id = p_room_id and hotel_id = p_hotel_id
  for update;

  if not found then
    raise exception 'Selected room does not belong to this hotel';
  end if;
  if v_room.status = 'maintenance' then
    raise exception 'This room is currently under maintenance';
  end if;

  if exists (
    select 1
    from public.reservations r
    where r.room_id = p_room_id
      and r.hotel_id = p_hotel_id
      and r.status in ('confirmed', 'checked_in')
      and r.check_in < p_check_out
      and r.check_out > p_check_in
  ) then
    raise exception 'This room already has a reservation overlapping those dates';
  end if;

  insert into public.guests (hotel_id, first_name, last_name, email, phone)
  values (
    p_hotel_id,
    trim(p_first_name),
    trim(p_last_name),
    nullif(lower(trim(p_email)), ''),
    nullif(trim(p_phone), '')
  )
  returning id into v_guest_id;

  v_booking_ref := 'NX-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  insert into public.reservations (
    hotel_id, guest_id, room_id, booking_ref, check_in, check_out,
    adults, status, payment_status, balance
  )
  values (
    p_hotel_id, v_guest_id, p_room_id, v_booking_ref, p_check_in, p_check_out,
    p_adults, 'confirmed', 'unpaid', v_room.rate::bigint * v_nights
  )
  returning id into v_reservation_id;

  insert into public.audit_logs (
    organization_id, hotel_id, actor_user_id, actor_type,
    action, resource_type, resource_id, metadata
  )
  values (
    v_organization_id, p_hotel_id, p_user_id, 'user',
    'reservation.created', 'reservation', v_reservation_id::text,
    jsonb_build_object(
      'bookingRef', v_booking_ref,
      'roomNumber', v_room.number,
      'checkIn', p_check_in,
      'checkOut', p_check_out,
      'adults', p_adults
    )
  );

  return query select v_reservation_id, v_booking_ref;
end;
$$;

revoke all on function public.nexora_create_reservation(
  uuid, uuid, uuid, text, text, text, text, date, date, integer
) from public, anon, authenticated;
grant execute on function public.nexora_create_reservation(
  uuid, uuid, uuid, text, text, text, text, date, date, integer
) to service_role;
