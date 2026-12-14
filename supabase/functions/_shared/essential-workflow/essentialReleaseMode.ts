// A manual pilot is restricted to one server-configured request, never a caller ID.
// This does not replace publication, automation, directory, or SQL lease gates.
export type EssentialReleaseMode = {kind:'disabled'}|{kind:'automatic'}|{kind:'manual_pilot';requestId:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function chooseEssentialReleaseMode(emailEnabled:boolean,resendKey:string,manualPilotId?:string):EssentialReleaseMode {
 const id=typeof manualPilotId==='string'?manualPilotId.trim():'';
 if(id){
  // Conflicting configurations fail closed; manual mode must never send.
  if(emailEnabled!==false||!uuid.test(id))return {kind:'disabled'};
  return {kind:'manual_pilot',requestId:id.toLowerCase()};
 }
 return emailEnabled===true&&typeof resendKey==='string'&&!!resendKey.trim()?{kind:'automatic'}:{kind:'disabled'};
}
export function releasePermitsRequest(mode:EssentialReleaseMode,id:string):boolean {
 return typeof id==='string'&&uuid.test(id)&&(mode.kind==='automatic'||(mode.kind==='manual_pilot'&&id===mode.requestId));
}
export function releasePermitsAuthority(mode:EssentialReleaseMode,id:string,email:string|null):boolean {
 // Preserve actual consent evidence. If it changes, stop and review; never
 // replace an authorized address with null to manufacture a no-channel outcome.
 return releasePermitsRequest(mode,id)&&(mode.kind==='automatic'||email===null);
}
