-- Rollback of new read-only RPCs only. All data and withdrawal path stay intact.
begin;
drop function if exists public.lienora_follow_cross_status(uuid,text,text);
drop function if exists public.lienora_follow_pilot_status(uuid);
commit;
