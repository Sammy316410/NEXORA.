-- Keep legacy manager sessions out of the broad manager dashboard when
-- their new tenant role is department_manager. Legacy manager profiles map
-- to hotel_manager because the old manager role already carried hotel-wide access.
update public.hotel_members hm
set role = 'hotel_manager'
from public.staff s
where s.user_id = hm.user_id
  and s.hotel_id = hm.hotel_id
  and s.role = 'manager'
  and hm.role = 'department_manager';
