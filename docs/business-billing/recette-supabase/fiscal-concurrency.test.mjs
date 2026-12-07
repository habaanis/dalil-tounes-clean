// Run only on the disposable PostgreSQL recipe after the SQL test suite.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
const run=promisify(execFile);
const {PGHOST,PGDATABASE,PGUSER,PGPORT,MODE,CI}=process.env;
assert.equal(CI,'true');assert.equal(PGHOST,'127.0.0.1');assert.equal(PGDATABASE,'postgres');assert.equal(PGUSER,'postgres');assert.match(PGPORT??'',/^\d{1,5}$/);assert.ok(['tn','eur'].includes(MODE));
const prefix=MODE==='tn'?'dalil':'sample',schema=`${prefix}_billing_recipe_private`;
const scope='30000000-0000-4000-8000-000000000001',actor='10000000-0000-4000-8000-000000000001',sess='20000000-0000-4000-8000-000000000001';
const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
const args=q=>['-X','-qAt','-v','ON_ERROR_STOP=1','-c',q];
const sql=q=>execFileSync('psql',args(q),{encoding:'utf8',timeout:15000}).trim();
const call=p=>`SELECT public.${prefix}_billing_fiscal_recipe(${lit(actor)},${lit(sess)},${lit(scope)},'rehearse_credit',${lit(JSON.stringify(p))}::jsonb);`;
const orig=kind=>JSON.parse(sql(`SELECT snapshot FROM ${schema}.fiscal_recipe_documents WHERE kind=${lit(kind)} ${kind==='deposit'?'AND allocation_index=2':''} AND scope_id=${lit(scope)};`));
const payload=(o,amount)=>({draftId:o.quoteId,expectedPlanRevision:o.planRevision,originalId:o.id,netMinor:amount,operationId:randomUUID(),reason:'TEST concurrent credit',confirmed:true});
const parallel=(p,q)=>Promise.allSettled([run('psql',args(`BEGIN; SET ROLE service_role; ${call(p)} SELECT pg_sleep(0.35); COMMIT;`),{encoding:'utf8',timeout:15000}),run('psql',args('SET ROLE service_role;'+call(q)),{encoding:'utf8',timeout:15000})]);
const extract=r=>JSON.parse(r.value.stdout.trim().split('\n').find(s=>s.startsWith('{')));
const contiguous=()=>assert.equal(sql(`SELECT count(*)=max(seq) AND min(seq)=1 FROM ${schema}.fiscal_recipe_documents WHERE scope_id=${lit(scope)};`),'t');
test('parallel partial credits cannot exceed original amount',async()=>{
 const o=orig('deposit'),n=Math.floor(o.netMinor/2)+1,p=payload(o,n),q=payload(o,n);
 const rs=await parallel(p,q);assert.equal(rs.filter(r=>r.status==='fulfilled').length,1);assert.match(rs.find(r=>r.status==='rejected').reason.stderr,/credit exceeds original/);
 const got=extract(rs.find(r=>r.status==='fulfilled'));assert.equal(got.netMinor,n);assert.equal(got.originalId,o.id);assert.equal(got.officialNumber,null);
 assert.equal(sql(`SELECT count(*) FROM ${schema}.fiscal_recipe_documents WHERE original_id=${lit(o.id)};`),'1');contiguous();
});
test('parallel retry of same credit returns one immutable document',async()=>{
 const o=orig('balance'),p=payload(o,1),rs=await parallel(p,p);assert.ok(rs.every(r=>r.status==='fulfilled'));
 assert.deepEqual(extract(rs[0]),extract(rs[1]));assert.equal(sql(`SELECT count(*) FROM ${schema}.fiscal_recipe_documents WHERE original_id=${lit(o.id)};`),'1');contiguous();
});
