-- A purchasing-only status, using the existing containers row policy.
-- Omitted values default to unchecked for new and existing containers.
alter table public.containers add column cost_price_checked boolean not null default false;
