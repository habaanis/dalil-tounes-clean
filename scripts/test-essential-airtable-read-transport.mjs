import assert from 'node:assert/strict';
import {EssentialAirtableHttp as Reserve} from '../supabase/functions/admin-essential-reserve/essentialAirtableHttp.ts';
import {EssentialAirtableHttp as Preflight} from '../supabase/functions/admin-essential-preflight/essentialAirtableHttp.ts';
import {EssentialAirtableHttp as Worker} from '../supabase/functions/_shared/essential-workflow/essentialAirtableHttp.ts';
const id='rec00000000000001';
let checks=0;
for(const Transport of [Reserve,Preflight,Worker]){
 const requests=[];
 const adapter=new Transport(' pat.fixture \n',async(url,options)=>{
  requests.push({url,options});
  return new Response(JSON.stringify({id,fields:{}}),{status:200});
 });
 assert.deepEqual(await adapter.read(id),{id,fields:{}});checks++;
 assert.equal(typeof requests[0].url,'string');checks++;
 const url=new URL(requests[0].url);
 assert.equal(url.origin,'https://api.airtable.com');checks++;
 assert.equal(url.pathname.split('/').at(-1),id);checks++;
 assert.equal(url.searchParams.get('returnFieldsByFieldId'),'true');checks++;
 assert.equal(requests[0].options.method,'GET');checks++;
 assert.equal(requests[0].options.redirect,'manual');checks++;
 assert.equal(requests[0].options.headers.Authorization,'Bearer pat.fixture');checks++;
 for(const status of [301,302,307,308,401,403,404,429,500]){
  let calls=0;
  const rejected=new Transport('pat.fixture',async()=>{calls++;return new Response(null,{status});});
  await assert.rejects(()=>rejected.read(id),/airtable_read_failed/);checks++;
  assert.equal(calls,1);checks++;
 }
 assert.throws(()=>new Transport(' '),/missing_token/);checks++;
 assert.throws(()=>new Transport('pat.bad\ninner'),/invalid_token_format/);checks++;
 let calls=0;
 const rejected=new Transport('pat.fixture',async()=>{calls++;throw Error('unexpected_request');});
 await assert.rejects(()=>rejected.read('../unsafe'),/invalid_id/);checks++;
 assert.equal(calls,0);checks++;
}
console.log('Essential Airtable read transport: '+checks+' assertions passed (no network)');
