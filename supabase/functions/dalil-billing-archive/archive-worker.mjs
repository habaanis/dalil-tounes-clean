import {checkedFinanceSummary} from './hosted-finance.mjs';
import {renderArchivedSummaryPdf} from './payment-document-formats.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const safe=v=>v&&v.environment==='simulation'&&v.canIssue===false&&v.canTransmit===false;
const deny=()=>{throw Error('ARCHIVE_UNAVAILABLE');};
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
async function digest(b){return new Uint8Array(await crypto.subtle.digest('SHA-256',b));}
async function documentId(scope,invoice,revision){const b=(await digest(new TextEncoder().encode(`billing-archive-v1:${scope}:${invoice}:${revision}`))).slice(0,16);b[6]=(b[6]&15)|0x80;b[8]=(b[8]&63)|0x80;const h=hex(b);return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;}
// All privileged adapters are server-only. Browser supplies only invoice ID, never PDF bytes,
// scope, object path, digest, claims, user identity or amounts. No overwrites or deletion.
export async function archiveCurrent({market,invoiceId,identity,readiness,readFinance,listDocuments,uploadImmutable,readObject,finalize}){
 if(!['fr','tn'].includes(market)||!uuid(invoiceId))deny();
 const actor=await identity();if(!uuid(actor?.id)||!uuid(actor?.sessionId))deny();
 const ready=async()=>{const r=await readiness();if(!safe(r)||r.available!==true||r.market!==market||r.currency!==(market==='fr'?'EUR':'TND')||!uuid(r.scopeId)||!uuid(r.allowedContactId))deny();return r;};
 const r=await ready();const ctx={market,scopeId:r.scopeId,contactId:r.allowedContactId,invoiceId};
 const finance=await readFinance(invoiceId);if(!safe(finance))deny();const s=checkedFinanceSummary(finance.summary,ctx);
 if(s.revision>=1000000)deny();const revision=s.revision+1;
 const id=await documentId(r.scopeId,invoiceId,revision);const path=`${r.scopeId}/${id}.pdf`;
 const bytes=renderArchivedSummaryPdf(market,r.scopeId,r.allowedContactId,invoiceId,s);const sha256=hex(await digest(bytes));
 const args={actorId:actor.id,sessionId:actor.sessionId,scopeId:r.scopeId,contactId:r.allowedContactId,invoiceId,id,revision,byteSize:bytes.length,sha256};
 const docs=await listDocuments(invoiceId);if(!safe(docs)||!Array.isArray(docs.documents)||docs.documents.length>100)deny();
 const existing=docs.documents.find(d=>d.format==='pdf'&&d.revision===revision);
 const matches=d=>d?.id===id&&d.invoice_id===invoiceId&&d.revision===revision&&d.format==='pdf'&&d.mime_type==='application/pdf'&&d.object_name===path&&d.byte_size===bytes.length&&d.sha256===sha256;
 if(existing&&!matches(existing))deny();if(!existing&&docs.documents.length>=100)deny();
 const now=await ready();if(now.scopeId!==r.scopeId||now.allowedContactId!==r.allowedContactId)deny();
 const again=await identity();if(again?.id!==actor.id||again?.sessionId!==actor.sessionId)deny();
 if(!existing){await uploadImmutable(path,bytes);} // adapter must never overwrite; conflict may be a safe retry
 const stored=await readObject(path);if(!(stored instanceof Uint8Array)||stored.length!==bytes.length||hex(await digest(stored))!==sha256)deny();
 // The trusted finalizer rechecks live membership, session, current finance revision and storage metadata
 // atomically; an interrupted upload is unreadable by the browser until the metadata is committed.
 const receipt=await finalize(args);if(!safe(receipt)||receipt.ok!==true||receipt.id!==id||receipt.revision!==revision)deny();
 const after=await ready();if(after.scopeId!==r.scopeId||after.allowedContactId!==r.allowedContactId)deny();
 const checked=await identity();if(checked?.id!==actor.id||checked?.sessionId!==actor.sessionId)deny();
 return {id,revision,environment:'simulation',canIssue:false,canTransmit:false};
}
