// Local-only composition test. No production DB, provider, actual credentials or network.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {readFileSync} from 'node:fs';
const prefix=process.argv[2];
assert.ok(['dalil','lienora'].includes(prefix),'Pass dalil or lienora');
const base=new URL(`../supabase/functions/${prefix}-business-communications-links/runtime/docs/business-communications/recette-autorisations/server/`,import.meta.url);
const {createHostedCampaignManualRuntime}=await import(new URL('hostedCampaignManualRuntime.mjs',base));
const {createCommunicationsEdgeBridge,createCommunicationsSiteProxy,markets}=await import(new URL('hostedCommunicationsTransport.mjs',base));
const {createManualWithdrawalToken}=await import(new URL('manualWithdrawal.mjs',base));
const {hostedCommunicationsBrands}=await import(new URL('hostedCommunicationsHttp.mjs',base));
const brand=prefix==='dalil'?'Dalil Tounes':'Lienora France';
const {scopeId,issuer}=hostedCommunicationsBrands[brand];
const market=markets[brand];
const owner='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222',draft='33333333-3333-4333-8333-333333333333',challenge='44444444-4444-4444-8444-444444444444';
const other='55555555-5555-4555-8555-555555555555';
const secret=Buffer.alloc(32,1),withdrawalSecret=Buffer.alloc(32,2),digest='a'.repeat(64),noticeVersion='communications-marketing-v1';
const jwt=`e30.${Buffer.from(JSON.stringify({sub:owner,iss:issuer,aud:'authenticated',role:'authenticated',is_anonymous:false,session_id:session,exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')}.fixture`;
const token=createManualWithdrawalToken({secret:withdrawalSecret,brand,challengeId:challenge});
const publication={eligible:true,profile:{brand,scopeId,published:true,identifier:'fixture-shop'},catalogue:{products:[],services:[]}};
let assertions=0,active=true,withdrawals=0,redirects=0,network=0,attemptedExternal=0;
const check=(actual,expected,label)=>{assert.deepEqual(actual,expected,label);assertions++};
const rows=new Map(),calls=[];
const rpc=async(name,args)=>{
 calls.push([name,args]);assert.equal(args.p_scope,scopeId);assert.ok(name.startsWith(prefix+'_communications_'));
 const kind=name.slice((prefix+'_communications_').length);
 let data;
 switch(kind){
  case 'reminder_session': data=args.p_owner===owner&&args.p_session===session; break;
  case 'reminder_access': data=active&&args.p_owner===owner; break;
  case 'reminder_rate': data=active&&args.p_owner===owner&&args.p_session===session; break;
  case 'campaign_public_rate': data=active; break;
  case 'recipient_rate': data=true; break;
  case 'campaign_list': data=active&&args.p_owner===owner&&args.p_session===session?[...rows.values()]:null; break;
  case 'campaign_publication': data=active&&args.p_owner===owner?publication:null; break;
  case 'campaign_find': data=active?rows.get(args.p_code)??null:null; break;
  case 'campaign_change': {
   if(!active||args.p_owner!==owner||args.p_session!==session){data=false;break;}
   if(args.p_operation==='create'&&!rows.has(args.p_code)){rows.set(args.p_code,{brand,scopeId,ownerId:owner,code:args.p_code,targetId:args.p_target,label:args.p_label,active:true,redirectCount:0});data=true;}
   else if(args.p_operation==='revoke'&&rows.get(args.p_code)?.active){rows.set(args.p_code,{...rows.get(args.p_code),active:false});data=true;}
   else data=false;break;
  }
  case 'campaign_redirect': {
   const row=rows.get(args.p_code);data=active&&row?.active===true&&args.p_owner===owner&&args.p_target===row.targetId&&args.p_snapshot.profile.scopeId===scopeId;
   if(data){redirects++;rows.set(args.p_code,{...row,redirectCount:row.redirectCount+1});}break;
  }
  case 'withdraw_challenge': data=args.p_id===challenge?{id:challenge,confirmed:true,withdrawHash:digest}:null;break;
  case 'withdraw_descriptor': data=args.p_digest===digest?{businessName:'Fixture only',channel:'email',noticeVersion,available:true}:null;break;
  case 'withdraw_consent': data=args.p_digest===digest;if(data)withdrawals++;break;
  default: throw Error('Unexpected RPC: '+kind);
 }
 return {data,error:null};
};
const getUser=async t=>t===jwt?{data:{user:{id:owner,role:'authenticated',is_anonymous:false}},error:null}:{error:{message:'fixture denied'}};
const make=(options={})=>{
 const runtime=createHostedCampaignManualRuntime({brand,scopeId,rpc,getUser,campaignsEnabled:true,recipientEnabled:true,manualEnabled:true,recipientRouteVerified:true,recipientIntakeVerified:false,manualConfig:{secret,withdrawalSecret,noticeVersion},...options});
 const edge=createCommunicationsEdgeBridge({brand,handle:runtime,enabled:true});
 return createCommunicationsSiteProxy({brand,enabled:true,fetchImpl:async(url,init)=>{network++;assert.equal(url,market.edge);assert.equal(new Headers(init.headers).has('cookie'),false);assert.equal(new Headers(init.headers).has('apikey'),false);return edge(new Request(url,init))}});
};
const originalFetch=globalThis.fetch;
globalThis.fetch=async()=>{attemptedExternal++;throw Error('Network forbidden in fixture')};
const proxy=make();
const post=(path,input,{origin=market.origin,auth='Bearer '+jwt,requestOrigin=origin,handler=proxy}={})=>handler(new Request(origin+path,{method:'POST',headers:{origin:requestOrigin,'Content-Type':'application/json',Authorization:auth},body:JSON.stringify(input)}));
const get=(path,handler=proxy)=>handler(new Request(market.origin+path));
const command=(operation,extra={},opts)=>post('/api/communications/campaigns',{operation,scopeId,...extra},opts);
try{
 let r=await command('list');check(r.status,200,'list');check((await r.json()).data,{status:'ready',links:[]},'empty campaign list');
 r=await command('list',{}, {auth:'Bearer a.b.c'});check(r.status,403,'invalid session');
 r=await command('list',{scopeId:other});check(r.status,400,'wrong scope');
 r=await command('list',{}, {requestOrigin:'https://example.invalid'});check(r.status,403,'foreign origin');
 r=await command('create',{targetId:'showcase',label:'Fixture campaign'});check(r.status,200,'create');const created=(await r.json()).data;check(created.status,'created','created result');check(created.link.active,true,'active link');check(created.link.url,market.origin+'/c/'+created.link.code,'own link');
 r=await get('/c/'+created.link.code);check(r.status,302,'redirect');check(r.headers.get('location'),market.redirectOrigin+(prefix==='dalil'?'/fixture-shop/cv?skip-opening=1':'/fixture-shop'),'own redirect');check(redirects,1,'one redirect');check(r.headers.get('cache-control'),'private, no-store, max-age=0','redirect no-store');
 r=await command('list');check((await r.json()).data.links[0].redirectCount,1,'counter');
 r=await command('revoke',{code:created.link.code});check(r.status,200,'revoke');check((await r.json()).data.link.active,false,'revoked result');
 r=await get('/c/'+created.link.code);check(r.status,404,'revoked unavailable');check(redirects,1,'no extra redirect');
 r=await post('/api/communications/manual',{operation:'inspect',scopeId,draftId:draft,revision:1,language:'fr'});check(r.status,503,'manual blocked without acquisition proof');check(calls.some(([n])=>n.includes('_manual_')),false,'no manual read');
 for(const [path,type] of [['/consentement?lang=fr','text/html'],['/consentement/style.css','text/css'],['/consentement/client.js','application/javascript']]){r=await get(path);check(r.status,200,path);check(r.headers.get('content-type'),type+'; charset=utf-8','asset type');check(r.headers.get('referrer-policy'),'no-referrer','private referrer');}
 check(withdrawals,0,'GET cannot withdraw');
 active=false;
 r=await command('list');check(r.status,403,'pilot suspended');
 r=await post('/consentement/action',{operation:'inspect',action:'withdraw',value:token});check(r.status,200,'withdraw inspect while suspended');const descriptor=await r.json();check(descriptor.status,'ready','descriptor ready');check(descriptor.businessName,'Fixture only','descriptor business');check(withdrawals,0,'inspect does not mutate');
 r=await post('/consentement/action',{operation:'apply',action:'withdraw',value:token,explicit:false,receipt:descriptor.receipt});check(r.status,400,'explicit decision required');check(withdrawals,0,'no mutation without explicit decision');
 r=await post('/consentement/action',{operation:'apply',action:'withdraw',value:token,explicit:true,receipt:'0'.repeat(64)});check(r.status,400,'invalid receipt');check(withdrawals,0,'no mutation on fake receipt');
 r=await post('/consentement/action',{operation:'apply',action:'withdraw',value:token,explicit:true,receipt:descriptor.receipt});check(r.status,200,'withdraw while suspended');check((await r.json()).status,'withdrawn','withdraw confirmed');check(withdrawals,1,'one withdrawal mutation');
 r=await post('/consentement/action',{operation:'inspect',action:'confirm',value:token});check(r.status,400,'positive acquisition remains closed');check(withdrawals,1,'no extra mutation');
 r=await get('/consentement',make({recipientEnabled:false}));check(r.status,404,'recipient flag closed');
 r=await command('list',{}, {handler:make({campaignsEnabled:false})});check(r.status,503,'campaign flag closed');
 // The actual hosting wrappers must return closed responses without fetching.
 if(prefix==='dalil'){
  delete process.env.DALIL_COMMUNICATIONS_PROXY_ENABLED;
  const {default:publicApi}=await import('../api/communications-public.mjs');
  const {default:professionalApi}=await import('../api/communications/campaigns.mjs');
  check((await publicApi.fetch(new Request(market.origin+'/api/communications-public?__comm_route=page'))).status,503,'Vercel public closed');
  check((await professionalApi.fetch(new Request(market.origin+'/api/communications/campaigns',{method:'POST'}))).status,503,'Vercel pro closed');
 }else{
  const {onRequest:publicApi}=await import('../functions/consentement/index.js');
  const {onRequest:professionalApi}=await import('../functions/api/communications/campaigns.js');
  check((await publicApi({request:new Request(market.origin+'/consentement'),env:{}})).status,503,'Pages public closed');
  check((await professionalApi({request:new Request(market.origin+'/api/communications/campaigns',{method:'POST'}),env:{}})).status,503,'Pages pro closed');
 }
 check(attemptedExternal,0,'no external network');assert.ok(network>0,'bridge exercised');
 const entry=readFileSync(new URL(`../supabase/functions/${prefix}-business-communications-links/index.ts`,import.meta.url),'utf8');
 if(prefix==='dalil'){
  const {selectDalilPilotMode}=await import('../supabase/functions/dalil-business-communications-links/pilotReleaseMode.mjs');
  // The actual startup policy must fail closed even if every legacy flag is on.
  check(selectDalilPilotMode(name=>!name.startsWith('ASA_')),{recipient:false,email:false,proof:true},'legacy flags cannot open ASA');
  check(selectDalilPilotMode(()=>false),{recipient:false,email:false,proof:false},'all switches absent: closed');
  check(entry.includes('const mode=selectDalilPilotMode(flag);')&&entry.includes('if(mode.proof)')&&entry.includes('else if(mode.recipient)')&&entry.includes('if(mode.email)')&&entry.includes('campaignsEnabled:false,recipientEnabled:true,manualEnabled:false,recipientRouteVerified:true,recipientIntakeVerified:false'),true,'dedicated mode wired and commercial paths hard closed');
 }else{
  check(entry.includes('manualEnabled:false,recipientRouteVerified:false,recipientIntakeVerified:false'),true,'Lienora entrypoint hard lock');
 }
 console.log(`${assertions} hosted composition assertions passed (${brand}; real modules, mocked Auth/RPC, no network)`);
}finally{globalThis.fetch=originalFetch;}
