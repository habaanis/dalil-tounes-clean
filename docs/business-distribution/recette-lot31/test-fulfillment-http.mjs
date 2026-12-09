// TN local-only scenario, adapted from validated France blob 258e0c3d0151d644de983a49148bfb1db8554cf1. All numeric minor amounts are millimes.
// Lot 26B: real GoTrue / PostgREST transactions; isolated disposable database only.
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
install+="\nSELECT distribution_private.pilot_admin_stage("+U(A.id)+","+U(A.session)+");\nSELECT distribution_private.pilot_admin_open("+U(A.id)+","+U(A.session)+");\nSELECT set_config('distribution.bilateral_review','fixture-tn',true);\n"+buildAdvancedExtension('fulfillment')+"\nINSERT INTO distribution_private.fixture_maintenance(scope_id,enabled) SELECT id,true FROM public.entreprise;\nCOMMIT;\nNOTIFY pgrst,'reload schema';";
sql(install);
const view=(x,s)=>rpc('bilateral_view',x.token,{p_scope:s});
const action=(x,s,command)=>rpc('bilateral_action',x.token,{p_scope:s,p_command:command});
const port=(x,s)=>createBilateralPort({market:'TN',ownerId:x.id,scopeId:s},()=>({
 auth:{getUser:async()=>{const r=await auth('/user',x.token);return r.status===200?{data:{user:r.data},error:null}:{data:null,error:r.data};}},
 rpc:async(name,args)=>{assert(name.startsWith('dalil_distribution_'));const r=await rpc(name.slice('dalil_distribution_'.length),x.token,args);return r.status===200?{data:r.data,error:null}:{data:null,error:r.data??{code:'unavailable'}};}
}));
for(let i=0;i<60;i++){const r=await view(B,b);if(r.data?.code==='42501')break;if(i===59)throw Error('REST schema not ready: '+r.status+' '+r.data?.code);await new Promise(r=>setTimeout(r,500));}

let count=0;
async function check(name,fn){await fn();count++;console.log('PASS HTTP FULFILLMENT '+name);}
const BP=port(B,b),CP=port(C,c);
const r=(x,s)=>rpc('bilateral_fulfillment_read',x.token,{p_scope:s});
const f=(x,s,domain,command)=>rpc('bilateral_fulfillment_command',x.token,{p_scope:s,p_domain:domain,p_command:command});
const gate=()=>JSON.parse(sql('SELECT distribution_private.bilateral_fulfillment_admin_report();'));
const id=()=>crypto.randomUUID();
const stock=()=>JSON.parse(sql("SELECT jsonb_build_array(on_hand,reserved,version) FROM distribution_private.inventory WHERE scope_id="+U(b)+" AND product_id="+U(pb)));
const amount=(o,field,value)=>assert.equal(o[field],value);
const enable=(domain,p=B,rr=C)=>'SELECT distribution_private.bilateral_fulfillment_admin_enable('+[q(domain),U(p.session),U(rr.session),q('Separate explicit approval by both fictitious businesses')].join(',')+');';
const refusedSql=s=>assert.throws(()=>sql(s));
await check('original individual remains active',async()=>assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed'));
await check('existing individual offer and stock recorded as baseline',async()=>{assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'offer',productId:pa,priceMinor:990,minimumUnits:2,expectedVersion:0}})).version,1);assert.equal(ok(await rpc('command',A.token,{p_scope:a,p_command:{kind:'stock',productId:pa,onHand:15,threshold:5,expectedVersion:0,reason:'Original fictitious stock'}})).onHand,15);});
await check('both commercial capabilities absent before staging',async()=>denied(await r(B,b)));
await check('unauthenticated request denied',async()=>denied(await rpc('bilateral_fulfillment_read',token('anon'),{p_scope:b})));
await check('operator cannot enable without accepted consent',()=>refusedSql(enable('orders')));
const link=uid(sql('SELECT distribution_private.bilateral_admin_stage('+[U(b),U(B.id),U(B.session),U(c),U(C.id),U(C.session),U(cb),U(pb),q('Verified existing fixture contact with consent'),"clock_timestamp()+interval '5 days'"].join(',')+');'));
assert.equal(sql('SELECT distribution_private.bilateral_admin_open('+U(B.session)+','+U(C.session)+');'),'open');
await BP.execute(await BP.read(),{kind:'set-offer',price:'0,800',minimum:'4'});
await BP.execute(await BP.read(),{kind:'invite'});
await check('invitation alone cannot use fulfillment',async()=>denied(await r(C,c)));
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
await check('consent to price does not enable orders or deposits',async()=>{const v=ok(await r(C,c));assert.equal(v.ordersEnabled,false);assert.equal(v.depositsEnabled,false);assert.equal(v.stock,null);assert.deepEqual(v.orders,[]);assert.deepEqual(v.deposits,[]);denied(await ocall(C,c,orderRequest(8)));denied(await dcall(B,b,proposal(6)));denied(await f(B,b,'stock',stockCommand(20,0)));});
await check('same profile other account denied',async()=>denied(await r(D,b)));
await check('unrelated individual and foreign scope denied',async()=>{denied(await r(A,a));denied(await r(B,c));});
await check('wrong confirmed operator session denied',()=>refusedSql(enable('orders',D,C)));
await check('separate order authorization succeeds',()=>assert.equal(sql(enable('orders')),'enabled'));
await check('order capability cannot be enabled twice',()=>refusedSql(enable('orders')));
await check('orders enabled only, not deposits',async()=>{const v=ok(await r(C,c));assert.equal(v.ordersEnabled,true);assert.equal(v.depositsEnabled,false);denied(await dcall(B,b,proposal(6)));});
await check('producer stock stored on exact source product',async()=>{const v=ok(await f(B,b,'stock',stockCommand(20,0)));assert.deepEqual(v,{onHand:20,reserved:0,available:20,threshold:3,version:1});assert.deepEqual(stock(),[20,0,1]);});
await check('recipient cannot read physical inventory or change stock',async()=>{assert.equal(ok(await r(C,c)).stock,null);denied(await f(C,c,'stock',stockCommand(99,1)));});
await check('wrong link and extra product argument denied',async()=>{denied(await f(B,b,'stock',{...stockCommand(20,1),linkId:pb2}));denied(await f(B,b,'stock',{...stockCommand(20,1),productId:pb2}));});
await check('minimum, stale tariff and producer request denied',async()=>{denied(await ocall(C,c,orderRequest(3)));denied(await ocall(C,c,orderRequest(8,id(),offerVersion+1)));denied(await ocall(B,b,orderRequest(8)));});
let first;
await check('duplicate request is idempotent and changed quantity rejected',async()=>{const cmd=orderRequest(8);const rr=await Promise.all([ocall(C,c,cmd),ocall(C,c,cmd)]);const [one,two]=rr.map(ok);assert.equal(one.id,two.id);assert.equal(one.quantity,8);assert.equal(one.totalMinor,6400);assert.equal(one.unitPriceMinor,800);denied(await ocall(C,c,{...cmd,quantity:9}));assert.deepEqual(stock(),[20,0,1]);first=one;});
await check('recipient cannot confirm order',async()=>denied(await ocall(C,c,orderTransition(first,'confirmed'))));
await check('concurrent confirmation reserves only once',async()=>{const cmd=orderTransition(first,'confirmed');const rr=await Promise.all([ocall(B,b,cmd),ocall(B,b,cmd)]);assert.equal(rr.filter(x=>x.status===200).length,1);rr.filter(x=>x.status!==200).forEach(denied);first=ok(rr.find(x=>x.status===200));assert.equal(first.stage,'confirmed');assert.deepEqual(stock(),[20,8,2]);});
await check('physical count cannot go below reserved stock',async()=>{const bad=await f(B,b,'stock',stockCommand(7,2));assert(bad.status>=400);assert.deepEqual(stock(),[20,8,2]);});
await check('confirmation of unavailable quantity rejected and requested order cancellable',async()=>{let second=await request(14);denied(await ocall(B,b,orderTransition(second,'confirmed')));second=ok(await ocall(C,c,orderTransition(second,'cancelled')));assert.equal(second.stage,'cancelled');assert.deepEqual(stock(),[20,8,2]);});
await check('recipient cannot cancel a confirmed order',async()=>denied(await ocall(C,c,orderTransition(first,'cancelled'))));
await check('separate consignment authorization succeeds',()=>assert.equal(sql(enable('deposits')),'enabled'));
await check('consignment cannot consume reserved goods',async()=>{let d=await propose(13);d=await accept(d);denied(await dcall(B,b,depositAction(d,'dispatch')));d=ok(await dcall(C,c,depositAction(d,'cancel')));assert.equal(d.state,'cancelled');assert.deepEqual(stock(),[20,8,2]);});
let dep;
await check('producer proposes and retailer explicitly accepts deposit',async()=>{dep=await propose(6);assert.equal(dep.quantity,6);assert.equal(dep.commissionBps,2000);denied(await dcall(B,b,depositAction(dep,'accept')));dep=await accept(dep);assert.equal(dep.state,'accepted');assert.deepEqual(stock(),[20,8,2]);});
await check('physical handover decrements same stock exactly once',async()=>{const cmd=depositAction(dep,'dispatch');const rr=await Promise.all([dcall(B,b,cmd),dcall(B,b,cmd)]);const [one,two]=rr.map(ok);assert.deepEqual(one,two);dep=one;assert.equal(dep.state,'deposited');assert.equal(dep.remaining,6);assert.deepEqual(stock(),[14,8,3]);});
await check('shipment consumes confirmed reservation only once',async()=>{const cmd=orderTransition(first,'shipped');const rr=await Promise.all([ocall(B,b,cmd),ocall(B,b,cmd)]);assert.equal(rr.filter(x=>x.status===200).length,1);rr.filter(x=>x.status!==200).forEach(denied);first=ok(rr.find(x=>x.status===200));assert.equal(first.stage,'shipped');assert.deepEqual(stock(),[6,0,4]);});
await check('sale and commission calculation with no real payment',async()=>{const cmd=depositAction(dep,'sale',{quantity:2,reason:'Fictitious sales statement'});const x=ok(await dcall(B,b,cmd));const y=ok(await dcall(B,b,cmd));assert.deepEqual(x,y);dep=x;assert.equal(dep.grossMinor,2000);assert.equal(dep.commissionMinor,400);assert.equal(dep.dueMinor,1600);assert.equal(dep.remaining,4);assert.deepEqual(stock(),[6,0,4]);});
await check('over-sale or over-settlement refused',async()=>{denied(await dcall(B,b,depositAction(dep,'sale',{quantity:5,reason:'Invalid fixture'})));denied(await dcall(B,b,depositAction(dep,'settle',{amountMinor:1601,reason:'Invalid fixture'})));});
await check('return restores only resellable quantities',async()=>{dep=await move(dep,'return',{quantity:3,resellable:2,reason:'Verified fictitious return'});assert.equal(dep.returned,3);assert.equal(dep.resellable,2);assert.equal(dep.remaining,1);assert.deepEqual(stock(),[8,0,5]);});
await check('loss and count discrepancy require reconciliation',async()=>{dep=await move(dep,'loss',{quantity:1,reason:'Verified fictitious loss'});assert.equal(dep.remaining,0);dep=await move(dep,'count',{quantity:1,reason:'Fictitious count difference'});assert.equal(dep.discrepancy,true);denied(await dcall(B,b,depositAction(dep,'close')));dep=await move(dep,'count',{quantity:0,reason:'Fictitious corrected count'});assert.equal(dep.discrepancy,false);});
await check('settlement declaration and balanced closure',async()=>{dep=await move(dep,'settle',{amountMinor:1600,reason:'Fictitious receipt declaration'});assert.equal(dep.paidMinor,1600);assert.equal(dep.dueMinor,0);dep=await move(dep,'close');assert.equal(dep.state,'closed');});
await check('both parties see historical amounts but no recipient inventory',async()=>{const v=ok(await r(C,c));assert(v.orders.some(o=>o.id===first.id&&o.stage==='shipped'));assert(v.deposits.some(d=>d.id===dep.id&&d.state==='closed'&&d.dueMinor===0));assert.equal(v.stock,null);});
let outstanding,remainingDeposit;
await check('prepare outstanding confirmed order and physical deposit for withdrawal',async()=>{outstanding=await confirm(await request(4));remainingDeposit=await dispatch(await accept(await propose(2)));assert.deepEqual(stock(),[6,4,7]);});
await check('operator report accounts for pending physical obligations',()=>{const v=gate();assert.equal(v.confirmedUnits,4);assert.equal(v.confirmedOrders,1);assert.equal(v.entrustedDeposits,1);assert.equal(v.entrustedRemainingUnits,2);});
await check('counterparty maintenance suspension blocks new operations without erasing obligations',async()=>{sql('UPDATE distribution_private.fixture_maintenance SET enabled=false WHERE scope_id='+U(c));const v=ok(await r(B,b));assert.equal(v.ordersEnabled,false);assert.equal(v.depositsEnabled,false);assert.equal(v.stock,null);assert(v.orders.some(o=>o.id===outstanding.id&&o.stage==='confirmed'));assert(v.deposits.some(d=>d.id===remainingDeposit.id&&d.state==='deposited'));denied(await ocall(B,b,orderTransition(outstanding,'shipped')));denied(await dcall(B,b,proposal(1)));assert.deepEqual(stock(),[6,4,7]);sql('UPDATE distribution_private.fixture_maintenance SET enabled=true WHERE scope_id='+U(c));assert.equal(ok(await r(B,b)).ordersEnabled,true);});
await check('source price change invalidates both capabilities but preserves ledger',async()=>{sql('UPDATE distribution_private.offers SET price_minor=901,version=version+1 WHERE scope_id='+U(b)+' AND product_id='+U(pb));const v=ok(await r(C,c));assert.equal(v.ordersEnabled,false);assert.equal(v.depositsEnabled,false);assert(v.orders.some(o=>o.id===outstanding.id&&o.stage==='confirmed'));assert(v.deposits.some(d=>d.id===remainingDeposit.id&&d.state==='deposited'));denied(await ocall(C,c,orderRequest(4)));denied(await dcall(B,b,proposal(1)));});
await check('consent withdrawal blocks shipment but cancellation can release reservation',async()=>{await CP.execute(await CP.read(),{kind:'revoke'});denied(await ocall(B,b,orderTransition(outstanding,'shipped')));denied(await ocall(C,c,orderRequest(4)));outstanding=ok(await ocall(B,b,orderTransition(outstanding,'cancelled')));assert.equal(outstanding.stage,'cancelled');assert.deepEqual(stock(),[6,0,8]);});
await check('existing entrusted goods can be reconciled after withdrawal',async()=>{remainingDeposit=await move(remainingDeposit,'return',{quantity:2,resellable:2,reason:'Fictitious final return'});assert.deepEqual(stock(),[8,0,9]);remainingDeposit=await move(remainingDeposit,'close');assert.equal(remainingDeposit.state,'closed');});
await check('operator stop cannot be bypassed or reopened',()=>{assert.equal(sql("SELECT distribution_private.bilateral_fulfillment_admin_stop('orders');"),'stopped');refusedSql(enable('orders'));});
await check('emergency close freezes access and preserves stock and ledger',async()=>{assert.equal(sql('SELECT distribution_private.bilateral_admin_close();'),'closed');denied(await r(B,b));denied(await r(C,c));assert.equal(gate().pairEnabled,false);assert.equal(gate().ordersEnabled,false);assert.equal(gate().depositsEnabled,false);assert.equal(gate().confirmedUnits,0);assert.equal(gate().entrustedRemainingUnits,0);assert.deepEqual(stock(),[8,0,9]);assert.equal(ok(await rpc('access',A.token,{p_scope:a})).status,'allowed');});
await check('historical API mutations remain revoked',async()=>{for(const n of ['trade_command','deposit_command','agency_command','referral_command','outlet_command','bilateral_command'])denied(await rpc(n,B.token,{p_scope:b,p_command:{}}));});
await check('private engines and operator routines not executable by API roles',()=>{assert.equal(sql("SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='distribution_private' AND (p.proname LIKE 'bilateral_fulfillment_admin_%' OR p.proname IN ('bilateral_fulfillment_reset','bilateral_fulfillment_live','bilateral_order_engine','bilateral_deposit_engine','bilateral_stock_engine')) AND (has_function_privilege('authenticated',p.oid,'EXECUTE') OR has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('service_role',p.oid,'EXECUTE'))"),'0');});
await check('no public map or unrelated stock/product change',()=>{assert.equal(sql('SELECT distribution_private.release_public_allowed()'),'f');assert.equal(sql('SELECT count(*) FROM distribution_private.inventory WHERE product_id='+U(pb2)),'0');assert.equal(sql('SELECT price=9 FROM public.dalil_boutique_products WHERE id='+U(pb)),'t');});
await check('original pilot offer and physical stock remain unchanged',()=>{assert.equal(sql("SELECT price_minor||':'||minimum_units||':'||version FROM distribution_private.offers WHERE scope_id="+U(a)+" AND product_id="+U(pa)),'990:2:1');assert.equal(sql("SELECT on_hand||':'||reserved||':'||threshold||':'||version FROM distribution_private.inventory WHERE scope_id="+U(a)+" AND product_id="+U(pa)),'15:0:5:1');});
assert.equal(count,46);
console.log('FULFILLMENT HTTP TOTAL TN '+count);
