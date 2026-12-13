// A rewrite can expose the destination URL or retain the original path with rewrite query fields.
// This adapter reconstructs only the six fixed public route shapes. No arbitrary path or host.
import {createCommunicationsSiteProxy} from './hostedCommunicationsTransport.mjs';
const origin='https://dalil-tounes.com';
const bad=()=>new Response('Lien indisponible / Link unavailable',{status:404,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow, noarchive'}});
export function createVercelPublicCommunicationsProxy(options={}){
 const proxy=createCommunicationsSiteProxy({...options,brand:'Dalil Tounes'});
 const diagnostics=options.routeDiagnostics===true;
 return async request=>{
  let shape='other',diagnostic=false;
  const reject=reason=>{
   const response=bad();
   if(diagnostics&&diagnostic)response.headers.set('X-Dalil-Route-Diagnostic',shape+':'+reason);
   return response;
  };
  try{
  const u=new URL(request.url);
  const q=u.searchParams,route=q.get('__comm_route'),alias=u.pathname==='/api/communications-public';
  shape=alias?'alias':u.pathname==='/consentement'?'page':u.pathname==='/consentement/style.css'?'style':u.pathname==='/consentement/client.js'?'script':'other';
  // Only fixed classifications, never URLs, query names/values, headers, codes or bodies.
  diagnostic=request.method==='GET'&&!u.pathname.startsWith('/c/')&&u.pathname!=='/consentement/action'&&route!=='link'&&route!=='action'&&!q.has('__comm_code');
  if(u.origin!==origin)return reject(u.protocol!=='https:'?'origin-scheme':u.hostname!=='dalil-tounes.com'?'origin-host':'origin-port');
  if(u.username||u.password||u.hash)return reject('invalid-url-components');
  if(!alias&&!q.has('__comm_route')){
   if(!u.pathname.startsWith('/c/')&&u.pathname!=='/consentement'&&!u.pathname.startsWith('/consentement/'))return reject('unexpected-path');
   return proxy(request);
  }
  if(route===null)return reject('missing-marker');
  const fields=route==='link'?['__comm_route','__comm_code']:route==='page'?['__comm_route','lang']:['__comm_route'];
  const keys=[...q.keys()];if(keys.some(k=>!fields.includes(k)))return reject('extra-query');
  if(new Set(keys).size!==keys.length)return reject('duplicate-query');
  const target=new URL(origin);
  if(route==='link'){const code=q.get('__comm_code');if(!code||!/^[A-Za-z0-9_-]{12}$/.test(code))return reject('invalid-link-code');target.pathname='/c/'+code;}
  else if(route==='page'){target.pathname='/consentement';if(q.has('lang')){const lang=q.get('lang');if(!['fr','en','ar'].includes(lang))return reject('invalid-language');target.searchParams.set('lang',lang);}}
  else if(route==='style')target.pathname='/consentement/style.css';
  else if(route==='script')target.pathname='/consentement/client.js';
  else if(route==='action')target.pathname='/consentement/action';
  else return reject('invalid-marker');
  // On the original path, accept only an exactly matching route/code.
  // Reserved rewrite fields never reach the canonical transport.
  if(!alias&&u.pathname!==target.pathname)return reject('route-path-mismatch');
  return proxy(new Request(target,request));
 }catch{return reject('adapter-exception');}};
}
