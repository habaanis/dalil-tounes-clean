// Actual parallel transactions, disposable GitHub runner only; no hosted credentials.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID,randomBytes} from 'node:crypto';
const run=promisify(execFile);
const {PGHOST,PGDATABASE,PGUSER,PGPORT,MODE,CI}=process.env;
assert.equal(CI,'true');assert.equal(PGHOST,'127.0.0.1');assert.equal(PGDATABASE,'postgres');assert.equal(PGUSER,'postgres');assert.match(PGPORT??'',/^\d{1,5}$/);assert.ok(['tn','eur'].includes(MODE));
const prefix=MODE==='tn'?'dalil':'sample',currency=MODE==='tn'?'TND':'EUR',scale=MODE==='tn'?1000:100;
const scope='30000000-0000-4000-8000-000000000001',actor='10000000-0000-4000-8000-000000000001',sess='20000000-0000-4000-8000-000000000001',contact='40000000-0000-4000-8000-000000000001';
const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
const args=q=>['-X','-qAt','-v','ON_ERROR_STOP=1','-c',q];
const sql=q=>execFileSync('psql',args(q),{encoding:'utf8',timeout:15000}).trim();
const ownerCall=(name,action,input)=>`SELECT public.${prefix}_billing_${name}_recipe(${lit(actor)},${lit(sess)},${lit(scope)},${lit(action)},${lit(JSON.stringify(input))}::jsonb);`;
const call=q=>JSON.parse(sql('SET ROLE service_role;'+q));
const recipient=(action,input)=>call(`SELECT public.${prefix}_billing_share_recipient_recipe(${lit(action)},${lit(JSON.stringify(input))}::jsonb);`);
const schema=`${prefix}_billing_recipe_private`,table=MODE==='tn'?'dalil_boutique_customer_orders':'sample_boutique_customer_requests';
test('parallel confirmed conversion persists one immutable multilined command',async()=>{
 const before=sql(`SELECT count(*) FROM public.${table}`);
 const draft=call(ownerCall('draft','create',{operationId:randomUUID(),selection:{contactId:contact,requestId:null,confirmed:true},fields:{title:'Multi-line fictional service',expiresAt:Date.now()+86400000,discountPercent:'0',lines:[{description:'Service A',quantity:'1.5',unitPrice:'10.50'},{description:'Service B',quantity:'2',unitPrice:'2.25'}]}}));
 assert.equal(draft.amounts.netMinor,20.25*scale);
 const tokenHash=randomBytes(32).toString('hex'),proofHash=randomBytes(32).toString('hex');
 const prepared=call(ownerCall('share_owner','prepare',{draftId:draft.id,expectedRevision:1,tokenHash,proofHash}));
 call(ownerCall('share_owner','mark_shared',{draftId:draft.id,shareId:prepared.shareId}));
 const acceptance=recipient('respond',{tokenHash,proofHash,confirmed:true,decision:'accepted',revision:1});
 assert.equal(acceptance.status,'accepted');
 const convert=ownerCall('order','convert',{draftId:draft.id,expectedRevision:1,confirmed:true});
 // The first transaction holds the existing scope lock until commit; a second
 // connection must wait and return the very same record after it commits.
 const a=run('psql',args(`BEGIN; SET ROLE service_role; ${convert} SELECT pg_sleep(0.5); COMMIT;`),{encoding:'utf8',timeout:15000});
 const b=run('psql',args('SET ROLE service_role;'+convert),{encoding:'utf8',timeout:15000});
 const [ra,rb]=await Promise.all([a,b]);
 const first=JSON.parse(ra.stdout.trim().split('\n').find(s=>s.startsWith('{'))),second=JSON.parse(rb.stdout.trim());
 assert.deepEqual(first,second);
 assert.equal(first.currency,currency);assert.equal(first.netMinor,draft.amounts.netMinor);assert.equal(first.sourceRequestId,null);assert.equal(first.contactId,contact);
 assert.equal(sql(`SELECT count(*) FROM ${schema}.converted_orders WHERE draft_id=${lit(draft.id)}`),'1');
 assert.equal(sql(`SELECT count(*) FROM public.${table}`),before);
 assert.deepEqual(call(ownerCall('draft','read',{draftId:draft.id})),draft);
 assert.equal(first.officialNumber,null);assert.equal(first.canIssue,false);
});
