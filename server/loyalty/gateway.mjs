import {parseBenefitView} from '../../src/components/loyalty/benefitLinkProtocol.mjs';
import {benefitShape,validBenefit,benefitResult} from '../../src/components/loyalty/benefitProtocol.mjs';
// Candidate only; not a deployed route. Never import this file into the browser.
import {commercialShapes,validCommercial,commercialResult} from '../../src/components/loyalty/commercialProtocol.mjs';
import {parseCard} from '../../src/components/loyalty/protocol.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
const scope=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v);
const secret=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const action=v=>v==='purchase'||v==='reward';
const jwt=v=>typeof v==='string'&&v.length<=8192&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
const sourceOps={programs:'programs',contacts:'contacts',contact:'contact',available:'available_orders',attach:'attach_contact',detach:'detach_contact',attest:'attest_order',withdraw:'revoke_order'};
const sourceWrites=new Set(['attach','detach','attest','withdraw']);
const proOps=new Set(['list','orders','issue','revoke','consume','create','page','benefits','benefitlink','benefitrevoke',...Object.keys(sourceOps),...Object.keys(commercialShapes)]);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const shapes={benefitlink:['business','benefit'],benefitrevoke:['business','benefit'],benefitread:['business','token'],benefits:benefitShape,...commercialShapes,page:['business','list','card','after'],programs:['business'],create:['business','request','program','label','mode','target','step','points'],contacts:['business','card'],contact:['business','card'],available:['business','card'],attach:['business','card','source','confirmed'],detach:['business','card','source','confirmed'],attest:['business','card','source','confirmed'],withdraw:['business','card','source','confirmed'],list:['business'],orders:['business','card'],issue:['business','card'],revoke:['business','card'],read:['business','token'],challenge:['business','token','action'],consume:['business','token','action','order','confirmed']};
function valid(op,b){
 if(!b||typeof b!=='object'||Array.isArray(b)||!Object.hasOwn(shapes,op)||Object.keys(b).length!==shapes[op].length||Object.keys(b).some(k=>!shapes[op].includes(k))||!scope(b.business))return false;
 if(op==='benefitlink'||op==='benefitrevoke')return uuid(b.benefit);
 if(op==='benefitread')return secret(b.token);
 if(op==='benefits')return validBenefit(b);
 if(Object.hasOwn(commercialShapes,op))return validCommercial(op,b);
 if(op==='page')return ['cards','card','programs','contacts','available','orders'].includes(b.list)&&(b.list==='cards'||b.list==='programs'?b.card===null:uuid(b.card))&&(b.after===null||uuid(b.after))&&(b.list!=='card'||b.after===null);
 if(op==='list'||op==='programs')return true;
 if(op==='create')return uuid(b.request)&&uuid(b.program)&&typeof b.label==='string'&&b.label===b.label.trim()&&b.label.length>=1&&b.label.length<=120&&['purchases','points','spend'].includes(b.mode)&&integer(b.target,1,1000000000)&&integer(b.step,1,1000000000)&&integer(b.points,1,1000)&&(b.mode==='points'||(b.step===1&&b.points===1));
 if(Object.hasOwn(sourceOps,op))return uuid(b.card)&&(!sourceWrites.has(op)||(uuid(b.source)&&b.confirmed===true));
 if(['orders','issue','revoke'].includes(op))return uuid(b.card);
 if(!secret(b.token))return false;
 if(op==='read')return true;
 if(!action(b.action))return false;
 return op==='challenge'||(b.confirmed===true&&(b.action==='purchase'?uuid(b.order):b.order===null));
}
function safeOrigin(input,{loopback=false}={}){const u=new URL(input);if(u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Invalid origin');if(loopback){if(u.protocol!=='http:'||u.hostname!=='127.0.0.1'||!u.port)throw Error('Invalid local origin');}else if(u.protocol!=='https:'||u.port)throw Error('HTTPS required');return u.origin;}
const safeList=d=>{if(!Array.isArray(d)||d.length>60||d.some(x=>!uuid(x?.id)||typeof x.label!=='string'||x.label.length>120))throw Error('Invalid list');return d.map(x=>({id:x.id,label:x.label}));};
function shape(op,d,b){
 if(op==='benefitread')return parseBenefitView(d);
 if(op==='benefitrevoke'){if(d!==true)throw Error('Invalid revoke');return true;}
 if(op==='benefitlink'){if(!secret(d?.token)||typeof d.expires_at!=='string'||Date.parse(d.expires_at)<=Date.now()||!Number.isFinite(Date.parse(d.expires_at)))throw Error('Invalid link');return {token:d.token,expires_at:d.expires_at};}
 if(op==='benefits')return benefitResult(d,b);
 if(Object.hasOwn(commercialShapes,op))return commercialResult(op,d,b);
 if(op==='page'){
  if(!d||!Array.isArray(d.items)||d.items.length>30||!Object.hasOwn(d,'next'))throw Error('Invalid page');
  const items=shape(b.list==='available'?'available':'list',d.items,b);
  if(items.some((x,i)=>(b.after!==null&&x.id<=b.after)||(i>0&&x.id<=items[i-1].id)))throw Error('Invalid cursor');
  if(d.next!==null&&(items.length!==30||d.next!==items[29].id))throw Error('Invalid next cursor');
  if(b.list==='card'&&(d.next!==null||items.length>1||items.some(x=>x.id!==b.card)))throw Error('Invalid card lookup');
  return {items,next:d.next};
 }

 if(['list','orders','programs','contacts'].includes(op))return safeList(d);
 if(op==='contact')return {contact:d===null?null:safeList([d])[0]};
 if(op==='available'){if(!Array.isArray(d)||d.length>60||d.some(x=>!uuid(x?.id)||typeof x.customer!=='string'||x.customer.length>120||typeof x.product!=='string'||x.product.length>120||typeof x.amount!=='number'||!Number.isFinite(x.amount)||x.amount<=0||x.amount>1000000||typeof x.created_at!=='string'||!Number.isFinite(Date.parse(x.created_at))))throw Error('Invalid orders');return d.map(x=>({id:x.id,customer:x.customer,product:x.product,amount:x.amount,created_at:x.created_at}));}
 if(op==='create'){if(!uuid(d?.id)||typeof d.replayed!=='boolean')throw Error('Invalid creation');return {id:d.id,replayed:d.replayed};}
 if(sourceWrites.has(op)){const key=['attach','detach'].includes(op)?'linked':'attested';const expected=['attach','attest'].includes(op);if(d?.[key]!==expected||(expected&&typeof d.replayed!=='boolean'))throw Error('Invalid link');return {[key]:expected,...(expected?{replayed:d.replayed}:{})};}
 if(op==='read')return parseCard(d);
 if(op==='revoke'){if(typeof d!=='boolean')throw Error('Invalid result');return d;}
 if(op==='issue'||op==='challenge'){
  if(!secret(d?.token)||typeof d.expires_at!=='string'||!Number.isFinite(Date.parse(d.expires_at))||Date.parse(d.expires_at)<=Date.now())throw Error('Invalid token');
  if(op==='challenge'){if(d.action!==b.action)throw Error('Invalid action');return {payload:`DTL1:${d.action}:${d.token}`,expires_at:d.expires_at};}
  return {token:d.token,expires_at:d.expires_at};
 }
 if(!d||d.action!==b.action||!Number.isSafeInteger(d.balance)||d.balance<0||typeof d.replayed!=='boolean')throw Error('Invalid result');
 return {action:d.action,balance:d.balance,replayed:d.replayed};
}
// Credentials are provided by the server runtime. Explicit project + origin; no production fallback.
// Local configuration supports a loopback Auth/REST double, never a remote URL.
export function createGateway({enabled=false,mode,projectUrl,publicKey,serviceKey,origins=[],fetcher=globalThis.fetch}){
 const local=mode==='local';if(!local&&mode!=='hosted')throw Error('Explicit mode required');
 const project=safeOrigin(projectUrl,{loopback:local});
 if(!local&&project!=='https://kmvjegbtroksjqaqliyv.supabase.co')throw Error('Wrong project');
 const allowed=new Set(origins.map(x=>safeOrigin(x,{loopback:local})));
 if(!local&&[...allowed].some(x=>!['https://dalil-tounes.com','https://app.dalil-tounes.com','https://appli.dalil-tounes.com'].includes(x)))throw Error('Wrong application origin');
 if(typeof publicKey!=='string'||!publicKey||typeof serviceKey!=='string'||!serviceKey||publicKey===serviceKey||allowed.size===0)throw Error('Explicit distinct credentials required');
 const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Type':'application/json; charset=utf-8'};
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 const denied=(code=403)=>reply(code,{error:'Operation indisponible ou refusee'});
 async function upstream(path,method,key,bearer,body){
  const res=await fetcher(project+path,{method,headers:{apikey:key,...(!local&&key===serviceKey&&serviceKey.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+bearer}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error('Upstream refused');return res.json();
 }
 return async function handle(req){
  if(!enabled)return denied(404);
  const u=new URL(req.url),m=/^\/api\/loyalty\/([a-z]+)$/.exec(u.pathname);
  if(req.method!=='POST'||!m||u.search||!allowed.has(u.origin)||req.headers.get('origin')!==u.origin||req.headers.get('content-type')!=='application/json')return denied();
  const op=m[1];if(!Object.hasOwn(shapes,op))return denied(404);
  let body;try{const reader=req.body?.getReader();if(!reader)return denied(400);const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return denied(413);}chunks.push(value);}body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return denied(400);}
  if(!valid(op,body))return denied(400);
  if(!local&&body.business!=='36f84b99-2c37-47d1-91ba-4c35cda8c1af')return denied(403);
  const pro=proOps.has(op),auth=req.headers.get('authorization');let bearer;
  if(pro){bearer=auth?.startsWith('Bearer ')?auth.slice(7):'';if(!jwt(bearer))return denied(401);
   try{const user=await upstream('/auth/v1/user','GET',publicKey,bearer);if(!uuid(user?.id)||user.is_anonymous===true)return denied(401);}catch{return denied(401);}
  }else if(auth!==null)return denied(400);
  const params={p_business:body.business,p_operation:op,p_token:body.token??null,p_action:body.action??null};
  if(pro){params.p_card=body.card??null;params.p_order=body.order??null;}
  try{let rpc=pro?'pro':'client',payload=params;
   if(op==='benefitlink'||op==='benefitrevoke'){rpc='benefit_link';payload={p_business:body.business,p_benefit:body.benefit,p_operation:op==='benefitlink'?'issue':'revoke'};}
   else if(op==='benefitread'){rpc='benefit_read';payload={p_business:body.business,p_token:body.token};}
   else if(op==='benefits'){rpc='benefits';payload={p_business:body.business,p_operation:body.action,p_reference:body.reference,p_kind:body.kind,p_label:body.label,p_contact:body.contact,p_order:body.order,p_program:body.program,p_units:body.units,p_after:body.after,p_confirm:body.confirmed};}
   else if(op==='statistics'){rpc='statistics';payload={p_business:body.business,p_from:body.from,p_to:body.to};}
   else if(op==='referral'){rpc='referral';payload={p_business:body.business,p_operation:body.action,p_reference:body.reference,p_referrer:body.referrer,p_referred:body.referred,p_confirm:body.confirmed};}
   else if(op==='commercial'){rpc='commercial';payload={p_business:body.business,p_operation:body.action,p_reference:body.reference,p_after:body.after,p_text:body.text,p_confirm:body.confirmed};}
   else if(op==='draft'){
    const check=await upstream('/rest/v1/rpc/dalil_loyalty_pilot_draft_check','POST',publicKey,bearer,{p_business:body.business,p_segment:body.segment,p_contacts:body.contacts});
    if(check!==true)return denied(409);
    // Existing SECURITY INVOKER communications RPC: user JWT, not service key. Draft only.
    const d=await upstream('/rest/v1/rpc/dalil_communications_create_draft','POST',publicKey,bearer,{p_id:body.reference,p_scope:body.business,p_title:body.title,p_body:body.message,p_channel:body.channel,p_purpose:'marketing',p_contact_ids:body.contacts,p_reminder_date:null});
    return reply(200,shape(op,d,body));
   }
   else if(op==='page'){rpc='page';payload={p_business:body.business,p_list:body.list,p_card:body.card,p_after:body.after};}
   else if(op==='create'){rpc='create_card';payload={p_business:body.business,p_request:body.request,p_program:body.program,p_label:body.label,p_mode:body.mode,p_target:body.target,p_step:body.step,p_points:body.points};}
   else if(Object.hasOwn(sourceOps,op)){rpc='sources';payload={p_business:body.business,p_operation:sourceOps[op],p_card:body.card??null,p_source:body.source??null,p_confirm:sourceWrites.has(op)};}
   const data=await upstream('/rest/v1/rpc/dalil_loyalty_pilot_'+rpc,'POST',pro?publicKey:serviceKey,pro?bearer:serviceKey,payload);if(data==null&&op!=='contact')return denied(404);return reply(200,shape(op,data,body));}catch{return denied(409);}
 };
}
