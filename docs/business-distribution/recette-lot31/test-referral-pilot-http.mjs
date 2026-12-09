// TN local-only scenario, adapted from validated France blob cc5fe3fd8a667dc682268934b39d07562e4e2c99. All numeric minor amounts are millimes.
// Lot 28A: real Auth/PostgREST, isolated referral fixture only.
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
const car='30000000-0000-4000-8000-000000000097';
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

const setupOutlet=[
 "INSERT INTO public.dalil_business_connect_contacts(id,scope_id,name,company) VALUES ("+U(car)+","+U(a)+",'Retailer fixture','Retailer fixture');",
 "INSERT INTO public.professional_profile_access(user_id,entreprise_id) VALUES ("+U(D.id)+","+U(a)+");"
].join('\n');
let install=buildPilotReview('tn',{rehearsal:true}).replace('BEGIN;\n','BEGIN;\n'+setup+'\n'+setupAgency+'\n'+setupOutlet+'\n').replace(/COMMIT;\s*$/,'');
install+="\nSELECT distribution_private.pilot_admin_stage("+U(A.id)+","+U(A.session)+");\nSELECT distribution_private.pilot_admin_open("+U(A.id)+","+U(A.session)+");\nSELECT set_config('distribution.bilateral_review','fixture-tn',true);\n"+buildAdvancedExtension('referral')+"\nINSERT INTO distribution_private.fixture_maintenance(scope_id,enabled) SELECT id,true FROM public.entreprise;\nCOMMIT;\nNOTIFY pgrst,'reload schema';";
sql(install);
const view=(x,s)=>rpc('bilateral_view',x.token,{p_scope:s});
const action=(x,s,command)=>rpc('bilateral_action',x.token,{p_scope:s,p_command:command});
const port=(x,s)=>createBilateralPort({market:'TN',ownerId:x.id,scopeId:s},()=>({
 auth:{getUser:async()=>{const r=await auth('/user',x.token);return r.status===200?{data:{user:r.data},error:null}:{data:null,error:r.data};}},
 rpc:async(name,args)=>{assert(name.startsWith('dalil_distribution_'));const r=await rpc(name.slice('dalil_distribution_'.length),x.token,args);return r.status===200?{data:r.data,error:null}:{data:null,error:r.data??{code:'unavailable'}};}
}));
for(let i=0;i<60;i++){const r=await view(B,b);if(r.data?.code==='42501')break;if(i===59)throw Error('REST schema not ready: '+r.status+' '+r.data?.code);await new Promise(r=>setTimeout(r,500));}




const AP=port(A,a),CP=port(C,c);
const rr=(x,s)=>rpc('referral_pilot_read',x.token,{p_scope:s});
const rc=(x,s,p_command)=>rpc('referral_pilot_command',x.token,{p_scope:s,p_command});
const agency=(x,s,p_command)=>rpc('agency_pilot_command',x.token,{p_scope:s,p_command});
const old=()=>rpc('referral_read',A.token,{p_scope:a});
// Native TN first-release contract explicitly revokes legacy network reads.
const legacyClosed=r=>assert.deepEqual({status:r.status,code:r.data?.code},{status:403,code:'42501'});
const failSql=s=>assert.throws(()=>sql(s));
const row=()=>JSON.parse(sql("SELECT to_jsonb(f) FROM distribution_private.agent_referrals f WHERE id="+U(ref)));
const grant=()=>JSON.parse(sql("SELECT to_jsonb(g) FROM distribution_private.referral_pilot_grants g WHERE referral_id="+U(ref)));
const snapshot=()=>JSON.parse(sql("SELECT jsonb_build_object('offers',(SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY o.scope_id,o.owner_id,o.product_id),'[]') FROM distribution_private.offers o),'stock',(SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.scope_id,i.owner_id,i.product_id),'[]') FROM distribution_private.inventory i),'orders',(SELECT count(*) FROM distribution_private.trade_orders),'deposits',(SELECT count(*) FROM distribution_private.deposits),'outlets',(SELECT count(*) FROM distribution_private.outlets),'mandates',(SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.id),'[]') FROM distribution_private.mandates m),'links',(SELECT coalesce(jsonb_agg(to_jsonb(l) ORDER BY l.id),'[]') FROM distribution_private.trade_links l))"));
const identities=[[A,a],[E,e],[C,c]];
let count=0;
async function check(name,fn){await fn();count++;console.log('PASS REFERRAL PILOT '+name);}
await check('initial closed access and legacy read denied',async()=>{for(const [x,s] of identities)denied(await rr(x,s));denied(await rpc('referral_pilot_read',token('anon'),{p_scope:a}));legacyClosed(await old());for(const role of ['anon','authenticated','service_role','distribution_authenticator'])for(const routine of ['distribution_private.referral_read(text)','public.dalil_distribution_referral_read(text)'])assert.equal(sql("SELECT has_function_privilege("+q(role)+","+q(routine)+",'EXECUTE')"),'f');});
assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'offer',productId:pa,priceMinor:990,minimumUnits:2,expectedVersion:0}})).version,1);
assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'stock',productId:pa,onHand:20,threshold:3,expectedVersion:0,reason:'Original fictitious stock'}})).onHand,20);
const link=uid(sql('SELECT distribution_private.bilateral_admin_stage('+[U(a),U(A.id),U(A.session),U(c),U(C.id),U(C.session),U(car),U(pa),q('Verified existing fixture contact with consent'),"clock_timestamp()+interval '5 days'"].join(',')+');'));
assert.equal(sql('SELECT distribution_private.bilateral_admin_open('+U(A.session)+','+U(C.session)+');'),'open');
await AP.execute(await AP.read(),{kind:'invite'});
const stageAgency=(x,s,contact,p,territory)=>uid(sql('SELECT distribution_private.agency_pilot_admin_stage('+[U(s),U(x.id),U(x.session),U(e),U(E.id),U(E.session),U(contact),U(p),q(territory),q('FIXTURE-PRODUCER-28A'),q('FIXTURE-AGENT-28A'),"clock_timestamp()+interval '5 days'"].join(',')+');'));
const ag=stageAgency(A,a,ca,pa,'TN-SOUSSE'),ag2=stageAgency(B,b,cba,pb,'TN-TUNIS');
assert.equal(sql('SELECT distribution_private.agency_pilot_admin_open('+[U(ag),U(A.session),U(E.session)].join(',')+');'),'open');
assert.equal(sql('SELECT distribution_private.agency_pilot_admin_open('+[U(ag2),U(B.session),U(E.session)].join(',')+');'),'open');
const propose=(x,s,id,p,territory)=>agency(x,s,{kind:'propose',connectionId:id,productId:p,territory,durationDays:3,priceAllowed:false,expectedOfferVersion:null});
let m=ok(await propose(A,a,ag,pa,'TN-SOUSSE')),m2=ok(await propose(B,b,ag2,pb,'TN-TUNIS'));
const stage=(extra={})=>'SELECT distribution_private.referral_pilot_admin_stage('+[U(extra.mandate??m.id),U(extra.link??link),U(extra.producerSession??A.session),U(extra.agentSession??E.session),U(extra.recipientSession??C.session),q(extra.producerEvidence??'PRODUCER-INTRO-28A'),q(extra.agentEvidence??'AGENT-INTRO-28A'),q(extra.recipientEvidence??'RECIPIENT-INTRO-28A'),extra.until??"clock_timestamp()+interval '2 days'"].join(',')+');';
await check('offered mandate and offered partnership cannot authorize referral',()=>{failSql(stage());assert.equal(sql('SELECT count(*) FROM distribution_private.agent_referrals'),'0');});
m=ok(await agency(E,e,{kind:'accept',mandateId:m.id,expectedVersion:m.version}));
await check('accepted mandate alone is insufficient',()=>{failSql(stage());assert.equal(sql('SELECT count(*) FROM distribution_private.agent_referrals'),'0');});
await CP.execute(await CP.read(),{kind:'accept'});
m2=ok(await agency(E,e,{kind:'accept',mandateId:m2.id,expectedVersion:m2.version}));
const baseline=snapshot();
await check('operator rejects different producer or product and wrong link',()=>{failSql(stage({mandate:m2.id}));failSql(stage({link:pb2}));assert.equal(sql('SELECT count(*) FROM distribution_private.agent_referrals'),'0');});
await check('operator requires exact three sessions distinct evidence and bounded expiry',()=>{failSql(stage({producerSession:D.session}));failSql(stage({agentSession:C.session}));failSql(stage({recipientSession:E.session}));failSql(stage({recipientEvidence:'PRODUCER-INTRO-28A'}));failSql(stage({agentEvidence:''}));failSql(stage({until:"clock_timestamp()+interval '10 days'"}));assert.equal(sql('SELECT count(*) FROM distribution_private.agent_referrals'),'0');});
const ref=uid(sql(stage()));
const open=(extra={})=>'SELECT distribution_private.referral_pilot_admin_open('+[U(ref),U(extra.producerSession??A.session),U(extra.agentSession??E.session),U(extra.recipientSession??C.session)].join(',')+');';
const close=()=> 'SELECT distribution_private.referral_pilot_admin_close('+U(ref)+');';
const cmd=(kind,version,extra={})=>({kind,referralId:ref,expectedVersion:version,...extra});
const masked=v=>{assert.equal(v.active,false);assert.equal(v.producerName,null);assert.equal(v.agentName,null);assert.equal(v.retailerName,null);};
await check('staged authorization is closed and duplicate staging refused',async()=>{assert.equal(grant().enabled,false);assert.equal(row().version,1);for(const [x,s] of identities)denied(await rr(x,s));failSql(stage());failSql(open({agentSession:D.session}));legacyClosed(await old());});
await check('operator opens one exact referral, recipient remains unaware',async()=>{assert.equal(sql(open()),'open');const p=ok(await rr(A,a)),ag=ok(await rr(E,e));assert.equal(p.side,'producer');assert.equal(ag.side,'agent');assert.equal(ag.state,'verified');assert.equal(ag.productTitle,'Individual fixture');masked(p);masked(ag);denied(await rr(C,c));legacyClosed(await old());});
await check('unrelated owner, other producer, anonymous and wrong scope denied',async()=>{denied(await rr(D,a));denied(await rr(B,b));denied(await rr(E,b));denied(await rr(A,e));denied(await rr(C,a));denied(await rpc('referral_pilot_read',token('anon'),{p_scope:a}));});
await check('invalid transitions and stale version cannot write',async()=>{denied(await rc(A,a,cmd('request',1)));denied(await rc(A,a,cmd('approve',1)));denied(await rc(E,e,cmd('accept',1)));denied(await rc(E,e,cmd('request',2)));denied(await rc(E,e,cmd('request',1,{referralId:pb2})));denied(await rc(E,e,cmd('request',1,{priceMinor:10})));assert.equal(row().version,1);});
await check('agent request records one agreement, no names or recipient disclosure',async()=>{const v=ok(await rc(E,e,cmd('request',1)));assert.equal(v.state,'requested');assert.equal(v.version,2);masked(v);denied(await rr(C,c));denied(await rc(E,e,cmd('request',1)));assert.equal(row().version,2);});
await check('producer approval reveals proposal to exact recipient without names',async()=>{denied(await rc(E,e,cmd('approve',2)));const v=ok(await rc(A,a,cmd('approve',2)));assert.equal(v.state,'producer_ok');assert.equal(v.version,3);masked(v);const r=ok(await rr(C,c));assert.equal(r.side,'recipient');assert.equal(r.state,'producer_ok');assert.equal(r.productTitle,'Individual fixture');masked(r);});
await check('only recipient can accept and exact version is required',async()=>{denied(await rc(A,a,cmd('accept',3)));denied(await rc(E,e,cmd('accept',3)));denied(await rc(C,c,cmd('accept',2)));assert.equal(row().version,3);});
await check('three consents reveal only exact commercial names and product',async()=>{const v=ok(await rc(C,c,cmd('accept',3)));assert.equal(v.state,'accepted');assert.equal(v.version,4);for(const [x,s] of identities){const r=ok(await rr(x,s));assert.equal(r.ownerId,x.id);assert.equal(r.scopeId,s);assert.equal(r.active,true);assert.equal(r.producerName,'Individual fixture');assert.equal(r.agentName,'Agent fixture');assert.equal(r.retailerName,'Retailer fixture');assert.deepEqual(Object.keys(r).sort(),['active','agentName','available','id','ownerId','producerName','productTitle','retailerName','scopeId','side','state','territory','validUntil','version'].sort());}assert.deepEqual(snapshot(),baseline);});
await check('legacy command remains closed and agent has no trade or map permission',async()=>{denied(await rpc('referral_command',A.token,{p_scope:a,p_command:cmd('revoke',4)}));denied(await rpc('bilateral_view',E.token,{p_scope:e}));denied(await rpc('bilateral_fulfillment_read',E.token,{p_scope:e}));denied(await rpc('private_outlet_read',E.token,{p_scope:e}));legacyClosed(await old());});
await check('suspension masks all commercial data and does not change sources',async()=>{sql('UPDATE distribution_private.fixture_maintenance SET enabled=false WHERE scope_id='+U(c));for(const [x,s] of identities){const v=ok(await rr(x,s));masked(v);assert.equal(v.available,false);assert.equal(v.productTitle,null);assert.equal(v.territory,null);}denied(await rc(C,c,cmd('accept',4)));sql('UPDATE distribution_private.fixture_maintenance SET enabled=true WHERE scope_id='+U(c));assert.equal(ok(await rr(E,e)).active,true);assert.deepEqual(snapshot(),baseline);});
const saved=row(),savedGrant=grant();
const reversible=statement=>{const output=sql("BEGIN;\n"+statement+"\nSELECT jsonb_build_object('state',f.state,'version',f.version,'enabled',g.enabled,'closed',g.closed_at IS NOT NULL) FROM distribution_private.agent_referrals f JOIN distribution_private.referral_pilot_grants g ON g.referral_id=f.id WHERE f.id="+U(ref)+";\nROLLBACK;");const line=output.split('\n').filter(x=>x.startsWith('{')).at(-1);assert(line);return JSON.parse(line);};
const closed={state:'revoked',version:5,enabled:false,closed:true};
await check('each participant can withdraw in a reversible transaction',()=>{for(const [x,s] of identities){const claims=JSON.parse(Buffer.from(x.token.split('.')[1],'base64url').toString());const st="SET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claims',"+q(JSON.stringify(claims))+",true);\nSELECT public.dalil_distribution_referral_pilot_command("+U(s)+","+q(JSON.stringify(cmd('revoke',4)))+"::jsonb);\nRESET ROLE;";assert.deepEqual(reversible(st),closed);}assert.deepEqual(row(),saved);assert.deepEqual(grant(),savedGrant);});
await check('operator stops, mandate withdrawal and link version changes retire only dependent referral',()=>{for(const st of [close(),"SELECT distribution_private.agency_pilot_admin_close("+U(ag)+");","UPDATE distribution_private.mandates SET state='revoked',version=version+1 WHERE id="+U(m.id)+";","UPDATE distribution_private.trade_links SET state='revoked',version=version+1 WHERE id="+U(link)+";","UPDATE distribution_private.trade_links SET version=version+1 WHERE id="+U(link)+";","SELECT distribution_private.bilateral_admin_close();","SELECT distribution_private.pilot_admin_close();"])assert.deepEqual(reversible(st),closed);assert.deepEqual(row(),saved);assert.deepEqual(grant(),savedGrant);assert.deepEqual(snapshot(),baseline);});
await check('closing unrelated producer mandate does not invalidate this referral',async()=>{assert.equal(sql('SELECT distribution_private.agency_pilot_admin_close('+U(ag2)+');'),'closed');assert.equal(ok(await rr(E,e)).active,true);assert.deepEqual(row(),saved);});
const afterOther=snapshot();
await check('actual withdrawal while maintenance suspended permanently masks names',async()=>{sql('UPDATE distribution_private.fixture_maintenance SET enabled=false WHERE scope_id='+U(e));const v=ok(await rc(E,e,cmd('revoke',4)));assert.equal(v.state,'revoked');assert.equal(v.version,5);assert.equal(v.available,false);masked(v);sql('UPDATE distribution_private.fixture_maintenance SET enabled=true WHERE scope_id='+U(e));for(const [x,s] of identities){const r=ok(await rr(x,s));masked(r);assert.equal(r.productTitle,null);assert.equal(r.available,false);}assert.equal(grant().enabled,false);failSql(open());assert.equal(sql(close()),'closed');assert.equal(row().version,5);denied(await rc(C,c,cmd('accept',5)));assert.deepEqual(snapshot(),afterOther);});
await check('journal records exactly three agreements and withdrawal, without commercial mutations',()=>{const events=JSON.parse(sql("SELECT jsonb_agg(jsonb_build_object('action',action,'actor',actor_id) ORDER BY occurred_at,id) FROM distribution_private.agency_events WHERE entity_id="+U(ref)));assert.deepEqual(events,[{action:'request',actor:E.id},{action:'approve',actor:A.id},{action:'accept',actor:C.id},{action:'revoke',actor:E.id}]);assert.deepEqual(snapshot(),afterOther);assert.equal(sql('SELECT distribution_private.release_public_allowed()'),'f');});
await check('RLS and narrow privileges; original pilot and bilateral agreement intact',async()=>{assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed');assert.equal((await CP.read()).state,'accepted');assert.equal(sql("SELECT relrowsecurity FROM pg_class WHERE oid='distribution_private.referral_pilot_grants'::regclass"),'t');for(const role of ['anon','authenticated','service_role','distribution_authenticator'])assert.equal(sql("SELECT has_table_privilege("+q(role)+",'distribution_private.referral_pilot_grants','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')"),'f');assert.equal(sql("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='distribution_private' AND p.proname LIKE 'referral_pilot_%' AND p.proname NOT IN ('referral_pilot_read','referral_pilot_command') AND (has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE'))"),'0');});
assert.equal(count,21);
console.log('REFERRAL PILOT TOTAL TN '+count);
