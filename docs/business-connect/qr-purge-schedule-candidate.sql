-- Candidate for production only, after validating the existing pg_cron extension.
-- The existing service-only purge removes expired inbox rows and receipts.
-- No extension installation, network request, secret or customer export.
select cron.schedule('dalil-business-connect-purge-hourly','17 * * * *','select public.dalil_bc_purge_expired();');
