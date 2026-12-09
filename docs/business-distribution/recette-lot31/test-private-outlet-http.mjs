// TN local-only scenario, adapted from validated France blob 64d7722a1ccba7f4e201cb60139ab863d5cacf65. All numeric minor amounts are millimes.
// Lot 27B, private outlet pilot; isolated real Auth/PostgREST, no external map calls.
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
install+="\nSELECT distribution_private.pilot_admin_stage("+U(A.id)+","+U(A.session)+");\nSELECT distribution_private.pilot_admin_open("+U(A.id)+","+U(A.session)+");\nSELECT set_config('distribution.bilateral_review','fixture-tn',true);\n"+buildAdvancedExtension('outlet')+"\nINSERT INTO distribution_private.fixture_maintenance(scope_id,enabled) SELECT id,true FROM public.entreprise;\nCOMMIT;\nNOTIFY pgrst,'reload schema';";
sql(install);
const view=(x,s)=>rpc('bilateral_view',x.token,{p_scope:s});
const action=(x,s,command)=>rpc('bilateral_action',x.token,{p_scope:s,p_command:command});
const port=(x,s)=>createBilateralPort({market:'TN',ownerId:x.id,scopeId:s},()=>({
 auth:{getUser:async()=>{const r=await auth('/user',x.token);return r.status===200?{data:{user:r.data},error:null}:{data:null,error:r.data};}},
 rpc:async(name,args)=>{assert(name.startsWith('dalil_distribution_'));const r=await rpc(name.slice('dalil_distribution_'.length),x.token,args);return r.status===200?{data:r.data,error:null}:{data:null,error:r.data??{code:'unavailable'}};}
}));
for(let i=0;i<60;i++){const r=await view(B,b);if(r.data?.code==='42501')break;if(i===59)throw Error('REST schema not ready: '+r.status+' '+r.data?.code);await new Promise(r=>setTimeout(r,500));}



const AP=port(A,a),CP=port(C,c);
const mr=(x,s)=>rpc('private_outlet_read',x.token,{p_scope:s});
const mc=(x,s,p_command)=>rpc('private_outlet_command',x.token,{p_scope:s,p_command});
const f=(x,s,domain,command)=>rpc('bilateral_fulfillment_command',x.token,{p_scope:s,p_domain:domain,p_command:command});
const oldPublic=()=>rpc('outlet_public',token('anon'),{p_scope:a,p_product:pa});
// Closed legacy private read, distinct from the deliberately empty public projection.
const legacyClosed=r=>assert.deepEqual({status:r.status,code:r.data?.code},{status:403,code:'42501'});
const refusedSql=s=>assert.throws(()=>sql(s));
const id=()=>crypto.randomUUID();
const originalOffer=()=>JSON.parse(sql("SELECT to_jsonb(o) FROM distribution_private.offers o WHERE scope_id="+U(a)+" AND product_id="+U(pa)));
const stock=()=>JSON.parse(sql("SELECT jsonb_build_array(on_hand,reserved,version) FROM distribution_private.inventory WHERE scope_id="+U(a)+" AND product_id="+U(pa)));
let count=0;
async function check(name,fn){await fn();count++;console.log('PASS PRIVATE OUTLET '+name);}
await check('initial closed access and empty public projection',async()=>{denied(await mr(A,a));denied(await mr(C,c));denied(await rpc('private_outlet_read',token('anon'),{p_scope:a}));assert.deepEqual(ok(await oldPublic()),[]);});
assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'offer',productId:pa,priceMinor:990,minimumUnits:2,expectedVersion:0}})).version,1);
assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'stock',productId:pa,onHand:20,threshold:3,expectedVersion:0,reason:'Original fictitious stock'}})).onHand,20);
const initialOffer=originalOffer();
const link=uid(sql('SELECT distribution_private.bilateral_admin_stage('+[U(a),U(A.id),U(A.session),U(c),U(C.id),U(C.session),U(car),U(pa),q('Verified existing fixture contact with consent'),"clock_timestamp()+interval '5 days'"].join(',')+');'));
assert.equal(sql('SELECT distribution_private.bilateral_admin_open('+U(A.session)+','+U(C.session)+');'),'open');
await AP.execute(await AP.read(),{kind:'invite'});
await CP.execute(await CP.read(),{kind:'accept'});
const linkVersion=(await CP.read()).version;
const mapStage=(extra={})=>'SELECT distribution_private.private_outlet_admin_stage('+[U(extra.link??link),U(extra.producerSession??A.session),U(extra.recipientSession??C.session),q(extra.address??'Adresse professionnelle fictive, lot 27B'),extra.lat??'1.234567',extra.lon??'2.345678',q(extra.evidence??'FIXTURE-ADDRESS-VERIFICATION-27B'),extra.until??"clock_timestamp()+interval '3 days'"].join(',')+');';
const mapOpen=(outlet,recipient=C)=>'SELECT distribution_private.private_outlet_admin_open('+[U(outlet),U(A.session),U(recipient.session)].join(',')+');';
const proposal={kind:'propose',linkId:link,requestId:id(),linkVersion,quantity:6,unitPriceMinor:1000,commissionBps:2000,lotRef:'LOT-FICTIF-MAP'};
const depCommand=(d,kind,extra={})=>({kind,linkId:link,requestId:id(),depositId:d.id,expectedVersion:d.version,...extra});
await check('accepted agreement alone cannot establish a retail outlet',()=>{refusedSql(mapStage());assert.equal(sql('SELECT count(*) FROM distribution_private.outlets'),'0');});
assert.equal(sql('SELECT distribution_private.bilateral_fulfillment_admin_enable('+[q('deposits'),U(A.session),U(C.session),q('Separate fictitious consignment approval')].join(',')+');'),'enabled');
let dep=ok(await f(A,a,'deposits',proposal));
dep=ok(await f(C,c,'deposits',depCommand(dep,'accept')));
await check('proposed or accepted consignment is not proof of actual delivery',()=>{refusedSql(mapStage());assert.equal(dep.state,'accepted');assert.deepEqual(stock(),[20,0,1]);});
dep=ok(await f(A,a,'deposits',depCommand(dep,'dispatch')));
await check('verified dispatch creates physical availability without map publication',async()=>{assert.equal(dep.state,'deposited');assert.equal(dep.remaining,6);assert.deepEqual(stock(),[14,0,2]);assert.deepEqual(ok(await oldPublic()),[]);});
await check('operator rejects wrong sessions, wrong pair, invalid coordinates and proof',()=>{refusedSql(mapStage({recipientSession:D.session}));refusedSql(mapStage({link:pb2}));refusedSql(mapStage({lat:'91'}));refusedSql(mapStage({lat:'0',lon:'0'}));refusedSql(mapStage({evidence:''}));refusedSql(mapStage({until:"clock_timestamp()+interval '15 days'"}));assert.equal(sql('SELECT count(*) FROM distribution_private.outlets'),'0');});
const outlet=uid(sql(mapStage()));
const consent=()=>JSON.parse(sql("SELECT to_jsonb(g) FROM distribution_private.private_outlet_grants g WHERE outlet_id="+U(outlet)));
const publicState=()=>JSON.parse(sql("SELECT jsonb_build_object('retailer',recipient_ok,'producer',producer_ok,'until',published_until) FROM distribution_private.outlets WHERE id="+U(outlet)));
const cmd=(v,kind,extra={})=>({kind,outletId:outlet,expectedVersion:v.version,addressVersion:v.addressVersion,...extra});
await check('operator stage closed, old reader cannot bypass it even for original owner',async()=>{denied(await mr(A,a));denied(await mr(C,c));legacyClosed(await rpc('outlet_read',A.token,{p_scope:a}));for(const role of ['anon','authenticated','service_role','distribution_authenticator'])for(const routine of ['distribution_private.outlet_read(text)','public.dalil_distribution_outlet_read(text)'])assert.equal(sql("SELECT has_function_privilege("+q(role)+","+q(routine)+",'EXECUTE')"),'f');assert.equal(consent().enabled,false);assert.deepEqual(publicState(),{retailer:false,producer:false,until:null});refusedSql(mapOpen(outlet,D));});
await check('retailer can review its exact own address; producer sees no coordinates',async()=>{assert.equal(sql(mapOpen(outlet)),'open');const r=ok(await mr(C,c)),p=ok(await mr(A,a));assert.equal(r.side,'recipient');assert.equal(r.point.name,'Retailer fixture');assert.equal(r.point.address,'Adresse professionnelle fictive, lot 27B');assert.equal(r.point.latitude,1.234567);assert.equal(r.point.longitude,2.345678);assert.equal(p.point,null);assert.equal(p.mapAllowed,false);assert.equal(r.mapAllowed,false);assert.equal(p.state,'staged');assert.equal(r.public,false);});
await check('foreign accounts including same-profile owner are denied',async()=>{denied(await mr(D,a));denied(await mr(B,b));denied(await mr(E,e));denied(await mr(C,a));denied(await mr(A,c));});
await check('producer cannot approve before retailer, no self-approval or stale address',async()=>{const p=ok(await mr(A,a)),r=ok(await mr(C,c));denied(await mc(A,a,cmd(p,'producer-approve')));denied(await mc(A,a,cmd(p,'retailer-approve')));denied(await mc(C,c,cmd(r,'producer-approve')));denied(await mc(C,c,cmd(r,'retailer-approve',{addressVersion:2})));denied(await mc(C,c,cmd(r,'retailer-approve',{expectedVersion:2})));denied(await mc(C,c,cmd(r,'retailer-approve',{outletId:pb2})));assert.equal(consent().version,1);});
await check('retailer consent reveals exact address to producer but map remains disabled',async()=>{const r=ok(await mc(C,c,cmd(ok(await mr(C,c)),'retailer-approve'))),p=ok(await mr(A,a));assert.equal(r.state,'retailer_ok');assert.equal(r.version,2);assert.equal(p.point.address,r.point.address);assert.equal(p.mapAllowed,false);assert.equal(r.mapAllowed,false);assert.deepEqual(ok(await oldPublic()),[]);});
await check('producer approval completes private map only; both participants agree on point',async()=>{const p=ok(await mc(A,a,cmd(ok(await mr(A,a)),'producer-approve'))),r=ok(await mr(C,c));assert.equal(p.state,'accepted');assert.equal(p.version,3);assert.equal(p.mapAllowed,true);assert.equal(r.mapAllowed,true);assert.deepEqual(p.point,r.point);assert.deepEqual(Object.keys(p.point).sort(),['address','latitude','longitude','name']);assert.equal(p.public,false);assert.deepEqual(publicState(),{retailer:false,producer:false,until:null});assert.deepEqual(ok(await oldPublic()),[]);});
await check('old outlet commands and unauthenticated access remain denied',async()=>{denied(await rpc('outlet_command',A.token,{p_scope:a,p_command:{kind:'publish',outletId:outlet,expectedVersion:1}}));legacyClosed(await rpc('outlet_read',A.token,{p_scope:a}));denied(await rpc('private_outlet_read',token('anon'),{p_scope:a}));denied(await mc(A,a,cmd(ok(await mr(A,a)),'publish')));});
await check('agent mandate grants no map access',async()=>{const ag=uid(sql('SELECT distribution_private.agency_pilot_admin_stage('+[U(a),U(A.id),U(A.session),U(e),U(E.id),U(E.session),U(ca),U(pa),q('TN-SOUSSE'),q('PRODUCER-REF-27B'),q('AGENT-REF-27B'),"clock_timestamp()+interval '5 days'"].join(',')+');'));assert.equal(sql('SELECT distribution_private.agency_pilot_admin_open('+[U(ag),U(A.session),U(E.session)].join(',')+');'),'open');const mandate=ok(await rpc('agency_pilot_command',A.token,{p_scope:a,p_command:{kind:'propose',connectionId:ag,productId:pa,territory:'TN-SOUSSE',durationDays:3,priceAllowed:false,expectedOfferVersion:null}}));assert.equal(ok(await rpc('agency_pilot_command',E.token,{p_scope:e,p_command:{kind:'accept',mandateId:mandate.id,expectedVersion:mandate.version}})).state,'accepted');denied(await mr(E,e));assert.equal(ok(await mr(A,a)).mapAllowed,true);});
await check('suspension masks both private points without touching public state',async()=>{sql('UPDATE distribution_private.fixture_maintenance SET enabled=false WHERE scope_id='+U(c));for(const [x,s] of [[A,a],[C,c]]){const v=ok(await mr(x,s));assert.equal(v.available,false);assert.equal(v.mapAllowed,false);assert.equal(v.point,null);}assert.deepEqual(ok(await oldPublic()),[]);sql('UPDATE distribution_private.fixture_maintenance SET enabled=true WHERE scope_id='+U(c));assert.equal(ok(await mr(A,a)).mapAllowed,true);});
const saved=consent();
const journalCount=()=>Number(sql('SELECT count(*) FROM distribution_private.private_outlet_events'));
const reversible=statement=>{const output=sql("BEGIN;\n"+statement+"\nSELECT jsonb_build_object('state',state,'enabled',enabled,'version',version) FROM distribution_private.private_outlet_grants WHERE outlet_id="+U(outlet)+";\nROLLBACK;");const row=output.split('\n').filter(x=>x.startsWith('{')).at(-1);assert(row);return JSON.parse(row);};
await check('address correction withdraws exact-version consent transactionally',()=>{const j=journalCount(),v=reversible("UPDATE distribution_private.outlets SET business_address='Adresse fictive corrigee, lot 27B' WHERE id="+U(outlet)+";");assert.deepEqual(v,{state:'withdrawn',enabled:false,version:4});assert.deepEqual(consent(),saved);assert.equal(journalCount(),j);});
await check('partnership withdrawal revokes map without affecting stored address',()=>{const j=journalCount(),v=reversible("UPDATE distribution_private.trade_links SET state='revoked',version=version+1 WHERE id="+U(link)+";");assert.deepEqual(v,{state:'withdrawn',enabled:false,version:4});assert.deepEqual(consent(),saved);assert.equal(journalCount(),j);});
await check('operator stop and both participants can independently withdraw',async()=>{const j=journalCount();assert.deepEqual(reversible("SELECT distribution_private.private_outlet_admin_close("+U(outlet)+");"),{state:'withdrawn',enabled:false,version:4});for(const [x,s] of [[A,a],[C,c]]){const claims=JSON.parse(Buffer.from(x.token.split('.')[1],'base64url').toString());const v=ok(await mr(x,s));const statement="SET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claims',"+q(JSON.stringify(claims))+",true);\nSELECT public.dalil_distribution_private_outlet_command("+U(s)+","+q(JSON.stringify(cmd(v,'withdraw')))+"::jsonb);\nRESET ROLE;";assert.deepEqual(reversible(statement),{state:'withdrawn',enabled:false,version:4});}assert.deepEqual(consent(),saved);assert.equal(journalCount(),j);});
await check('physical availability ending permanently withdraws map and restores only sellable units',async()=>{dep=ok(await f(A,a,'deposits',depCommand(dep,'return',{quantity:6,resellable:5,reason:'Fictitious verified return'})));assert.equal(dep.remaining,0);assert.deepEqual(stock(),[19,0,3]);assert.equal(consent().state,'withdrawn');assert.equal(consent().enabled,false);for(const [x,s] of [[A,a],[C,c]]){const v=ok(await mr(x,s));assert.equal(v.point,null);assert.equal(v.mapAllowed,false);assert.equal(v.available,false);}assert.deepEqual(ok(await oldPublic()),[]);});
await check('old consent cannot be reopened, other modules and original offer remain intact',async()=>{refusedSql(mapOpen(outlet));denied(await mc(A,a,cmd(ok(await mr(A,a)),'producer-approve')));assert.deepEqual(originalOffer(),initialOffer);assert.equal((await CP.read()).state,'accepted');assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed');assert.equal(ok(await rpc('agency_pilot_read',E.token,{p_scope:e})).mandates[0].active,true);assert.deepEqual(publicState(),{retailer:false,producer:false,until:null});assert.equal(sql('SELECT distribution_private.release_public_allowed()'),'f');});
await check('exact consent journal and private ACLs preserved',()=>{const events=JSON.parse(sql("SELECT jsonb_agg(to_jsonb(x) ORDER BY consent_version,occurred_at) FROM distribution_private.private_outlet_events x WHERE outlet_id="+U(outlet)));assert.deepEqual(events.map(x=>x.action),['stage','open','retailer-approve','producer-approve','availability-ended']);assert.deepEqual(events.map(x=>x.consent_version),[1,1,2,3,4]);assert(events.every(x=>x.address_version===1));assert.equal(events[2].actor_id,C.id);assert.equal(events[3].actor_id,A.id);for(const table of ['private_outlet_grants','private_outlet_events']){assert.equal(sql("SELECT relrowsecurity FROM pg_class WHERE oid="+q('distribution_private.'+table)+"::regclass"),'t');for(const role of ['anon','authenticated','service_role','distribution_authenticator'])assert.equal(sql("SELECT has_table_privilege("+q(role)+","+q('distribution_private.'+table)+",'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')"),'f');}assert.equal(sql("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='distribution_private' AND p.proname LIKE 'private_outlet_%' AND p.proname NOT IN ('private_outlet_read','private_outlet_command') AND (has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE'))"),'0');});
assert.equal(count,20);
console.log('PRIVATE OUTLET TOTAL TN '+count);
