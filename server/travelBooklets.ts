import { createHmac, timingSafeEqual } from 'node:crypto';
import { validId, isUuid, stripeSessionMatches, stripePriceMatches, saleEnvironmentAllowed, safeAssetPath, receiptMime } from './carnets-policy.mjs';

const SLUG = 'route-des-ksour';
const BUCKET = 'dalil-travel-booklets';
const E = process.env;
class ApiError extends Error { constructor(public status:number, public code:string){super(code);} }
function json(body:unknown,status=200){return Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}
function fail(status:number,code:string):never {throw new ApiError(status,code);}
function config(){
  const url=E.TRAVEL_BOOKLETS_SUPABASE_URL||'';
  const anon=E.TRAVEL_BOOKLETS_SUPABASE_ANON_KEY||'';
  const service=E.TRAVEL_BOOKLETS_SUPABASE_SERVICE_ROLE_KEY||'';
  // Preview must never connect to the production Dalil Tounes project.
  if(E.VERCEL_ENV!=='production'&&url==='https://kmvjegbtroksjqaqliyv.supabase.co')return null;
  const publicKey=anon.startsWith('sb_publishable_')||anonJwt(anon,url);
  return E.TRAVEL_BOOKLETS_BACKEND_ENABLED==='true' && /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) && publicKey && service ? {url,anon,service}:null;
}
function anonJwt(key:string,url:string){
  try{
    const claims=JSON.parse(Buffer.from(key.split('.')[1]||'','base64url').toString('utf8'));
    return claims.role==='anon'&&claims.ref===new URL(url).hostname.split('.')[0];
  }catch{return false;}
}
function dbConfig(){const c=config();if(!c)fail(503,'backend_closed');return c;}
function stripeConfig(){
  const secret=E.TRAVEL_BOOKLETS_STRIPE_SECRET_KEY||'';
  const webhook=E.TRAVEL_BOOKLETS_STRIPE_WEBHOOK_SECRET||'';
  const account=E.TRAVEL_BOOKLETS_STRIPE_ACCOUNT_ID||'';
  const live=E.TRAVEL_BOOKLETS_STRIPE_MODE==='live';
  if(!['live','test'].includes(E.TRAVEL_BOOKLETS_STRIPE_MODE||'')||!(live?secret.startsWith('sk_live_'):/^(sk_test_|rk_test_|rkcs_)/.test(secret))||!webhook.startsWith('whsec_')||!validId(account,'acct_'))return null;
  if(live&&(E.VERCEL_ENV!=='production'||E.TRAVEL_BOOKLETS_LIVE_APPROVED!=='true'))return null;
  if(!live&&E.VERCEL_ENV==='production')return null;
  return {secret,webhook,account,live};
}
function bankConfig(){
  if(E.VERCEL_ENV!=='production'){
    return E.TRAVEL_BOOKLETS_TEST_TRANSFER_ENABLED==='true'&&saleEnvironmentAllowed(E)
      ? {beneficiary:'DALIL TOUNES — TEST / TEST ONLY',bank:'BIAT — TEST ONLY',rib:'TEST — AUCUN VIREMENT',d17:'TEST — AUCUN TRANSFERT'}
      : null;
  }
  const beneficiary=E.TRAVEL_BOOKLETS_BANK_BENEFICIARY?.trim(),bank=E.TRAVEL_BOOKLETS_BANK_NAME?.trim(),rib=E.TRAVEL_BOOKLETS_BANK_RIB?.trim();
  const d17=E.TRAVEL_BOOKLETS_D17_NUMBER?.trim();
  return beneficiary&&bank&&rib?{beneficiary,bank,rib,d17}:null;
}
async function auth(req:Request){
  const c=dbConfig(),token=req.headers.get('authorization')||'';
  if(!/^Bearer [^\s]+$/.test(token))fail(401,'login_required');
  const r=await fetch(c.url+'/auth/v1/user',{headers:{apikey:c.anon,Authorization:token},cache:'no-store'});
  if(!r.ok)fail(401,'login_required');
  const u=await r.json();
  if(!isUuid(u.id)||u.is_anonymous===true||!u.email_confirmed_at||typeof u.email!=='string')fail(403,'verified_account_required');
  return {id:u.id as string,email:u.email as string,token};
}
async function admin(user:{id:string,token:string}){
  const c=dbConfig();
  const r=await fetch(c.url+'/rest/v1/rpc/dalil_registration_is_admin',{method:'POST',headers:{apikey:c.anon,Authorization:user.token,'Content-Type':'application/json'},body:'{}',cache:'no-store'});
  if(!r.ok||(await r.json())!==true)fail(403,'admin_required');
}
async function db(path:string,body?:unknown){
  const c=dbConfig();
  const r=await fetch(c.url+'/rest/v1/'+path,{method:body===undefined?'GET':'POST',headers:{apikey:c.service,Authorization:'Bearer '+c.service,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'});
  if(!r.ok){const e=await r.json().catch(()=>({}));if(['sales_closed','existing_pending_order','order_not_pending','payment_mismatch','edition_missing','session_conflict','transfer_reference_conflict','duplicate_payment_conflict','receipt_order_unavailable','receipt_required'].includes(e.message)||e.code==='23505')fail(409,'order_conflict');fail(503,'database_unavailable');}
  return await r.json();
}
function query(table:string,params:Record<string,string>){return table+'?'+new URLSearchParams(params).toString();}
async function rpc(name:string,args:Record<string,unknown>){const data=await db('rpc/'+name,args);return Array.isArray(data)?data[0]:data;}
async function catalog(){return (await db(query('dalil_booklet_catalog',{slug:'eq.'+SLUG,select:'*',limit:'1'})))[0];}
async function findOrder(id:string){return (await db(query('dalil_booklet_orders',{id:'eq.'+id,select:'*',limit:'1'})))[0];}
async function readiness(){
  if(!config())return {backend:false,stripe:false,transfer:false};
  const c=await catalog();
  if(!c)return {backend:false,stripe:false,transfer:false};
  const editions=await db(query('dalil_booklet_editions',{slug:'eq.'+SLUG,available:'eq.true',published_at:'lte.'+new Date().toISOString(),select:'id',limit:'1'}));
  const open=saleEnvironmentAllowed(E)&&c.sales_enabled===true&&editions.length>0;
  const taxMode=E.TRAVEL_BOOKLETS_STRIPE_TAX_MODE;
  const stripe=!!(open&&c.stripe_enabled&&c.stripe_price_id&&stripeConfig()&&['inclusive_automatic','confirmed_manual'].includes(taxMode||''));
  const transfer=!!(open&&c.transfer_enabled&&bankConfig());
  const testMode=E.VERCEL_ENV!=='production';
  return {backend:true,stripe,transfer,testMode,authOrigin:dbConfig().url,
    ...(testMode&&E.TRAVEL_BOOKLETS_PREVIEW_TEST_ENABLED==='true'?{authKey:dbConfig().anon}:{})};
}
async function stripeFetch(path:string,body?:URLSearchParams,idempotencyKey?:string){
  const s=stripeConfig();if(!s)fail(503,'stripe_closed');
  const headers:Record<string,string>={Authorization:'Bearer '+s.secret,'Stripe-Version':'2026-09-30.endive'};
  if(body)headers['Content-Type']='application/x-www-form-urlencoded';
  if(idempotencyKey)headers['Idempotency-Key']=idempotencyKey;
  const r=await fetch('https://api.stripe.com/v1/'+path,{method:body?'POST':'GET',headers,body,cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!r.ok)fail(502,'stripe_unavailable');
  return await r.json();
}
async function verifyStripeAccount(){
  const s=stripeConfig();if(!s)fail(503,'stripe_closed');
  const a=await stripeFetch('account');
  if(a.id!==s.account)fail(503,'stripe_account_mismatch');
  return s;
}
async function stripeSession(id:string){if(!validId(id,'cs_'))fail(400,'invalid_session');return stripeFetch('checkout/sessions/'+encodeURIComponent(id)+'?expand%5B%5D=line_items.data.price');}
function returnOrigin(){
  const origin=E.TRAVEL_BOOKLETS_RETURN_ORIGIN||'';
  const allowed=E.VERCEL_ENV==='production'?['https://dalil-tounes.com','https://appli.dalil-tounes.com']:[];
  if(E.VERCEL_ENV!=='production'&&E.VERCEL_URL)allowed.push('https://'+E.VERCEL_URL);
  if(!allowed.includes(origin))fail(503,'return_origin_not_configured');
  return origin;
}
function publicOrder(o:any){return {id:o.id,slug:o.slug,method:o.method,amount:o.amount,currency:o.currency,status:o.status,created_at:o.created_at,paid_at:o.paid_at,updates_until:o.updates_until};}
async function checkout(req:Request,user:{id:string,email:string}){
  const payload=await req.json().catch(()=>null);
  const method=payload?.method;
  if(method!=='stripe'&&method!=='transfer')fail(400,'invalid_method');
  const ready=await readiness();
  if(!(method==='stripe'?ready.stripe:ready.transfer))fail(503,'sales_closed');
  const o=await rpc('dalil_booklet_create_order',{p_user_id:user.id,p_slug:SLUG,p_method:method});
  if(!o||o.user_id!==user.id||o.slug!==SLUG||!isUuid(o.id))fail(503,'invalid_order');
  if(o.status==='paid')return json({order:publicOrder(o)});
  if(o.status!=='pending'||o.method!==method)fail(409,'order_conflict');
  if(method==='transfer'){
    const bank=bankConfig();if(!bank)fail(503,'transfer_closed');
    if(o.amount!==9900||o.currency!=='tnd')fail(409,'price_mismatch');
    return json({order:publicOrder(o),bank,reference:o.id});
  }
  const s=await verifyStripeAccount();
  if(o.amount!==490||o.currency!=='eur'||!validId(o.stripe_price_id,'price_'))fail(409,'price_mismatch');
  const price=await stripeFetch('prices/'+encodeURIComponent(o.stripe_price_id));
  if(!stripePriceMatches(price,o,s.live))fail(409,'price_mismatch');
  if(E.TRAVEL_BOOKLETS_STRIPE_TAX_MODE==='inclusive_automatic'&&price.tax_behavior!=='inclusive')fail(409,'tax_price_mismatch');
  if(o.stripe_session_id){
    const existing=await stripeSession(o.stripe_session_id);
    if(existing.client_reference_id!==o.id||existing.livemode!==s.live||existing.metadata?.dalil_booklet_order_id!==o.id)fail(409,'session_mismatch');
    if(existing.status==='expired'){await rpc('dalil_booklet_cancel_pending',{p_order_id:o.id,p_session_id:existing.id});fail(409,'expired_retry');}
    if(existing.status==='complete')return json({order:publicOrder(o),awaitingConfirmation:true});
    if(existing.status==='open'&&typeof existing.url==='string'&&existing.url.startsWith('https://checkout.stripe.com/'))return json({order:publicOrder(o),url:existing.url});
    fail(409,'session_unavailable');
  }
  const created=Date.parse(o.created_at);
  if(!Number.isFinite(created)||Date.now()-created>60*60*1000)fail(409,'order_requires_review');
  const origin=returnOrigin();
  const form=new URLSearchParams({
    mode:'payment','line_items[0][price]':o.stripe_price_id,'line_items[0][quantity]':'1',
    'allowed_payment_method_types[0]':'card','automatic_tax[enabled]':E.TRAVEL_BOOKLETS_STRIPE_TAX_MODE==='inclusive_automatic'?'true':'false',
    'adaptive_pricing[enabled]':'false',
    customer_email:user.email,client_reference_id:o.id,
    'metadata[dalil_booklet_order_id]':o.id,'metadata[dalil_booklet_slug]':SLUG,
    'payment_intent_data[metadata][dalil_booklet_order_id]':o.id,
    'payment_intent_data[metadata][dalil_booklet_slug]':SLUG,
    success_url:origin+'/carnets-de-voyage/mes-carnets?payment=return',
    cancel_url:origin+'/carnets-de-voyage/achat?payment=cancelled',
    expires_at:String(Math.floor(created/1000)+7200)
  });
  const session=await stripeFetch('checkout/sessions',form,'dalil-booklet-'+o.id);
  if(!validId(session.id,'cs_')||session.livemode!==s.live||typeof session.url!=='string'||!session.url.startsWith('https://checkout.stripe.com/'))fail(502,'invalid_checkout');
  await rpc('dalil_booklet_attach_stripe',{p_order_id:o.id,p_session_id:session.id});
  return json({order:publicOrder(o),url:session.url});
}
async function file(req:Request,user:{id:string}){
  const format=new URL(req.url).searchParams.get('format');
  if(format!=='pdf'&&format!=='html')fail(400,'invalid_format');
  const e=await rpc('dalil_booklet_eligible_file',{p_user_id:user.id,p_slug:SLUG});
  if(!e)fail(403,'purchase_required');
  const path=format==='pdf'?e.pdf_path:e.html_path;
  if(!safeAssetPath(path,format))fail(503,'invalid_asset');
  const c=dbConfig();
  const r=await fetch(c.url+'/storage/v1/object/authenticated/'+BUCKET+'/'+path.split('/').map(encodeURIComponent).join('/'),{headers:{apikey:c.service,Authorization:'Bearer '+c.service},cache:'no-store'});
  if(!r.ok)fail(503,'file_unavailable');
  const buffer=await r.arrayBuffer();
  if(buffer.byteLength===0||buffer.byteLength>4000000)fail(503,'invalid_asset');
  if(format==='pdf'&&new TextDecoder().decode(buffer.slice(0,5))!=='%PDF-')fail(503,'invalid_asset');
  if(format==='html'&&!/^\s*(?:<!doctype html>|<html\b)/i.test(new TextDecoder().decode(buffer.slice(0,512))))fail(503,'invalid_asset');
  return new Response(buffer,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="Dalil-Tounes-route-des-ksour.'+format+'"','Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'X-Robots-Tag':'noindex, nofollow'}});
}
async function orderReceipt(orderId:string,withContent=false){
  return (await db(query('dalil_booklet_receipts',{order_id:'eq.'+orderId,
    select:withContent?'channel,mime_type,content,submitted_at':'channel,submitted_at',limit:'1'})))[0]??null;
}
async function submitReceipt(req:Request,user:{id:string}){
  const params=new URL(req.url).searchParams;
  const orderId=params.get('order'),channel=params.get('channel');
  if(!isUuid(orderId)||(channel!=='biat'&&channel!=='d17'))fail(400,'invalid_receipt');
  const o=await findOrder(orderId as string);
  if(!o||o.user_id!==user.id||o.slug!==SLUG||o.method!=='transfer'||o.status!=='pending')fail(404,'receipt_order_unavailable');
  if(await orderReceipt(o.id))return json({submitted:true});
  if(channel==='d17'&&!bankConfig()?.d17)fail(400,'invalid_receipt');
  const cap=1500000;
  if(Number(req.headers.get('content-length'))>cap)fail(413,'receipt_too_large');
  const reader=req.body?.getReader();
  if(!reader)fail(400,'invalid_receipt');
  const chunks:Uint8Array[]=[];
  let size=0;
  while(true){
    const chunk=await reader.read();
    if(chunk.done)break;
    size+=chunk.value.byteLength;
    if(size>cap){await reader.cancel();fail(413,'receipt_too_large');}
    chunks.push(chunk.value);
  }
  const bytes=Buffer.concat(chunks,size),mime=receiptMime(bytes);
  if(!mime||mime!==req.headers.get('content-type'))fail(415,'invalid_receipt_type');
  await rpc('dalil_booklet_submit_receipt',{p_user_id:user.id,p_order_id:o.id,p_channel:channel,
    p_mime_type:mime,p_content:'\\x'+bytes.toString('hex')});
  return json({submitted:true});
}
async function downloadReceipt(req:Request,user:{id:string,token:string}){
  await admin(user);
  const orderId=new URL(req.url).searchParams.get('order');
  if(!isUuid(orderId))fail(400,'invalid_receipt');
  const o=await findOrder(orderId as string);
  if(!o||o.slug!==SLUG||o.method!=='transfer')fail(404,'receipt_unavailable');
  const receipt=await orderReceipt(o.id,true);
  if(!receipt||typeof receipt.content!=='string'||!/^\\x[0-9a-f]{16,3000000}$/i.test(receipt.content))fail(404,'receipt_unavailable');
  const bytes=Buffer.from(receipt.content.slice(2),'hex');
  const mime=receiptMime(bytes);
  if(!mime||mime!==receipt.mime_type)fail(503,'invalid_receipt_type');
  const ext=mime==='application/pdf'?'pdf':mime==='image/png'?'png':'jpg';
  return new Response(new Uint8Array(bytes),{headers:{
    'Content-Type':mime,'Content-Disposition':'attachment; filename="justificatif.'+ext+'"',
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'
  }});
}
function transferEmailConfig(){
  const apiKey=E.TRAVEL_BOOKLETS_EMAIL_API_KEY?.trim();
  const from=E.TRAVEL_BOOKLETS_EMAIL_FROM?.trim();
  if(E.VERCEL_ENV!=='production'||E.TRAVEL_BOOKLETS_TRANSFER_EMAIL_ENABLED!=='true'||!apiKey||!from)return null;
  return {apiKey,from};
}
async function notifyTransfer(orderId:string){
  const cfg=transferEmailConfig();
  if(!cfg)return 'disabled';
  try{
    const o=await rpc('dalil_booklet_transfer_email',{p_order_id:orderId,p_provider_id:null});
    if(o?.email_sent_at)return 'sent';
    const start=Date.parse(o?.email_first_attempt_at||'');
    if(!isUuid(o?.user_id)||!Number.isFinite(start)||Date.now()-start>=23*60*60*1000)return 'review';
    const c=dbConfig();
    const account=await fetch(c.url+'/auth/v1/admin/users/'+o.user_id,{
      headers:{apikey:c.service,Authorization:'Bearer '+c.service},cache:'no-store',signal:AbortSignal.timeout(5000)
    });
    if(!account.ok)return 'pending';
    const recipient=await account.json();
    if(recipient.id!==o.user_id||!recipient.email_confirmed_at||typeof recipient.email!=='string')return 'review';
    const url='https://dalil-tounes.com/carnets-de-voyage/mes-carnets';
    const result=await fetch('https://api.resend.com/emails',{
      method:'POST',headers:{Authorization:'Bearer '+cfg.apiKey,'Content-Type':'application/json',
        'Idempotency-Key':'dalil-carnet-virement/'+o.id},signal:AbortSignal.timeout(5000),
      body:JSON.stringify({from:cfg.from,to:[recipient.email],subject:'Dalil Tounes · Votre carnet est disponible | دليلك متاح',
        text:'Votre paiement a été confirmé. Téléchargez La route des ksour dans Mes carnets : '+url+
        '\n\nتم تأكيد الدفع. يمكنك تنزيل دليل طريق القصور من صفحة دفاتري: '+url})
    });
    if(!result.ok)return 'pending';
    const delivery=await result.json();
    if(typeof delivery.id!=='string'||!delivery.id)return 'pending';
    await rpc('dalil_booklet_transfer_email',{p_order_id:orderId,p_provider_id:delivery.id});
    return 'sent';
  }catch{return 'pending';}
}
async function approveTransfer(req:Request,user:{id:string,token:string}){
  await admin(user);
  const b=await req.json().catch(()=>null);
  if(!b||!isUuid(b.orderId)||b.amount!==9900||typeof b.bankReference!=='string'||b.confirmedReceived!==true)fail(400,'invalid_confirmation');
  const reference=b.bankReference.trim().toUpperCase();
  if(reference.length<6||reference.length>120||!/^[A-Z0-9 /_.-]+$/.test(reference))fail(400,'invalid_bank_reference');
  const o=await findOrder(b.orderId);
  if(!o||o.slug!==SLUG||o.method!=='transfer'||o.amount!==9900||o.currency!=='tnd')fail(409,'order_conflict');
  const paid=await rpc('dalil_booklet_mark_paid',{p_order_id:o.id,p_method:'transfer',p_amount:9900,p_currency:'tnd',p_reference:reference,p_payment_intent:null,p_actor:user.id,p_paid_at:new Date().toISOString(),p_event_id:null});
  return json({order:publicOrder(paid),notification:await notifyTransfer(o.id)});
}
export async function handleTravelBooklets(req:Request){
  try{
    const action=new URL(req.url).searchParams.get('action')||'config';
    if(action==='config'&&req.method==='GET'){
      try{return json(await readiness());}catch{return json({backend:false,stripe:false,transfer:false,unavailable:true});}
    }
    const u=await auth(req);
    if(action==='checkout'&&req.method==='POST')return await checkout(req,u);
    if(action==='file'&&req.method==='GET')return await file(req,u);
    if(action==='submit-receipt'&&req.method==='POST')return await submitReceipt(req,u);
    if(action==='admin-receipt'&&req.method==='GET')return await downloadReceipt(req,u);
    if(action==='list'&&req.method==='GET'){
      const rows=await db(query('dalil_booklet_orders',{user_id:'eq.'+u.id,slug:'eq.'+SLUG,select:'id,slug,method,amount,currency,status,created_at,paid_at,updates_until',order:'created_at.desc',limit:'50'}));
      const receipts=rows.filter((o:any)=>o.method==='transfer'&&o.status==='pending');
      const ids=receipts.map((o:any)=>o.id);
      const submitted=ids.length?await db(query('dalil_booklet_receipts',{order_id:'in.('+ids.join(',')+')',select:'order_id,channel,submitted_at'})):[];
      const byId=new Map(submitted.map((r:any)=>[r.order_id,r]));
      return json({orders:rows.map((o:any)=>({...o,receipt:byId.get(o.id)??null})),d17:!!bankConfig()?.d17});
    }
    if(action==='admin-list'&&req.method==='GET'){
      await admin(u);
      const rows=await db(query('dalil_booklet_orders',{slug:'eq.'+SLUG,method:'eq.transfer',status:'eq.pending',
        select:'id,slug,method,amount,currency,status,created_at,receipt:dalil_booklet_receipts!inner(channel,submitted_at)',
        order:'created_at.asc,id.asc',limit:'100'}));
      return json({orders:rows});
    }
    if(action==='admin-status'&&req.method==='GET'){
      try{await admin(u);return json({admin:true});}
      catch(e){if(e instanceof ApiError&&e.status===403)return json({admin:false});throw e;}
    }
    if(action==='admin-notifications'&&req.method==='GET'){
      await admin(u);
      if(!transferEmailConfig())return json({orders:[]});
      const rows=await db(query('dalil_booklet_orders',{slug:'eq.'+SLUG,method:'eq.transfer',status:'eq.paid',
        email_sent_at:'is.null',select:'id,paid_at,email_first_attempt_at',
        order:'paid_at.desc,id.desc',limit:'100'}));
      return json({orders:rows.map((o:any)=>({id:o.id,paid_at:o.paid_at,
        retryable:!o.email_first_attempt_at||Date.now()-Date.parse(o.email_first_attempt_at)<23*60*60*1000}))});
    }
    if(action==='admin-retry-notification'&&req.method==='POST'){
      await admin(u);
      const b=await req.json().catch(()=>null);
      if(!isUuid(b?.orderId))fail(400,'invalid_confirmation');
      const o=await findOrder(b.orderId);
      if(!o||o.slug!==SLUG||o.method!=='transfer'||o.status!=='paid')fail(404,'unknown_order');
      return json({notification:await notifyTransfer(o.id)});
    }
    if(action==='admin-confirm'&&req.method==='POST')return await approveTransfer(req,u);
    fail(405,'method_not_allowed');
  }catch(e){if(e instanceof ApiError)return json({error:e.code},e.status);return json({error:'service_unavailable'},503);}
}
function verifiedEvent(raw:string,signature:string,secret:string){
  const chunks=signature.split(',').map(p=>p.split('='));
  const t=chunks.find(x=>x[0]==='t')?.[1];
  if(!t||!/^\d{1,15}$/.test(t)||Math.abs(Date.now()/1000-Number(t))>300)fail(400,'invalid_signature');
  const h=createHmac('sha256',secret).update(t+'.'+raw).digest();
  const valid=chunks.filter(x=>x[0]==='v1'&&/^[a-f0-9]{64}$/i.test(x[1]||'')).some(x=>timingSafeEqual(h,Buffer.from(x[1],'hex')));
  if(!valid)fail(400,'invalid_signature');
  return JSON.parse(raw);
}
export async function handleTravelBookletWebhook(req:Request){
  try{
    if(req.method!=='POST')fail(405,'method_not_allowed');
    const s=stripeConfig();if(!config()||!s)fail(503,'webhook_closed');
    const raw=await req.text();if(raw.length>1048576)fail(413,'payload_too_large');
    const event=verifiedEvent(raw,req.headers.get('stripe-signature')||'',s.webhook);
    if(!validId(event.id,'evt_')||event.livemode!==s.live||(event.account&&event.account!==s.account))fail(400,'event_mismatch');
    const obj=event.data?.object;
    if(!obj)return json({received:true,ignored:true});
    if(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.expired'].includes(event.type)){
      if(!validId(obj.id,'cs_'))fail(400,'invalid_session');
      // Ignore other products before making a Stripe request. Metadata is trusted only after signature validation.
      const id=obj.metadata?.dalil_booklet_order_id;
      if(!isUuid(id)||obj.metadata?.dalil_booklet_slug!==SLUG)return json({received:true,ignored:true});
      await verifyStripeAccount();
      const session=await stripeSession(obj.id);
      const o=await findOrder(id);
      if(!o||o.method!=='stripe'||o.slug!==SLUG)fail(409,'unknown_order');
      if(event.type==='checkout.session.expired'){
        if(session.status!=='expired'||session.client_reference_id!==o.id||session.metadata?.dalil_booklet_order_id!==o.id||session.metadata?.dalil_booklet_slug!==SLUG||session.livemode!==s.live)fail(409,'session_mismatch');
        await rpc('dalil_booklet_cancel_pending',{p_order_id:o.id,p_session_id:session.id});
        return json({received:true});
      }
      if(session.payment_status!=='paid')return json({received:true,pending:true});
      if(!stripeSessionMatches(session,o,s.live))fail(409,'payment_mismatch');
      const pi=typeof session.payment_intent==='string'?session.payment_intent:session.payment_intent.id;
      // Use the successful Stripe event timestamp; retries do not extend entitlement.
      const paidAt=new Date(Number(event.created)*1000);
      if(!Number.isFinite(paidAt.getTime()))fail(400,'invalid_event_time');
      await rpc('dalil_booklet_mark_paid',{p_order_id:o.id,p_method:'stripe',p_amount:o.amount,p_currency:o.currency,p_reference:session.id,p_payment_intent:pi,p_actor:null,p_paid_at:paidAt.toISOString(),p_event_id:event.id});
      return json({received:true});
    }
    if(event.type==='charge.refunded'||event.type==='charge.dispute.created'){
      const chargeId=event.type==='charge.refunded'?obj.id:obj.charge;
      if(!validId(chargeId,'ch_'))return json({received:true,ignored:true});
      await verifyStripeAccount();
      const charge=await stripeFetch('charges/'+encodeURIComponent(chargeId));
      if(!validId(charge.payment_intent,'pi_'))return json({received:true,ignored:true});
      const pi=await stripeFetch('payment_intents/'+encodeURIComponent(charge.payment_intent));
      if(pi.metadata?.dalil_booklet_slug!==SLUG||!isUuid(pi.metadata?.dalil_booklet_order_id))return json({received:true,ignored:true});
      if(event.type==='charge.refunded'&&!(Number(charge.amount_refunded)>0))return json({received:true,ignored:true});
      await rpc('dalil_booklet_revoke_stripe',{p_payment_intent:charge.payment_intent,p_reason:event.type==='charge.refunded'?'refunded':'disputed',p_event_id:event.id});
      return json({received:true});
    }
    return json({received:true,ignored:true});
  }catch(e){if(e instanceof ApiError)return json({error:e.code},e.status);return json({error:'webhook_error'},503);}
}
