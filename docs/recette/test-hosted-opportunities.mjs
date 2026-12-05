import test from 'node:test';
import assert from 'node:assert/strict';
import {buildHostedRecipeSql} from './prepare-hosted-opportunities.mjs';
const ref='recipe00000000000001';
test('hosted recipe build refuses known projects and malformed references',()=>{
 for(const bad of ['kmvjegbtroksjqaqliyv','pfrihjrfiynbdtdhqzey','galrmxlvixiyiiijraml','mrphegsznbfpcdvnficl','prod','abc\' OR 1=1','https://example.invalid'])assert.throws(()=>buildHostedRecipeSql(bad),/protected_or_invalid_project/);
});
test('hosted recipe is atomic, closed, empty, with guard and no browser grants',()=>{
 const sql=buildHostedRecipeSql(ref);
 assert.match(sql,/blank_hosted_recipe_required/);
 assert.match(sql,/exists\(select 1 from auth.users\)/);
 assert.match(sql,/check\(project_ref='recipe00000000000001'\)/);
 assert.match(sql,/enabled boolean not null default false/);
 assert.match(sql,/revoke all on function public.dalil_opportunities_recipe_identity\(\) from public,anon,authenticated,service_role/);
 assert.doesNotMatch(sql,/isolated_recipe_database_required|fixture_not_a_private_key|insert into public\.admins|insert into public\.entreprise|insert into public\.dalil_push_config/i);
 assert.equal((sql.match(/^begin;$/gm)||[]).length,1);assert.equal((sql.match(/^commit;$/gm)||[]).length,1);
});
test('refuses SQL lacking the reviewed local isolation guard',()=>{
 assert.throws(()=>buildHostedRecipeSql(ref,()=>'\nbegin;\nselect 1;\ncommit;\n'),/missing_original_recipe_guard/);
});
