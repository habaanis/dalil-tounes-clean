-- Fixture-only privileges, not production grants.
do $$begin if current_database()<>'communications_test' then raise exception 'not a fixture database'; end if; end$$;
grant select on public.dalil_business_connect_contacts,public.dalil_business_connect_pilots to service_role;
