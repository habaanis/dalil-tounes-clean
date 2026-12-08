import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes,createHmac} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createCommercialPort,CommercialPortError,readPublicOutlets} from './commercial-port.mjs';
import {runNativeBrowser} from '../browser/driver.mjs';
const market=process.argv[2];
assert.ok(['TN','UUID'].includes(market));
const config=Object.freeze(market==='UUID'?{prefix:'sample',scopeCol:'profile_id',grantTable:'sample_profile_access',scopeType:'uuid',currency:'EUR'}:{prefix:'dalil',scopeCol:'entreprise_id',grantTable:'professional_profile_access',scopeType:'text',currency:'TND'});
const lower=market.toLowerCase(),{prefix,scopeCol,grantTable,scopeType,currency}=config;
assert.equal(process.env.PGHOST,'127.0.0.1');assert.equal(process.env.PGDATABASE,'distribution_auth_test_'+lower);assert.equal(process.env.DISTRIBUTION_DISPOSABLE,'yes');
const a='10000000-0000-4000-8000-000000000001',b='10000000-0000-4000-8000-000000000002',p='20000000-0000-4000-8000-000000000001',p2='20000000-0000-4000-8000-000000000002',arch='20000000-0000-4000-8000-000000000003',service='20000000-0000-4000-8000-000000000004',c='40000000-0000-4000-8000-000000000001',expired='40000000-0000-4000-8000-000000000002',foreign='40000000-0000-4000-8000-000000000003';
const uuid=s=>{assert.match(s,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);return s};
const sql=(...args)=>execFileSync('psql',['-X','-v','ON_ERROR_STOP=1','-At',...args],{encoding:'utf8'}).trim();
const query=async(base,path,token,body)=>{const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{data=null}return {status:r.status,data}};
const secret=process.env.DISTRIBUTION_FIXTURE_JWT_SECRET;assert.match(secret??'',/^[a-f0-9]{64}$/);
const jwt=role=>{const b=v=>Buffer.from(JSON.stringify(v)).toString('base64url');const h=b({alg:'HS256',typ:'JWT'}),p=b({role,iss:'supabase',exp:Math.floor(Date.now()/1000)+600});return h+'.'+p+'.'+createHmac('sha256',secret).update(h+'.'+p).digest('base64url')};
const auth=(path,token,body)=>query('http://127.0.0.1:9999',path,token??jwt('anon'),body),rpc=(name,token,body)=>query('http://127.0.0.1:3100','/rpc/'+prefix+'_distribution_'+name,token,body);
const ok=r=>{assert.equal(r.status,200,JSON.stringify({status:r.status,code:r.data?.code}));return r.data};
const denied=r=>assert([400,401,403,404,409].includes(r.status)||(r.status>=400&&['40001','0A000'].includes(r.data?.code)),`unexpected status ${r.status} code ${r.data?.code??''}`);
const cmd=(token,command,s=a)=>rpc('command',token,{p_scope:s,p_command:command}),read=(token,resource='workspace',s=a)=>rpc('read',token,{p_scope:s,p_resource:resource}),access=(token,s=a)=>rpc('access',token,{p_scope:s});
const offer=(productId=p,priceMinor=550,expectedVersion=0)=>({kind:'offer',productId,priceMinor,minimumUnits:12,expectedVersion});
const stock=(expectedVersion=0,onHand=15)=>({kind:'stock',productId:p,onHand,threshold:20,expectedVersion,reason:'Fixture count'});
let count=0;async function check(name,fn){await fn();count++;console.log('PASS '+market+' '+name)}
async function signup(label){const email=label+'-'+randomBytes(8).toString('hex')+'@example.com';const password=randomBytes(20).toString('hex')+'aA1!';const r=await auth('/admin/users',jwt('service_role'),{email,password,email_confirm:true});assert([200,201].includes(r.status),'fixture account creation failed '+r.status);const login=await auth('/token?grant_type=password',null,{email,password});assert.equal(login.status,200);assert(login.data?.access_token);assert.equal(login.data.user.id,r.data.id??r.data.user?.id);return {id:uuid(login.data.user.id),token:login.data.access_token,refresh:login.data.refresh_token,email,password};}
const A=await signup('owner-a'),B=await signup('owner-b');
const claims=JSON.parse(Buffer.from(A.token.split('.')[1],'base64url').toString());uuid(claims.session_id);assert.equal(claims.sub,A.id);
assert.equal(sql('-c','select current_database()'),'distribution_auth_test_'+lower);
sql('-v','owner_a='+A.id,'-v','owner_b='+B.id,'-f',fileURLToPath(new URL('../sql/checks_'+lower+'.sql',import.meta.url)));

/* Lot 21: exact first-install closure, then a single explicit pilot, before full fixture regression. */
const gateState=(mode,scope=null,owner=null,publicEnabled=false)=>{
 assert(['closed','single_pilot','fixture_network'].includes(mode));assert(typeof publicEnabled==='boolean');
 const sc=scope===null?'NULL':"'"+uuid(scope)+"'", ow=owner===null?'NULL':"'"+uuid(owner)+"'";
 assert.equal(sql('-c',`update distribution_private.release_gate set mode='${mode}',scope_id=${sc},owner_id=${ow},public_enabled=${publicEnabled} where singleton returning mode`).split('\n')[0],mode);
};
await check('initial installation remains closed and unlisted',()=>assert.equal(sql('-c',"select mode||':'||public_enabled||':'||(scope_id is null and owner_id is null) from distribution_private.release_gate"),'closed:false:true'));
await check('all new private tables RLS protected without direct role privileges',()=>assert.equal(sql('-c',"select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='distribution_private' and c.relkind='r' and (not c.relrowsecurity or has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') or has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') or has_table_privilege('service_role',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))"),'0'));
await check('legacy default grants removed from all distribution routines for service role',()=>assert.equal(sql('-c',`select count(*) from pg_proc f join pg_namespace n on n.oid=f.pronamespace where (n.nspname='distribution_private' or (n.nspname='public' and left(f.proname,length('${prefix}_distribution_'))='${prefix}_distribution_')) and has_function_privilege('service_role',f.oid,'EXECUTE')`),'0'));
await check('release controls cannot be called by API roles',()=>assert.equal(sql('-c',"select count(*) from pg_proc f join pg_namespace n on n.oid=f.pronamespace where n.nspname='distribution_private' and left(f.proname,8)='release_' and (has_function_privilege('authenticated',f.oid,'EXECUTE') or has_function_privilege('anon',f.oid,'EXECUTE'))"),'0'));
const blockedEndpoints=[['access',{}],['read',{p_resource:'workspace'}],['command',{p_command:offer()}],['trade_list',{}],['trade_read',{p_link:c}],['trade_command',{p_command:{}}],['deposit_read',{p_link:c}],['deposit_command',{p_command:{}}],['agency_read',{}],['agency_command',{p_command:{}}],['referral_read',{}],['referral_command',{p_command:{}}],['outlet_read',{}],['outlet_command',{p_command:{}}]];
for(const [endpoint,params] of blockedEndpoints)await check('closed gate denies '+endpoint,async()=>{const r=await rpc(endpoint,A.token,{p_scope:a,...params});assert.equal(r.data?.code,'42501');assert([401,403].includes(r.status));});
await check('closed gate exposes no public point',async()=>assert.deepEqual(ok(await rpc('outlet_public',null,{p_scope:a,p_product:p})),[]));
await check('a single explicitly selected pilot can access existing catalogue',async()=>{gateState('single_pilot',a,A.id);assert.equal(ok(await access(A.token)).ownerId,A.id);assert.equal(ok(await access(A.token)).releaseMode,'catalog-stock');assert.equal(ok(await read(A.token)).products.length,1);});
await check('second authorized user of same company cannot enter exclusive pilot',async()=>{assert.equal((await access(B.token,a)).data?.code,'42501');assert.equal((await cmd(B.token,offer(),a)).data?.code,'42501');});
await check('other company pilot remains inaccessible',async()=>{assert.equal((await access(B.token,b)).data?.code,'42501');});
await check('single pilot cannot enable public map',()=>{sql('-c',"DO $$ BEGIN BEGIN UPDATE distribution_private.release_gate SET public_enabled=true; RAISE EXCEPTION 'must reject'; EXCEPTION WHEN check_violation THEN NULL; END; END $$;");assert.equal(sql('-c','select public_enabled from distribution_private.release_gate'),'f');});
await check('missing gate fails closed',async()=>{sql('-c','delete from distribution_private.release_gate where singleton');assert.equal((await access(A.token)).data?.code,'42501');assert.deepEqual(ok(await rpc('outlet_public',null,{p_scope:a,p_product:p})),[]);sql('-c','insert into distribution_private.release_gate(singleton) values(true)');});
gateState('single_pilot',a,A.id);
const pilotBrowser=await runNativeBrowser({market:market==='UUID'?'FR':'TN',anonKey:jwt('anon'),A:{id:A.id,email:A.email,password:A.password},B:{id:B.id,email:B.email,password:B.password},a,b,p,link:c,pilotOnly:true});
for(const label of pilotBrowser.checks)await check('first pilot browser '+label,()=>{});
await check('fixture network mode allows original regression suite only in the disposable database',()=>gateState('fixture_network',null,null,true));

await check('real auth user',async()=>assert.equal(ok(await auth('/user',A.token)).id,A.id));
await check('owner access',async()=>assert.deepEqual(ok(await access(A.token)),{status:'allowed',enabled:true,market,scopeId:a,ownerId:A.id,releaseMode:'network'}));
await check('other enterprise denied',async()=>denied(await access(A.token,b)));
await check('no token denied',async()=>denied(await access(null)));
await check('forged token denied',async()=>{const parts=A.token.split('.');parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1);denied(await access(parts.join('.')));});
await check('wrong password denied by GoTrue',async()=>denied(await auth('/token?grant_type=password',null,{email:A.email,password:'Incorrect-fixture-password-9!'})));
await check('anonymous Auth session denied despite assigned scope',async()=>{const r=await auth('/signup',null,{});assert([200,201].includes(r.status));assert.equal(r.data.user.is_anonymous,true);const id=uuid(r.data.user.id);sql('-c',`insert into public.${grantTable}(user_id,${scopeCol}) values('${id}','${a}'); insert into distribution_private.pilots values('${a}','${id}',true)`);denied(await access(r.data.access_token));});
await check('private schema absent from REST',async()=>denied(await query('http://127.0.0.1:3100','/offers',A.token)));
await check('no direct private table grants',()=>assert.equal(sql('-c',"select has_table_privilege('authenticated','distribution_private.offers','SELECT,INSERT,UPDATE,DELETE')"),'f'));
await check('helpers not executable',()=>assert.equal(sql('-c',`select has_function_privilege('authenticated','distribution_private.require_owner(${scopeType},boolean)','EXECUTE')`),'f'));
await check('source projection no secret',async()=>{const r=ok(await read(A.token));assert.deepEqual(r.products.map(x=>x.id),[p]);assert.equal(r.contacts.length,1);assert(!JSON.stringify(r).includes('PRIVATE-FIXTURE'));assert(!('price' in r.products[0]));});
await check('offer stored',async()=>assert.equal(ok(await cmd(A.token,offer())).version,1));
await check('market currency and minimum',async()=>{const x=ok(await read(A.token)).products[0].b2b;assert.deepEqual(x,{priceMinor:550,minimumUnits:12,version:1,currency});});
await check('same-scope other owner sees no private offer',async()=>assert.equal(ok(await read(B.token)).products[0].b2b,undefined));
await check('other market product inaccessible',async()=>denied(await cmd(A.token,offer(p2))));
await check('archived product refused',async()=>denied(await cmd(A.token,offer(arch))));
await check('service refused',async()=>denied(await cmd(A.token,offer(service))));
await check('fractional monetary minor units refused',async()=>denied(await cmd(A.token,offer(p,1.5,1))));
await check('extra caller owner rejected',async()=>denied(await cmd(A.token,{...offer(p,600,1),ownerId:B.id})));
await check('stale version rejected',async()=>denied(await cmd(A.token,offer(p,700,0))));
await check('concurrent offer updates: one winner',async()=>{const rs=await Promise.all([cmd(A.token,offer(p,600,1)),cmd(A.token,offer(p,700,1))]);assert.equal(rs.filter(r=>r.status===200).length,1);rs.filter(r=>r.status!==200).forEach(denied);assert.equal(ok(await read(A.token)).products[0].b2b.version,2);});
let relation;
await check('select and reuse existing contact',async()=>{const r=ok(await cmd(A.token,{kind:'select',candidateId:c}));relation=uuid(r.id);assert.equal(r.existing,false);const w=ok(await read(A.token));assert.equal(w.contacts.length,1);assert.equal(w.relations[0].contact,'30000000-0000-4000-8000-000000000001');});
await check('duplicate selection idempotent',async()=>assert.deepEqual(ok(await cmd(A.token,{kind:'select',candidateId:c})),{id:relation,existing:true}));
await check('expired candidate denied',async()=>denied(await cmd(A.token,{kind:'select',candidateId:expired})));
await check('foreign contact denied',async()=>denied(await cmd(A.token,{kind:'select',candidateId:foreign})));
await check('same-scope other owner cannot select private candidate',async()=>denied(await cmd(B.token,{kind:'select',candidateId:c})));
await check('stage declared with evidence',async()=>assert.deepEqual(ok(await cmd(A.token,{kind:'relation-stage',relationId:relation,stage:'interested',expectedVersion:1,reason:'Fixture declared response'})),{id:relation,stage:'interested',version:2}));
await check('no active stage before verified consent integration',async()=>denied(await cmd(A.token,{kind:'relation-stage',relationId:relation,stage:'active',expectedVersion:2,reason:'Fixture'})));
await check('stock count persists',async()=>{assert.equal(ok(await cmd(A.token,stock())).version,1);const i=ok(await read(A.token,'network')).inventory[0];assert.equal(i.onHand,15);assert.equal(i.replenishUnits,5);});
await check('negative stock rejected',async()=>denied(await cmd(A.token,stock(1,-1))));
await check('stock version conflict rejected',async()=>denied(await cmd(A.token,stock(0,20))));
await check('unconnected commercial orders explicitly disabled',async()=>assert.equal(ok(await read(A.token,'network')).capabilities.orders,false));
await check('unconnected consignments explicitly disabled',async()=>assert.equal(ok(await read(A.token,'consignments')).capabilities.consignments,false));
await check('unconnected map rejected',async()=>{const r=await read(A.token,'private-map');assert(r.status>=400);});
await check('unrecognized command rejected',async()=>assert((await cmd(A.token,{kind:'send'})).status>=400));

// New transactional commerce tests. The administrator fixture establishes the contact-to-account
// match; no client or unverified contact can create this mapping.
const link='50000000-0000-4000-8000-000000000001';
const req1='60000000-0000-4000-8000-000000000001',req2='60000000-0000-4000-8000-000000000002',req3='60000000-0000-4000-8000-000000000003';
const tc=(token,command,s=a)=>rpc('trade_command',token,{p_scope:s,p_command:{...command,linkId:link}});
const tr=(token,s=a)=>rpc('trade_read',token,{p_scope:s,p_link:link});
const cons=(kind,expectedVersion)=>({kind,expectedVersion});
const request=(requestId,quantity=12,offerVersion=2)=>({kind:'order-request',requestId,quantity,offerVersion});
const transition=(orderId,stage,expectedVersion=1)=>({kind:'order-transition',orderId,stage,expectedVersion});
const inv=async()=>ok(await read(A.token,'network')).inventory[0];
let order1,order2,order3;
await check('trade requires verified contact mapping',async()=>denied(await tr(A.token)));
await check('advance negotiation with explicit evidence',async()=>{assert.equal(ok(await cmd(A.token,{kind:'relation-stage',relationId:relation,stage:'negotiating',expectedVersion:2,reason:'Fixture negotiation'})).version,3);});
sql('-c',"insert into distribution_private.trade_producers values('"+a+"','"+A.id+"'); insert into distribution_private.trade_links(id,producer_scope,producer_owner,recipient_scope,recipient_owner,relation_id,product_id,valid_until) values('"+link+"','"+a+"','"+A.id+"','"+b+"','"+B.id+"','"+relation+"','"+p+"',now()+interval '1 day')");
await check('same-scope peer denied trade',async()=>denied(await tr(B.token,a)));

await check('participant trade list hides unoffered links and private values',async()=>{const list=(token,s=a)=>rpc('trade_list',token,{p_scope:s});assert.equal(ok(await list(A.token)).length,1);assert.deepEqual(ok(await list(B.token,b)),[]);assert.deepEqual(ok(await list(B.token,a)),[]);denied(await list(null));assert.deepEqual(Object.keys(ok(await list(A.token))[0]).sort(),['active','id','productId','side','state','version']);});

await check('recipient cannot read unoffered link',async()=>denied(await tr(B.token,b)));
await check('anonymous trade access denied',async()=>denied(await tr(null,a)));
await check('producer offers without leaking terms',async()=>{assert.equal(ok(await tc(A.token,cons('invite',1))).state,'offered');assert.equal(ok(await tr(B.token,b)).terms,null);});
await check('producer cannot accept for recipient',async()=>denied(await tc(A.token,cons('accept',2))));
await check('order before consent denied',async()=>denied(await tc(B.token,request(req1),b)));
await check('recipient explicitly accepts',async()=>assert.equal(ok(await tc(B.token,cons('accept',2),b)).state,'accepted'));
const agreed=ok(await tr(B.token,b)).terms;
await check('authorized recipient sees exact B2B terms',async()=>{assert.equal(agreed.productId,p);assert.equal(agreed.version,2);assert.equal(agreed.currency,currency);assert.equal(agreed.minimumUnits,12);});
await check('producer cannot create request for recipient',async()=>denied(await tc(A.token,request(req1))));
await check('minimum quantity enforced',async()=>denied(await tc(B.token,request(req1,11),b)));
await check('stale price rejected',async()=>denied(await tc(B.token,request(req1,12,1),b)));
await check('order request snapshots price',async()=>{order1=ok(await tc(B.token,request(req1),b));assert.equal(order1.stage,'requested');assert.equal(order1.totalMinor,agreed.priceMinor*12);});
await check('same request id is idempotent',async()=>assert.deepEqual(ok(await tc(B.token,request(req1),b)),order1));
await check('request id reused with different quantity rejected',async()=>denied(await tc(B.token,request(req1,13),b)));
await check('second request creates no reservation',async()=>{order2=ok(await tc(B.token,request(req2),b));assert.notEqual(order1.id,order2.id);assert.equal((await inv()).reserved,0);});
await check('recipient cannot confirm',async()=>denied(await tc(B.token,transition(order1.id,'confirmed'),b)));
let winner,loser;
await check('concurrent confirmations cannot oversell',async()=>{const rr=await Promise.all([tc(A.token,transition(order1.id,'confirmed')),tc(A.token,transition(order2.id,'confirmed'))]);assert.equal(rr.filter(x=>x.status===200).length,1);rr.filter(x=>x.status!==200).forEach(denied);winner=rr[0].status===200?order1:order2;loser=rr[0].status===200?order2:order1;const i=await inv();assert.equal(i.onHand,15);assert.equal(i.reserved,12);assert.equal(i.available,3);});
await check('stock cannot be reduced below reservations',async()=>{const i=await inv();denied(await cmd(A.token,stock(i.version,11)));assert.equal((await inv()).reserved,12);});
await check('stale order transition denied',async()=>denied(await tc(A.token,transition(winner.id,'shipped',1))));
await check('cancel frees reservation',async()=>{assert.equal(ok(await tc(A.token,transition(winner.id,'cancelled',2))).stage,'cancelled');assert.equal((await inv()).reserved,0);assert.equal((await inv()).onHand,15);});
await check('second confirmation can now reserve',async()=>{assert.equal(ok(await tc(A.token,transition(loser.id,'confirmed'))).stage,'confirmed');assert.equal((await inv()).reserved,12);});
await check('updated price does not change order snapshot',async()=>{assert.equal(ok(await cmd(A.token,offer(p,990,2))).version,3);const x=ok(await tr(B.token,b));assert.equal(x.terms.priceMinor,990);assert.equal(x.orders.find(y=>y.id===loser.id).unitPriceMinor,agreed.priceMinor);});
await check('shipment decrements physical and reserved stock',async()=>{assert.equal(ok(await tc(A.token,transition(loser.id,'shipped',2))).stage,'shipped');const i=await inv();assert.equal(i.onHand,3);assert.equal(i.reserved,0);assert.equal(i.available,3);});
await check('cannot ship twice',async()=>denied(await tc(A.token,transition(loser.id,'shipped',3))));
await check('new order still allowed before withdrawal',async()=>{order3=ok(await tc(B.token,request(req3,12,3),b));assert.equal(order3.unitPriceMinor,990);});

// Consignment shares the order inventory but has its own explicit agreement and auditable movements.
let depSeq=0;
const depRequest=()=> '70000000-0000-4000-8000-'+(++depSeq).toString().padStart(12,'0');
const dc=(token,command,s=a)=>rpc('deposit_command',token,{p_scope:s,p_command:{...command,linkId:link}});
const dr=(token,id=null,s=a)=>rpc('deposit_read',token,{p_scope:s,p_link:link,p_deposit:id});
const propose=(quantity=24,price=1001,bps=3333)=>({kind:'propose',requestId:depRequest(),linkVersion:3,quantity,unitPriceMinor:price,commissionBps:bps,lotRef:'FIXTURE-LOT-01'});
const move=(kind,d,extra={})=>({kind,requestId:depRequest(),depositId:d.id,expectedVersion:d.version,...extra});
const reason='Private fixture reconciliation';
let d1,d2,activeDeposit,otherDeposit;
await check('deposit scope isolation',async()=>{denied(await dr(B.token));denied(await dr(null));});
await check('inventory counted for deposit tests',async()=>{const i=await inv();ok(await cmd(A.token,stock(i.version,30)));assert.equal((await inv()).onHand,30);});
await check('invalid deposit amount and commission denied',async()=>{denied(await dc(A.token,propose(24,1.5)));denied(await dc(A.token,propose(24,1001,10001)));denied(await dc(A.token,propose(0)));});
await check('recipient cannot propose for producer',async()=>denied(await dc(B.token,propose(),b)));
await check('stale link version blocks deposit proposal',async()=>denied(await dc(A.token,{...propose(),linkVersion:2})));
await check('proposal snapshots immutable terms without reducing inventory',async()=>{const request=propose();d1=ok(await dc(A.token,request));assert.equal(d1.state,'proposed');assert.equal(d1.currency,currency);assert.equal(d1.quantity,24);assert.equal(d1.unitPriceMinor,1001);assert.equal(d1.commissionBps,3333);assert.equal((await inv()).onHand,30);assert.deepEqual(ok(await dc(A.token,request)),d1);denied(await dc(A.token,{...request,quantity:23}));});
await check('recipient sees proposed terms',async()=>assert.deepEqual(ok(await dr(B.token,d1.id,b)).deposit,d1));
await check('producer cannot self-accept deposit',async()=>denied(await dc(A.token,move('accept',d1))));
await check('dispatch before deposit agreement denied',async()=>denied(await dc(A.token,move('dispatch',d1))));
await check('consignee explicitly agrees',async()=>{d1=ok(await dc(B.token,move('accept',d1),b));assert.equal(d1.state,'accepted');assert.equal((await inv()).onHand,30);});
await check('second accepted deposit has no reservation',async()=>{d2=ok(await dc(A.token,propose()));d2=ok(await dc(B.token,move('accept',d2),b));assert.equal((await inv()).reserved,0);});
await check('recipient cannot declare physical dispatch',async()=>denied(await dc(B.token,move('dispatch',d1),b)));
await check('two concurrent deposits cannot oversell',async()=>{const rr=await Promise.all([dc(A.token,move('dispatch',d1)),dc(A.token,move('dispatch',d2))]);assert.equal(rr.filter(x=>x.status===200).length,1);rr.filter(x=>x.status!==200).forEach(denied);activeDeposit=rr.find(x=>x.status===200).data;otherDeposit=activeDeposit.id===d1.id?d2:d1;assert.equal(activeDeposit.state,'deposited');assert.equal(activeDeposit.remaining,24);const i=await inv();assert.equal(i.onHand,6);assert.equal(i.reserved,0);});
await check('ordinary orders cannot consume entrusted stock',async()=>{denied(await tc(A.token,transition(order3.id,'confirmed')));assert.equal((await inv()).onHand,6);});
await check('unshipped deposit cancellation never changes stock',async()=>{otherDeposit=ok(await dc(B.token,move('cancel',otherDeposit),b));assert.equal(otherDeposit.state,'cancelled');assert.equal((await inv()).onHand,6);});
await check('repeat dispatch and cancellation after handover denied',async()=>{denied(await dc(A.token,move('dispatch',activeDeposit)));denied(await dc(A.token,move('cancel',activeDeposit)));});
await check('recipient cannot declare sale or settlement',async()=>{denied(await dc(B.token,move('sale',activeDeposit,{quantity:1,reason}),b));denied(await dc(B.token,move('settle',activeDeposit,{amountMinor:1,reason}),b));});
await check('invalid movement quantities and actor fields denied',async()=>{denied(await dc(A.token,move('sale',activeDeposit,{quantity:25,reason})));denied(await dc(A.token,move('sale',activeDeposit,{quantity:0,reason})));denied(await dc(A.token,move('sale',activeDeposit,{quantity:1,reason,ownerId:B.id})));});
await check('first sale changes only deposit balance',async()=>{activeDeposit=ok(await dc(A.token,move('sale',activeDeposit,{quantity:1,reason})));assert.equal(activeDeposit.grossMinor,1001);assert.equal(activeDeposit.commissionMinor,334);assert.equal(activeDeposit.dueMinor,667);assert.equal((await inv()).onHand,6);});
await check('cumulative commission rounding and exact replay',async()=>{const request=move('sale',activeDeposit,{quantity:2,reason});activeDeposit=ok(await dc(A.token,request));assert.equal(activeDeposit.sold,3);assert.equal(activeDeposit.grossMinor,3003);assert.equal(activeDeposit.commissionMinor,1001);assert.equal(activeDeposit.dueMinor,2002);assert.deepEqual(ok(await dc(A.token,request)),activeDeposit);denied(await dc(A.token,{...request,quantity:1}));});
await check('invalid resellable quantity denied',async()=>denied(await dc(A.token,move('return',activeDeposit,{quantity:4,resellable:5,reason}))));
await check('only resellable returns restore physical stock',async()=>{activeDeposit=ok(await dc(A.token,move('return',activeDeposit,{quantity:4,resellable:2,reason})));assert.equal(activeDeposit.returned,4);assert.equal(activeDeposit.resellable,2);assert.equal((await inv()).onHand,8);});
await check('loss is accounted without restocking',async()=>{activeDeposit=ok(await dc(A.token,move('loss',activeDeposit,{quantity:2,reason})));assert.equal(activeDeposit.remaining,15);assert.equal((await inv()).onHand,8);});
await check('physical count is observation not stock adjustment',async()=>{activeDeposit=ok(await dc(A.token,move('count',activeDeposit,{quantity:14,reason})));assert.equal(activeDeposit.discrepancy,true);assert.equal(activeDeposit.remaining,15);assert.equal((await inv()).onHand,8);});
await check('overpayment denied and partial settlement persisted',async()=>{denied(await dc(A.token,move('settle',activeDeposit,{amountMinor:2003,reason})));activeDeposit=ok(await dc(A.token,move('settle',activeDeposit,{amountMinor:1000,reason})));assert.equal(activeDeposit.paidMinor,1000);assert.equal(activeDeposit.dueMinor,1002);});
await check('closure blocked by unresolved deposit',async()=>denied(await dc(A.token,move('close',activeDeposit))));
await check('recipient journal contains no private reasons',async()=>{const x=ok(await dr(B.token,activeDeposit.id,b)),y=ok(await dr(A.token,activeDeposit.id));assert(!JSON.stringify(x).includes(reason));assert(JSON.stringify(y).includes(reason));assert.equal(x.deposit.dueMinor,1002);assert.equal(x.truncated,false);});
await check('private deposit tables and projection helper not granted',()=>{assert.equal(sql('-c',"select has_table_privilege('authenticated','distribution_private.deposits','SELECT,INSERT,UPDATE,DELETE')"),'f');assert.equal(sql('-c',"select has_table_privilege('authenticated','distribution_private.deposit_events','SELECT,INSERT,UPDATE,DELETE')"),'f');assert.equal(sql('-c',"select has_function_privilege('authenticated','distribution_private.deposit_json(distribution_private.deposits)','EXECUTE')"),'f');});


// Agent mandates: a real third Auth user represents two distinct producers; no shared price scope.
const C=await signup('agent-c'),agentScope='10000000-0000-4000-8000-000000000003';
const profiles=market==='UUID'?'sample_profiles':'entreprise';
const ac1='80000000-0000-4000-8000-000000000001',ac2='80000000-0000-4000-8000-000000000002',agentContact1='30000000-0000-4000-8000-000000000003',agentContact2='30000000-0000-4000-8000-000000000004';
sql('-c',"insert into public."+profiles+"(id) values('"+agentScope+"'); insert into public."+grantTable+"(user_id,"+scopeCol+") values('"+C.id+"','"+agentScope+"'); insert into public."+prefix+"_business_connect_pilots values('"+agentScope+"',true); insert into distribution_private.pilots values('"+agentScope+"','"+C.id+"',true); insert into public."+prefix+"_business_connect_contacts(id,scope_id,name,company) values('"+agentContact1+"','"+a+"','Fixture agent A','Fixture agency'),('"+agentContact2+"','"+b+"','Fixture agent B','Fixture agency'); insert into distribution_private.agent_connections(id,producer_scope,producer_owner,agent_scope,agent_owner,contact_id,verified_until) values('"+ac1+"','"+a+"','"+A.id+"','"+agentScope+"','"+C.id+"','"+agentContact1+"',now()+interval '90 days'),('"+ac2+"','"+b+"','"+B.id+"','"+agentScope+"','"+C.id+"','"+agentContact2+"',now()+interval '90 days')");
const agency=(token,s=a)=>rpc('agency_read',token,{p_scope:s});
const ag=(token,command,s=a)=>rpc('agency_command',token,{p_scope:s,p_command:command});
const mandate=(connectionId,productId=p,territory='TEST-01',priceAllowed=true,durationDays=30)=>({kind:'propose',connectionId,productId,territory,durationDays,priceAllowed});
const ma=(kind,m)=>({kind,mandateId:m.id,expectedVersion:m.version});
let m1,m2,m3;
await check('agent fixture requires actual authorized account',async()=>assert.equal(ok(await access(C.token,agentScope)).ownerId,C.id));
await check('agent connections scoped to exact participants',async()=>{assert.equal(ok(await agency(C.token,agentScope)).connections.length,2);assert.equal(ok(await agency(A.token)).connections.length,1);assert.equal(ok(await agency(B.token,a)).connections.length,0);denied(await agency(null));});
await check('agent cannot propose for producer',async()=>denied(await ag(C.token,mandate(ac1),agentScope)));
await check('foreign product and foreign producer connection denied',async()=>{denied(await ag(A.token,mandate(ac1,p2)));denied(await ag(A.token,mandate(ac2,p2)));});
await check('mandate territory and verification duration validated',async()=>{denied(await ag(A.token,mandate(ac1,p,'',true,30)));denied(await ag(A.token,mandate(ac1,p,'TEST-01',true,100)));});
await check('mandate proposal does not disclose price before acceptance',async()=>{m1=ok(await ag(A.token,mandate(ac1)));assert.equal(m1.state,'offered');assert.equal(m1.active,false);assert.equal(ok(await agency(C.token,agentScope)).mandates[0].terms,null);});
await check('duplicate mandate denied',async()=>denied(await ag(A.token,mandate(ac1))));
await check('producer cannot self-accept mandate',async()=>denied(await ag(A.token,ma('accept',m1))));
await check('mandate cannot be accepted by a peer on producer account',async()=>denied(await ag(B.token,ma('accept',m1),a)));
await check('agent accepts only exact mandate',async()=>{m1=ok(await ag(C.token,ma('accept',m1),agentScope));assert.equal(m1.active,true);assert.equal(m1.terms.priceMinor,990);assert.equal(m1.terms.currency,currency);});
await check('second producer has independently scoped terms',async()=>{ok(await cmd(B.token,offer(p2,420,0),b));m2=ok(await ag(B.token,mandate(ac2,p2,'TEST-02',true),b));m2=ok(await ag(C.token,ma('accept',m2),agentScope));assert.equal(m2.terms.priceMinor,420);const r=ok(await agency(C.token,agentScope));assert.equal(r.mandates.length,2);assert.equal(r.mandates.find(x=>x.id===m1.id).terms.priceMinor,990);assert.equal(r.mandates.find(x=>x.id===m2.id).terms.priceMinor,420);assert.equal(ok(await agency(A.token)).mandates.length,1);assert.equal(ok(await agency(B.token,b)).mandates.length,1);});
await check('agent price permission can be withheld',async()=>{m3=ok(await ag(A.token,mandate(ac1,p,'TEST-03',false)));m3=ok(await ag(C.token,ma('accept',m3),agentScope));assert.equal(m3.active,true);assert.equal(m3.terms,null);});
await check('expired mandate hides confidential terms',async()=>{sql('-c',"update distribution_private.mandates set valid_until=now()-interval '1 second' where id='"+m3.id+"'");const r=ok(await agency(C.token,agentScope)).mandates.find(x=>x.id===m3.id);assert.equal(r.active,false);assert.equal(r.terms,null);});
await check('suspended agent loses access immediately',async()=>{sql('-c',"update distribution_private.pilots set enabled=false where scope_id='"+agentScope+"'");denied(await agency(C.token,agentScope));sql('-c',"update distribution_private.pilots set enabled=true where scope_id='"+agentScope+"'");});
await check('agent cannot change another producer offer',async()=>denied(await cmd(C.token,offer(p,1,3),agentScope)));
const rf='81000000-0000-4000-8000-000000000001',wrongRf='81000000-0000-4000-8000-000000000002';
sql('-c',"insert into distribution_private.agent_referrals(id,mandate_id,link_id,territory,valid_until) values('"+rf+"','"+m1.id+"','"+link+"','TEST-01',now()+interval '1 day'),('"+wrongRf+"','"+m3.id+"','"+link+"','WRONG-REGION',now()+interval '1 day')");
const rr=(token,s=a)=>rpc('referral_read',token,{p_scope:s});
const rc=(token,kind,id,expectedVersion,s=a)=>rpc('referral_command',token,{p_scope:s,p_command:{kind,referralId:id,expectedVersion}});
const relationCount=sql('-c','select count(*) from distribution_private.relations');
await check('referral not disclosed to retailer before producer approval',async()=>{assert.equal(ok(await rr(B.token,b)).length,0);const r=ok(await rr(C.token,agentScope));assert.equal(r.find(x=>x.id===rf).retailerName,null);denied(await rr(null));});
await check('referral territory and active mandate checked',async()=>denied(await rc(C.token,'request',wrongRf,1,agentScope)));
await check('producer cannot submit in agent name',async()=>denied(await rc(A.token,'request',rf,1)));
await check('agent submits referral without contact disclosure',async()=>{const r=ok(await rc(C.token,'request',rf,1,agentScope));assert.equal(r.state,'requested');assert.equal(r.retailerName,null);});
await check('recipient cannot accept before producer approval',async()=>denied(await rc(B.token,'accept',rf,2,b)));
await check('agent cannot approve as producer',async()=>denied(await rc(C.token,'approve',rf,2,agentScope)));
await check('producer explicitly approves introduction',async()=>{assert.equal(ok(await rc(A.token,'approve',rf,2)).state,'producer_ok');assert.equal(ok(await rr(B.token,b))[0].retailerName,null);});
await check('recipient expressly agrees',async()=>{assert.equal(ok(await rc(B.token,'accept',rf,3,b)).state,'accepted');const r=ok(await rr(C.token,agentScope)).find(x=>x.id===rf);assert.equal(r.retailerName,'Fixture retailer');assert(!JSON.stringify(r).includes('PRIVATE-FIXTURE'));assert.equal(sql('-c','select count(*) from distribution_private.relations'),relationCount);});
await check('revoke mandate removes price and referral disclosure',async()=>{m1=ok(await ag(A.token,ma('revoke',m1)));assert.equal(m1.active,false);assert.equal(ok(await agency(C.token,agentScope)).mandates.find(x=>x.id===m1.id).terms,null);const r=ok(await rr(C.token,agentScope)).find(x=>x.id===rf);assert.equal(r.state,'revoked');assert.equal(r.retailerName,null);denied(await rc(C.token,'request',rf,r.version,agentScope));assert.equal(ok(await agency(C.token,agentScope)).mandates.find(x=>x.id===m2.id).terms.priceMinor,420);});

await check('withdrawal before producer approval never discloses referral',async()=>{m3=ok(await ag(A.token,ma('revoke',m3)));const r=ok(await rr(B.token,b));assert(!r.some(x=>x.id===wrongRf));const before=ok(await rr(C.token,agentScope)).find(x=>x.id===wrongRf);assert.equal(before.state,'revoked');denied(await rc(B.token,'revoke',wrongRf,before.version,b));});

await check('revoked mandate cannot silently reactivate',async()=>denied(await ag(C.token,ma('accept',m1),agentScope)));
await check('agency direct table and helper access prohibited',()=>{for(const t of ['agent_connections','mandates','agent_referrals','agency_events'])assert.equal(sql('-c',"select has_table_privilege('authenticated','distribution_private."+t+"','SELECT,INSERT,UPDATE,DELETE')"),'f');assert.equal(sql('-c',"select has_function_privilege('authenticated','distribution_private.mandate_live(distribution_private.mandates,distribution_private.agent_connections)','EXECUTE')"),'f');});

// Verified map registry. Fictional address only; never geocode a real person in a fixture.
const outlet='82000000-0000-4000-8000-000000000001';
sql('-c',"insert into distribution_private.outlets(id,link_id,business_name,business_address,latitude,longitude,verification_ref,verified_until) values('"+outlet+"','"+link+"','Fictitious shop','Fictitious business address',1.25,2.5,'PRIVATE-FIXTURE-VERIFICATION',now()+interval '1 day')");
const om=(token,s=a)=>rpc('outlet_read',token,{p_scope:s});
const op=(token,kind,expectedVersion,s=a)=>rpc('outlet_command',token,{p_scope:s,p_command:{kind,outletId:outlet,expectedVersion}});
const pub=(sc=a,product=p)=>rpc('outlet_public',null,{p_scope:sc,p_product:product});
const ov=async()=>ok(await om(A.token))[0];
const approveAndPublish=async()=>{let x=await ov();x=ok(await op(B.token,'approve',x.version,b));return ok(await op(A.token,'publish',x.version));};
await check('unconsented verified outlet is absent publicly',async()=>assert.deepEqual(ok(await pub()),[]));
await check('private map requires exact participant and live session',async()=>{assert.equal(ok(await om(A.token)).length,1);assert.equal(ok(await om(B.token,b)).length,1);assert.equal(ok(await om(B.token,a)).length,0);denied(await om(null));});
await check('producer cannot publish before retailer agreement',async()=>denied(await op(A.token,'publish',(await ov()).version)));
await check('producer cannot consent for retailer',async()=>denied(await op(A.token,'approve',(await ov()).version)));
await check('retailer approval alone is not public',async()=>{const x=ok(await op(B.token,'approve',(await ov()).version,b));assert.equal(x.recipientApproved,true);assert.equal(x.published,false);assert.deepEqual(ok(await pub()),[]);});
await check('retailer cannot publish for producer',async()=>denied(await op(B.token,'publish',(await ov()).version,b)));
await check('both approvals publish only intended business fields',async()=>{const x=ok(await op(A.token,'publish',(await ov()).version));assert.equal(x.published,true);assert.deepEqual(ok(await pub()),[{name:'Fictitious shop',address:'Fictitious business address',latitude:1.25,longitude:2.5}]);assert.deepEqual(ok(await pub(b,p)),[]);assert.deepEqual(ok(await pub(a,p2)),[]);});
await check('private proof and price not exposed in public projection',async()=>{const p=ok(await pub());assert(!JSON.stringify(p).includes('PRIVATE-FIXTURE'));assert.deepEqual(Object.keys(p[0]).sort(),['address','latitude','longitude','name']);});
await check('recipient withdrawal removes published point immediately',async()=>{ok(await op(B.token,'withdraw',(await ov()).version,b));assert.deepEqual(ok(await pub()),[]);denied(await op(A.token,'publish',(await ov()).version));});
await check('fresh two-party agreement can republish',async()=>{assert.equal((await approveAndPublish()).published,true);assert.equal(ok(await pub()).length,1);});
await check('verified address change invalidates both approvals',async()=>{const old=await ov();sql('-c',"update distribution_private.outlets set business_address='New fictitious business address',latitude=1.5 where id='"+outlet+"'");const x=await ov();assert.equal(x.version,old.version+1);assert.equal(x.recipientApproved,false);assert.equal(x.producerApproved,false);assert.deepEqual(ok(await pub()),[]);denied(await op(B.token,'approve',old.version,b));});
await check('republished point reflects newly verified address only',async()=>{await approveAndPublish();assert.equal(ok(await pub())[0].address,'New fictitious business address');assert.equal(ok(await pub())[0].latitude,1.5);});
await check('professional grant withdrawal durably hides point',async()=>{sql('-c',"delete from public."+grantTable+" where user_id='"+B.id+"' and "+scopeCol+"='"+b+"'");assert.deepEqual(ok(await pub()),[]);sql('-c',"insert into public."+grantTable+"(user_id,"+scopeCol+") values('"+B.id+"','"+b+"')");assert.deepEqual(ok(await pub()),[]);assert.equal((await ov()).recipientApproved,false);await approveAndPublish();});
await check('pilot suspension requires fresh approval after reactivation',async()=>{sql('-c',"update distribution_private.pilots set enabled=false where scope_id='"+b+"' and owner_id='"+B.id+"'");assert.deepEqual(ok(await pub()),[]);sql('-c',"update distribution_private.pilots set enabled=true where scope_id='"+b+"' and owner_id='"+B.id+"'");assert.deepEqual(ok(await pub()),[]);await approveAndPublish();});
await check('product archive invalidates publication even if restored',async()=>{sql('-c',"update public."+prefix+"_boutique_products set status='archived' where id='"+p+"'");assert.deepEqual(ok(await pub()),[]);sql('-c',"update public."+prefix+"_boutique_products set status='approved' where id='"+p+"'");assert.deepEqual(ok(await pub()),[]);await approveAndPublish();});
await check('expired address proof cannot be published',async()=>{sql('-c',"update distribution_private.outlets set verified_until=now()-interval '1 second' where id='"+outlet+"'");assert.deepEqual(ok(await pub()),[]);denied(await op(B.token,'approve',(await ov()).version,b));sql('-c',"update distribution_private.outlets set verified_until=now()+interval '1 day' where id='"+outlet+"'");assert.deepEqual(ok(await pub()),[]);await approveAndPublish();});
await check('anonymous map role has no direct table or helper access',()=>{assert.equal(sql('-c',"select has_table_privilege('anon','distribution_private.outlets','SELECT,INSERT,UPDATE,DELETE')"),'f');assert.equal(sql('-c',"select has_function_privilege('anon','distribution_private.outlet_projection(distribution_private.outlets)','EXECUTE')"),'f');assert.equal(sql('-c',"select has_function_privilege('anon','distribution_private.outlet_public("+scopeType+",uuid)','EXECUTE')"),'t');});


// Exact candidate adapter against actual Auth and PostgREST, not canned responses.
const realClient=token=>({
 auth:{getUser:async()=>{const r=await auth('/user',token);return r.status===200?{data:{user:r.data},error:null}:{data:null,error:r.data??{code:'42501'}}}},
 rpc:async(name,body)=>{const r=await query('http://127.0.0.1:3100','/rpc/'+name,token,body);return r.status===200?{data:r.data,error:null}:{data:null,error:{code:r.data?.code??'42501'}};}
});
const portA=createCommercialPort({market,scopeId:a,ownerId:A.id},()=>realClient(A.token));
const portB=createCommercialPort({market,scopeId:b,ownerId:B.id},()=>realClient(B.token));
const portC=createCommercialPort({market,scopeId:agentScope,ownerId:C.id},()=>realClient(C.token));
const shouldReject=async fn=>assert.rejects(fn,e=>e instanceof CommercialPortError);
await check('native adapter reads participant trades through real Auth',async()=>{const list=await portA.read('trades');assert.equal(list[0].id,link);assert.equal(list[0].active,true);assert.equal((await portB.read('trades'))[0].side,'recipient');});
await check('native adapter reads trade and deposit through authorized endpoints',async()=>{const t=await portB.read('trade',{linkId:link});assert.equal(t.terms.currency,currency);const d=await portA.read('deposits',{linkId:link,depositId:activeDeposit.id});assert.equal(d.deposit.currency,currency);});
await check('native adapter reads agency referrals and outlets',async()=>{assert.equal((await portC.read('agency')).mandates.length,3);assert.equal((await portC.read('referrals')).length,2);assert.equal((await portA.read('outlets'))[0].published,true);});
await check('native adapter rejects forged scope and unlisted operations',async()=>{await shouldReject(()=>portA.read('trades',{scopeId:b}));await shouldReject(()=>portA.execute('trade',{kind:'invite',ownerId:B.id}));await shouldReject(()=>portA.execute('agency',{kind:'send-message'}));await shouldReject(()=>portA.read('unknown'));});
await check('native adapter refuses another authenticated identity',async()=>{const foreignPort=createCommercialPort({market,scopeId:a,ownerId:A.id},()=>realClient(B.token));await shouldReject(()=>foreignPort.read('trades'));});
await check('native adapter map uses public whitelisted projection',async()=>assert.deepEqual(await readPublicOutlets(realClient(null),market,a,p),ok(await pub())));
await check('native adapter executes withdrawal and fresh consent via real server',async()=>{const row=(await portA.read('outlets'))[0];await portB.execute('outlet',{kind:'withdraw',outletId:outlet,expectedVersion:row.version});assert.deepEqual(await readPublicOutlets(realClient(null),market,a,p),[]);const x=(await portA.read('outlets'))[0];const y=await portB.execute('outlet',{kind:'approve',outletId:outlet,expectedVersion:x.version});const z=await portA.execute('outlet',{kind:'publish',outletId:outlet,expectedVersion:y.version});assert.equal(z.published,true);});


const beforeBrowserRelations=sql('-c','select count(*) from distribution_private.relations');
const account=x=>({id:x.id,email:x.email,password:x.password});
const browser=await runNativeBrowser({market:market==='UUID'?'FR':'TN',anonKey:jwt('anon'),A:account(A),B:account(B),a,b,p,link});
for(const label of browser.checks)await check('native browser '+label,()=>{});
await check('browser writes confirmed by independent server read',async()=>{const w=ok(await read(A.token));assert.equal(w.products[0].b2b.priceMinor,991);assert.equal(w.products[0].b2b.version,4);assert.equal(sql('-c','select count(*) from distribution_private.relations'),beforeBrowserRelations);assert.equal(ok(await pub()).length,1);assert.equal((await ov()).published,true);});
console.log('NATIVE_BROWSER_TRAFFIC '+market+' '+JSON.stringify(browser.requests));

/* Closing a real populated test network preserves quantities and transaction history. */
const commerceSnapshot=()=>sql('-c',"select jsonb_build_array((select jsonb_agg(to_jsonb(t) order by t.id) from distribution_private.trade_orders t),(select jsonb_agg(to_jsonb(t) order by t.id) from distribution_private.deposits t),(select jsonb_agg(to_jsonb(t) order by t.scope_id,t.owner_id,t.product_id) from distribution_private.inventory t),(select jsonb_agg(to_jsonb(t) order by t.scope_id,t.owner_id,t.product_id) from distribution_private.offers t))");
const beforeStop=commerceSnapshot();
await check('emergency close denies the same active owner JWT',async()=>{gateState('closed');assert.equal((await access(A.token)).data?.code,'42501');assert.equal((await cmd(A.token,stock(1))).data?.code,'42501');assert.equal((await tr(B.token,b)).data?.code,'42501');});
await check('emergency close removes published point immediately on server',async()=>assert.deepEqual(ok(await pub()),[]));
await check('emergency close preserves stocks orders deposits and offers exactly',()=>assert.equal(commerceSnapshot(),beforeStop));
await check('reopening fixture network does not silently republish prior point',async()=>{gateState('fixture_network',null,null,true);assert.equal(ok(await access(A.token)).ownerId,A.id);assert.deepEqual(ok(await pub()),[]);const x=await ov();assert.equal(x.recipientApproved,false);assert.equal(x.producerApproved,false);denied(await op(A.token,'publish',x.version));});
await check('fresh dual agreement is required after reopening',async()=>{await approveAndPublish();assert.equal(ok(await pub()).length,1);assert.equal(commerceSnapshot(),beforeStop);});


await check('recipient withdraws consent',async()=>{assert.equal(ok(await tc(B.token,cons('revoke',3),b)).state,'revoked');assert.equal(ok(await tr(B.token,b)).terms,null);});
await check('withdrawal prevents new requests and confirmations',async()=>{denied(await tc(B.token,request(req3,12,3),b));denied(await tc(A.token,transition(order3.id,'confirmed')));});
await check('historical order remains visible to participant after withdrawal',async()=>assert.equal(ok(await tr(B.token,b)).orders.length,3));
await check('pending order can be cancelled after withdrawal',async()=>assert.equal(ok(await tc(A.token,transition(order3.id,'cancelled'))).stage,'cancelled'));
await check('consent cannot silently reactivate',async()=>denied(await tc(A.token,cons('invite',4))));
await check('no direct order table grants',()=>assert.equal(sql('-c',"select has_table_privilege('authenticated','distribution_private.trade_orders','SELECT,INSERT,UPDATE,DELETE')"),'f'));
await check('trade helpers are not executable',()=>assert.equal(sql('-c',"select has_function_privilege('authenticated','distribution_private.trade_eligible("+ scopeType +",uuid)','EXECUTE')"),'f'));


await check('withdrawal prevents new deposit proposals',async()=>denied(await dc(A.token,{...propose(),linkVersion:4})));
await check('consignee keeps participant-only historical deposit record',async()=>{const x=ok(await dr(B.token,activeDeposit.id,b));assert.equal(x.deposit.state,'deposited');assert.equal(x.deposit.dueMinor,1002);});
await check('producer can reconcile existing goods after withdrawal',async()=>{activeDeposit=ok(await dc(A.token,move('return',activeDeposit,{quantity:15,resellable:10,reason})));assert.equal(activeDeposit.remaining,0);assert.equal(activeDeposit.discrepancy,true);assert.equal((await inv()).onHand,18);});
await check('remaining declared balance blocks closure',async()=>denied(await dc(A.token,move('close',activeDeposit))));
await check('final declared settlement leaves zero balance',async()=>{activeDeposit=ok(await dc(A.token,move('settle',activeDeposit,{amountMinor:1002,reason})));assert.equal(activeDeposit.dueMinor,0);assert.equal(activeDeposit.paidMinor,2002);});
await check('known counting discrepancy still blocks closure',async()=>denied(await dc(A.token,move('close',activeDeposit))));
await check('confirmed zero count resolves discrepancy',async()=>{activeDeposit=ok(await dc(A.token,move('count',activeDeposit,{quantity:0,reason})));assert.equal(activeDeposit.discrepancy,false);assert.equal(activeDeposit.lastCount,0);});
await check('deposit closes only when quantities and balance reconciled',async()=>{activeDeposit=ok(await dc(A.token,move('close',activeDeposit)));assert.equal(activeDeposit.state,'closed');assert.equal(activeDeposit.remaining,0);assert.equal(activeDeposit.dueMinor,0);});
await check('closed deposit cannot be changed',async()=>{denied(await dc(A.token,move('sale',activeDeposit,{quantity:1,reason})));denied(await dc(A.token,move('settle',activeDeposit,{amountMinor:1,reason})));});
await check('deposit history persists for both participants',async()=>{const x=ok(await dr(A.token)),y=ok(await dr(B.token,null,b));assert.equal(x.deposits.length,2);assert.deepEqual(x.deposits,y.deposits);assert.equal(x.deposits.filter(d=>d.state==='closed').length,1);});


await check('trade withdrawal removes the public point and resets consent',async()=>{assert.deepEqual(ok(await pub()),[]);const x=await ov();assert.equal(x.recipientApproved,false);assert.equal(x.producerApproved,false);denied(await op(A.token,'publish',x.version));});
await check('agent logout blocks mandate and referral access immediately',async()=>{assert.equal((await auth('/logout?scope=global',C.token,{})).status,204);denied(await agency(C.token,agentScope));denied(await rr(C.token,agentScope));});

await check('source archive hides offer',async()=>{sql('-c',`update public.${prefix}_boutique_products set status='archived' where id='${p}'`);assert.equal(ok(await read(A.token)).products.length,0);denied(await cmd(A.token,offer(p,900,4)));sql('-c',`update public.${prefix}_boutique_products set status='approved' where id='${p}'`);});
await check('pilot disabled rejects same JWT',async()=>{sql('-c',`update distribution_private.pilots set enabled=false where owner_id='${A.id}'`);denied(await access(A.token));denied(await cmd(A.token,stock(1)));sql('-c',`update distribution_private.pilots set enabled=true where owner_id='${A.id}'`);});
await check('professional grant revoked rejects same JWT',async()=>{sql('-c',`delete from public.${grantTable} where user_id='${A.id}' and ${scopeCol}='${a}'`);denied(await access(A.token));sql('-c',`insert into public.${grantTable}(user_id,${scopeCol}) values('${A.id}','${a}')`);});
await check('real Auth session removed rejects old JWT',async()=>{sql('-c',`delete from auth.sessions where id='${uuid(claims.session_id)}' and user_id='${A.id}'`);denied(await read(A.token));denied(await cmd(A.token,stock(1)));denied(await dr(A.token,activeDeposit.id));await shouldReject(()=>portA.read('trades'));});
await check('actual GoTrue logout revokes access',async()=>{assert.equal((await auth('/logout?scope=global',B.token,{})).status,204);denied(await access(B.token));});
console.log('TOTAL '+market+' '+count);
