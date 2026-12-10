// Local policy only. The server must independently enforce ownership and authorization.
const kinds = new Set(['quote','invoice','credit','order','delivery','contact','catalog','other']);
const formats = new Set(['pdf','xml','csv','vcf','jpg','png','webp']);
const fail = message => { throw new Error(message); };
const id = value => typeof value === 'string' && /^DEMO-[A-Za-z0-9_-]{1,100}$/.test(value);
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
function scopeValid(s) { if (!s || !['fr','tn'].includes(s.brand) || !id(s.ownerId) || !id(s.profileId) || s.authorized !== true) fail('Unauthorized simulation'); }
function own(s,d) { return d && d.brand===s.brand && d.ownerId===s.ownerId && d.profileId===s.profileId; }
function valid(d) { return id(d.id)&&id(d.contactId)&&kinds.has(d.kind)&&formats.has(d.format)&&day(d.date)&&Number.isSafeInteger(d.bytes)&&d.bytes>=0&&d.originalRetained===true; }
export function listDocuments(scope, records, filter={}) {
  scopeValid(scope); if(!Array.isArray(records)) fail('Invalid documents');
  if(filter.from!==undefined&&!day(filter.from)||filter.to!==undefined&&!day(filter.to)||filter.from&&filter.to&&filter.from>filter.to) fail('Invalid period');
  if(filter.kind!==undefined&&!kinds.has(filter.kind)||filter.contactId!==undefined&&!id(filter.contactId)) fail('Invalid filter');
  const seen=new Set(); const rows=[];
  for(const d of records) { if(!own(scope,d)) continue; if(!valid(d)||seen.has(d.id)) fail('Invalid or duplicate document'); seen.add(d.id);
    if(filter.kind&&d.kind!==filter.kind||filter.contactId&&d.contactId!==filter.contactId||filter.from&&d.date<filter.from||filter.to&&d.date>filter.to) continue;
    rows.push(Object.freeze({id:d.id,kind:d.kind,format:d.format,date:d.date,bytes:d.bytes,contactId:d.contactId})); }
  return Object.freeze(rows.sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id)));
}
export function planExport(scope, records, selectedIds) {
  if(!Array.isArray(selectedIds)||!selectedIds.length||selectedIds.length>100||new Set(selectedIds).size!==selectedIds.length) fail('Invalid selection');
  const docs=new Map(listDocuments(scope,records).map(d=>[d.id,d])); let bytes=0;
  const files=selectedIds.map(key=>{const d=docs.get(key);if(!d)fail('Document unavailable'); bytes+=d.bytes;if(!Number.isSafeInteger(bytes)||bytes>50*1024*1024)fail('Export limit exceeded');return Object.freeze({id:d.id,name:`${d.kind}-${d.id}.${d.format}`,bytes:d.bytes});});
  return Object.freeze({mode:files.length===1?'individual':'zip',bytes,files:Object.freeze(files),deleteOriginals:false,simulation:true});
}
// Only a dedicated, disposable application cache is eligible. Never delete the app shell,
// arbitrary origin caches, IndexedDB, localStorage or downloaded files.
export async function clearTemporaryDocuments(scope, cacheStorage) {
  scopeValid(scope); const name=`${scope.brand==='fr'?'lienora':'dalil'}-document-temp-v1-${scope.ownerId}-${scope.profileId}`;
  const names=await cacheStorage.keys(); if(!names.includes(name))return false;
  return await cacheStorage.delete(name);
}
