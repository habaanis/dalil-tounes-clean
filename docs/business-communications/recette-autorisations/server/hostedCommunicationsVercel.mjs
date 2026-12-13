// A rewrite can expose the destination URL or retain the original path with rewrite query fields.
// This adapter reconstructs only the fixed public route shapes. No arbitrary path or host.
// Vercel routing-utils appends unused source and has captures to rewrite queries.
// Only the matching host and short-code captures may be discarded, never trusted as authority.
import {createCommunicationsSiteProxy} from './hostedCommunicationsTransport.mjs';
const origin='https://dalil-tounes.com';
const bad=()=>new Response('Lien indisponible / Link unavailable',{status:404,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow, noarchive'}});
export function createVercelPublicCommunicationsProxy(options={}){
 const proxy=createCommunicationsSiteProxy({...options,brand:'Dalil Tounes'});
 return async request=>{try{
  const u=new URL(request.url);if(u.origin!==origin||u.username||u.password||u.hash)return bad();
  const q=u.searchParams,route=q.get('__comm_route'),alias=u.pathname==='/api/communications-public';
  if(!alias&&!q.has('__comm_route')){
   if(!u.pathname.startsWith('/c/')&&u.pathname!=='/consentement'&&!u.pathname.startsWith('/consentement/'))return bad();
   return proxy(request);
  }
  const fields=route==='link'?['__comm_route','__comm_code','code','host']:route==='page'?['__comm_route','lang','host']:['__comm_route','host'];
  const keys=[...q.keys()];if(keys.some(k=>!fields.includes(k))||new Set(keys).size!==keys.length)return bad();
  // The actual request URL already passed the exact origin check above.
  if(q.has('host')&&q.get('host')!==u.hostname)return bad();
  const target=new URL(origin);
  if(route==='link'){const code=q.get('__comm_code');if(!code||!/^[A-Za-z0-9_-]{12}$/.test(code)||q.has('code')&&q.get('code')!==code)return bad();target.pathname='/c/'+code;}
  else if(route==='page'){target.pathname='/consentement';if(q.has('lang')){const lang=q.get('lang');if(!['fr','en','ar'].includes(lang))return bad();target.searchParams.set('lang',lang);}}
  else if(route==='style')target.pathname='/consentement/style.css';
  else if(route==='script')target.pathname='/consentement/client.js';
  else if(route==='action')target.pathname='/consentement/action';
  else return bad();
  // On the original path, accept only an exactly matching route/code.
  // Reserved rewrite fields never reach the canonical transport.
  if(!alias&&u.pathname!==target.pathname)return bad();
  return proxy(new Request(target,request));
 }catch{return bad();}};
}
