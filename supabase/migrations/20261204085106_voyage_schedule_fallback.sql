begin;
alter table public.containers add column voyage_number text,
  add column discharge_port_code text;
alter table public.containers add constraint valid_container_voyage_number
  check (voyage_number is null or voyage_number ~ '^[A-Z0-9][A-Z0-9./_-]{0,39}$'),
  add constraint valid_container_discharge_port_code
  check (discharge_port_code is null or discharge_port_code ~ '^[A-Z]{2}[A-Z2-9]{3}$');
-- Preserve historical manual schedule estimates. New verified schedule estimates
-- use the existing schedule_eta JSON column with a different source tag.
commit;
