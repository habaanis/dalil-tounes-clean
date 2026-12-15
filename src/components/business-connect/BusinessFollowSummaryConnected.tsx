import {useCallback} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import BusinessFollowSummary from './BusinessFollowSummary';

type Brand='Dalil Tounes'|'Lienora France';
type Channel='push'|'email'|'whatsapp'|'sms';
type Count={channel:Channel;active:number;pending:number;revoked:number;expired:number};
type Result={status:'available';channels:Count[];commercialSending:false}|{status:'unavailable'};
const config={
 'Dalil Tounes':{scope:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',endpoint:'https://kmvjegbtroksjqaqliyv.supabase.co/functions/v1/dalil-business-follow',origins:['https://dalil-tounes.com','https://www.dalil-tounes.com','https://app.dalil-tounes.com','https://appli.dalil-tounes.com']},
 'Lienora France':{scope:'4e86d9c2-b44a-4d94-867e-e491c2f67a1a',endpoint:'https://pfrihjrfiynbdtdhqzey.supabase.co/functions/v1/lienora-business-follow',origins:['https://lienora.fr','https://www.lienora.fr','https://app.lienora.fr']}
} as const;
const channels:Channel[]=['push','email','whatsapp','sms'];
// Only the server verifies the token/session, current owner and entitlement. No direct privileged RPC.
export default function BusinessFollowSummaryConnected({brand,scopeId,language,getClient}:{brand:Brand;scopeId:string;language?:string;getClient:()=>SupabaseClient|Promise<SupabaseClient>}){
 const m=config[brand];
 const load=useCallback(async(scope:string,signal:AbortSignal):Promise<Result>=>{
  if(!m||scope!==scopeId||scope!==m.scope||typeof window==='undefined'||!m.origins.some(v=>v===window.location.origin)||signal.aborted)return {status:'unavailable'};
  try{const {data,error}=await (await getClient()).auth.getSession();const token=data.session?.access_token;
   if(error||typeof token!=='string'||!token||signal.aborted)return {status:'unavailable'};
   const response=await fetch(m.endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action:'summary',scope}),signal,redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
   if(!response.ok)return {status:'unavailable'};
   const value=await response.json();
   if(value?.status!=='available'||value.commercialSending!==false||!Array.isArray(value.channels)||value.channels.length!==4)return {status:'unavailable'};
   const seen=new Set<Channel>();const rows:Count[]=[];
   for(const c of value.channels){if(!channels.includes(c?.channel)||seen.has(c.channel)||['active','pending','revoked','expired'].some(k=>!Number.isSafeInteger(c[k])||c[k]<0))return {status:'unavailable'};seen.add(c.channel);rows.push({channel:c.channel,active:c.active,pending:c.pending,revoked:c.revoked,expired:c.expired});}
   return {status:'available',channels:rows,commercialSending:false};
  }catch{return {status:'unavailable'};}
 },[m,scopeId,getClient]);
 if(!m||m.scope!==scopeId)return null;
 return <BusinessFollowSummary key={brand+'|'+scopeId} scopeId={scopeId} language={language} load={load}/>;
}
