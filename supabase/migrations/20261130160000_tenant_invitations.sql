-- NEXORA invitations: explicit, expiring, email-bound membership grants.
create table public.tenant_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  hotel_id uuid,
  email text not null,
  scope text not null check (scope in ('organization', 'hotel')),
  role text not null,
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint tenant_invitations_hotel_org_fkey
    foreign key (hotel_id, organization_id)
    references public.hotels(id, organization_id) on delete cascade,
  constraint tenant_invitation_scope_check check (
    (scope = 'organization' and hotel_id is null
      and role in ('admin', 'executive', 'finance_admin', 'auditor', 'property_manager'))
    or
    (scope = 'hotel' and hotel_id is not null
      and role in ('hotel_manager', 'department_manager', 'receptionist',
        'housekeeping', 'maintenance', 'service_staff', 'finance_staff'))
  )
);
create index tenant_invitations_org_idx
  on public.tenant_invitations (organization_id, created_at desc);
create index tenant_invitations_email_idx
  on public.tenant_invitations (lower(email), expires_at)
  where accepted_at is null;
alter table public.tenant_invitations enable row level security;
