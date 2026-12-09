// Shared limiter for private candidate gateways. Database time only. Fail closed on errors.
const professional=new Set(['manage','reminder-optin','boutique-results','manual-handoff']);
export function createCommunicationsRequestLimiter({brand,queryPrivate,enabled=false}){
 if(!['Dalil Tounes','Lienora France'].includes(brand)||typeof queryPrivate!=='function')throw Error('invalid-context');
 return async function allowRequest(context){
  if(enabled!==true)return false;
  const kind=context?.kind,bucket=kind==='resolve'?'public-links':kind==='recipient-consent'?'recipient-consent':professional.has(kind)?'professional':null;
  if(!bucket)return false;
  try{return await queryPrivate('take_request_slot',[bucket])===true;}catch{return false;}
 };
}
