// Temporary read-only diagnostic; expose only validated, non-sensitive results.
const origin='https://dalil-tounes.com';
const expiry=Date.parse('2026-12-15T23:00:00Z');
const reasons=new Set(['configuration_missing','authentication_failed','permission_denied','resource_not_found','invalid_query','rate_limited','invalid_response','provider_error','ok','network_or_response_error']);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const status=v=>v==='confirmed'||v==='unconfirmed';
export function readinessAvailable(site,now){return site===origin&&Number.isFinite(now)&&now<expiry;}
export function sanitizeReadiness(data){
 if(!object(data)||data.ok!==true||data.readOnly!==true)return null;
 const t=data.transport,a=data.airtableDiagnostic;
 if(!object(t)||!object(a)||!status(t.database)||!status(t.airtable)||t.resend!=='not_tested'||t.vaultMatch!=='not_tested'||t.workerInvocation!=='not_tested')return null;
 if(typeof a.baseMatches!=='boolean'||!(a.airtableHttp===null||(Number.isInteger(a.airtableHttp)&&a.airtableHttp>=100&&a.airtableHttp<=599))||!reasons.has(a.airtableReason))return null;
 if((t.airtable==='confirmed')!==(a.airtableReason==='ok')||(a.airtableReason==='ok'&&!(a.airtableHttp>=200&&a.airtableHttp<300)))return null;
 return {ok:true,readOnly:true,airtableDiagnostic:{baseMatches:a.baseMatches,airtableHttp:a.airtableHttp,airtableReason:a.airtableReason},transport:{database:t.database,airtable:t.airtable,resend:'not_tested',vaultMatch:'not_tested',workerInvocation:'not_tested'}};
}
export async function runReadiness(p){
 const fail=reason=>({ok:false,reason});
 try{
  if(!readinessAvailable(p.origin,p.now()))return fail('unavailable');
  if(typeof p.owner!=='string'||!p.owner||!await p.verifyOwner(p.owner))return fail('denied');
  const response=await p.invoke();
  if(!readinessAvailable(p.origin,p.now())||!await p.verifyOwner(p.owner))return fail('denied');
  if(!object(response)||response.error)return fail('request_failed');
  const report=sanitizeReadiness(response.data);
  return report?{ok:true,report}:fail('invalid_response');
 }catch{return fail('request_failed');}
}
