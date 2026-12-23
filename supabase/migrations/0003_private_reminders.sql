-- Additive. Apply separately against the connected project, without replaying older drafts.
begin;
create table if not exists public.push_devices (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 destination text not null unique,
 subscription jsonb not null,
 created_at timestamptz not null default now()
);
create index if not exists push_owner on public.push_devices(user_id);
create table if not exists public.notification_deliveries (
 user_id uuid not null references public.profiles(id) on delete cascade,
 device_id uuid not null,
 local_day date not null,
 summary text not null,
 path text not null,
 state text not null default 'claimed' check(state in ('claimed','accepted','failed','expired')),
 created_at timestamptz not null default now(),
 primary key(user_id,device_id,local_day)
);
alter table public.push_devices enable row level security;
alter table public.notification_deliveries enable row level security;
-- No direct browser policies. Only the authenticated API and the scheduled job may access these.
revoke all on public.push_devices,public.notification_deliveries from public,anon,authenticated;
grant select,insert,delete on public.push_devices to service_role;
grant select,insert,update,delete on public.notification_deliveries to service_role;
commit;
