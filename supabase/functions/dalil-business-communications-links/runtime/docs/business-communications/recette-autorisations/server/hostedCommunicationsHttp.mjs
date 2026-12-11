// Candidate Fetch router for the existing same-origin routes. No deployment, sending or new secret.
export const hostedCommunicationsBrands=Object.freeze({
 'Dalil Tounes':Object.freeze({scopeId:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',origin:'https://dalil-tounes.com',professionalOrigins:Object.freeze(['https://dalil-tounes.com','https://app.dalil-tounes.com','https://appli.dalil-tounes.com']),redirectOrigin:'https://app.dalil-tounes.com',issuer:'https://kmvjegbtroksjqaqliyv.supabase.co/auth/v1'}),
 'Lienora France':Object.freeze({scopeId:'4e86d9c2-b44a-4d94-867e-e491c2f67a1a',origin:'https://lienora.fr',professionalOrigins:Object.freeze(['https://lienora.fr','https://app.lienora.fr']),redirectOrigin:'https://lienora.fr',issuer:'https://pfrihjrfiynbdtdhqzey.supabase.co/auth/v1'})
});
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const baseHeaders={'Cache-Control':'no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'};
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8'}});
const gone=()=>new Response('Lien indisponible / Link unavailable',{status:404,headers:{...baseHeaders,'Content-Type':'text/plain; charset=utf-8'}});
const paths=new Set(['/consentement','/consentement/style.css','/consentement/client.js','/consentement/action']);
const validToken=v=>typeof v==='string'&&v.length<=10000&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
async function boundedBody(req){
 const max=8192,length=req.headers.get('content-length');
 if(!req.body||length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw Error('invalid-body');
 const chunks=[],reader=req.body.getReader();let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('invalid-body');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
}
export function createHostedCommunicationsHttp({brand,scopeId,verifySession,makeProfessional,resolveCampaign,recipient,campaignsEnabled=false,recipientEnabled=false,manualEnabled=false,recipientRouteVerified=false,recipientIntakeVerified=false,emailIntakeEnabled=false}){
 const c=Object.hasOwn(hostedCommunicationsBrands,brand)?hostedCommunicationsBrands[brand]:null;
 if(!c||scopeId!==c.scopeId||typeof verifySession!=='function'||typeof makeProfessional!=='function'||campaignsEnabled===true&&typeof resolveCampaign!=='function'||recipientEnabled===true&&typeof recipient!=='function')throw Error('invalid-context');
 const emailReady=brand==='Dalil Tounes'&&emailIntakeEnabled===true&&recipientEnabled===true&&recipientRouteVerified===true;
 const manualReady=manualEnabled===true&&recipientEnabled===true&&recipientRouteVerified===true&&recipientIntakeVerified===true;
 return async function handle(req){
  try{
   const u=new URL(req.url);if(u.username||u.password||u.hash)return gone();
   if(u.pathname.startsWith('/c/')){
    if(campaignsEnabled!==true||req.method!=='GET'||u.origin!==c.origin||u.search||!/^\/c\/[A-Za-z0-9_-]{12}$/.test(u.pathname))return gone();
    const r=await resolveCampaign(req);
    if(r?.status!==302)return gone();
    const to=new URL(r.headers.get('location')??'');
    if(to.origin!==c.redirectOrigin||to.username||to.password||to.hash)return gone();
    return new Response(null,{status:302,headers:{...baseHeaders,'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",Location:to.href}});
   }
   if(u.pathname==='/consentement'||u.pathname.startsWith('/consentement/')){
    if(recipientEnabled!==true||u.origin!==c.origin||!paths.has(u.pathname))return gone();
    if(u.pathname==='/consentement/action'){
     if(req.method!=='POST'||u.search||req.headers.get('origin')!==c.origin||req.headers.get('sec-fetch-site')==='cross-site')return gone();
    }else{
     if(req.method!=='GET'||u.pathname!=='/consentement'&&u.search)return gone();
     if(u.pathname==='/consentement'&&u.search&&(Array.from(u.searchParams.keys()).length!==1||!['fr','en','ar'].includes(u.searchParams.get('lang'))))return gone();
    }
    // Existing withdrawal handler validates the token, receipt, rate and explicit POST.
    // Its result is independent of every professional and campaign activation flag.
    return await recipient(req);
   }
   const kind=u.pathname==='/api/communications/campaigns'?'campaign':u.pathname==='/api/communications/manual'?'manual':null;
   if(!kind)return gone();
   if(!c.professionalOrigins.includes(u.origin)||req.headers.get('origin')!==u.origin||req.headers.get('sec-fetch-site')==='cross-site')return reply(403,{error:'unavailable'});
   if(req.method!=='POST'||u.search)return reply(405,{error:'invalid'});
   if(kind==='campaign'?campaignsEnabled!==true:!manualReady&&!emailReady)return reply(503,{error:'unavailable'});
   const authorization=req.headers.get('authorization');if(!validToken(authorization))return reply(401,{error:'unauthorized'});
   if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return reply(415,{error:'invalid'});
   let input;try{input=await boundedBody(req);}catch{return reply(400,{error:'invalid'});}
   if(!input||typeof input!=='object'||Array.isArray(input)||input.scopeId!==scopeId)return reply(400,{error:'invalid'});
   const fields=kind==='campaign'?({list:['operation','scopeId'],create:['operation','scopeId','targetId','label'],revoke:['operation','scopeId','code']}):({invite:['operation','scopeId','contactId','language'],inspect:['operation','scopeId','draftId','revision','language'],open:['operation','scopeId','draftId','revision','language','receipt','explicit']});
   if(!Object.hasOwn(fields,input.operation)||Object.keys(input).length!==fields[input.operation].length||fields[input.operation].some(k=>!Object.hasOwn(input,k)))return reply(400,{error:'invalid'});
   if(kind==='manual'&&(input.operation==='invite'?!emailReady:!manualReady))return reply(503,{error:'unavailable'});
   const ctx=await verifySession({authorization,scopeId});
   if(!ctx||ctx.brand!==brand||ctx.scopeId!==scopeId||!uuid(ctx.ownerId)||!uuid(ctx.sessionId)||ctx.sessionVerified!==true||ctx.anonymous!==false||ctx.enabled!==true||ctx.connectEnabled!==true)return reply(403,{error:'unavailable'});
   const service=await makeProfessional({context:ctx,authorization,origin:u.origin});
   const method=kind==='campaign'?service?.manageCampaign:service?.prepareManual;
   if(typeof method!=='function')return reply(503,{error:'unavailable'});
   const result=await method(input);
   const statuses=kind==='campaign'?({list:'ready',create:'created',revoke:'revoked'}):({invite:'invitation-ready',inspect:'ready',open:'composer-ready'});
   if(result?.status!==statuses[input.operation]||kind==='manual'&&(result.sent!==false||result.deliveryVerified!==false))return reply(403,{error:'unavailable'});
   return reply(200,{data:result});
  }catch{return reply(503,{error:'unavailable'});}
 };
}
