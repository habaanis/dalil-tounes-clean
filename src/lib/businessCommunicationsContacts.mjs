import {createBusinessConnectStore} from './businessConnectStore.mjs';
import {dailyActions,localMarketDay} from './businessCommunications.mjs';
// Candidate read-only adapter, not connected to any production UI.
export function contactContext({data,scope,today}){
  if(typeof scope!=="string"||!scope.trim()||!data||data.available!==true)return {available:false,writable:false,contacts:[],actions:[],marketingReady:false};
  if(!Array.isArray(data.contacts))throw Error("unconfirmed-contacts");
  const counts=new Map();
  for(const c of data.contacts)if(c&&typeof c.id==="string"&&c.id)counts.set(c.id,(counts.get(c.id)||0)+1);
  const contacts=data.contacts.filter(c=>c&&counts.get(c.id)===1).map(c=>({
    id:c.id,
    name:typeof c.name==="string"?c.name:"",
    company:typeof c.company==="string"?c.company:"",
    kind:typeof c.kind==="string"?c.kind:"",
    followUp:typeof c.followUp==="string"?c.followUp:""
  }));
  // The original store has already constrained its query by verified owner and scope.
  // Never infer marketing permission from phone, email, notes or QR exchanges.
  const actions=data.writable===true?dailyActions({scope,contacts:contacts.map(c=>({...c,scope})),today}):[];
  return {available:true,writable:data.writable===true,contacts,actions,marketingReady:false};
}

export async function loadCommunicationsContactContext({client,brand,ownerId,scopeId,instant}){
  const markets={"Dalil Tounes":"TN","Lienora France":"FR"};
  if(!Object.prototype.hasOwnProperty.call(markets,brand)||typeof ownerId!=="string"||!ownerId.trim()||typeof scopeId!=="string"||!scopeId.trim())throw Error("unauthorized");
  const today=localMarketDay(markets[brand],instant);
  const store=createBusinessConnectStore(client,brand,ownerId,scopeId);
  const data=await store.load();
  return contactContext({data,scope:scopeId,today});
}
