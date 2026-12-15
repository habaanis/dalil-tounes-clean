-- Rollback of new read-only RPCs only. All data and withdrawal path stay intact.
begin;
drop function if exists public.dalil_follow_cross_status(text,text,text);
drop function if exists public.dalil_follow_pilot_status(text);
commit;
