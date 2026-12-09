// TN local-only scenario, adapted from validated France blob 7cabba92638c8b45122d01e4b273fb5f69cf1925. All numeric minor amounts are millimes.
// 26C combined emergency-close and supervised reconciliation; isolated real Auth/HTTP.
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
install+="\nSELECT distribution_private.pilot_admin_stage("+U(A.id)+","+U(A.session)+");\nSELECT distribution_private.pilot_admin_open("+U(A.id)+","+U(A.session)+");\nSELECT set_config('distribution.bilateral_review','fixture-tn',true);\n"+buildAdvancedExtension('reconciliation')+"\nINSERT INTO distribution_private.fixture_maintenance(scope_id,enabled) SELECT id,true FROM public.entreprise;\nCOMMIT;\nNOTIFY pgrst,'reload schema';";
sql(install);
const view=(x,s)=>rpc('bilateral_view',x.token,{p_scope:s});
const action=(x,s,command)=>rpc('bilateral_action',x.token,{p_scope:s,p_command:command});
const port=(x,s)=>createBilateralPort({market:'TN',ownerId:x.id,scopeId:s},()=>({
 auth:{getUser:async()=>{const r=await auth('/user',x.token);return r.status===200?{data:{user:r.data},error:null}:{data:null,error:r.data};}},
 rpc:async(name,args)=>{assert(name.startsWith('dalil_distribution_'));const r=await rpc(name.slice('dalil_distribution_'.length),x.token,args);return r.status===200?{data:r.data,error:null}:{data:null,error:r.data??{code:'unavailable'}};}
}));
for(let i=0;i<60;i++){const r=await view(B,b);if(r.data?.code==='42501')break;if(i===59)throw Error('REST schema not ready: '+r.status+' '+r.data?.code);await new Promise(r=>setTimeout(r,500));}

const BP=port(B,b),CP=port(C,c);
const r=(x,s)=>rpc('bilateral_fulfillment_read',x.token,{p_scope:s});
const f=(x,s,domain,command)=>rpc('bilateral_fulfillment_command',x.token,{p_scope:s,p_domain:domain,p_command:command});
const gate=()=>JSON.parse(sql('SELECT distribution_private.bilateral_fulfillment_admin_report();'));
const id=()=>crypto.randomUUID();
const stock=()=>JSON.parse(sql("SELECT jsonb_build_array(on_hand,reserved,version) FROM distribution_private.inventory WHERE scope_id="+U(b)+" AND product_id="+U(pb)));
const amount=(o,field,value)=>assert.equal(o[field],value);
const enable=(domain,p=B,rr=C)=>'SELECT distribution_private.bilateral_fulfillment_admin_enable('+[q(domain),U(p.session),U(rr.session),q('Separate explicit approval by both fictitious businesses')].join(',')+');';
const refusedSql=s=>assert.throws(()=>sql(s));

assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'offer',productId:pa,priceMinor:990,minimumUnits:2,expectedVersion:0}})).version,1);
assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'stock',productId:pa,onHand:15,threshold:5,expectedVersion:0,reason:'Original fictitious stock'}})).onHand,15);
const link=uid(sql('SELECT distribution_private.bilateral_admin_stage('+[U(b),U(B.id),U(B.session),U(c),U(C.id),U(C.session),U(cb),U(pb),q('Verified existing fixture contact with consent'),"clock_timestamp()+interval '5 days'"].join(',')+');'));
assert.equal(sql('SELECT distribution_private.bilateral_admin_open('+U(B.session)+','+U(C.session)+');'),'open');
await BP.execute(await BP.read(),{kind:'set-offer',price:'0,800',minimum:'4'});
await BP.execute(await BP.read(),{kind:'invite'});
await CP.execute(await CP.read(),{kind:'accept'});
const offerVersion=(await CP.read()).terms.version;
const orderRequest=(quantity,requestId=id(),version=offerVersion)=>({kind:'order-request',linkId:link,requestId,quantity,offerVersion:version});
const orderTransition=(o,stage)=>({kind:'order-transition',linkId:link,orderId:o.id,stage,expectedVersion:o.version});
const stockCommand=(onHand,expectedVersion,threshold=3)=>({kind:'set-stock',linkId:link,expectedVersion,onHand,threshold,reason:'Fictitious physical stock count'});
const proposal=(quantity,requestId=id())=>({kind:'propose',linkId:link,requestId,linkVersion:3,quantity,unitPriceMinor:1000,commissionBps:2000,lotRef:'LOT-FICTIF-26B'});
const depositAction=(d,kind,extra={},requestId=id())=>({kind,linkId:link,requestId,depositId:d.id,expectedVersion:d.version,...extra});
const ocall=(x,s,c)=>f(x,s,'orders',c),dcall=(x,s,c)=>f(x,s,'deposits',c);
const request=async(quantity)=>ok(await ocall(C,c,orderRequest(quantity)));
const confirm=async(o)=>ok(await ocall(B,b,orderTransition(o,'confirmed')));
const propose=async(quantity)=>ok(await dcall(B,b,proposal(quantity)));
const accept=async(d)=>ok(await dcall(C,c,depositAction(d,'accept')));
const dispatch=async(d)=>ok(await dcall(B,b,depositAction(d,'dispatch')));
const move=async(d,kind,extra={})=>ok(await dcall(B,b,depositAction(d,kind,extra)));

assert.equal(sql(enable('orders')),'enabled');
assert.equal(sql(enable('deposits')),'enabled');
assert.equal(ok(await f(B,b,'stock',stockCommand(20,0))).onHand,20);
const confirmed=await confirm(await request(8));
const requested=await request(4);
const entrusted=await move(await dispatch(await accept(await propose(6))),'sale',{quantity:2,reason:'Fictitious sale evidence'});
const pending=await propose(2);
const snapshot=()=>JSON.parse(sql("SELECT jsonb_build_object('orders',(SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY o.id),'[]') FROM distribution_private.trade_orders o),'deposits',(SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.id),'[]') FROM distribution_private.deposits d),'events',(SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.id),'[]') FROM distribution_private.deposit_events e),'stock',(SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.scope_id,i.owner_id,i.product_id),'[]') FROM distribution_private.inventory i),'offers',(SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY o.scope_id,o.owner_id,o.product_id),'[]') FROM distribution_private.offers o))"));
const linkState=()=>JSON.parse(sql("SELECT to_jsonb(l) FROM distribution_private.trade_links l WHERE l.id="+U(link)));
const before=snapshot(),beforeReport=gate(),beforeLink=linkState();

const journalCount=()=>Number(sql('SELECT count(*) FROM distribution_private.bilateral_reconciliation'));
const journal=()=>JSON.parse(sql("SELECT coalesce(jsonb_agg(to_jsonb(j) ORDER BY j.occurred_at,j.request_id),'[]') FROM distribution_private.bilateral_reconciliation j"));
const rc=(kind,target,extra={})=>({kind,linkId:link,linkVersion:linkState().version,targetId:target.id,expectedVersion:target.version,stockVersion:stock()[2],requestId:id(),producerEvidence:'FIXTURE-PRODUCER-REF-01',recipientEvidence:'FIXTURE-RETAILER-REF-02',reason:'Verified fictitious bilateral evidence',...extra});
const stmt=cmd=>'SELECT distribution_private.bilateral_reconcile_closed('+q(JSON.stringify(cmd))+'::jsonb);';
const reconcile=cmd=>JSON.parse(sql(stmt(cmd)));
const rejectCode=(cmd,code)=>assert.throws(()=>sql('\\set VERBOSITY verbose\n'+stmt(cmd)),e=>String(e.stderr??'').includes(code));
const unchanged=async(fn)=>{const s=snapshot(),j=journalCount();await fn();assert.deepEqual(snapshot(),s);assert.equal(journalCount(),j);};

let count=0;
async function check(name,fn){await fn();count++;console.log('PASS EMERGENCY CLOSE '+name);}
await check('genuine outstanding commercial obligations created',()=>{assert.equal(confirmed.stage,'confirmed');assert.equal(requested.stage,'requested');assert.equal(entrusted.state,'deposited');assert.equal(entrusted.remaining,4);assert.equal(entrusted.dueMinor,1600);assert.equal(pending.state,'proposed');assert.deepEqual(stock(),[14,8,3]);});
await check('operator report reflects quantities and money before closure',()=>{assert.equal(beforeReport.pairEnabled,true);assert.equal(beforeReport.ordersEnabled,true);assert.equal(beforeReport.depositsEnabled,true);assert.equal(beforeReport.requestedOrders,1);assert.equal(beforeReport.confirmedOrders,1);assert.equal(beforeReport.confirmedUnits,8);assert.equal(beforeReport.pendingDeposits,1);assert.equal(beforeReport.entrustedDeposits,1);assert.equal(beforeReport.entrustedRemainingUnits,4);assert.equal(beforeReport.declaredOutstandingMinor,1600);});
await check('supervised reconciliation cannot run on an open pair',()=>{rejectCode(rc('order-cancel',confirmed),'42501');assert.equal(journalCount(),0);assert.deepEqual(snapshot(),before);});
await check('total closure disables both commercial capabilities and revokes consent',()=>{assert.equal(sql('SELECT distribution_private.bilateral_admin_close();'),'closed');const v=gate();assert.equal(v.pairEnabled,false);assert.equal(v.ordersEnabled,false);assert.equal(v.depositsEnabled,false);assert.equal(linkState().state,'revoked');assert.equal(linkState().version,beforeLink.version+1);});
await check('exact ledgers inventory and offers preserved after total closure',()=>{assert.deepEqual(snapshot(),before);assert.deepEqual(stock(),[14,8,3]);});
await check('private report preserves every outstanding obligation',()=>{const v=gate();assert.deepEqual(v,{...beforeReport,pairEnabled:false,ordersEnabled:false,depositsEnabled:false});});
await check('both participants and unrelated account cannot access closed pair',async()=>{for(const [x,scope] of [[B,b],[C,c],[D,b],[A,a]]){denied(await view(x,scope));denied(await r(x,scope));}});
await check('new orders and changes to existing orders rejected',async()=>{denied(await ocall(C,c,orderRequest(4)));denied(await ocall(B,b,orderTransition(confirmed,'shipped')));denied(await ocall(B,b,orderTransition(confirmed,'cancelled')));denied(await ocall(C,c,orderTransition(requested,'cancelled')));assert.deepEqual(snapshot(),before);});
await check('deposit movements settlement and stock mutations rejected',async()=>{denied(await dcall(B,b,proposal(1)));denied(await dcall(C,c,depositAction(pending,'accept')));denied(await dcall(B,b,depositAction(entrusted,'return',{quantity:4,resellable:4,reason:'Fictitious attempted return'})));denied(await dcall(B,b,depositAction(entrusted,'settle',{amountMinor:1600,reason:'Fictitious attempted receipt'})));denied(await f(B,b,'stock',stockCommand(20,3)));assert.deepEqual(snapshot(),before);});
await check('repeat closure is idempotent and pair cannot be reopened',()=>{const v=linkState();assert.equal(sql('SELECT distribution_private.bilateral_admin_close();'),'closed');assert.deepEqual(linkState(),v);refusedSql('SELECT distribution_private.bilateral_admin_open('+U(B.session)+','+U(C.session)+');');refusedSql(enable('orders'));refusedSql(enable('deposits'));assert.deepEqual(snapshot(),before);});
await check('operator report cannot be executed by any API role',()=>{for(const role of ['anon','authenticated','service_role'])assert.equal(sql("SELECT has_function_privilege("+q(role)+",'distribution_private.bilateral_fulfillment_admin_report()','EXECUTE')"),'f');});
await check('original individual pilot remains accessible independently',async()=>{assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed');assert.equal(sql("SELECT count(*) FROM distribution_private.pilots WHERE enabled"),'1');assert.deepEqual(snapshot(),before);});
await check('global close and reopening original pilot never reopens bilateral pair',async()=>{assert.equal(sql('SELECT distribution_private.pilot_admin_close();'),'closed');denied(await rpc('access',A.token,{p_scope:a}));assert.deepEqual(snapshot(),before);assert.equal(sql('SELECT distribution_private.pilot_admin_stage('+U(A.id)+','+U(A.session)+');'),'staged');assert.equal(sql('SELECT distribution_private.pilot_admin_open('+U(A.id)+','+U(A.session)+');'),'open');assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed');denied(await r(B,b));denied(await r(C,c));assert.equal(gate().pairEnabled,false);assert.deepEqual(snapshot(),before);assert.equal(sql('SELECT distribution_private.release_public_allowed()'),'f');});

await check('reconciliation function and journal denied to all API roles',()=>{for(const role of ['anon','authenticated','service_role','distribution_authenticator']){assert.equal(sql("SELECT has_function_privilege("+q(role)+",'distribution_private.bilateral_reconcile_closed(jsonb)','EXECUTE')"),'f');assert.equal(sql("SELECT has_table_privilege("+q(role)+",'distribution_private.bilateral_reconciliation','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')"),'f');}assert.equal(sql("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'dalil_distribution_bilateral_reconcil%'"),'0');});
await check('journal RLS and invoker-only routine enabled',()=>{assert.equal(sql("SELECT relrowsecurity FROM pg_class WHERE oid='distribution_private.bilateral_reconciliation'::regclass"),'t');assert.equal(sql("SELECT NOT prosecdef AND EXISTS(SELECT 1 FROM unnest(proconfig) x WHERE x IN ('search_path=','search_path='||chr(34)||chr(34))) FROM pg_proc WHERE oid='distribution_private.bilateral_reconcile_closed(jsonb)'::regprocedure"),'t');});
await check('two independent evidence references and explicit reason required',async()=>unchanged(()=>{rejectCode(rc('order-cancel',confirmed,{recipientEvidence:'FIXTURE-PRODUCER-REF-01'}),'22023');rejectCode(rc('order-cancel',confirmed,{producerEvidence:''}),'22023');rejectCode(rc('order-cancel',confirmed,{reason:'short'}),'22023');}));
await check('exact closed link, record and versions required',async()=>unchanged(()=>{rejectCode(rc('order-cancel',confirmed,{linkId:pb2}),'42501');rejectCode(rc('order-cancel',confirmed,{targetId:pb2}),'42501');rejectCode(rc('order-cancel',confirmed,{linkVersion:1}),'40001');rejectCode(rc('order-cancel',confirmed,{expectedVersion:1}),'40001');rejectCode(rc('order-cancel',confirmed,{stockVersion:1}),'40001');}));
await check('new commercial orders, deposits and arbitrary stock changes refused',async()=>unchanged(()=>{rejectCode(rc('order-request',confirmed),'0A000');rejectCode(rc('propose',pending),'0A000');rejectCode(rc('set-stock',confirmed),'0A000');rejectCode(rc('order-cancel',confirmed,{onHand:99}),'22023');}));
await check('historical shipment declaration only for already confirmed order, atomic rollback',()=>{rejectCode(rc('order-record-shipped',requested),'42501');const command=rc('order-record-shipped',confirmed);const result=sql("BEGIN;\n"+stmt(command)+"\nROLLBACK;");const row=result.split('\n').find(x=>x.startsWith('{'));assert(row);const v=JSON.parse(row);assert.equal(v.record.stage,'shipped');assert.equal(v.inventory.on_hand,6);assert.equal(v.inventory.reserved,0);assert.deepEqual(snapshot(),before);assert.equal(journalCount(),0);});
const cancel=rc('order-cancel',confirmed);
let orderCancelled;
await check('confirmed cancellation releases reservation but not physical stock',()=>{orderCancelled=reconcile(cancel);assert.equal(orderCancelled.record.stage,'cancelled');assert.equal(orderCancelled.record.version,3);assert.deepEqual(stock(),[14,0,4]);assert.equal(journalCount(),1);});
await check('same request is idempotent and changed request is rejected',async()=>unchanged(()=>{assert.deepEqual(reconcile(cancel),orderCancelled);rejectCode({...cancel,reason:'Different fictitious reason'},'22023');}));
await check('requested order and unhanded deposit can be cancelled without stock change',()=>{assert.equal(reconcile(rc('order-cancel',requested)).record.stage,'cancelled');assert.equal(reconcile(rc('deposit-cancel',pending)).record.state,'cancelled');assert.deepEqual(stock(),[14,0,4]);assert.equal(journalCount(),3);});
let dep=entrusted;
const next=(kind,extra={})=>{const out=reconcile(rc(kind,dep,extra));dep=JSON.parse(sql('SELECT distribution_private.deposit_json(d) FROM distribution_private.deposits d WHERE d.id='+U(dep.id)));assert.equal(out.record.version,dep.version);return out;};
await check('entrusted goods cannot be cancelled or closed without reconciliation',async()=>unchanged(()=>{rejectCode(rc('deposit-cancel',dep),'42501');rejectCode(rc('deposit-close',dep),'22023');rejectCode(rc('deposit-return',dep,{quantity:5,resellable:1}),'22023');rejectCode(rc('deposit-return',dep,{quantity:1,resellable:2}),'22023');}));
await check('verified physical return restores only resellable units',()=>{next('deposit-return',{quantity:2,resellable:1});assert.equal(dep.remaining,2);assert.equal(dep.returned,2);assert.equal(dep.resellable,1);assert.deepEqual(stock(),[15,0,5]);});
await check('historical sale and verified loss use remaining entrusted quantities',()=>{next('deposit-record-sale',{quantity:1});assert.equal(dep.dueMinor,2400);next('deposit-loss',{quantity:1});assert.equal(dep.remaining,0);assert.equal(dep.lost,1);assert.deepEqual(stock(),[15,0,5]);});
await check('discrepancy blocks closure until actual count and due balance reconciled',()=>{next('deposit-count',{quantity:1});assert.equal(dep.discrepancy,true);rejectCode(rc('deposit-close',dep),'22023');next('deposit-record-settlement',{amountMinor:1600});assert.equal(dep.dueMinor,800);rejectCode(rc('deposit-record-settlement',dep,{amountMinor:801}),'22023');next('deposit-count',{quantity:0});assert.equal(dep.discrepancy,false);rejectCode(rc('deposit-close',dep),'22023');});
await check('actual recorded settlement and zero count permit final closure',()=>{next('deposit-record-settlement',{amountMinor:800});assert.equal(dep.dueMinor,0);next('deposit-close');assert.equal(dep.state,'closed');assert.equal(dep.paidMinor,2400);assert.deepEqual(stock(),[15,0,5]);});
await check('journal records before and after and never impersonates either professional',()=>{const j=journal();assert.equal(j.length,11);assert.deepEqual(j[0].before_state.inventory.reserved,8);assert.equal(j[0].after_state.inventory.reserved,0);assert(j.every(x=>x.operator_role==='postgres'&&x.operator_session_role==='postgres'&&x.producer_evidence!==x.recipient_evidence&&x.before_state.record.id===x.target_id&&x.after_state.record.id===x.target_id));assert.deepEqual(snapshot().events,before.events);});
await check('journal cannot be updated deleted or truncated via normal SQL',()=>{for(const statement of ["UPDATE distribution_private.bilateral_reconciliation SET reason='Altered record'","DELETE FROM distribution_private.bilateral_reconciliation","TRUNCATE distribution_private.bilateral_reconciliation"])assert.throws(()=>sql(statement));assert.equal(journalCount(),11);});
await check('all obligations resolved without reactivation or changes to original pilot',async()=>{const v=gate();for(const key of ['requestedOrders','confirmedOrders','confirmedUnits','pendingDeposits','entrustedDeposits','entrustedRemainingUnits','declaredOutstandingMinor'])assert.equal(v[key],0,key);assert.equal(v.pairEnabled,false);assert.equal(v.ordersEnabled,false);assert.equal(v.depositsEnabled,false);assert.equal(linkState().state,'revoked');denied(await r(B,b));denied(await r(C,c));assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed');assert.deepEqual(snapshot().offers,before.offers);assert.deepEqual(snapshot().stock.filter(i=>i.scope_id===a),before.stock.filter(i=>i.scope_id===a));assert.equal(sql('SELECT distribution_private.release_public_allowed()'),'f');});
assert.equal(count,30);
console.log('CLOSED RECONCILIATION TOTAL TN '+count);

