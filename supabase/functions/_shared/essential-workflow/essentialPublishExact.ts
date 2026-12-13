import {draftFields,verifyDraft,type DraftTransport,type AirtableRow} from './essentialAirtableAdapter.ts';
import {verifySyncedPrivateDraft,inspectPublicDirectory,type DirectoryReadTransport} from './essentialDirectoryProof.ts';
import type {ServiceRpc} from './essentialPostgresStore.ts';
import type {Lease} from './essentialWorker.ts';
import type {Approval} from './essentialApproval.ts';
const endpoint='https://api.airtable.com/v0/app9Q828Splwvm4jW/tbl8B6aiFeUe0hoQS';
const patch={fldXnmgyyySVC5E3z:true,fldCMVfHSQAijXP7e:'publie',fldujEM2z37bTh635:'Publié'};
const rec=/^rec[A-Za-z0-9]{14}$/;
export function verifyPublishedAirtable(r:AirtableRow,a:Approval,id:string):boolean {
 if(r.id!==id||!rec.test(id)||id===a.sourceAirtableId)return false;
 const expected={...draftFields(a),...patch};
 return Object.entries(expected).every(([k,v])=>JSON.stringify(r.fields[k])===JSON.stringify(v));
}
// Deliberately server-only. Direct exact final status, not "Prêt à publier":
// the verified approval already exists; do not trigger both historical publication rules.
// Airtable has no conditional update transaction with PostgreSQL. Any ambiguity
// stops the worker in review; this function never retries or sends a message.
export async function publishExact(lease:Lease,airtable:DraftTransport,directory:DirectoryReadTransport,service:ServiceRpc,token:string,enabled:boolean,assertAuthority:()=>Promise<boolean>,fetcher:typeof fetch=fetch):Promise<void>{
 const s=lease.state,a=s.approval,id=s.airtableId,ent=s.enterpriseId;
 if(enabled!==true||!token.trim()||s.phase!=='synced_draft'||!id||!rec.test(id)||!ent)throw Error('publication_disabled_or_wrong_phase');
 const matches=await airtable.findExact(a.requestId);
 if(matches.length!==1||matches[0].id!==id||(await airtable.findConflicts(a)).some(r=>r.id!==id))throw Error('duplicate_or_link_changed');
 const before=await airtable.read(id);
 if(before.id!==id||!verifyDraft(before,a))throw Error('airtable_draft_changed');
 if((await verifySyncedPrivateDraft(a,before,directory)).enterpriseId!==ent)throw Error('directory_link_changed');
 if(await assertAuthority()!==true)throw Error('authority_changed');
 const rpc=async(commit:boolean)=>{const {data,error}=await service.rpc('dalil_essential_publish_exact',{p_request_id:a.requestId,p_token:lease.token,p_airtable_id:id,p_enterprise_id:ent,p_commit:commit});if(error||data!==true)throw Error('publication_database_unconfirmed');};
 await rpc(false);
 const res=await fetcher(`${endpoint}/${id}`,{method:'PATCH',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({fields:patch,typecast:false,returnFieldsByFieldId:true}),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!res.ok||!verifyPublishedAirtable(await res.json(),a,id))throw Error('airtable_publication_unknown');
 if(!verifyPublishedAirtable(await airtable.read(id),a,id)||await assertAuthority()!==true)throw Error('airtable_or_authority_changed');
 await rpc(true);
 await inspectPublicDirectory(a,id,ent,directory);
}
