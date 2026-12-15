import {followMarket} from './verification.mjs';
const official=Object.freeze({
 'Dalil Tounes':Object.freeze(['https://dalil-tounes.com','https://www.dalil-tounes.com','https://app.dalil-tounes.com','https://appli.dalil-tounes.com']),
 'Lienora France':Object.freeze(['https://lienora.fr','https://www.lienora.fr','https://app.lienora.fr'])
});
export function brandOrigins(brand){if(!Object.hasOwn(official,brand))throw Error('invalid-brand');return official[brand];}
// Scope publication and entitlement must be proved using existing trusted server readers.
export function createFollowGate({brand,readPublication,readPilot,transportReady}){
 const m=followMarket(brand),origins=brandOrigins(brand);
 if(!m||![readPublication,readPilot,transportReady].every(x=>typeof x==='function'))throw Error('invalid-gate');
 return async function gate(input){
  try{if(input.brand!==brand||input.scope!==m.scope||input.channel!=='email'||!origins.includes(input.origin)||await transportReady()!==true)return false;
   const [publication,pilot]=await Promise.all([readPublication({brand,scope:input.scope}),readPilot({brand,scope:input.scope})]);
   return publication?.brand===brand&&publication?.scope===input.scope&&publication?.published===true&&publication?.qrEnabled===true&&publication?.entitled===true&&pilot?.brand===brand&&pilot?.scope===input.scope&&pilot?.followEnabled===true&&pilot?.emailEnabled===true;
  }catch{return false;}
 };
}
// Server-only verification. Never trust a browser-supplied successful result or a replayed token.
// Turnstile siteverify itself enforces single use; verify action, origin, scope and freshness as well.
export function createTurnstileVerifier({brand,secret,fetchImpl,clock=()=>Date.now()}){
 const origins=brandOrigins(brand),m=followMarket(brand);
 if(typeof secret!=='string'||secret.length<16||secret.length>512||/\s/.test(secret)||typeof fetchImpl!=='function')throw Error('invalid-turnstile');
 return async function verify({challenge,scope,origin,action}){
  if(scope!==m.scope||!origins.includes(origin)||action!=='business_follow'||typeof challenge!=='string'||challenge.length<1||challenge.length>4096)return false;
  try{const r=await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret,response:challenge}),redirect:'error',signal:AbortSignal.timeout(6000)});
   if(!r.ok)return false;const v=await r.json();const when=Date.parse(v?.challenge_ts),now=clock();
   return v?.success===true&&v.action===action&&v.cdata===scope&&v.hostname===new URL(origin).hostname&&Number.isFinite(when)&&Number.isFinite(now)&&when<=now+5000&&now-when<=300000;
  }catch{return false;}
 };
}
// Bridge only from the existing verified owner session and a current entitlement reader.
export function createVerifiedOwnerBridge({brand,verifyExistingSession,readEntitlement}){
 const m=followMarket(brand);
 if(!m||typeof verifyExistingSession!=='function'||typeof readEntitlement!=='function')throw Error('invalid-owner-bridge');
 return async ({brand:asked,scope,accessToken})=>{
  try{if(asked!==brand||scope!==m.scope||typeof accessToken!=='string'||accessToken.length>8192||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(accessToken))return null;
   const session=await verifyExistingSession({authorization:'Bearer '+accessToken,scopeId:scope});
   if(session?.brand!==brand||session.scopeId!==scope||session.sessionVerified!==true||session.anonymous!==false||session.enabled!==true||session.connectEnabled!==true||typeof session.ownerId!=='string'||!session.ownerId)return null;
   const rights=await readEntitlement({brand,scope,ownerId:session.ownerId});
   if(rights?.brand!==brand||rights.scope!==scope||rights.ownerId!==session.ownerId||rights.active!==true)return null;
   return {authorized:true,brand,scope};
  }catch{return null;}
 };
}
