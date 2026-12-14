import {createGateway} from './gateway.mjs';
const origins=['https://app.dalil-tounes.com','https://dalil-tounes.com','https://appli.dalil-tounes.com'];
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Type':'application/json; charset=utf-8'};
function error(status){return new Response(JSON.stringify({error:'Operation indisponible ou refusee'}),{status,headers});}
// Adapt a Node serverless request, not the browser; explicit configuration, no fallback.
// A body already parsed by the platform is checked again for shape and size.
export function createNodeAdapter(env=process.env,fetcher=globalThis.fetch){
 return async function run(req){
  if(env.DALIL_LOYALTY_ENABLED!=='true')return error(404);
  try{
   if(req.method!=='POST')return error(405);
   const origin=req.headers?.origin,host=req.headers?.host;
   if(typeof origin!=='string'||!origins.includes(origin)||origin!==`https://${host}`)return error(403);
   if(req.headers['content-type']!=='application/json')return error(400);
   const path=req.url;
   if(typeof path!=='string'||!/^\/api\/loyalty\/(list|orders|issue|revoke|read|challenge|consume|programs|create|contacts|contact|available|attach|detach|attest|withdraw|page|statistics|referral|commercial|draft|benefits|benefitlink|benefitrevoke|benefitread)$/.test(path))return error(404);
   const declared=req.headers['content-length'];if(declared!==undefined&&(!/^\d+$/.test(String(declared))||Number(declared)>4096))return error(413);
   let body;
   if(req.body!==undefined){body=typeof req.body==='string'?req.body:Buffer.isBuffer(req.body)?req.body.toString('utf8'):JSON.stringify(req.body);}
   else{const chunks=[];let size=0;for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>4096)return error(413);chunks.push(b);}body=Buffer.concat(chunks).toString('utf8');}
   if(typeof body!=='string'||Buffer.byteLength(body)>4096)return error(413);
   const h={'content-type':'application/json',origin};
   if(req.headers.authorization!==undefined){if(typeof req.headers.authorization!=='string')return error(400);h.authorization=req.headers.authorization;}
   const modern=env.DALIL_LOYALTY_PUBLISHABLE_KEY!==undefined||env.DALIL_LOYALTY_SECRET_KEY!==undefined;
   if(modern&&(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.DALIL_LOYALTY_PUBLISHABLE_KEY??'')||!/^sb_secret_[A-Za-z0-9_-]+$/.test(env.DALIL_LOYALTY_SECRET_KEY??'')||env.DALIL_LOYALTY_ANON_KEY!==undefined||env.DALIL_LOYALTY_SERVICE_ROLE_KEY!==undefined))return error(503);
   const gateway=createGateway({enabled:true,mode:'hosted',projectUrl:env.DALIL_LOYALTY_PROJECT_URL,publicKey:modern?env.DALIL_LOYALTY_PUBLISHABLE_KEY:env.DALIL_LOYALTY_ANON_KEY,serviceKey:modern?env.DALIL_LOYALTY_SECRET_KEY:env.DALIL_LOYALTY_SERVICE_ROLE_KEY,origins,fetcher});
   return await gateway(new Request(origin+path,{method:'POST',headers:h,body}));
  }catch{return error(503);}
 };
}
