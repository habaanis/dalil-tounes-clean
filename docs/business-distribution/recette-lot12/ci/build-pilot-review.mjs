// Review-only SQL generator. Never opens a database connection. The hosted latch is an
// operator safety check, NOT evidence of identity or authorization. No automatic application.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {assemble} from './install-core.mjs';
import {pilotConfig} from './pilot-config.mjs';
export const fixtureScope='10000000-0000-4000-8000-000000000091';
export const fixtureOther='10000000-0000-4000-8000-000000000092';
const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error('unexpected anchor: '+a.slice(0,100));return s.replace(a,()=>b);};
export function buildPilotReview(market,{rehearsal=false}={}){
 const cfg=pilotConfig[market];if(!cfg)throw Error('unsupported market');
 if(!rehearsal&&(!cfg.hostScope||!cfg.hostProject))throw Error('generic fixture has no hosted target');
 const {prefix,type,profile,grant,scopeCol}=cfg, db='distribution_auth_test_'+market;
 const scope=rehearsal?fixtureScope:cfg.hostScope;
 const expectedDb=rehearsal?db:'postgres', latch=rehearsal?'fixture-'+market:cfg.hostProject;
 const literal="'"+scope+"'::"+type;
 const published=market==='tn'?"b.approved IS TRUE AND b.statut_publication='Publié' AND b.statut_validation='publie'":"b.status='published' AND b.published_at IS NOT NULL AND b.published_at<=statement_timestamp()";
 const parts=['schema','trade','deposit','agency','outlets'].map(part=>readFileSync(new URL('../sql/'+part+'_'+market+'.sql',import.meta.url),'utf8'));
 let s=assemble(market,parts);
 s=once(s,'-- GENERATED ATOMIC INSTALLATION REHEARSAL ONLY. Never apply to a hosted database.','-- REVIEW CANDIDATE ONLY. Separate approval and exact project verification required. No live execution authorized.');
 s=once(s,"SET LOCAL search_path='';","SET LOCAL search_path='';\nSET LOCAL lock_timeout='3s';\nSET LOCAL statement_timeout='90s';");
 s=once(s," IF current_database()<>'"+db+"' THEN RAISE EXCEPTION 'fixture database required'; END IF;",` IF current_database()<>'${expectedDb}' OR current_setting('distribution.installation_reviewed',true) IS DISTINCT FROM '${latch}' THEN RAISE EXCEPTION 'target or review latch missing'; END IF;
 IF current_setting('server_version_num')::int/10000<>17 THEN RAISE EXCEPTION 'PostgreSQL 17 review required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.${profile} b JOIN public.${prefix}_business_connect_pilots bp ON bp.scope_id=b.id WHERE b.id=${literal} AND bp.enabled IS TRUE AND ${published}) THEN RAISE EXCEPTION 'expected published pilot missing'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.${grant} g JOIN auth.users u ON u.id=g.user_id WHERE g.${scopeCol}=${literal} AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())) THEN RAISE EXCEPTION 'expected owner grants missing'; END IF;
 IF EXISTS(SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND t.tgname IN ('outlet_grant_changed','outlet_connect_changed','outlet_profile_changed','outlet_product_changed','outlet_contact_changed')) THEN RAISE EXCEPTION 'source trigger namespace not empty'; END IF;`);
 s=once(s,"CHECK(mode IN ('closed','single_pilot','fixture_network'))","CHECK(mode IN ('closed','single_pilot'))");
 s=once(s,"CHECK(NOT public_enabled OR mode='fixture_network'),\n CHECK(mode<>'fixture_network' OR current_database()='"+db+"')","CHECK(NOT public_enabled),\n CHECK(scope_id IS NULL OR scope_id="+literal+")");
 const branch="((g.mode='single_pilot' AND g.scope_id=p_scope AND g.owner_id=p_owner)\n OR (g.mode='fixture_network' AND current_database()='"+db+"'))";
 if(s.split(branch).length!==3)throw Error('unexpected gate branches');
 s=s.split(branch).join("(g.mode='single_pilot' AND g.scope_id=p_scope AND g.owner_id=p_owner)");
 const pubStart=s.indexOf('CREATE FUNCTION distribution_private.release_public_allowed()');
 const pubEnd=s.indexOf('\nCREATE TABLE distribution_private.pilots',pubStart);
 if(pubStart<0||pubEnd<0)throw Error('public gate anchor missing');
 s=s.slice(0,pubStart)+"CREATE FUNCTION distribution_private.release_public_allowed()\nRETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT false $$;\n"+s.slice(pubEnd);
 s=once(s," IF TG_OP='UPDATE' THEN\n   IF NEW.mode='fixture_network' AND NEW.public_enabled THEN RETURN NULL; END IF;\n END IF;\n","");
 // Phase one deliberately has no public publication or cross-company operation. No custom
 // triggers are installed on the pre-existing business source tables during this phase.
 const sourceTriggers=s.split('\n').filter(l=>/^CREATE TRIGGER outlet_.* ON public\./.test(l));
 if(sourceTriggers.length!==5)throw Error('unexpected source trigger list');
 for(const line of sourceTriggers)s=once(s,line+'\n','');
 s=once(s," v_kind:=p_command->>'kind';\n CASE v_kind\n WHEN 'offer' THEN"," v_kind:=p_command->>'kind';\n IF v_kind IS NULL OR v_kind NOT IN ('offer','stock') THEN RAISE EXCEPTION 'first pilot command unavailable' USING ERRCODE='0A000'; END IF;\n CASE v_kind\n WHEN 'offer' THEN");
 // First-pilot API is read-minimized as well as command-limited.
 const wsStart=s.indexOf("   SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id::text,'name',x.name,'company',x.company,'kind',x.kind)");
 const wsEnd=s.indexOf("   IF greatest(jsonb_array_length(a),jsonb_array_length(b),jsonb_array_length(c),jsonb_array_length(d))",wsStart);
 if(wsStart<0||wsEnd<0)throw Error('workspace projection anchor missing');
 s=s.slice(0,wsStart)+"   b:='[]'::jsonb; c:='[]'::jsonb; d:='[]'::jsonb;\n"+s.slice(wsEnd);
 const netStart=s.indexOf("   SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id::text,'candidate',r.candidate_id::text",s.indexOf(" ELSIF p_resource='network' THEN"));
 const netEnd=s.indexOf("   SELECT coalesce(jsonb_agg(jsonb_build_object('productId',p.id::text",netStart);
 if(netStart<0||netEnd<0)throw Error('network projection anchor missing');
 s=s.slice(0,netStart)+"   a:='[]'::jsonb;\n"+s.slice(netEnd);
 s=once(s,"'orders',false,'stock',true,'stages',true","'orders',false,'stock',true,'stages',false");
 s=once(s," IF p_resource='workspace' THEN"," IF p_resource IS NULL OR p_resource NOT IN ('workspace','network') THEN RAISE EXCEPTION 'first pilot resource unavailable' USING ERRCODE='0A000'; END IF;\n IF p_resource='workspace' THEN");
 const admin=`
-- All management routines are invoker functions in the private schema. No client RPC.
CREATE TABLE distribution_private.pilot_admin_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 scope_id ${type} NOT NULL, owner_id uuid NOT NULL,
 action text NOT NULL CHECK(action IN ('stage','open','close')),
 actor name NOT NULL DEFAULT current_user, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE distribution_private.pilot_admin_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON distribution_private.pilot_admin_events FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION distribution_private.pilot_admin_eligible(p_owner uuid,p_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM auth.users u WHERE u.id=p_owner AND u.is_anonymous IS FALSE AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'pilot identity denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_owner AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'pilot session denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.${grant} g WHERE g.${scopeCol}=${literal} AND g.user_id=p_owner FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'pilot grant denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.${profile} b WHERE b.id=${literal} AND ${published} FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'pilot profile denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.${prefix}_business_connect_pilots bp WHERE bp.scope_id=${literal} AND bp.enabled IS TRUE FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'pilot contacts denied' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION distribution_private.pilot_admin_stage(p_owner uuid,p_session uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_mode text;
BEGIN
 SELECT g.mode INTO v_mode FROM distribution_private.release_gate g WHERE g.singleton FOR UPDATE;
 IF v_mode IS DISTINCT FROM 'closed' THEN RAISE EXCEPTION 'pilot must be closed' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.pilot_admin_eligible(p_owner,p_session);
 IF EXISTS(SELECT 1 FROM distribution_private.pilots p WHERE p.scope_id<>${literal} OR p.owner_id<>p_owner OR p.enabled) THEN RAISE EXCEPTION 'different or active pilot already registered' USING ERRCODE='42501'; END IF;
 INSERT INTO distribution_private.pilots(scope_id,owner_id,enabled) VALUES(${literal},p_owner,false) ON CONFLICT DO NOTHING;
 IF FOUND THEN INSERT INTO distribution_private.pilot_admin_events(scope_id,owner_id,action) VALUES(${literal},p_owner,'stage'); END IF;
 RETURN 'staged';
END $$;
CREATE FUNCTION distribution_private.pilot_admin_open(p_owner uuid,p_session uuid)
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_mode text;
BEGIN
 SELECT g.mode INTO v_mode FROM distribution_private.release_gate g WHERE g.singleton FOR UPDATE;
 IF v_mode IS DISTINCT FROM 'closed' THEN RAISE EXCEPTION 'pilot must be closed' USING ERRCODE='42501'; END IF;
 PERFORM distribution_private.pilot_admin_eligible(p_owner,p_session);
 IF (SELECT count(*) FROM distribution_private.pilots)<>1 THEN RAISE EXCEPTION 'one staged pilot required' USING ERRCODE='42501'; END IF;
 UPDATE distribution_private.pilots p SET enabled=true WHERE p.scope_id=${literal} AND p.owner_id=p_owner AND NOT p.enabled;
 IF NOT FOUND THEN RAISE EXCEPTION 'matching staged pilot required' USING ERRCODE='42501'; END IF;
 UPDATE distribution_private.release_gate SET mode='single_pilot',scope_id=${literal},owner_id=p_owner,public_enabled=false WHERE singleton;
 INSERT INTO distribution_private.pilot_admin_events(scope_id,owner_id,action) VALUES(${literal},p_owner,'open');
 RETURN 'open';
END $$;
CREATE FUNCTION distribution_private.pilot_admin_close()
RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_owner uuid; v_mode text;
BEGIN
 SELECT g.mode,g.owner_id INTO v_mode,v_owner FROM distribution_private.release_gate g WHERE g.singleton FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'release gate missing'; END IF;
 UPDATE distribution_private.pilots SET enabled=false WHERE enabled;
 UPDATE distribution_private.release_gate SET mode='closed',scope_id=NULL,owner_id=NULL,public_enabled=false WHERE singleton;
 IF v_mode='single_pilot' THEN INSERT INTO distribution_private.pilot_admin_events(scope_id,owner_id,action) VALUES(${literal},v_owner,'close'); END IF;
 RETURN 'closed';
END $$;
REVOKE ALL ON FUNCTION distribution_private.pilot_admin_eligible(uuid,uuid),distribution_private.pilot_admin_stage(uuid,uuid),distribution_private.pilot_admin_open(uuid,uuid),distribution_private.pilot_admin_close() FROM PUBLIC,anon,authenticated,service_role;
-- First release also denies the separate network reads; public projection stays empty.
${[['trade_list',type],['trade_read',type+',uuid'],['deposit_read',type+',uuid,uuid'],['agency_read',type],['referral_read',type],['outlet_read',type]].map(([k,args])=>`REVOKE ALL ON FUNCTION distribution_private.${k}(${args}),public.${prefix}_distribution_${k}(${args}) FROM PUBLIC,anon,authenticated,service_role;`).join('\n')}
-- Do not grant the five network command functions in the first release.
${['trade','deposit','agency','referral','outlet'].map(k=>`REVOKE ALL ON FUNCTION distribution_private.${k}_command(${type},jsonb),public.${prefix}_distribution_${k}_command(${type},jsonb) FROM PUBLIC,anon,authenticated,service_role;`).join('\n')}
DO $verify$ BEGIN
 IF (SELECT count(*) FROM distribution_private.release_gate WHERE singleton AND mode='closed' AND NOT public_enabled AND scope_id IS NULL AND owner_id IS NULL)<>1 OR EXISTS(SELECT 1 FROM distribution_private.pilots) THEN RAISE EXCEPTION 'initial pilot is not inert'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc f JOIN pg_namespace n ON n.oid=f.pronamespace WHERE n.nspname='distribution_private' AND left(f.proname,12)='pilot_admin_' AND (has_function_privilege('anon',f.oid,'EXECUTE') OR has_function_privilege('authenticated',f.oid,'EXECUTE') OR has_function_privilege('service_role',f.oid,'EXECUTE'))) THEN RAISE EXCEPTION 'admin routine grant invalid'; END IF;
 IF has_table_privilege('anon','distribution_private.pilot_admin_events','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','distribution_private.pilot_admin_events','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role','distribution_private.pilot_admin_events','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'admin table grant invalid'; END IF;
END $verify$;
`;
 s=once(s,"\nCOMMIT;\n","\n"+admin+"\nCOMMIT;\n");
 if(s.includes("'fixture_network'")||/CREATE TRIGGER outlet_.* ON public\./.test(s))throw Error('first release includes network mode or source trigger');
 return s;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const market=process.argv[2],flag=process.argv[3];
 if(flag!=='--review-sql'||process.argv.length!==4)throw Error('review generation only; no installation command');
 process.stdout.write(buildPilotReview(market));
}
