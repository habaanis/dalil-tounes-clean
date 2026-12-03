// Browser-side transport for the closed agenda pilot. Never contains service credentials.
export const businessAgendaPilotScopeId='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
export async function callAgendaPilot(getClient,ownerId,scopeId,input){
 if(!ownerId||scopeId!==businessAgendaPilotScopeId)throw Error('unavailable');
 const client=await getClient();
 const session=await client.auth.getSession();
 const token=session.data?.session?.access_token;
 if(session.error||!token)throw Error('unauthorized');
 const verified=await client.auth.getUser(token);
 if(verified.error||verified.data?.user?.id!==ownerId||verified.data.user.is_anonymous===true)throw Error('unauthorized');
 const result=await client.functions.invoke('dalil-business-agenda-pilot',{body:input,headers:{Authorization:'Bearer '+token}});
 if(result.error||!result.data||!Object.hasOwn(result.data,'data'))throw Error('unavailable');
 return result.data.data;
}
export async function verifyAgendaPilot(getClient,ownerId,scopeId,enabled){
 if(!enabled||!ownerId||scopeId!==businessAgendaPilotScopeId)return false;
 try{return (await callAgendaPilot(getClient,ownerId,scopeId,{op:'status'}))?.available===true;}catch{return false;}
}
export function makePilotCapability(){
 return {id:crypto.randomUUID(),token:Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')};
}
export function parsePilotCapability(code){
 if(typeof code!=='string')return null;
 const match=code.trim().match(/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9a-f]{64})$/i);
 return match?{id:match[1].toLowerCase(),token:match[2].toLowerCase()}:null;
}
