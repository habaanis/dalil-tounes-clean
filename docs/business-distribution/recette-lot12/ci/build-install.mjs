// Assemble the existing validated fixture SQL in one transaction. Never a production migration.
import {readFileSync} from 'node:fs';
function assemble(market,parts,failAtEnd=false) {
 const cfg={tn:{scope:"text",prefix:"dalil"},uuid:{scope:"uuid",prefix:"sample"},fr:{scope:"uuid",prefix:"lienora"}}[market];
 if(!cfg||!Array.isArray(parts)||parts.length!==5)throw Error("unsupported fixture");
 const {scope,prefix}=cfg,db="distribution_auth_test_"+market;
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error("unexpected source anchor: "+a.slice(0,100));return s.replace(a,()=>b);};
 let [schema,trade,deposit,agency,outlets]=parts.map(s=>{
  if(typeof s!=="string"||!s.includes("'"+db+"'")||!s.includes("RAISE EXCEPTION 'fixture database required'"))throw Error("fixture guard missing");
  const x=s.trim().split("\n"), i=x.findIndex(l=>l.trim()==="BEGIN;"), end=x.length-1;
  if(i<0||x[end].trim()!=="COMMIT;"||!x[i+1].startsWith("DO $$ BEGIN IF current_database()")||!x[i+1].includes("'"+db+"'"))throw Error("unexpected transaction envelope");
  return x.slice(i+2,end).join("\n");
 });
 const gate=`
-- The first install is inert. No production network mode exists in this pilot candidate.
CREATE TABLE distribution_private.release_gate (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 mode text NOT NULL DEFAULT 'closed' CHECK(mode IN ('closed','single_pilot','fixture_network')),
 scope_id ${scope}, owner_id uuid, public_enabled boolean NOT NULL DEFAULT false,
 CHECK((mode='single_pilot' AND scope_id IS NOT NULL AND owner_id IS NOT NULL)
    OR (mode<>'single_pilot' AND scope_id IS NULL AND owner_id IS NULL)),
 CHECK(NOT public_enabled OR mode='fixture_network'),
 CHECK(mode<>'fixture_network' OR current_database()='${db}')
);
ALTER TABLE distribution_private.release_gate ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.release_gate FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO distribution_private.release_gate(singleton) VALUES(true);
CREATE FUNCTION distribution_private.release_match(p_scope ${scope},p_owner uuid)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM distribution_private.release_gate g WHERE g.singleton AND
 ((g.mode='single_pilot' AND g.scope_id=p_scope AND g.owner_id=p_owner)
 OR (g.mode='fixture_network' AND current_database()='${db}')))
$$;
CREATE FUNCTION distribution_private.release_require(p_scope ${scope},p_owner uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM distribution_private.release_gate g WHERE g.singleton AND
 ((g.mode='single_pilot' AND g.scope_id=p_scope AND g.owner_id=p_owner)
 OR (g.mode='fixture_network' AND current_database()='${db}')) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION distribution_private.release_public_allowed()
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM distribution_private.release_gate g WHERE g.singleton AND g.mode='fixture_network'
 AND g.public_enabled AND current_database()='${db}' FOR SHARE;
 RETURN FOUND;
END $$;
`;
 schema=once(schema,"GRANT USAGE ON SCHEMA distribution_private TO authenticated;","GRANT USAGE ON SCHEMA distribution_private TO authenticated;\n"+gate);
 schema=once(schema," IF v_session IS NULL THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;"," IF v_session IS NULL THEN RAISE EXCEPTION 'distribution access denied' USING ERRCODE='42501'; END IF;\n PERFORM distribution_private.release_require(p_scope,v_user);");
 trade=once(trade," WHERE p.scope_id=p_scope AND p.owner_id=p_user AND p.enabled AND bp.enabled"," WHERE p.scope_id=p_scope AND p.owner_id=p_user AND p.enabled AND bp.enabled\n AND distribution_private.release_match(p_scope,p_user)");
 const begin="CREATE FUNCTION distribution_private.outlet_public(p_scope "+scope+",p_product uuid)\nRETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$\n SELECT";
 outlets=once(outlets,begin,"CREATE FUNCTION distribution_private.outlet_public(p_scope "+scope+",p_product uuid)\nRETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$\nBEGIN\n IF NOT distribution_private.release_public_allowed() THEN RETURN '[]'::jsonb; END IF;\n RETURN (SELECT");
 outlets=once(outlets," AND distribution_private.outlet_live(o,l) ORDER BY o.id LIMIT 100) x\n$$;"," AND distribution_private.outlet_live(o,l) ORDER BY o.id LIMIT 100) x);\nEND $$;");
 const list=["access","read","command","trade_read","trade_command","trade_list","deposit_read","deposit_command","agency_read","agency_command","referral_read","referral_command","outlet_read","outlet_command","outlet_public"];
 const names=list.map(x=>"'"+x+"'").join(",");
 const stop=`
-- Closing the release invalidates public consent without deleting any commercial history.
CREATE FUNCTION distribution_private.release_retract() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
   IF NEW.mode='fixture_network' AND NEW.public_enabled THEN RETURN NULL; END IF;
 END IF;
 UPDATE distribution_private.outlets o SET recipient_ok=false,producer_ok=false,published_until=NULL,version=o.version+1
 WHERE o.recipient_ok OR o.producer_ok;
 RETURN NULL;
END $$;
CREATE TRIGGER release_retract_public AFTER UPDATE OR DELETE ON distribution_private.release_gate
 FOR EACH ROW EXECUTE FUNCTION distribution_private.release_retract();
-- Rebuild the ACL only for this new schema and its exact newly installed RPC namespace.
-- This also strips Supabase legacy default grants, including service_role, without changing defaults elsewhere.
REVOKE ALL ON SCHEMA distribution_private FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA distribution_private TO anon,authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA distribution_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA distribution_private FROM PUBLIC,anon,authenticated,service_role;
DO $acl$
DECLARE f record; short_name text; public_count int:=0; private_count int:=0;
BEGIN
 FOR f IN SELECT p.oid,p.proname,p.prosecdef,n.nspname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='distribution_private' OR (n.nspname='public' AND left(p.proname,length('${prefix}_distribution_'))='${prefix}_distribution_')
 LOOP
   EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role',f.oid::regprocedure);
   short_name:=CASE WHEN f.nspname='public' THEN substr(f.proname,length('${prefix}_distribution_')+1) ELSE f.proname END;
   IF short_name IN (${names}) THEN
     IF f.nspname='public' THEN
       IF f.prosecdef THEN RAISE EXCEPTION 'unexpected public definer'; END IF;
       public_count:=public_count+1;
     ELSE private_count:=private_count+1;
     END IF;
     EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',f.oid::regprocedure);
     IF short_name='outlet_public' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon',f.oid::regprocedure); END IF;
   ELSIF f.nspname='public' THEN RAISE EXCEPTION 'unexpected RPC in installation namespace';
   END IF;
 END LOOP;
 IF public_count<>15 OR private_count<>15 THEN RAISE EXCEPTION 'unexpected RPC count: % / %',public_count,private_count; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='distribution_private' AND c.relkind='r'
 AND (NOT c.relrowsecurity OR has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') OR has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))) THEN RAISE EXCEPTION 'private table ACL/RLS invalid'; END IF;
END $acl$;
`;
 return `-- GENERATED ATOMIC INSTALLATION REHEARSAL ONLY. Never apply to a hosted database.\nBEGIN;\nSET LOCAL search_path='';\nDO $guard$ BEGIN\n IF current_database()<>'${db}' THEN RAISE EXCEPTION 'fixture database required'; END IF;\n IF EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='distribution_private') OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND left(p.proname,length('${prefix}_distribution_'))='${prefix}_distribution_') THEN RAISE EXCEPTION 'installation namespace not empty'; END IF;\nEND $guard$;\n`+[schema,trade,deposit,agency,outlets,stop,failAtEnd?"SELECT 1/0;":"", "COMMIT;\n"].join("\n\n");
}
const market=process.argv[2];
if(!["tn","uuid"].includes(market)||process.argv.length>4||(process.argv[3]!==undefined&&process.argv[3]!=='--fail-at-end'))throw Error('unsupported market or option');
if(process.env.DISTRIBUTION_DISPOSABLE!=='yes'||process.env.PGHOST!=='127.0.0.1'||process.env.PGDATABASE!=='distribution_auth_test_'+market)throw Error('isolated environment required');
const parts=['schema','trade','deposit','agency','outlets'].map(part=>readFileSync(new URL('../sql/'+part+'_'+market+'.sql',import.meta.url),'utf8'));
process.stdout.write(assemble(market,parts,process.argv[3]==='--fail-at-end'));
