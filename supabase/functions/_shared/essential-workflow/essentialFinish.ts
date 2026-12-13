import type {State} from './essentialPublicationFlow.ts';
import type {DraftTransport} from './essentialAirtableAdapter.ts';
import {verifyPublishedAirtable} from './essentialPublishExact.ts';
import {inspectPublicDirectory,type DirectoryReadTransport} from './essentialDirectoryProof.ts';
import type {ServiceRpc} from './essentialPostgresStore.ts';
const rec=/^rec[A-Za-z0-9]{14}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const endpoint='https://api.airtable.com/v0/app9Q828Splwvm4jW/tblk6Q4bZeJ5QFOib';
const status='fldpXDFVEJ7P6UCfB', notes='flda9xQ28IBLhGCrd',type='fldEKiLyMuQYpn97B';
const finalStatus='Inscrit sur le site';
const pending=new Set(['Nouveau','À contacter','Contacté','En attente','Informations reçues','Validé']);
// Only the existing intake receipt is updated, not the enterprise row. A verified
// notification outcome is separate from the inscription status. No blind retry.
export async function closeExact(s:State,airtable:DraftTransport,directory:DirectoryReadTransport,service:ServiceRpc,token:string,enabled:boolean,observeDirectory:()=>Promise<boolean>,fetcher:typeof fetch=fetch):Promise<void>{
 const a=s.approval,id=a.sourceAirtableId,ent=s.enterpriseId,at=s.airtableId;
 if(enabled!==true||!token.trim()||s.phase!=='done'||!['sent','manual_whatsapp','no_channel'].includes(s.notificationOutcome??'')||!uuid.test(a.requestId)||!rec.test(id)||!at||!rec.test(at)||id===at||!ent)throw Error('closure_disabled_or_wrong_phase');
 if(!verifyPublishedAirtable(await airtable.read(at),a,at))throw Error('airtable_publication_unconfirmed');
 await inspectPublicDirectory(a,at,ent,directory);
 if(await observeDirectory()!==true)throw Error('directory_card_unconfirmed');
 const rpc=async(commit:boolean)=>{const {data,error}=await service.rpc('dalil_essential_close_request',{p_request_id:a.requestId,p_source_airtable_id:id,p_commit:commit});if(error||data!==true)throw Error('closure_database_unconfirmed');};
 await rpc(false);
 const verify=(r:unknown):string=>{if(!r||typeof r!=='object')throw Error('invalid_receipt');const v=r as {id:string;fields:Record<string,unknown>};if(v.id!==id||!v.fields||v.fields[type]!=='Entreprise'||typeof v.fields[notes]!=='string'||!v.fields[notes].split(/\r?\n/).some(line=>line.trim()===`ID Supabase: ${a.requestId}`)||typeof v.fields[status]!=='string')throw Error('receipt_identity_unconfirmed');return v.fields[status] as string;};
 const request=async(method:'GET'|'PATCH')=>{const url=new URL(`${endpoint}/${id}`);url.searchParams.set('returnFieldsByFieldId','true');const response=await fetcher(url,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},...(method==='PATCH'?{body:JSON.stringify({fields:{[status]:finalStatus},typecast:false})}:{}),redirect:'error',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error('receipt_outcome_unknown');return verify(await response.json());};
 const before=await request('GET');
 if(before!==finalStatus){if(!pending.has(before))throw Error('receipt_status_conflict');if(await request('PATCH')!==finalStatus)throw Error('receipt_update_unconfirmed');}
 if(await request('GET')!==finalStatus)throw Error('receipt_update_unconfirmed');
 await rpc(true);
}
// Resend adapter: real HTTP contract; feature disabled until controlled test.
// This is called only with the durable claimed plan after revalidation by the worker.
export function transactionalSender(key:string,enabled:boolean,fetcher:typeof fetch=fetch){
 return async(message:{recipient:string;subject:string;text:string;key:string}):Promise<{providerId:string}>=>{
  if(enabled!==true||!key.trim())throw Error('email_disabled');
  if(!/^dalil-essential\/[0-9a-f-]{36}\/published\/v1$/i.test(message.key)||message.recipient.length>180||!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(message.recipient)||/[\r\n]/.test(message.subject)||!message.text.trim()||message.text.includes('https://')||message.text.includes('http://'))throw Error('invalid_transactional_message');
  const r=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':message.key},body:JSON.stringify({from:'Dalil Tounes <notifications@dalil-tounes.com>',to:[message.recipient],subject:message.subject,text:message.text}),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('email_outcome_unknown');const body=await r.json();if(typeof body?.id!=='string'||!body.id.trim())throw Error('email_acceptance_unknown');return {providerId:body.id};
 };
}
