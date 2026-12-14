// Same-origin hosting bridge. No service key, cookies, arbitrary URL or send endpoint.
export const markets=Object.freeze({
 'Dalil Tounes':Object.freeze({origin:'https://dalil-tounes.com',origins:Object.freeze(['https://dalil-tounes.com','https://app.dalil-tounes.com','https://appli.dalil-tounes.com']),redirectOrigin:'https://app.dalil-tounes.com',edge:'https://kmvjegbtroksjqaqliyv.supabase.co/functions/v1/dalil-business-communications-links'}),
 'Lienora France':Object.freeze({origin:'https://lienora.fr',origins:Object.freeze(['https://lienora.fr','https://app.lienora.fr']),redirectOrigin:'https://lienora.fr',edge:'https://pfrihjrfiynbdtdhqzey.supabase.co/functions/v1/lienora-business-communications-links'})
});
const headers=Object.freeze({'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow, noarchive','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"});
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const unavailable=()=>json({error:'unavailable'},503);
const missing=()=>new Response('Lien indisponible / Link unavailable',{status:404,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
const bearer=v=>typeof v==='string'&&v.length<=10000&&/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v);
const contentJson=v=>typeof v==='string'&&/^application\/json(?:\s*;|$)/i.test(v);
const getMarket=brand=>{if(!Object.hasOwn(markets,brand))throw Error('invalid-brand');return markets[brand];};
async function bounded(body,limit){
 if(!body)return '';
 const reader=body.getReader(),chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('body-too-large');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const data=new Uint8Array(size);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.byteLength;}
 return new TextDecoder('utf-8',{fatal:true}).decode(data);
}
function classify(m,u,method){
 if(u.username||u.password||u.hash||!m.origins.includes(u.origin))return null;
 if(['/api/communications/campaigns','/api/communications/manual'].includes(u.pathname))return method==='POST'&&!u.search?'professional':null;
 if(u.origin!==m.origin)return null;
 if(/^\/c\/[A-Za-z0-9_-]{12}$/.test(u.pathname))return method==='GET'&&!u.search?'link':null;
 if(u.pathname==='/consentement/action')return method==='POST'&&!u.search?'action':null;
 if(u.pathname==='/consentement')return method==='GET'&&(!u.search||[...u.searchParams.keys()].length===1&&['fr','en','ar'].includes(u.searchParams.get('lang')))?'page':null;
 if(u.pathname==='/consentement/style.css')return method==='GET'&&!u.search?'css':null;
 if(u.pathname==='/consentement/client.js')return method==='GET'&&!u.search?'js':null;
 return null;
}
const allowedStatus=new Set([200,302,400,401,403,404,405,415,429,503]);
function validateEnvelope(m,kind,p){
 if(!p||Array.isArray(p)||typeof p!=='object'||Object.keys(p).length!==4||!['status','type','body','location'].every(k=>Object.hasOwn(p,k))||!allowedStatus.has(p.status)||typeof p.body!=='string'||new TextEncoder().encode(p.body).length>262144)return null;
 if(p.status===302){
  if(kind!=='link'||p.type!==''||p.body!==''||typeof p.location!=='string')return null;
  const u=new URL(p.location);if(u.origin!==m.redirectOrigin||u.username||u.password||u.hash)return null;
  return new Response(null,{status:302,headers:{...headers,Location:u.href}});
 }
 if(p.location!==null)return null;
 const expected=({page:'text/html',css:'text/css',js:'application/javascript'})[kind]??'application/json';
 const types=p.status===200?[expected]:['application/json','text/plain'];
 if(!types.includes(p.type))return null;
 if(p.type==='application/json'){const value=JSON.parse(p.body);if(!value||typeof value!=='object'||Array.isArray(value))return null;}
 return new Response(p.body,{status:p.status,headers:{...headers,'Content-Type':p.type+'; charset=utf-8'}});
}
function safeRouteFacts(m,u,method,kind){
 const path=u.pathname;
 const route=path==='/consentement'?'consent-page'
  :path==='/consentement/action'?'consent-action'
  :path==='/consentement/style.css'?'consent-style'
  :path==='/consentement/client.js'?'consent-script'
  :path==='/api/communications/campaigns'?'professional-campaigns'
  :path==='/api/communications/manual'?'professional-manual'
  :path.startsWith('/c/')&&path.length===15?'public-link'
  :path.startsWith('/c/')?'public-link-invalid':'other';
 const keys=[...u.searchParams.keys()];
 return Object.freeze({
  result:kind?'accepted':'rejected',
  method:['GET','HEAD','POST'].includes(method)?method:'other',
  route,
  originAllowed:m.origins.includes(u.origin),
  canonicalOrigin:u.origin===m.origin,
  queryKeyCount:keys.length,
  queryKeys:keys.slice(0,8).map(k=>['lang','__comm_route','host'].includes(k)?k:'other'),
  languageAllowed:keys.length===1&&keys[0]==='lang'&&['fr','en','ar'].includes(u.searchParams.get('lang')),
  credentialsPresent:!!(u.username||u.password),
  hashPresent:!!u.hash
 });
}
// Site adapter: the runtime origin comes from the actual URL and never from forwarded headers.
// Calling the Edge directly does not grant authorization; it checks Auth/session and recipient proof itself.
export function createCommunicationsSiteProxy({brand,enabled=false,fetchImpl=globalThis.fetch}){
 const m=getMarket(brand);if(typeof fetchImpl!=='function')throw Error('invalid-fetch');
 return async function proxy(req){try{
  const u=new URL(req.url),kind=classify(m,u,req.method);if(m.origin==='https://dalil-tounes.com')console.info('communications_site_route_diagnostic',safeRouteFacts(m,u,req.method,kind));if(!kind)return missing();
  if(enabled!==true)return unavailable();
  const post=req.method==='POST',origin=req.headers.get('origin'),site=req.headers.get('sec-fetch-site');
  if(post&&(origin!==u.origin||site==='cross-site'||!contentJson(req.headers.get('content-type'))))return json({error:'unavailable'},403);
  const authorization=req.headers.get('authorization');
  if(kind==='professional'&&!bearer(authorization))return json({error:'unauthorized'},401);
  const body=post?await bounded(req.body,kind==='action'?2048:8192):'';
  if(post&&!body)return json({error:'invalid'},400);
  const h={'Content-Type':'application/json','Accept':'application/json'};
  if(kind==='professional')h.Authorization=authorization;
  const response=await fetchImpl(m.edge,{method:'POST',headers:h,body:JSON.stringify({url:u.href,method:req.method,origin:post?origin:null,body}),redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(7000)});
  if(response.status!==200||response.redirected||!contentJson(response.headers.get('content-type')))return unavailable();
  const envelope=JSON.parse(await bounded(response.body,524288));
  return validateEnvelope(m,kind,envelope)??unavailable();
 }catch{return unavailable();}};
}
// Edge adapter: the JSON envelope prevents Supabase's HTML content-type rewrite,
// and the site reconstructs a bounded response with fixed headers and no cookies.
export function createCommunicationsEdgeBridge({brand,handle,enabled=false}){
 const m=getMarket(brand);if(typeof handle!=='function')throw Error('invalid-handler');
 const slug=new URL(m.edge).pathname.split('/').at(-1);
 return async function bridge(req){try{
  const requestUrl=new URL(req.url);
  if(!['/'+slug,'/functions/v1/'+slug].includes(requestUrl.pathname)||requestUrl.search||req.method!=='POST'||!contentJson(req.headers.get('content-type')))return missing();
  if(enabled!==true)return unavailable();
  const p=JSON.parse(await bounded(req.body,65536));
  if(!p||Array.isArray(p)||typeof p!=='object'||Object.keys(p).length!==4||!['url','method','origin','body'].every(k=>Object.hasOwn(p,k))||typeof p.url!=='string'||p.url.length>1024||typeof p.body!=='string'||typeof p.method!=='string')return json({error:'invalid'},400);
  const u=new URL(p.url),kind=classify(m,u,p.method);if(!kind)return missing();
  const post=p.method==='POST',authorization=req.headers.get('authorization');
  if(post?(p.origin!==u.origin||!p.body||new TextEncoder().encode(p.body).length>(kind==='action'?2048:8192)):(p.origin!==null||p.body!==''))return json({error:'invalid'},400);
  if(kind==='professional'&&!bearer(authorization))return json({error:'unauthorized'},401);
  const h=new Headers();if(post){h.set('origin',p.origin);h.set('content-type','application/json');}
  if(kind==='professional')h.set('authorization',authorization);
  const r=await handle(new Request(u,{method:p.method,headers:h,...(post?{body:p.body}:{})}));
  if(!(r instanceof Response)||!allowedStatus.has(r.status))return unavailable();
  const envelope={status:r.status,type:r.status===302?'':(r.headers.get('content-type')??'').split(';')[0].trim().toLowerCase(),body:r.status===302?'':await bounded(r.body,262144),location:r.status===302?r.headers.get('location'):null};
  if(!validateEnvelope(m,kind,envelope))return unavailable();
  return json(envelope);
 }catch{return unavailable();}};
}
