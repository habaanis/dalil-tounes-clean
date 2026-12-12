// Dalil Tounes only. Prove the public recipient route without access to any data.
const origin='https://dalil-tounes.com';
const types=new Map([['/consentement','text/html'],['/consentement/style.css','text/css'],['/consentement/client.js','application/javascript']]);
const unavailable=()=>new Response('{"error":"unavailable"}',{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function createDalilRecipientRouteProof({recipient}){
 if(typeof recipient!=='function')throw Error('invalid-context');
 return async request=>{
  try{
   const u=new URL(request.url),type=types.get(u.pathname);
   if(request.method!=='GET'||u.origin!==origin||u.username||u.password||u.hash||!type)return unavailable();
   if(u.pathname==='/consentement'){
    const keys=[...u.searchParams.keys()];
    if(u.search&&(keys.length!==1||keys[0]!=='lang'||!['fr','en','ar'].includes(u.searchParams.get('lang'))))return unavailable();
   }else if(u.search)return unavailable();
   const r=await recipient(request);
   if(!(r instanceof Response)||r.status!==200||(r.headers.get('content-type')||'').split(';')[0]!==type||r.headers.has('location')||r.headers.has('set-cookie'))return unavailable();
   return r;
  }catch{return unavailable();}
 };
}
