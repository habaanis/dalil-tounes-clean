// Public request handler, shared by both brands. No deployment configuration here.
const action='business_connect';
const notice='bc-recontact-v1';
const maxBytes=8192;
const scopePattern=/^[a-zA-Z0-9_-]{1,100}$/;
const submissionPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern=/^\+?[\d ().-]+$/;
const reply=(body,status,origin)=>new Response(JSON.stringify(body),{status,headers:{
  'content-type':'application/json; charset=utf-8','cache-control':'no-store','vary':'Origin','x-content-type-options':'nosniff',
  ...(origin?{'access-control-allow-origin':origin}:{})
}});
async function readJson(req){
  const length=req.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes))throw Error('size');
  if(!/^application\/json(?:\s*;|\s*$)/i.test(req.headers.get('content-type')||''))throw Error('type');
  const reader=req.body?.getReader();
  if(!reader)throw Error('json');
  const chunks=[];let total=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
      if(total>maxBytes){await reader.cancel();throw Error('size');}chunks.push(value);}
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw Error('json');}
}
function validInput(value,validScope){
  if(!value||typeof value!=='object'||Array.isArray(value)||!validScope(value.profileId)||value.consent!==true||value.notice!==notice||typeof value.submissionId!=='string'||!submissionPattern.test(value.submissionId))return null;
  const fields={};
  for(const [key,max] of [['name',150],['company',150],['phone',150],['email',254]]){
    const val=value[key];if(typeof val!=='string'||val.length>max||/[\u0000-\u001f\u007f]/.test(val))return null;
    fields[key]=val.trim();
  }
  if((!fields.name&&!fields.company)||(!fields.phone&&!fields.email))return null;
  if(fields.email&&!emailPattern.test(fields.email))return null;
  const digits=fields.phone.replace(/[^\d+]/g,'').replace(/^00/,'+');
  if(fields.phone&&(!phonePattern.test(fields.phone)||!/^\+?\d{5,18}$/.test(digits)))return null;
  if(typeof value.challenge!=='string'||value.challenge.length<1||value.challenge.length>2048||!/^[\x21-\x7e]+$/.test(value.challenge))return null;
  return {profileId:value.profileId,requestId:value.submissionId.toLowerCase(),fields,challenge:value.challenge};
}
export function createPublicConnectHandler({enabled=false,sitekey='',allowedOrigins=[],validScope=id=>typeof id==='string'&&scopePattern.test(id),available,verify,receive,now=()=>Date.now()}){
  const origins=new Set(allowedOrigins.filter(origin=>{try{const u=new URL(origin);return u.protocol==='https:'&&u.origin===origin&&!u.username&&!u.password;}catch{return false;}}));
  return async req=>{
    const origin=req.headers.get('origin')||'';
    if(!origins.has(origin))return reply({error:'forbidden'},403,'');
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'apikey,content-type','cache-control':'no-store','vary':'Origin'}});
    if(!enabled)return reply(req.method==='GET'?{available:false}:{error:'unavailable'},req.method==='GET'?200:503,origin);
    try{
      if(req.method==='GET'){
        const id=new URL(req.url).searchParams.get('profileId');
        const ready=validScope(id)&&await available(id)===true;
        return reply(ready&&sitekey?{available:true,sitekey}:{available:ready},200,origin);
      }
      if(req.method!=='POST')return reply({error:'method'},405,origin);
      let body;
      try{body=await readJson(req);}catch(error){return reply({error:'invalid'},error.message==='size'?413:error.message==='type'?415:400,origin);}
      const input=validInput(body,validScope);
      if(!input)return reply({error:'invalid'},400,origin);
      if(await available(input.profileId)!==true)return reply({error:'unavailable'},404,origin);
      const result=await verify(input.challenge);
      const age=now()-Date.parse(result?.challenge_ts||'');
      if(result?.success!==true||result.hostname!==new URL(origin).hostname||result.action!==action||result.cdata!==input.profileId||!Number.isFinite(age)||age < -10000||age > 300000)
        return reply({error:'verification'},403,origin);
      // A retry requires fresh challenge verification, but retains the same receipt ID.
      const accepted=await receive({scopeId:input.profileId,requestId:input.requestId,...input.fields,agreed:true,notice});
      if(accepted!==true)return reply({error:'unavailable'},503,origin);
      return reply({accepted:true},200,origin);
    }catch{return reply({error:'unavailable'},503,origin);}
  };
}
