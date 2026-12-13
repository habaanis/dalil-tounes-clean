import {Buffer} from 'node:buffer';
// Private server candidate, not an exposed route.
// getUser must call the actual configured Auth service for this brand.
// readSession must be a trusted private reader of auth.sessions, not user metadata.
// readAccess must verify the current owner and both pilot flags for this brand.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const brands=['Dalil Tounes','Lienora France'];
export function createProfessionalSessionGate({brand,issuer,getUser,readSession,readAccess,clock=()=>Date.now()}){
 if(!brands.includes(brand)||typeof issuer!=='string'||!issuer||typeof getUser!=='function'||typeof readSession!=='function'||typeof readAccess!=='function')throw Error('invalid-context');
 return async function verify({authorization,scopeId}={}){
  try{
   if(!uuid(scopeId)||typeof authorization!=='string'||authorization.length>10000||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(authorization))return null;
   const accessToken=authorization.slice(7);
   // Never authorize from a decoded token alone. Validate through the trusted Auth server first.
   const result=await getUser(accessToken),user=result?.data?.user;
   if(result?.error||!uuid(user?.id)||user.is_anonymous!==false||user.role!=='authenticated')return null;
   const claims=JSON.parse(Buffer.from(accessToken.split('.')[1],'base64url').toString('utf8'));
   const now=Math.floor(clock()/1000);
   if(claims.sub!==user.id||claims.iss!==issuer||claims.aud!=='authenticated'||claims.role!=='authenticated'||claims.is_anonymous!==false||!uuid(claims.session_id)||!Number.isFinite(claims.exp)||claims.exp<=now)return null;
   const session=await readSession({sessionId:claims.session_id,userId:user.id});
   if(!session||session.id!==claims.session_id||session.userId!==user.id||session.active!==true)return null;
   const access=await readAccess({ownerId:user.id,scopeId,accessToken});
   if(!access||access.brand!==brand||access.ownerId!==user.id||access.scopeId!==scopeId||access.enabled!==true||access.connectEnabled!==true)return null;
   return Object.freeze({brand,ownerId:user.id,scopeId,sessionId:claims.session_id,sessionVerified:true,anonymous:false,enabled:true,connectEnabled:true});
  }catch{return null;}
 };
}
