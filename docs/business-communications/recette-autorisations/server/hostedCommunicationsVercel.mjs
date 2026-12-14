// A rewrite can expose the destination URL or retain the original path with rewrite query fields.
// Vercel's Request URL can identify the deployment host after an internal rewrite.
// The platform-provided Host header retains the domain actually visited by the client.
// Reconstruct only fixed public routes on the canonical origin; never trust forwarded URL data.
import {createCommunicationsSiteProxy} from './hostedCommunicationsTransport.mjs';
const origin='https://dalil-tounes.com';
const canonicalHost='dalil-tounes.com';
const bad=()=>new Response('Lien indisponible / Link unavailable',{status:404,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow, noarchive'}});
const pathClass=path=>path==='/consentement'?'consent-page':path==='/consentement/action'?'consent-action':path==='/consentement/style.css'?'consent-style':path==='/consentement/client.js'?'consent-script':path==='/api/communications-public'?'proxy-alias':path.startsWith('/c/')?'public-link':'other';
const queryName=k=>['__comm_route','__comm_code','code','host','lang'].includes(k)?k:'other';
function reject(reason,request,u,host,forwardedHost){
 const keys=[...u.searchParams.keys()];
 try{console.warn('dalil_communications_adapter_reject',{reason,protocolHttps:u.protocol==='https:',requestHostCanonical:host===canonicalHost,urlHostCanonical:u.hostname.toLowerCase()===canonicalHost,forwardedHostPresent:forwardedHost!==null,forwardedHostCanonical:forwardedHost===null?null:normalizeHost(forwardedHost)===canonicalHost,method:['GET','POST'].includes(request.method)?request.method:'other',route:pathClass(u.pathname),queryCount:keys.length,queryNames:keys.slice(0,8).map(queryName),credentialsPresent:!!(u.username||u.password),hashPresent:!!u.hash});}catch{}
 return bad();
}
function normalizeHost(value){
 if(typeof value!=='string'||!value.trim())return null;
 try{
  const parsed=new URL('https://'+value.trim());
  return parsed.hostname.toLowerCase()===canonicalHost&&(!parsed.port||parsed.port==='443')&&!parsed.username&&!parsed.password&&parsed.pathname==='/'&&!parsed.search&&!parsed.hash?canonicalHost:null;
 }catch{return null;}
}
export function createVercelPublicCommunicationsProxy(options={}){
 const proxy=createCommunicationsSiteProxy({...options,brand:'Dalil Tounes'});
 return async request=>{try{
  const u=new URL(request.url);
  const rawHost=request.headers.get('host');
  const host=rawHost===null?((u.hostname===canonicalHost&&(!u.port||u.port==='443'))?canonicalHost:null):normalizeHost(rawHost);
  const forwardedHost=request.headers.get('x-forwarded-host');
  if(u.protocol!=='https:')return reject('protocol',request,u,host,forwardedHost);
  if(host!==canonicalHost)return reject('host',request,u,host,forwardedHost);
  if(forwardedHost&&normalizeHost(forwardedHost)!==host)return reject('forwarded-host',request,u,host,forwardedHost);
  if(u.username||u.password||u.hash)return reject('url-credentials-or-hash',request,u,host,forwardedHost);
  const q=u.searchParams,route=q.get('__comm_route'),alias=u.pathname==='/api/communications-public';
  if(!alias&&!q.has('__comm_route')){
   if(!u.pathname.startsWith('/c/')&&u.pathname!=='/consentement'&&!u.pathname.startsWith('/consentement/'))return reject('path-not-allowed',request,u,host,forwardedHost);
   const target=new URL(origin);target.pathname=u.pathname;target.search=u.search;
   return proxy(new Request(target,request));
  }
  const fields=route==='link'?['__comm_route','__comm_code','code','host']:route==='page'?['__comm_route','lang','host']:['__comm_route','host'];
  const keys=[...q.keys()];if(keys.some(k=>!fields.includes(k))||new Set(keys).size!==keys.length)return reject('query-keys',request,u,host,forwardedHost);
  if(q.has('host')&&q.get('host')!==host)return reject('query-host-mismatch',request,u,host,forwardedHost);
  const target=new URL(origin);
  if(route==='link'){const code=q.get('__comm_code');if(!code||!/^[A-Za-z0-9_-]{12}$/.test(code)||q.has('code')&&q.get('code')!==code)return reject('link-code',request,u,host,forwardedHost);target.pathname='/c/'+code;}
  else if(route==='page'){target.pathname='/consentement';if(q.has('lang')){const lang=q.get('lang');if(!['fr','en','ar'].includes(lang))return reject('language',request,u,host,forwardedHost);target.searchParams.set('lang',lang);}}
  else if(route==='style')target.pathname='/consentement/style.css';
  else if(route==='script')target.pathname='/consentement/client.js';
  else if(route==='action')target.pathname='/consentement/action';
  else return reject('route-marker',request,u,host,forwardedHost);
  if(!alias&&u.pathname!==target.pathname)return reject('source-target-path',request,u,host,forwardedHost);
  return proxy(new Request(target,request));
 }catch{return reject('handler-exception',request,new URL(request.url),null,null);}};
}
