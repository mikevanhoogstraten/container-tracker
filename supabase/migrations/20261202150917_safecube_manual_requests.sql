create table if not exists public.safecube_manual_requests (
 container_id uuid primary key references public.containers(id) on delete cascade,
 attempted_at timestamptz not null default now(),
 outcome text not null default 'pending'
);
alter table public.safecube_manual_requests enable row level security;
revoke all on public.safecube_manual_requests from public, anon, authenticated;
grant select,insert,update on public.safecube_manual_requests to service_role;