-- Durable, tenant-scoped records for the future NEXORA AI event/approval worker.
-- This migration creates storage only. It does not enable a worker or autonomous
-- execution; application code must still enforce policy and re-authorise each action.

create table public.ai_automation_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  hotel_id uuid not null,
  event_type text not null check (event_type in (
    'guest_request.created',
    'guest_request.updated',
    'reservation.confirmed',
    'reservation.check_in_requested',
    'reservation.check_out_requested',
    'room.status_changed',
    'staff.duty_changed'
  )),
  source_type text not null,
  source_id text not null,
  idempotency_key text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'processed', 'failed', 'ignored')),
  attempts integer not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  processed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  constraint ai_automation_events_hotel_org_fkey
    foreign key (hotel_id, organization_id)
    references public.hotels(id, organization_id) on delete cascade,
  unique (hotel_id, idempotency_key)
);

create index ai_automation_events_queue_idx
  on public.ai_automation_events (status, available_at, created_at)
  where status in ('pending', 'failed');
create index ai_automation_events_hotel_created_idx
  on public.ai_automation_events (hotel_id, created_at desc);

create table public.ai_automation_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  hotel_id uuid not null,
  event_id uuid references public.ai_automation_events(id) on delete set null,
  action text not null check (action in (
    'assign_request',
    'escalate_priority',
    'send_guest_message',
    'check_in_guest',
    'check_out_guest',
    'change_room_status'
  )),
  resource_type text not null,
  resource_id text not null,
  idempotency_key text not null,
  proposed_payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'expired', 'executed', 'cancelled')),
  requested_by uuid references auth.users(id) on delete set null,
  decided_by uuid references auth.users(id) on delete set null,
  decision_note text,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  decided_at timestamptz,
  executed_at timestamptz,
  execution_result jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_automation_approvals_hotel_org_fkey
    foreign key (hotel_id, organization_id)
    references public.hotels(id, organization_id) on delete cascade,
  unique (hotel_id, idempotency_key)
);

create index ai_automation_approvals_inbox_idx
  on public.ai_automation_approvals (hotel_id, status, expires_at, created_at desc);
create index ai_automation_approvals_event_idx
  on public.ai_automation_approvals (event_id)
  where event_id is not null;

alter table public.ai_automation_events enable row level security;
alter table public.ai_automation_approvals enable row level security;

-- No browser-role policies are created. Only authorised server-side code using
-- the service role may enqueue events or read/write approval records.
