import {Buffer} from 'node:buffer';
// A portable HTTP handler. Wire it to a reviewed server gate, Turnstile, and an isolated brand RPC adapter.
// This file has no URL, provider key, SMTP connector, commercial dispatch, or production switch.
export function createFollowHttp({service,origins,sitekey,professional}) {
 const allow=new Set(origins);
 if(typeof sitekey!=='string'||!sitekey||sitekey.length>128)throw Error('invalid-sitekey');
 if(!allow.size||[...allow].some(s=>{try{const u=new URL(s);return u.origin!==s||!(u.protocol==='https:'||u.hostname==='127.0.0.1'&&u.protocol==='http:');}catch{return true;}}))throw Error('invalid-origins');
 return async request=>{
  const origin=request.headers.get('origin')||'';
  const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
  const json=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  if(!allow.has(origin))return json(403,{status:'unavailable'});
  headers['Access-Control-Allow-Origin']=origin;
  if(request.method==='OPTIONS'){
   return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization'}});
  }
  try {
   const url=new URL(request.url);
   if(request.method==='GET'){
    if(url.searchParams.get('action')!=='availability')return json(405,{status:'unavailable'});
    const scope=url.searchParams.get('scope')||'';
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(scope))return json(400,{status:'unavailable'});
    const available=(await service.available(scope,origin))===true;
    return json(200,{available,channels:available?['email']:[],...(available?{sitekey}:{})});
   }
   if(request.method!=='POST'||!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return json(405,{status:'unavailable'});
   const contentLength=Number(request.headers.get('content-length')||0);
   if(!Number.isFinite(contentLength)||contentLength>8192)return json(413,{status:'unavailable'});
   const reader=request.body?.getReader(); if(!reader)return json(400,{status:'unavailable'});
   const parts=[];let total=0;
   try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>8192){await reader.cancel();return json(413,{status:'unavailable'});}parts.push(value);}}
   finally{reader.releaseLock();}
   let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)));}catch{return json(400,{status:'unavailable'});}
   if(!body||typeof body!=='object'||Array.isArray(body))return json(400,{status:'unavailable'});
   if(body.action==='withdraw')return json(200,await service.withdraw({token:body.token}));
   if(typeof body.scope!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(body.scope))return json(400,{status:'unavailable'});
   if(body.action==='summary'){
    const auth=request.headers.get('authorization')||'';
    if(typeof professional!=='function'||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>8200)return json(403,{status:'unavailable'});
    const result=await professional({scope:body.scope,accessToken:auth.slice(7)});
    return json(result?.status==='available'?200:403,result?.status==='available'?result:{status:'unavailable'});
   }
   // Explicit allowlist of client input fields; origin and brand cannot be overridden in JSON.
   if(body.action==='start')return json(200,await service.start({scope:body.scope,origin,locale:body.locale,channel:body.channel,email:body.email,consent:body.consent,notice:body.notice,challenge:body.challenge}));
   if(body.action==='confirm')return json(200,await service.confirm({scope:body.scope,origin,channel:body.channel,email:body.email,id:body.id,code:body.code}));
   return json(400,{status:'unavailable'});
  }catch{return json(503,{status:'unavailable'});}
 };
}
