import {draftFields,verifyDraft,type AirtableRow,type DraftTransport} from './essentialAirtableAdapter.ts';
import {verifySyncedPrivateDraft,type DirectoryReadTransport} from './essentialDirectoryProof.ts';
import type {Lease} from './essentialWorker.ts';
import type {ServiceRpc} from './essentialPostgresStore.ts';
import type {Approval} from './essentialApproval.ts';
const endpoint='https://api.airtable.com/v0/app9Q828Splwvm4jW/tbl8B6aiFeUe0hoQS';
const rec=/^rec[A-Za-z0-9]{14}$/;
// Exact, lease-scoped create only. No PATCH, publication or arbitrary payload.
// The production caller must independently verify the live lease and current authority.
export function scopedDraftTransport(read:DraftTransport,a:Approval,token:string,enabled:boolean,assertLease:()=>Promise<boolean>,f:typeof fetch=fetch):DraftTransport {
 return {findExact:id=>read.findExact(id),findConflicts:x=>read.findConflicts(x),read:id=>read.read(id),async createPrivate(fields){
  if(enabled!==true||!token.trim())throw Error('draft_writes_disabled');
  const expected=draftFields(a);if(Object.keys(fields).length!==Object.keys(expected).length||!Object.entries(expected).every(([k,v])=>JSON.stringify(fields[k])===JSON.stringify(v)))throw Error('draft_payload_mismatch');
  if(await assertLease()!==true)throw Error('lease_unconfirmed');
  const r=await f(endpoint,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({records:[{fields:expected}],typecast:false,returnFieldsByFieldId:true}),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('draft_create_outcome_unknown');
  const body=await r.json();if(!body||!Array.isArray(body.records)||body.records.length!==1||!rec.test(body.records[0]?.id??'')||!verifyDraft(body.records[0],a))throw Error('draft_create_unconfirmed');
  return body.records[0] as AirtableRow;
 }};
}
export async function materializePrivateDraft(lease:Lease,airtable:DraftTransport,directory:DirectoryReadTransport,service:ServiceRpc,enabled:boolean){
 const s=lease.state;
 if(enabled!==true||s.phase!=='airtable_draft'||!s.airtableId)throw Error('transfer_disabled_or_wrong_phase');
 const row=await airtable.read(s.airtableId);if(row.id!==s.airtableId||!verifyDraft(row,s.approval))throw Error('airtable_draft_unconfirmed');
 const {data,error}=await service.rpc('dalil_essential_materialize_draft',{p_request_id:s.approval.requestId,p_token:lease.token,p_airtable_id:s.airtableId});
 if(error||typeof data!=='string')throw Error('draft_transfer_unconfirmed');
 const proof=await verifySyncedPrivateDraft(s.approval,await airtable.read(s.airtableId),directory);
 if(proof.enterpriseId!==data)throw Error('draft_transfer_link_mismatch');return proof;
}
