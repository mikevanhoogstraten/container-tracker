-- Pilot: two distinct API lookups maximum. Only server role can reserve slots.
CREATE TABLE public.safecube_eta_pilot (
 slot smallint PRIMARY KEY CHECK (slot IN (1,2)),
 container_id uuid NOT NULL UNIQUE,
 attempted_at timestamptz NOT NULL DEFAULT now(),
 outcome text NOT NULL DEFAULT 'pending'
);
ALTER TABLE public.safecube_eta_pilot ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.safecube_eta_pilot FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.safecube_eta_pilot TO service_role;
