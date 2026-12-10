// TN local-only scenario, adapted from validated France blob f4078576a25644dc7b0e47b2dcdbd8a951caa60e. All numeric minor amounts are millimes.
// Lot 27A, multibrand mandate pilot; isolated real Auth/PostgREST, no real companies.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes,createHmac} from 'node:crypto';
import {buildPilotReview,fixtureScope as a} from '../recette-lot12/ci/build-pilot-review.mjs';
const b='tn-fixture-producer';
import {buildAdvancedExtension} from './build-advanced-review.mjs';
import {createBilateralPort} from '../../../src/components/business-distribution/bilateral-port.mjs';
const db='distribution_auth_test_tn';
assert.equal(process.env.PGHOST,'127.0.0.1');assert.equal(process.env.PGDATABASE,db);assert.equal(process.env.DISTRIBUTION_DISPOSABLE,'yes');
const sql=s=>execFileSync('psql',['-X','-v','ON_ERROR_STOP=1','-At'],{input:s,encoding:'utf8'}).trim();
assert.equal(sql('select current_database()'),db);
assert.equal(sql("select count(*) from pg_namespace where nspname='distribution_private'"),'0');
const secret=process.env.DISTRIBUTION_FIXTURE_JWT_SECRET;assert.match(secret??'',/^[a-f0-9]{64}$/);
const token=role=>{const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url'),h=enc({alg:'HS256',typ:'JWT'}),p=enc({role,iss:'supabase',exp:Math.floor(Date.now()/1000)+600});return h+'.'+p+'.'+createHmac('sha256',secret).update(h+'.'+p).digest('base64url');};
const query=async(base,path,t,body)=>{const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});return {status:r.status,data:await r.json().catch(()=>null)};};
const auth=(path,t,body)=>query('http://127.0.0.1:9999',path,t,body);
const rpc=(name,t,args)=>query('http://127.0.0.1:3100','/rpc/dalil_distribution_'+name,t,args);
const ok=r=>{assert.equal(r.status,200,JSON.stringify({status:r.status,code:r.data?.code}));return r.data;};
const denied=r=>assert([400,401,403,404,409].includes(r.status)||r.status>=400&&['40001','0A000'].includes(r.data?.code),'unexpected status '+r.status+' code '+r.data?.code);
const uid=s=>{assert.match(s,/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);return s;};
async function account(){
 const email='pilot26-ui-'+randomBytes(8).toString('hex')+'@example.com',password=randomBytes(20).toString('hex')+'aA1!';
 const made=await auth('/admin/users',token('service_role'),{email,password,email_confirm:true});assert([200,201].includes(made.status));
 const login=await auth('/token?grant_type=password',token('anon'),{email,password});assert.equal(login.status,200);
 const c=JSON.parse(Buffer.from(login.data.access_token.split('.')[1],'base64url').toString());
 assert.equal(c.sub,login.data.user.id);assert.equal(c.role,'authenticated');assert.equal(c.is_anonymous,false);
 return {id:uid(c.sub),session:uid(c.session_id),token:login.data.access_token};
}
const A=await account(),B=await account(),C=await account(),D=await account(),E=await account();
const c='tn-fixture-retailer',pa='20000000-0000-4000-8000-000000000091',pb='20000000-0000-4000-8000-000000000092',pb2='20000000-0000-4000-8000-000000000094',cb='30000000-0000-4000-8000-000000000092';
const e='tn-fixture-agent',ca='30000000-0000-4000-8000-000000000095',cba='30000000-0000-4000-8000-000000000096';
const scopes=new Set([a,b,c,e]);
const q=v=>"'"+String(v).replaceAll("'","''")+"'",U=v=>q(v)+(scopes.has(v)?'::text':'::uuid');
const setup=[
 "SELECT set_config('distribution.installation_reviewed','fixture-tn',true);",
 "ALTER TABLE public.entreprise ADD COLUMN nom text NOT NULL DEFAULT 'Fixture';",
 "INSERT INTO public.entreprise(id,nom) VALUES ("+U(a)+",'Individual fixture'),("+U(b)+",'Producer fixture'),("+U(c)+",'Retailer fixture');",
 "INSERT INTO public.professional_profile_access(user_id,entreprise_id) VALUES ("+U(A.id)+","+U(a)+"),("+U(B.id)+","+U(b)+"),("+U(C.id)+","+U(c)+"),("+U(D.id)+","+U(b)+");",
 "INSERT INTO public.dalil_business_connect_pilots(scope_id,enabled) VALUES ("+U(a)+",true),("+U(b)+",true),("+U(c)+",true);",
 "INSERT INTO public.dalil_boutique_products(id,entreprise_id,title,description) VALUES ("+U(pa)+","+U(a)+",'Individual fixture','Original product'),("+U(pb)+","+U(b)+",'Selected fixture','Selected product'),("+U(pb2)+","+U(b)+",'Other fixture','Must not be shared');",
 "INSERT INTO public.dalil_business_connect_contacts(id,scope_id,name,company) VALUES ("+U(cb)+","+U(b)+",'Contact fixture','Retailer fixture');",
].join('\n');

const setupAgency=[
 "INSERT INTO public.entreprise(id,nom) VALUES ("+U(e)+",'Agent fixture');",
 "INSERT INTO public.professional_profile_access(user_id,entreprise_id) VALUES ("+U(E.id)+","+U(e)+");",
 "INSERT INTO public.dalil_business_connect_pilots(scope_id,enabled) VALUES ("+U(e)+",true);",
 "INSERT INTO public.dalil_business_connect_contacts(id,scope_id,name,company) VALUES ("+U(ca)+","+U(a)+",'Agent fixture','Agency fixture'),("+U(cba)+","+U(b)+",'Agent fixture','Agency fixture');",
].join('\n');

let install=buildPilotReview('tn',{rehearsal:true}).replace('BEGIN;\n','BEGIN;\n'+setup+'\n'+setupAgency+'\n').replace(/COMMIT;\s*$/,'');
install+="\nSELECT distribution_private.pilot_admin_stage("+U(A.id)+","+U(A.session)+");\nSELECT distribution_private.pilot_admin_open("+U(A.id)+","+U(A.session)+");\nSELECT set_config('distribution.bilateral_review','fixture-tn',true);\n"+buildAdvancedExtension('agency')+"\nINSERT INTO distribution_private.fixture_maintenance(scope_id,enabled) SELECT id,true FROM public.entreprise;\nCOMMIT;\nNOTIFY pgrst,'reload schema';";
sql(install);
const view=(x,s)=>rpc('bilateral_view',x.token,{p_scope:s});
const action=(x,s,command)=>rpc('bilateral_action',x.token,{p_scope:s,p_command:command});
const port=(x,s)=>createBilateralPort({market:'TN',ownerId:x.id,scopeId:s},()=>({
 auth:{getUser:async()=>{const r=await auth('/user',x.token);return r.status===200?{data:{user:r.data},error:null}:{data:null,error:r.data};}},
 rpc:async(name,args)=>{assert(name.startsWith('dalil_distribution_'));const r=await rpc(name.slice('dalil_distribution_'.length),x.token,args);return r.status===200?{data:r.data,error:null}:{data:null,error:r.data??{code:'unavailable'}};}
}));
for(let i=0;i<60;i++){const r=await view(B,b);if(r.data?.code==='42501')break;if(i===59)throw Error('REST schema not ready: '+r.status+' '+r.data?.code);await new Promise(r=>setTimeout(r,500));}


const BP=port(B,b),CP=port(C,c);
const ar=(x,s)=>rpc('agency_pilot_read',x.token,{p_scope:s});
const ac=(x,s,p_command)=>rpc('agency_pilot_command',x.token,{p_scope:s,p_command});
const old=(x,s)=>rpc('agency_read',x.token,{p_scope:s});
// Native TN first-release contract explicitly revokes legacy network reads.
const legacyClosed=r=>assert.deepEqual({status:r.status,code:r.data?.code},{status:403,code:'42501'});
const refusedSql=s=>assert.throws(()=>sql(s));
const stage=(producer,scope,contact,product,territory,extra={})=>'SELECT distribution_private.agency_pilot_admin_stage('+[U(scope),U(producer.id),U(extra.producerSession??producer.session),U(extra.agentScope??e),U(extra.agentOwner??E.id),U(extra.agentSession??E.session),U(contact),U(product),q(territory),q(extra.producerEvidence??'PRODUCER-REF-27A'),q(extra.agentEvidence??'AGENT-REF-27A'),extra.until??"clock_timestamp()+interval '5 days'"].join(',')+');';
const open=(connection,producer,agent=E)=>'SELECT distribution_private.agency_pilot_admin_open('+[U(connection),U(producer.session),U(agent.session)].join(',')+');';
const close=connection=>'SELECT distribution_private.agency_pilot_admin_close('+U(connection)+');';
const snapshot=()=>JSON.parse(sql("SELECT jsonb_build_object('offers',(SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY o.scope_id,o.owner_id,o.product_id),'[]') FROM distribution_private.offers o),'stocks',(SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.scope_id,i.owner_id,i.product_id),'[]') FROM distribution_private.inventory i),'orders',(SELECT count(*) FROM distribution_private.trade_orders),'deposits',(SELECT count(*) FROM distribution_private.deposits),'outlets',(SELECT count(*) FROM distribution_private.outlets),'referrals',(SELECT count(*) FROM distribution_private.agent_referrals))"));
const row=(v,connection)=>v.mandates.find(m=>m.connectionId===connection);
const conn=(v,connection)=>v.connections.find(m=>m.id===connection);
const propose=(connection,product,territory,priceAllowed=true,expectedOfferVersion=1)=>({kind:'propose',connectionId:connection,productId:product,territory,durationDays:3,priceAllowed,expectedOfferVersion});
const transition=(m,kind)=>({kind,mandateId:m.id,expectedVersion:m.version});
let count=0;
async function check(name,fn){await fn();count++;console.log('PASS AGENCY PILOT '+name);}
await check('no actor has access before enrollment; original legacy read denied',async()=>{denied(await ar(A,a));denied(await ar(E,e));denied(await rpc('agency_pilot_read',token('anon'),{p_scope:e}));legacyClosed(await old(A,a));for(const role of ['anon','authenticated','service_role','distribution_authenticator'])for(const routine of ['distribution_private.agency_read(text)','public.dalil_distribution_agency_read(text)'])assert.equal(sql("SELECT has_function_privilege("+q(role)+","+q(routine)+",'EXECUTE')"),'f');});
await check('preserved original catalog and stock; separate bilateral fixture',async()=>{assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'offer',productId:pa,priceMinor:990,minimumUnits:2,expectedVersion:0}})).version,1);assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'stock',productId:pa,onHand:15,threshold:5,expectedVersion:0,reason:'Original fictitious stock'}})).onHand,15);});
const link=uid(sql('SELECT distribution_private.bilateral_admin_stage('+[U(b),U(B.id),U(B.session),U(c),U(C.id),U(C.session),U(cb),U(pb),q('Verified existing fixture contact with consent'),"clock_timestamp()+interval '5 days'"].join(',')+');'));
assert.equal(sql('SELECT distribution_private.bilateral_admin_open('+U(B.session)+','+U(C.session)+');'),'open');
await BP.execute(await BP.read(),{kind:'set-offer',price:'0,800',minimum:'4'});
await BP.execute(await BP.read(),{kind:'invite'});
await CP.execute(await CP.read(),{kind:'accept'});
const baseline=snapshot();
await check('operator rejects wrong session, foreign contact/product and missing consent proof',()=>{refusedSql(stage(A,a,ca,pa,'TN-SOUSSE',{producerSession:D.session}));refusedSql(stage(A,a,cba,pa,'TN-SOUSSE'));refusedSql(stage(A,a,ca,pb,'TN-SOUSSE'));refusedSql(stage(A,a,ca,pa,'TN-SOUSSE',{agentEvidence:'PRODUCER-REF-27A'}));assert.equal(sql('SELECT count(*) FROM distribution_private.agency_pilot_grants'),'0');});
const ag1=uid(sql(stage(A,a,ca,pa,'TN-SOUSSE')));
await check('stage is closed; producer and agent cannot access',async()=>{denied(await ar(A,a));denied(await ar(E,e));refusedSql(open(ag1,A,D));});
const ag2=uid(sql(stage(B,b,cba,pb,'TN-TUNIS')));
await check('maximum two distinct producers for one exact agent',()=>{refusedSql(stage(B,b,cba,pb2,'TN-TUNIS'));assert.equal(sql('SELECT count(*) FROM distribution_private.agency_pilot_grants'),'2');assert.equal(sql('SELECT count(*) FROM distribution_private.pilots WHERE enabled'),'1');});
await check('opening first grant only exposes first producer',async()=>{assert.equal(sql(open(ag1,A)),'open');const v=ok(await ar(E,e));assert.equal(v.connections.length,1);assert.equal(v.connections[0].id,ag1);assert.equal(v.connections[0].ownOffer,null);assert.equal(v.connections[0].productId,null);assert.deepEqual(v.mandates,[]);denied(await ar(B,b));});
await check('agent sees two separate producers after second explicit opening',async()=>{assert.equal(sql(open(ag2,B)),'open');const v=ok(await ar(E,e));assert.equal(v.ownerId,E.id);assert.equal(v.scopeId,e);assert.deepEqual(v.connections.map(x=>x.id).sort(),[ag1,ag2].sort());assert(v.connections.every(x=>x.side==='agent'&&x.ownOffer===null&&x.productId===null));assert.equal(conn(v,ag1).peerName,'Individual fixture');assert.equal(conn(v,ag2).peerName,'Producer fixture');});
await check('each producer sees only its own grant and own tariff',async()=>{const v1=ok(await ar(A,a)),v2=ok(await ar(B,b));assert.deepEqual(v1.connections.map(x=>x.id),[ag1]);assert.deepEqual(v2.connections.map(x=>x.id),[ag2]);assert.equal(v1.connections[0].ownOffer.priceMinor,990);assert.equal(v2.connections[0].ownOffer.priceMinor,800);assert.equal(v1.connections[0].productId,pa);assert.equal(v2.connections[0].productId,pb);});
await check('third party, other owner of same scope and foreign scope denied',async()=>{denied(await ar(C,c));denied(await ar(D,b));denied(await ar(E,b));denied(await ar(A,e));denied(await ar(B,a));});
await check('old agency reader cannot see the new connections',async()=>legacyClosed(await old(A,a)));
await check('product, territory, role and consented price version enforced',async()=>{denied(await ac(A,a,propose(ag1,pb,'TN-SOUSSE')));denied(await ac(B,b,propose(ag2,pb2,'TN-TUNIS')));denied(await ac(A,a,propose(ag1,pa,'TN-TUNIS')));denied(await ac(E,e,propose(ag1,pa,'TN-SOUSSE')));denied(await ac(A,a,propose(ag2,pb,'TN-TUNIS')));denied(await ac(A,a,propose(ag1,pa,'TN-SOUSSE',true,2)));denied(await ac(A,a,propose(ag1,pa,'TN-SOUSSE',false,1)));});
let m1,m2;
await check('two independent mandate proposals, no tariff disclosure before acceptance',async()=>{m1=ok(await ac(A,a,propose(ag1,pa,'TN-SOUSSE')));m2=ok(await ac(B,b,propose(ag2,pb,'TN-TUNIS',false,null)));assert.equal(m1.state,'offered');assert.equal(m2.state,'offered');const v=ok(await ar(E,e));assert.equal(v.mandates.length,2);assert(v.mandates.every(x=>x.terms===null&&x.active===false));assert.equal(row(v,ag1).priceAllowed,true);assert.equal(row(v,ag2).priceAllowed,false);});
await check('acceptance restricted to exact agent and exact mandate version',async()=>{denied(await ac(A,a,transition(m1,'accept')));denied(await ac(B,b,transition(m1,'revoke')));denied(await ac(D,b,transition(m2,'accept')));denied(await ac(E,e,{...transition(m1,'accept'),expectedVersion:2}));});
await check('only authorized accepted tariff is shared across two brands',async()=>{m1=ok(await ac(E,e,transition(m1,'accept')));m2=ok(await ac(E,e,transition(m2,'accept')));const v=ok(await ar(E,e));assert.equal(row(v,ag1).state,'accepted');assert.equal(row(v,ag1).terms.priceMinor,990);assert.equal(row(v,ag1).terms.version,1);assert.equal(row(v,ag2).active,true);assert.equal(row(v,ag2).terms,null);});
await check('agent cannot access producer stock, bilateral commerce or old commands',async()=>{denied(await rpc('access',E.token,{p_scope:e}));denied(await rpc('bilateral_view',E.token,{p_scope:e}));denied(await rpc('bilateral_fulfillment_read',E.token,{p_scope:e}));for(const n of ['agency_command','trade_command','deposit_command','referral_command','outlet_command'])denied(await rpc(n,E.token,{p_scope:e,p_command:{}}));denied(await ac(E,e,{kind:'set-offer',connectionId:ag1,priceMinor:1}));assert.deepEqual(snapshot(),baseline);});
await check('changed original tariff masks old authorization without leaking new tariff',async()=>{assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'offer',productId:pa,priceMinor:1230,minimumUnits:2,expectedVersion:1}})).version,2);const v=ok(await ar(E,e));assert.equal(row(v,ag1).terms,null);assert.equal(row(v,ag1).active,true);assert.equal(row(v,ag2).active,true);assert.equal(conn(ok(await ar(A,a)),ag1).ownOffer.priceMinor,1230);});
const afterOffer=snapshot();
await check('suspending one producer masks only its own private projection',async()=>{sql('UPDATE distribution_private.fixture_maintenance SET enabled=false WHERE scope_id='+U(b));const v=ok(await ar(E,e));assert.equal(conn(v,ag2).available,false);assert.equal(conn(v,ag2).peerName,null);assert.equal(row(v,ag2).productTitle,null);assert.equal(row(v,ag2).active,false);assert.equal(row(v,ag1).active,true);});
await check('suspended producer can withdraw its own mandate, not another',async()=>{denied(await ac(B,b,transition(m1,'revoke')));m2=ok(await ac(B,b,transition(m2,'revoke')));assert.equal(m2.state,'revoked');assert.equal(m2.peerName,null);assert.equal(row(ok(await ar(E,e)),ag1).active,true);});
await check('close one grant does not close the other or existing bilateral agreement',async()=>{assert.equal(sql(close(ag2)),'closed');const v=ok(await ar(E,e));assert.deepEqual(v.connections.map(x=>x.id),[ag1]);assert.equal(v.mandates[0].id,m1.id);refusedSql(open(ag2,B));sql('UPDATE distribution_private.fixture_maintenance SET enabled=true WHERE scope_id='+U(b));assert.equal((await CP.read()).state,'accepted');assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed');});
await check('expired authorization masks all peer data; withdrawal remains possible',async()=>{sql("UPDATE distribution_private.agent_connections SET verified_until=clock_timestamp()-interval '1 second' WHERE id="+U(ag1));const v=ok(await ar(E,e));assert.equal(v.connections[0].available,false);assert.equal(v.connections[0].peerName,null);assert.equal(v.mandates[0].productTitle,null);assert.equal(v.mandates[0].terms,null);m1=ok(await ac(E,e,transition(m1,'revoke')));assert.equal(m1.state,'revoked');});
await check('global closing preserves mandate records and reopens only original individual',async()=>{assert.equal(sql('SELECT distribution_private.pilot_admin_close();'),'closed');denied(await ar(E,e));assert.equal(sql('SELECT count(*) FROM distribution_private.agency_pilot_grants WHERE enabled'),'0');assert.equal(sql("SELECT count(*) FROM distribution_private.mandates WHERE state='revoked'"),'2');assert.equal(sql('SELECT distribution_private.pilot_admin_stage('+U(A.id)+','+U(A.session)+');'),'staged');assert.equal(sql('SELECT distribution_private.pilot_admin_open('+U(A.id)+','+U(A.session)+');'),'open');denied(await ar(E,e));refusedSql(open(ag1,A));assert.deepEqual(snapshot(),afterOffer);assert.equal(sql('SELECT distribution_private.release_public_allowed()'),'f');});
await check('private grants and operator routines stay inaccessible to API roles',()=>{assert.equal(sql("SELECT relrowsecurity FROM pg_class WHERE oid='distribution_private.agency_pilot_grants'::regclass"),'t');for(const role of ['anon','authenticated','service_role','distribution_authenticator'])assert.equal(sql("SELECT has_table_privilege("+q(role)+",'distribution_private.agency_pilot_grants','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')"),'f');assert.equal(sql("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='distribution_private' AND p.proname LIKE 'agency_pilot_%' AND p.proname NOT IN ('agency_pilot_read','agency_pilot_command') AND (has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE'))"),'0');});
assert.equal(count,22);
console.log('AGENCY PILOT TOTAL TN '+count);
