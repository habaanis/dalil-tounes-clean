// Candidate server-only gateway. Not imported by the website, not deployed.
// auth: trusted Supabase Auth client (getUser(token)); db: trusted parameterized
// SQL adapter limited to the private recipe functions. Never accept either from a client.
import {endpointAllowed} from './opportunites-commerciales-push-worker.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const text=(v,max,optional=false)=>{
  if(optional&&(v===undefined||v===null||v===''))return '';
  if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw new Error('invalid_input');
  return v.trim();
};
const uuid=v=>{if(typeof v!=='string'||!UUID.test(v))throw new Error('invalid_input');return v;};
const scope=v=>text(v,200);
const endpoint=v=>{if(!endpointAllowed(v))throw Error('invalid_input');return v;};
const pushKey=(v,length)=>{if(typeof v!=='string'||v.length!==length||!/^[A-Za-z0-9_-]+$/.test(v))throw Error('invalid_input');return v;};
const boolean=v=>{if(typeof v!=='boolean')throw new Error('invalid_input');return v;};
const oneOf=(v,allowed)=>{if(!allowed.includes(v))throw new Error('invalid_input');return v;};
const amount=v=>{if(v===null||v===undefined||v==='')return null;if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>999999999)throw new Error('invalid_input');return v;};
const date=v=>{
  if(v===null||v===undefined||v==='')return null;
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))throw new Error('invalid_input');
  const d=new Date(v+'T00:00:00Z');
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw new Error('invalid_input');
  return v;
};
const reasons=['invalid_contact','suspected_fraud','platform_error','quote_refused','no_reply','other'];
const decisionReasons=['confirmed_fraud','invalid_contact','platform_error','quote_refused','no_reply','other'];
const allowedSubmit=['source','requester_kind','title','description','category','governorate','city','urgency','deadline','budget_min','budget_max','name','company','phone','whatsapp','email','consent'];
const spec={
 release_status:{fields:['scope_id'],sql:'select public.dalil_opportunities_release_dispatch(\'release_status\',jsonb_build_array($1::uuid,$2::text)) as result',params:b=>[scope(b.scope_id)]},
 admin_snapshot:{fields:[],sql:'select public.dalil_opportunities_release_dispatch(\'admin_snapshot\',jsonb_build_array($1::uuid)) as result',params:()=>[]},
 balance:{fields:['scope_id'],sql:'select dalil_opportunities_pilot.credit_balance($1::uuid,$2::text) as result',params:b=>[scope(b.scope_id)]},
 list:{fields:['scope_id'],sql:'select request_id,title,description,category,governorate,city,urgency,deadline,budget_min,budget_max,expires_at,slots_used,unlock_status from dalil_opportunities_pilot.list_opportunities($1::uuid,$2::text)',params:b=>[scope(b.scope_id)]},
 notifications:{fields:['scope_id'],sql:'select request_id,category,governorate,city,urgency,invited_at,read_at,expires_at from dalil_opportunities_pilot.list_notifications($1::uuid,$2::text)',params:b=>[scope(b.scope_id)]},
 mark_notification_read:{fields:['request_id','scope_id'],sql:'select dalil_opportunities_pilot.mark_notification_read($1::uuid,$2::uuid,$3::text) as result',params:b=>[uuid(b.request_id),scope(b.scope_id)]},
 push_config:{fields:['scope_id'],sql:'select dalil_opportunities_pilot.push_config($1::uuid,$2::text) as result',params:b=>[scope(b.scope_id)]},
 push_status:{fields:['scope_id','endpoint'],sql:'select dalil_opportunities_pilot.push_status($1::uuid,$2::text,$3::text) as result',params:b=>[scope(b.scope_id),endpoint(b.endpoint)]},
 push_subscribe:{fields:['scope_id','endpoint','p256dh','auth','language','consent'],sql:'select dalil_opportunities_pilot.push_subscribe($1::uuid,$2::text,$3::text,$4::text,$5::text,$6::text,$7::boolean) as result',params:b=>[scope(b.scope_id),endpoint(b.endpoint),pushKey(b.p256dh,87),pushKey(b.auth,22),oneOf(b.language,['fr','ar','en','it','ru']),boolean(b.consent)]},
 push_unsubscribe:{fields:['scope_id','endpoint'],sql:'select dalil_opportunities_pilot.push_unsubscribe($1::uuid,$2::text,$3::text) as result',params:b=>[scope(b.scope_id),endpoint(b.endpoint)]},
 unlock:{fields:['request_id','scope_id'],sql:'select dalil_opportunities_pilot.unlock($1::uuid,$2::uuid,$3::text) as result',params:b=>[uuid(b.request_id),scope(b.scope_id)]},
 report:{fields:['request_id','scope_id','reason'],sql:'select dalil_opportunities_pilot.report($1::uuid,$2::uuid,$3::text,$4::text) as result',params:b=>[uuid(b.request_id),scope(b.scope_id),oneOf(b.reason,reasons)]},
 enroll:{fields:['scope_id','consent'],sql:'select dalil_opportunities_pilot.enroll($1::uuid,$2::text,$3::boolean) as result',params:b=>[scope(b.scope_id),boolean(b.consent)]},
 set_enrollment:{fields:['scope_id','enabled','consent'],sql:'select dalil_opportunities_pilot.set_enrollment($1::uuid,$2::text,$3::boolean,$4::boolean) as result',params:b=>[scope(b.scope_id),boolean(b.enabled),boolean(b.consent)]},
 approve:{fields:['request_id','scope_ids'],sql:'select dalil_opportunities_pilot.approve($1::uuid,$2::uuid,$3::text[]) as result',params:b=>{
  if(!Array.isArray(b.scope_ids)||b.scope_ids.length>10)throw new Error('invalid_input');
  return [uuid(b.request_id),[...new Set(b.scope_ids.map(scope))]];
 }},
 submit:{fields:allowedSubmit,sql:'select dalil_opportunities_pilot.submit($1::uuid,$2::text,$3::text,$4::text,$5::text,$6::text,$7::text,$8::text,$9::text,$10::date,$11::numeric,$12::numeric,$13::text,$14::text,$15::text,$16::text,$17::text,$18::boolean) as result',params:b=>[
  oneOf(b.source,['site','app','phone','whatsapp']),oneOf(b.requester_kind,['individual','company']),
  text(b.title,150),text(b.description,2000),text(b.category,150),text(b.governorate,100),text(b.city,100),oneOf(b.urgency,['urgent','normal','low']),date(b.deadline),amount(b.budget_min),amount(b.budget_max),text(b.name,150),text(b.company,150,true),text(b.phone,40),text(b.whatsapp,40,true),text(b.email,254,true),boolean(b.consent)
 ]},
 decide_report:{fields:['report_id','verified','reason','verification_note'],sql:'select dalil_opportunities_pilot.decide_report($1::uuid,$2::uuid,$3::boolean,$4::text,$5::text) as result',params:b=>[uuid(b.report_id),boolean(b.verified),oneOf(b.reason,decisionReasons),text(b.verification_note,500,true)]},
 close_request:{fields:['request_id','withdraw_consent'],sql:'select dalil_opportunities_pilot.close_request($1::uuid,$2::uuid,$3::boolean) as result',params:b=>[uuid(b.request_id),boolean(b.withdraw_consent)]}
};
const listFields=['request_id','title','description','category','governorate','city','urgency','deadline','budget_min','budget_max','expires_at','slots_used','unlock_status'];
const notificationFields=['request_id','category','governorate','city','urgency','invited_at','read_at','expires_at'];
const response=(status,code,data)=>({status,body:data===undefined?{code}:{code,data}});
const knownErrors={
 self_contact:409,forbidden:403,ineligible:403,ineligible_invitation:403,pilot_disabled:503,unavailable:409,full:409,insufficient:409,duplicate:409,
 consent_required:400,invalid_phone:400,company_required:400,private_text:400,too_many_invitations:400,verification_note_required:400,push_disabled:503,device_conflict:409,invalid_device:400,device_limit:409
};
const safeResults=['enrolled','already_enrolled','updated','approved','unlocked','already_unlocked','refunded','reported','already_reported','rejected','withdrawn','closed','pending','read','already_read','subscribed','already_subscribed','unsubscribed'];
export async function handlePilotAction({auth,db},authorization,body){
 // No HTTP endpoint yet. The future handler must enforce POST, body-size/rate
 // limits, no-store, same-origin policy and safe logs before calling this adapter.
 const match=typeof authorization==='string'&&authorization.length<=8200?/^Bearer ([^\s]+)$/i.exec(authorization):null;
 if(!match)return response(401,'authentication_required');
 let user;
 try{
   const result=await auth.getUser(match[1]);
   if(result.error)return response(401,'authentication_required');
   user=result.data?.user;
 }catch{return response(401,'authentication_required');}
 if(!user||user.is_anonymous!==false||typeof user.id!=='string'||!UUID.test(user.id))return response(401,'authentication_required');
 // actor always derives from verified Auth. Reject all unexpected fields, including actor/user_id.
 let action,chosen,params;
 try{
   if(!isObject(body)||typeof body.action!=='string'||!Object.prototype.hasOwnProperty.call(spec,body.action))throw new Error('invalid_input');
   action=body.action;chosen=spec[action];
   if(Object.keys(body).some(key=>key!=='action'&&!chosen.fields.includes(key)))throw new Error('invalid_input');
   params=chosen.params(body);
 }catch{return response(400,'invalid_input');}
 try{
   const query=await db.query(chosen.sql,[user.id,...params],action);
   const rows=query?.rows;
   if(!Array.isArray(rows))return response(500,'internal_error');
   if(action==='list'||action==='notifications'){
     const fields=action==='list'?listFields:notificationFields;
     return response(200,'ok',rows.map(row=>Object.fromEntries(fields.map(key=>[key,row[key]]))));
   }
   if(rows.length!==1)return response(500,'internal_error');
   const value=rows[0].result;
   if(action==='release_status'){
     if(!value||typeof value.enabled!=='boolean'||typeof value.enrolled!=='boolean')return response(500,'internal_error');
     return response(200,'ok',{enabled:value.enabled,enrolled:value.enrolled});
   }else if(action==='admin_snapshot'){
     if(!value||typeof value.enabled!=='boolean'||typeof value.enrolled!=='boolean'||typeof value.scope_id!=='string'||!Array.isArray(value.requests)||!Array.isArray(value.reports))return response(500,'internal_error');
     const pick=(row,fields)=>Object.fromEntries(fields.map(key=>[key,row[key]]));
     return response(200,'ok',{enabled:value.enabled,enrolled:value.enrolled,scope_id:value.scope_id,
       requests:value.requests.map(row=>pick(row,['id','title','category','city','governorate','status','urgency','created_at','expires_at'])),
       reports:value.reports.map(row=>pick(row,['id','request_id','reason','status','reported_at']))});
   }else if(action==='balance'){
     if(!Number.isInteger(value)||value<0)return response(500,'internal_error');
   }else if(action==='push_config'){
     if(!value||typeof value.enabled!=='boolean')return response(500,'internal_error');
     if(value.enabled&& (typeof value.publicKey!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(value.publicKey)))return response(500,'internal_error');
     return response(200,'ok',value.enabled?{enabled:true,publicKey:value.publicKey}:{enabled:false});
   }else if(action==='push_status'){
     if(typeof value!=='boolean')return response(500,'internal_error');
   }else if(action==='submit'){
     if(typeof value!=='string'||!UUID.test(value))return response(500,'internal_error');
   }else if(!safeResults.includes(value))return response(500,'internal_error');
   return response(200,'ok',value);
 }catch(error){
   // Never propagate database error detail, SQL strings, tokens or contact data.
   if(typeof error?.message==='string'&&Object.prototype.hasOwnProperty.call(knownErrors,error.message))return response(knownErrors[error.message],error.message);
   if(['22001','22003','22P02','23502','23514'].includes(error?.code))return response(400,'invalid_input');
   return response(500,'internal_error');
 }
}
