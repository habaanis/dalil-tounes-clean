// A rewrite can expose the destination URL or retain the original path with rewrite query fields.
// Vercel's Request URL can identify the deployment host after an internal rewrite.
// The platform-provided Host header retains the domain actually visited by the client.
// Reconstruct only fixed public routes on the canonical origin; never trust forwarded URL data.
import {createCommunicationsSiteProxy} from './hostedCommunicationsTransport.mjs';
const origin='https://dalil-tounes.com';
const canonicalHost='dalil-tounes.com';
const bad=()=>new Response('Lien indisponible / Link unavailable',{status:404,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow, noarchive'}});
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
  if(u.protocol!=='https:'||host!==canonicalHost||forwardedHost&&normalizeHost(forwardedHost)!==host||u.username||u.password||u.hash)return bad();
  const q=u.searchParams,route=q.get('__comm_route'),alias=u.pathname==='/api/communications-public';
  if(!alias&&!q.has('__comm_route')){
   if(!u.pathname.startsWith('/c/')&&u.pathname!=='/consentement'&&!u.pathname.startsWith('/consentement/'))return bad();
   const target=new URL(origin);target.pathname=u.pathname;target.search=u.search;
   return proxy(new Request(target,request));
  }
  const fields=route==='link'?['__comm_route','__comm_code','code','host']:route==='page'?['__comm_route','lang','host']:['__comm_route','host'];
  const keys=[...q.keys()];if(keys.some(k=>!fields.includes(k))||new Set(keys).size!==keys.length)return bad();
  if(q.has('host')&&q.get('host')!==host)return bad();
  const target=new URL(origin);
  if(route==='link'){const code=q.get('__comm_code');if(!code||!/^[A-Za-z0-9_-]{12}$/.test(code)||q.has('code')&&q.get('code')!==code)return bad();target.pathname='/c/'+code;}
  else if(route==='page'){target.pathname='/consentement';if(q.has('lang')){const lang=q.get('lang');if(!['fr','en','ar'].includes(lang))return bad();target.searchParams.set('lang',lang);}}
  else if(route==='style')target.pathname='/consentement/style.css';
  else if(route==='script')target.pathname='/consentement/client.js';
  else if(route==='action')target.pathname='/consentement/action';
  else return bad();
  if(!alias&&u.pathname!==target.pathname)return bad();
  return proxy(new Request(target,request));
 }catch{return bad();}};
}
