import type { Approval } from './essentialApproval.ts';
import { draftFields, type AirtableRow, type DraftTransport } from './essentialAirtableAdapter.ts';
const base='app9Q828Splwvm4jW', table='tbl8B6aiFeUe0hoQS';
const rec=/^rec[A-Za-z0-9]{14}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ids=['fldUZNXsLk2TauE27','fldRa1cMKbVsFxS9m','fld6THJJqQmeAXvFC','fld5PSio3tJcGzxXE','fldG7OTBoQPDY8Apt','fldXVkADAdKvXtQiU'];
function row(x:unknown):AirtableRow {if(!x||typeof x!=='object')throw Error('invalid_record');const r=x as AirtableRow;if(!rec.test(r.id)||!r.fields||typeof r.fields!=='object'||Array.isArray(r.fields))throw Error('invalid_record');return r;}
const norm=(x:unknown)=>typeof x==='string'?x.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase():'';
const phone=(x:unknown)=>{if(typeof x!=='string')return '';const d=x.replace(/\D/g,'');return d.length===8?'216'+d:d.startsWith('00216')?d.slice(2):d;};
// Transport deliberately read-only. No production mutation can occur through it.
export class EssentialAirtableHttp implements DraftTransport {
 private token:string; private fetcher:typeof fetch;
 constructor(token:string,fetcher:typeof fetch=fetch){const normalized=token.trim();if(!normalized)throw Error('missing_token');if(!/^[A-Za-z0-9._~+\/-]+=*$/.test(normalized))throw Error('invalid_token_format');this.token=normalized;this.fetcher=fetcher;}
 private async get(path:string,params:URLSearchParams){const query=params.toString();const u=`https://api.airtable.com/v0/${base}/${table}${path}${query?'?'+query:''}`;const r=await this.fetcher(u,{method:'GET',headers:{Authorization:`Bearer ${this.token}`},redirect:'manual',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('airtable_read_failed');return await r.json();}
 private async all():Promise<AirtableRow[]>{const result:AirtableRow[]=[];const offsets=new Set<string>(),records=new Set<string>();let offset:string|undefined;for(let page=0;page<1000;page++){const q=new URLSearchParams({pageSize:'100',returnFieldsByFieldId:'true'});for(const id of ids)q.append('fields[]',id);if(offset)q.set('offset',offset);const d=await this.get('',q);if(!d||!Array.isArray(d.records)||d.records.length>100)throw Error('invalid_page');for(const v of d.records){const r=row(v);if(records.has(r.id))throw Error('unstable_pagination');records.add(r.id);result.push(r);}if(d.offset===undefined)return result;if(typeof d.offset!=='string'||!d.offset||offsets.has(d.offset))throw Error('invalid_offset');offsets.add(d.offset);offset=d.offset;}throw Error('pagination_limit');}
 async inspect(a:Approval){draftFields(a);const rows=await this.all();return {markers:rows.filter(r=>r.fields[ids[0]]===a.requestId),conflicts:rows.filter(r=>r.fields[ids[1]]===a.placeId||(norm(r.fields[ids[2]])===norm(a.draft.nom)&&norm(r.fields[ids[3]])===norm(a.draft.ville))||[ids[4],ids[5]].some(k=>phone(r.fields[k])===phone(a.draft.telephone)))};}
 async findExact(requestId:string){if(!uuid.test(requestId))throw Error('invalid_request');return (await this.all()).filter(r=>r.fields[ids[0]]===requestId);}
 async findConflicts(a:Approval){draftFields(a);return (await this.all()).filter(r=>r.fields[ids[1]]===a.placeId||(norm(r.fields[ids[2]])===norm(a.draft.nom)&&norm(r.fields[ids[3]])===norm(a.draft.ville))||[ids[4],ids[5]].some(k=>phone(r.fields[k])===phone(a.draft.telephone)));}
 async read(id:string){if(!rec.test(id))throw Error('invalid_id');const r=row(await this.get('/'+id,new URLSearchParams({returnFieldsByFieldId:'true'})));if(r.id!==id)throw Error('record_mismatch');return r;}
 async createPrivate(_fields:Record<string,unknown>):Promise<AirtableRow>{throw Error('production_writes_locked');}
}
