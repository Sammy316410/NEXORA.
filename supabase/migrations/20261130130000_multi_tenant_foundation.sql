-- NEXORA multi-tenant foundation (additive; preserves existing hotel data).
-- Each pre-existing hotel receives its own organisation. Group organisations can
-- add more hotels later without changing the operational tables.
-- RLS remains server-only (no anon/authenticated policies), matching the
-- existing database security model.

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.hotels
  add column organization_id uuid;

insert into public.organizations (name, slug)
select h.name, 'hotel-' || replace(h.id::text, '-', '')
from public.hotels h
on conflict (slug) do nothing;

update public.hotels h
set organization_id = o.id
from public.organizations o
where o.slug = 'hotel-' || replace(h.id::text, '-', '')
  and h.organization_id is null;

alter table public.hotels
  alter column organization_id set not null;

alter table public.hotels
  add constraint hotels_organization_id_fkey
  foreign key (organization_id) references public.organizations(id);

alter table public.hotels
  add constraint hotels_id_organization_id_key
  unique (id, organization_id);

create index hotels_organization_id_idx
  on public.hotels (organization_id);

-- Organisation-level permissions (owner, executives, finance and audit roles).
create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in (
    'owner', 'admin', 'executive', 'finance_admin', 'auditor', 'property_manager'
  )),
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index organization_members_user_idx
  on public.organization_members (user_id, organization_id);

-- Property-level permissions. A user must be an authenticated Supabase user;
-- hotel ownership is enforced by the composite foreign key.
create table public.hotel_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  hotel_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in (
    'hotel_manager', 'department_manager', 'receptionist',
    'housekeeping', 'maintenance', 'service_staff', 'finance_staff'
  )),
  created_at timestamptz not null default now(),
  constraint hotel_members_hotel_org_fkey
    foreign key (hotel_id, organization_id)
    references public.hotels(id, organization_id) on delete cascade,
  unique (hotel_id, user_id)
);

create index hotel_members_user_idx
  on public.hotel_members (user_id, organization_id, hotel_id);

-- Migrate existing staff accounts without changing their existing staff rows.
insert into public.hotel_members (organization_id, hotel_id, user_id, role)
select
  h.organization_id,
  s.hotel_id,
  s.user_id,
  case s.role
    when 'admin' then 'hotel_manager'
    when 'manager' then 'department_manager'
    when 'front_desk' then 'receptionist'
    else 'service_staff'
  end
from public.staff s
join public.hotels h on h.id = s.hotel_id
where s.user_id is not null
on conflict (hotel_id, user_id) do nothing;

-- Platform operators are deliberately separate from tenant memberships.
create table public.platform_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin', 'support')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Append-only application audit trail for tenant and platform actions.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid references public.organizations(id) on delete set null,
  hotel_id uuid references public.hotels(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_type text not null check (actor_type in (
    'user', 'guest', 'system', 'nexora_ai', 'platform_admin'
  )),
  action text not null,
  resource_type text not null,
  resource_id text,
  outcome text not null default 'success'
    check (outcome in ('success', 'denied', 'failure')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_logs_org_created_idx
  on public.audit_logs (organization_id, created_at desc);
create index audit_logs_hotel_created_idx
  on public.audit_logs (hotel_id, created_at desc);
create index audit_logs_actor_created_idx
  on public.audit_logs (actor_user_id, created_at desc);

-- Keep all new tables inaccessible to browser roles. Server-side code must
-- authenticate, resolve tenant scope, authorise the action, and then use the
-- service-role client, just as the existing application does.
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.hotel_members enable row level security;
alter table public.platform_admins enable row level security;
alter table public.audit_logs enable row level security;
