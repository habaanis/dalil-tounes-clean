import {createGateway} from './gateway.mjs';
const origins=['https://app.dalil-tounes.com','https://dalil-tounes.com','https://appli.dalil-tounes.com'];
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Type':'application/json; charset=utf-8'};
function error(status){return new Response(JSON.stringify({error:'Operation indisponible ou refusee'}),{status,headers});}
const operations=new Set('list orders issue revoke read challenge consume programs create contacts contact available attach detach attest withdraw page statistics referral commercial draft benefits benefitlink benefitrevoke benefitread'.split(' '));
// Vercel dynamic routes can carry operation in the URL or in its query helper.
// Never let a query parameter override a concrete operation or introduce extra keys.
function resolvePath(req,origin){
 let raw=req.url;
 if(typeof raw!=='string'||raw.length>256)return null;
 if(raw.startsWith(origin+'/'))raw=raw.slice(origin.length);
 const m=/^\/api\/loyalty\/([a-z]+|\[operation\]|%5Boperation%5D)(?:\?operation=([a-z]+))?$/.exec(raw);
 if(!m||m[0]!==raw)return null;
 const template=m[1]==='[operation]'||m[1]==='%5Boperation%5D';
 let queryOp;
 const query=req.query;
 if(query!==undefined){
  if(!query||typeof query!=='object'||Array.isArray(query)||Object.keys(query).some(k=>k!=='operation'))return null;
  if(Object.hasOwn(query,'operation')){queryOp=query.operation;if(!operations.has(queryOp))return null;}
 }
 const op=template?queryOp:m[1];
 if(!operations.has(op)||(m[2]!==undefined&&m[2]!==op)||(queryOp!==undefined&&queryOp!==op))return null;
 return '/api/loyalty/'+op;
}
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
   const path=resolvePath(req,origin);if(!path)return error(404);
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
