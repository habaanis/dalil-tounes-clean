import {createBrowserCreationJournal,createRecoverableQuoteClient} from './creation-recovery.mjs';
import {createHostedTransport,discoverHostedPilot} from './hosted-transport.mjs';
import {createQuoteRegister} from './quote-register.mjs';
// Closed-by-default preview of the hosted route. No service credentials, no writes during load.
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const markets={fr:{profile:'4e86d9c2-b44a-4d94-867e-e491c2f67a1a',host:'app.lienora.fr',table:'lienora_business_connect_contacts'},tn:{profile:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',host:'app.dalil-tounes.com',table:'dalil_business_connect_contacts'}};
// One exact professional account host per market; never accept platform aliases or preview hosts.
export function billingPilotHostAllowed(market,host){return (market==='tn'||market==='fr')&&host===markets[market].host;}
export function createPilotConnection({market,profileId,ownerId,contactId,host,enabled,getClient,onClosed,journalFactory=opts=>createBrowserCreationJournal({...opts,storage:globalThis.localStorage,locks:globalThis.navigator?.locks})}={}){
 const m=markets[market];let stopped=false,port=null,register=null,subscription=null,loading=false;
 function close(){if(stopped)return;stopped=true;port?.close();register?.conceal();subscription?.unsubscribe();onClosed?.();}
 async function open(){
  if(stopped||loading||!m||enabled!==true||!billingPilotHostAllowed(market,host)||profileId!==m.profile||!uuid(ownerId)||(contactId!==undefined&&!uuid(contactId))||typeof getClient!=='function')return null;
  loading=true;
  try{
   const client=await getClient();if(stopped)return null;
   const auth=client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||!session||session.user?.id!==ownerId||session.user?.is_anonymous!==false)close();});
   subscription=auth?.data?.subscription;if(!subscription||typeof subscription.unsubscribe!=='function')throw Error('AUTH_LISTENER');
   if(stopped){subscription.unsubscribe();return null;}
   let discovery=null;
   if(contactId===undefined){discovery=await discoverHostedPilot({market,profileId,allowedUserId:ownerId,client,enabled:true});if(stopped||!discovery.available){close();return null;}contactId=discovery.allowedContactId;}
   port=createHostedTransport({market,profileId,allowedUserId:ownerId,allowedContactId:contactId,client,enabled:true});
   const initial=await port.readiness();if(stopped||!initial.available||(discovery&&discovery.scopeId!==initial.scopeId)){close();return null;}
   // Only the specifically approved fictitious contact, from existing user-scoped RLS.
   const {data,error}=await client.from(m.table).select('id,scope_id,name').eq('scope_id',profileId).eq('id',contactId).maybeSingle();
   if(stopped||error||!data||data.id!==contactId||data.scope_id!==profileId||typeof data.name!=='string'||!data.name.trim()||data.name!=='RECETTE FACTURATION - CONTACT FICTIF'){close();return null;}
   const final=await port.readiness();if(stopped||!final.available||final.scopeId!==initial.scopeId){close();return null;}
   const journal=journalFactory({market,scopeId:initial.scopeId,ownerId});
   const quoteClient=createRecoverableQuoteClient({client:port.quote,journal,contactId});
   register=createQuoteRegister({market,scopeId:initial.scopeId,client:quoteClient});
   return Object.freeze({register,contacts:Object.freeze([{id:data.id,name:data.name}]),conversion:port.conversion,finance:port.finance(initial.scopeId)});
  }catch{close();return null;}
 }
 return Object.freeze({open,close});
}
