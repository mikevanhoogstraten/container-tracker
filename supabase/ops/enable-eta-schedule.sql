-- Run only once scheduled-eta passes the credentialed probe without calling Safecube.
-- The database function gates local hours itself and works with summer/winter time.
select cron.schedule('container-eta-amsterdam','* * * * *',
  'select tracker_jobs.run_eta_schedule()');
-- Disable if needed: select cron.unschedule('container-eta-amsterdam');
