// Candidate, server only. Reuses the existing hosted, service-role-only RPCs.
// Never uses a browser-supplied owner, plan, publication or session claim as proof.
import { Buffer } from 'node:buffer';
import { followMarket } from './verification.mjs';
const config = Object.freeze({
  'Dalil Tounes': {prefix:'dalil',project:'https://kmvjegbtroksjqaqliyv.supabase.co',profile:'entreprise',fields:'id,approved,statut_publication,statut_validation,cv_business_status,statut_abonnement,formule_commerciale'},
  'Lienora France': {prefix:'lienora',project:'https://pfrihjrfiynbdtdhqzey.supabase.co',profile:'business_profiles',fields:'id,status,published_at'}
});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const goodTime=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
function dalilLegacyTier(row){
  // Match the existing QR eligibility mapping, NOT proof of maintenance or payment.
  const commercial=typeof row.formule_commerciale==='string'?row.formule_commerciale.trim():'';
  const raw=commercial&&/^(artisan|premium|[e\u00e9]lite|custom|pack personnalis)/i.test(commercial)?commercial:row.statut_abonnement;
  const s=typeof raw==='string'?raw.toLowerCase().trim():'';
  return ['artisan','premium','elite','custom','personnalis'].some(v=>s.includes(v));
}
export function isPublishedPilot({brand,row,scope,now}){
  const m=followMarket(brand);if(!m||scope!==m.scope||row?.id!==scope||!Number.isFinite(now))return false;
  if(brand==='Dalil Tounes')return row.approved===true&&row.statut_publication==='Publi\u00e9'&&row.statut_validation==='publie'&&(row.cv_business_status==='published'||dalilLegacyTier(row));
  return row.status==='published'&&goodTime(row.published_at)&&Date.parse(row.published_at)<=now;
}
// db must be a server-only client for the exact configured project, and getUser
// must call that project's actual Auth service. The issuer is not user input.
// readMaintenance and readFollowPilot must use authoritative trusted readers.
// The current DT data lacks a proven maintenance record; no fallback to paid tier.
// LF legacy profiles must be distinguished from actual paid entitlement.
export function createHostedFollowReaders({brand,projectUrl,db,getUser,readMaintenance,readFollowPilot,clock=()=>Date.now()}){
  const m=followMarket(brand),c=config[brand];
  if(!m||!c||projectUrl!==c.project||typeof db?.from!=='function'||typeof db?.rpc!=='function'||typeof getUser!=='function'||typeof readMaintenance!=='function'||typeof readFollowPilot!=='function')throw Error('invalid-hosted-context');
  const scope=m.scope;
  const same=input=>input?.brand===brand&&input.scope===scope;
  async function one(table,fields,idField,id){
    const r=await db.from(table).select(fields).eq(idField,id).maybeSingle();
    if(!r||r.error||!r.data)return null;return r.data;
  }
  async function rpc(name,args){const r=await db.rpc(c.prefix+'_communications_'+name,args);return r&&!r.error?r.data:null;}
  async function entitlement(input){
    if(!same(input))return false;
    const r=await readMaintenance({brand,scope,...(input.ownerId?{ownerId:input.ownerId}:{})});
    // Legacy compatibility is never inferred from missing data or plan name. The
    // existing maintenance reader must make an explicit, reviewed determination.
    return r?.brand===brand&&r.scope===scope&&r.active===true&&['verified-active','verified-legacy-pilot'].includes(r.basis)&&(!input.ownerId||r.ownerId===input.ownerId);
  }
  async function pilotFlags(){
    const [bc,comm]=await Promise.all([
      one(c.prefix+'_business_connect_pilots','scope_id,enabled,qr_enabled','scope_id',scope),
      one(c.prefix+'_communications_pilots',brand==='Dalil Tounes'?'scope_id,enabled,pilot_owner_id':'scope_id,enabled','scope_id',scope)
    ]);
    if(bc?.scope_id!==scope||bc.enabled!==true||comm?.scope_id!==scope||comm.enabled!==true)return null;
    if(brand==='Dalil Tounes'&&(!uuid(comm.pilot_owner_id)||await rpc('reminder_access',{p_scope:scope,p_owner:comm.pilot_owner_id})!==true))return null;
    return {qrEnabled:bc.qr_enabled===true};
  }
  async function readPublication(input){
    try{if(!same(input))return null;
      const [row,flags,entitled]=await Promise.all([one(c.profile,c.fields,'id',scope),pilotFlags(),entitlement(input)]);
      return {brand,scope,published:isPublishedPilot({brand,row,scope,now:clock()}),qrEnabled:flags?.qrEnabled===true,entitled};
    }catch{return null;}
  }
  async function readPilot(input){
    try{if(!same(input))return null;
      const r=await readFollowPilot({brand,scope});
      // A server-side reader of the private follower pilot row is required. A
      // successful summary alone cannot prove email_enabled is true.
      if(r?.brand!==brand||r.scope!==scope)return null;
      return {brand,scope,followEnabled:r.followEnabled===true,emailEnabled:r.emailEnabled===true};
    }catch{return null;}
  }
  async function verifyExistingSession({authorization,scopeId}={}){
    try{
      if(scopeId!==scope||typeof authorization!=='string'||authorization.length>8200||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return null;
      const accessToken=authorization.slice(7);
      const res=await getUser(accessToken),user=res?.data?.user;
      if(res?.error||!uuid(user?.id)||user.role!=='authenticated'||user.is_anonymous!==false)return null;
      const claims=JSON.parse(Buffer.from(accessToken.split('.')[1],'base64url').toString('utf8')),now=Math.floor(clock()/1000);
      if(claims.sub!==user.id||claims.iss!==c.project+'/auth/v1'||claims.aud!=='authenticated'||claims.role!=='authenticated'||claims.is_anonymous!==false||!uuid(claims.session_id)||!Number.isFinite(now)||!Number.isFinite(claims.exp)||claims.exp<=now)return null;
      const args={p_scope:scope,p_owner:user.id,p_session:claims.session_id};
      // Hosted implementation checks current owner access, both existing pilot
      // flags, and the same live auth.sessions row, not user metadata.
      if(await rpc('reminder_session',args)!==true)return null;
      return {brand,scopeId:scope,ownerId:user.id,sessionId:claims.session_id,sessionVerified:true,anonymous:false,enabled:true,connectEnabled:true};
    }catch{return null;}
  }
  async function readEntitlement(input){
    try{if(!same(input)||!uuid(input.ownerId))return null;
      if(await rpc('reminder_access',{p_scope:scope,p_owner:input.ownerId})!==true)return null;
      if(!await entitlement(input))return null;
      return {brand,scope,ownerId:input.ownerId,active:true};
    }catch{return null;}
  }
  return Object.freeze({readPublication,readPilot,verifyExistingSession,readEntitlement});
}
