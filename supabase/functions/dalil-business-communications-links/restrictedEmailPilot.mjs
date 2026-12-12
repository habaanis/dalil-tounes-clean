// Server-only gate for the first real email consent test; never grants access.
const prefix='dalil_communications_email_';
const scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const email=v=>typeof v==='string'&&v.length<=254&&v===v.trim().toLowerCase()&&/^[^\s@]+@[^\s@]+\.[a-z]{2,63}$/.test(v);
const blocked=()=>({data:null,error:null});
export function createRestrictedEmailPilot({contactId,address,rpc,delivery}){
 if(!uuid(contactId)||!email(address)||typeof rpc!=='function'||delivery?.mode!=='pilot'||typeof delivery.send!=='function')throw Error('invalid-pilot');
 const guardedRpc=async(name,args)=>{
  if(typeof name!=='string')return blocked();
  if(!name.startsWith(prefix))return rpc(name,args);
  if(!args||args.p_scope!==scope)return blocked();
  const operation=name.slice(prefix.length),contact=args.p_contact===contactId,destination=args.p_email===address;
  if(operation==='contact'&&!contact)return blocked();
  if(operation==='invite_read'&&!destination)return blocked();
  if(['issue','start','confirm'].includes(operation)&&(!contact||!destination))return blocked();
  if(!['contact','invite_read','issue','start','challenge','confirm'].includes(operation))return blocked();
  const result=await rpc(name,args);
  if(['contact','invite_read','challenge'].includes(operation)){
   const row=result?.data,id=operation==='challenge'?row?.contactId:row?.id;
   if(result?.error||id!==contactId||row?.email!==address||row?.scopeId!==scope)return blocked();
  }
  return result;
 };
 return Object.freeze({rpc:guardedRpc,delivery:Object.freeze({mode:'pilot',ready:delivery.ready===true,async send(input){return delivery.ready===true&&input?.recipient===address?delivery.send(input):{status:'not-sent'};}})});
}
