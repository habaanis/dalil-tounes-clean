// TN local-only scenario, adapted from validated France blob 4c0f26dc9eedabfcb5387213a712f91fd0bf957d. All numeric minor amounts are millimes.
// Genuine GoTrue JWT + PostgREST HTTP transactions, isolated disposable database only.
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
const A=await account(),B=await account(),C=await account(),D=await account();
const c='tn-fixture-retailer',pa='20000000-0000-4000-8000-000000000091',pb='20000000-0000-4000-8000-000000000092',pb2='20000000-0000-4000-8000-000000000094',cb='30000000-0000-4000-8000-000000000092';
const scopes=new Set([a,b,c]);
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
let install=buildPilotReview('tn',{rehearsal:true}).replace('BEGIN;\n','BEGIN;\n'+setup+'\n').replace(/COMMIT;\s*$/,'');
install+="\nSELECT distribution_private.pilot_admin_stage("+U(A.id)+","+U(A.session)+");\nSELECT distribution_private.pilot_admin_open("+U(A.id)+","+U(A.session)+");\nSELECT set_config('distribution.bilateral_review','fixture-tn',true);\n"+buildAdvancedExtension('bilateral')+"\nINSERT INTO distribution_private.fixture_maintenance(scope_id,enabled) SELECT id,true FROM public.entreprise;\nCOMMIT;\nNOTIFY pgrst,'reload schema';";
sql(install);
const view=(x,s)=>rpc('bilateral_view',x.token,{p_scope:s});
const action=(x,s,command)=>rpc('bilateral_action',x.token,{p_scope:s,p_command:command});
const port=(x,s)=>createBilateralPort({market:'TN',ownerId:x.id,scopeId:s},()=>({
 auth:{getUser:async()=>{const r=await auth('/user',x.token);return r.status===200?{data:{user:r.data},error:null}:{data:null,error:r.data};}},
 rpc:async(name,args)=>{assert(name.startsWith('dalil_distribution_'));const r=await rpc(name.slice('dalil_distribution_'.length),x.token,args);return r.status===200?{data:r.data,error:null}:{data:null,error:r.data??{code:'unavailable'}};}
}));
for(let i=0;i<60;i++){const r=await view(B,b);if(r.data?.code==='42501')break;if(i===59)throw Error('REST schema not ready: '+r.status+' '+r.data?.code);await new Promise(r=>setTimeout(r,500));}
let count=0;async function check(name,fn){await fn();count++;console.log('PASS HTTP BILATERAL '+name);}
const BP=port(B,b),CP=port(C,c);
await check('original pilot remains active',async()=>assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed'));
await check('closed pair denies before enrollment',async()=>denied(await view(B,b)));
await check('anonymous caller rejected',async()=>denied(await rpc('bilateral_view',token('anon'),{p_scope:b})));
await check('legacy consent API revoked',async()=>denied(await rpc('bilateral_read',B.token,{p_scope:b})));
const link=uid(sql('SELECT distribution_private.bilateral_admin_stage('+[U(b),U(B.id),U(B.session),U(c),U(C.id),U(C.session),U(cb),U(pb),q('Verified existing fixture contact with consent'),"clock_timestamp()+interval '5 days'"].join(',')+');'));
await check('staged pair hidden',async()=>denied(await view(B,b)));
assert.equal(sql('SELECT distribution_private.bilateral_admin_open('+U(B.session)+','+U(C.session)+');'),'open');
await check('producer receives named exact counterpart and selected product',async()=>{const v=await BP.read();assert.equal(v.peerName,'Retailer fixture');assert.equal(v.productTitle,'Selected fixture');assert.equal(v.terms,null);});
await check('native non-UUID enterprise identifiers cross HTTP unchanged',async()=>{const v=ok(await view(B,b));assert.equal(v.scopeId,'tn-fixture-producer');assert.equal(v.ownerId,B.id);});
await check('missing fictitious maintenance row masks terms and identity across HTTP',async()=>{sql('DELETE FROM distribution_private.fixture_maintenance WHERE scope_id='+U(b));try{const v=await BP.read();assert.equal(v.live,false);assert.equal(v.peerName,null);assert.equal(v.productTitle,null);assert.equal(v.terms,null);}finally{sql('INSERT INTO distribution_private.fixture_maintenance(scope_id,enabled) VALUES ('+U(b)+',true)');}assert.equal((await BP.read()).live,true);});
await check('recipient hidden before invitation',async()=>denied(await view(C,c)));
await check('other user of same producer profile rejected',async()=>denied(await view(D,b)));
await check('other original owner rejected',async()=>denied(await view(A,a)));
await check('wrong profile rejected',async()=>denied(await view(B,c)));
await check('concurrent offer updates one winner',async()=>{const base={kind:'set-offer',linkId:link,expectedVersion:1,offerVersion:0,minimumUnits:4};const rr=await Promise.all([action(B,b,{...base,priceMinor:800}),action(B,b,{...base,priceMinor:900})]);assert.equal(rr.filter(x=>x.status===200).length,1);rr.filter(x=>x.status!==200).forEach(denied);assert.equal((await BP.read()).terms.version,1);});
await check('exact port updates tariff without touching public price',async()=>{const v=await BP.read();await BP.execute(v,{kind:'set-offer',price:'0,800',minimum:'4'});const next=await BP.read();assert.equal(next.terms.priceMinor,800);assert.equal(next.terms.version,2);assert.equal(sql('SELECT price=9 FROM public.dalil_boutique_products WHERE id='+U(pb)),'t');});
await check('two simultaneous invitations one winner',async()=>{const cmd={kind:'invite',linkId:link,expectedVersion:1,offerVersion:2};const rr=await Promise.all([action(B,b,cmd),action(B,b,cmd)]);assert.equal(rr.filter(x=>x.status===200).length,1);rr.filter(x=>x.status!==200).forEach(denied);});
await check('recipient sees named producer and no price before consent',async()=>{const v=await CP.read();assert.equal(v.peerName,'Producer fixture');assert.equal(v.productTitle,'Selected fixture');assert.equal(v.terms,null);assert.equal(v.offerVersion,2);});
await check('stale consent revision refused',async()=>denied(await action(C,c,{kind:'accept',linkId:link,expectedVersion:2,offerVersion:1})));
await check('producer cannot accept own invitation',async()=>denied(await action(B,b,{kind:'accept',linkId:link,expectedVersion:2,offerVersion:2})));
await check('recipient accepts and reads exact tariff through port',async()=>{await CP.execute(await CP.read(),{kind:'accept'});const v=await CP.read();assert.equal(v.state,'accepted');assert.equal(v.terms.priceMinor,800);assert.equal(v.terms.minimumUnits,4);});
await check('new action cannot create orders',async()=>denied(await action(C,c,{kind:'order-request',linkId:link,expectedVersion:3,quantity:4})));
await check('legacy commercial mutations all remain revoked',async()=>{for(const n of ['trade_command','deposit_command','agency_command','referral_command','outlet_command','bilateral_command'])denied(await rpc(n,C.token,{p_scope:c,p_command:{}}));});
await check('maintenance stop masks both names and terms',async()=>{sql('UPDATE distribution_private.fixture_maintenance SET enabled=false WHERE scope_id='+U(b));for(const v of [await BP.read(),await CP.read()]){assert.equal(v.live,false);assert.equal(v.terms,null);assert.equal(v.peerName,null);assert.equal(v.productTitle,null);}});
await check('maintenance stop cannot be bypassed through old consent RPC',async()=>denied(await rpc('bilateral_read',C.token,{p_scope:c})));
await check('withdrawal allowed without paid maintenance',async()=>{await CP.execute(await CP.read(),{kind:'revoke'});assert.equal((await CP.read()).state,'revoked');assert.equal((await CP.read()).terms,null);});
await check('explicit pair close denies access independently of original',async()=>{assert.equal(sql('SELECT distribution_private.bilateral_admin_close();'),'closed');denied(await view(B,b));assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed');});
await check('private tables and admin functions remain ungranted',()=>{assert.equal(sql("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='distribution_private' AND c.relkind='r' AND (NOT c.relrowsecurity OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE'))"),'0');assert.equal(sql("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='distribution_private' AND (p.proname LIKE 'bilateral_admin_%' OR p.proname LIKE 'pilot_admin_%') AND (has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE'))"),'0');});
await check('no orders deposits map or stock reservation',()=>{assert.equal(sql('SELECT (SELECT count(*) FROM distribution_private.trade_orders)+(SELECT count(*) FROM distribution_private.deposits)+(SELECT count(*) FROM distribution_private.outlets)+(SELECT count(*) FROM distribution_private.inventory WHERE reserved>0)'),'0');assert.equal(sql('SELECT distribution_private.release_public_allowed()'),'f');});
await check('only the selected product has a B2B tariff',()=>assert.equal(sql('SELECT count(*) FROM distribution_private.offers WHERE product_id='+U(pb2)),'0'));
assert.equal(count,28);
console.log('BILATERAL HTTP TOTAL TN '+count);
