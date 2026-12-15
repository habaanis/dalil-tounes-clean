// Composition only; the boot adapter must instantiate db and Auth for projectUrl
// using reviewed server-only configuration. No provider, network or secret here.
import {createFollowRuntime} from './runtime.mjs';
import {createHostedFollowReaders} from './hostedReaders.mjs';
const deny=async()=>null;
export function createHostedFollowRuntime({brand,projectUrl,db,getUser,readMaintenance,readFollowPilot,clock,...options}){
 const readers=createHostedFollowReaders({brand,projectUrl,db,getUser:typeof getUser==='function'?getUser:deny,readMaintenance:typeof readMaintenance==='function'?readMaintenance:deny,readFollowPilot:typeof readFollowPilot==='function'?readFollowPilot:deny,clock});
 return createFollowRuntime({...options,brand,rpc:(name,args)=>db.rpc(name,args),...readers});
}
