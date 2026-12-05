// Full candidate consent lifecycle against the same disposable PostgreSQL used by REST tests.
// psql is the TEST adapter only. No shell is used and only fixture values are passed.
import assert from 'node:assert/strict';
import {execFileSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {runRecipientConsentBrowser} from './test-business-communications-recipient-browser.mjs';
import {runManualHandoffDatabase} from './test-business-communications-manual-handoff-db.mjs';
import {createConsentLifecycle,consentTokenHash} from '../docs/business-communications/recette-autorisations/server/consentLifecycle.mjs';
import {destinationKey,individualPreparation} from '../docs/business-communications/recette-autorisations/server/individualPreparation.mjs';
assert.equal(process.env.PGHOST,'127.0.0.1');assert.equal(process.env.PGDATABASE,'communications_test');
const brand=process.env.COMMUNICATIONS_FIXTURE_BRAND;assert.ok(['Dalil Tounes','Lienora France'].includes(brand));
const prefix=brand==='Dalil Tounes'?'dalil':'lienora',schema=prefix+'_communications_internal';
const scope='00000000-0000-4000-8000-000000000011',otherScope='00000000-0000-4000-8000-000000000022';
const owner='00000000-0000-4000-8000-000000000001',first='10000000-0000-4000-8000-000000000001',second='10000000-0000-4000-8000-000000000002',foreign='10000000-0000-4000-8000-000000000003';
const secret=Buffer.alloc(32,71),noticeVersion='fixture-v1';
const literals=v=>v===null?'null':typeof v==='boolean'?(v?'true':'false'):"'"+String(v).replaceAll("'","''")+"'";
const call=(name,...args)=>'select '+schema+'.'+name+'('+args.map(literals).join(',')+');';
const argv=q=>['-X','-qAt','-v','ON_ERROR_STOP=1','-c',q];
const sql=(q,role='service_role')=>execFileSync('psql',argv((role?'set role '+role+'; ':'')+q),{encoding:'utf8'}).trim();
const asyncSql=async(q)=>(await promisify(execFile)('psql',argv('set role service_role; '+q),{encoding:'utf8'})).stdout.trim();
const readJson=q=>JSON.parse(sql(q)||'null');
const contacts=new Map([[first,{id:first,scopeId:scope,brand,email:'recipient@fictional.test',phone:'+12025550100'}],[second,{id:second,scopeId:scope,brand,email:'recipient@fictional.test',phone:'+12025550101'}],[foreign,{id:foreign,scopeId:otherScope,brand,email:'foreign@fictional.test',phone:'+12025550102'}]]);
const repo={
 async readContact(s,id){const c=contacts.get(id);if(c?.scopeId!==s)return null;return sql('select exists(select 1 from public.'+prefix+'_business_connect_contacts where id='+literals(id)+' and scope_id='+literals(s)+');')==='t'?{...c}:null},
 async start(q){return sql(call('start_consent_challenge',q.scopeId,q.contactId,q.channel,q.destinationKey,q.noticeVersion,q.confirmHash,q.withdrawHash))==='t'},
 async findChallenge(h){return readJson('select row_to_json(q) from (select scope_id as "scopeId",contact_id as "contactId",channel from '+schema+'.consent_challenges where confirm_hash='+literals(h)+') q;')},
 async confirm(q){return await asyncSql(call('confirm_consent_challenge',q.confirmHash,q.currentDestinationKey,q.noticeVersion,q.explicit))==='t'},
 async withdraw(h){return await asyncSql(call('withdraw_consent_challenge',h))==='t'}
};
const flow=createConsentLifecycle({repository:repo,brand,secret,noticeVersion});
const key=(id,channel='email')=>{const c=contacts.get(id);return destinationKey({secret,brand,scope:c.scopeId,channel,coordinate:channel==='email'?c.email:c.phone})};
const request=(id,channel='email',changes={})=>({verifiedRecipientInitiation:true,brand,scopeId:contacts.get(id).scopeId,contactId:id,channel,destinationKey:key(id,channel),...changes});
const issue=(id=first,channel='email')=>flow.issue(request(id,channel));
const act=(action,value,changes={})=>flow.act({method:'POST',action,value,explicit:true,...changes});
const eventCount=()=>Number(sql('select count(*) from '+schema+'.consent_events;'));
const evidence=(id,channel='email')=>{
 const c=contacts.get(id),destination=key(id,channel);
 const rows=readJson("select coalesce(json_agg(e order by e.at,e.id),'[]'::json) from (select id::text,scope_id::text as scope,contact_id::text as \"contactId\",channel,destination_key as \"destinationKey\",status,purpose,source,notice_version as \"noticeVersion\",proof_id as \"proofId\",explicit,reconsent,recorded_at as at,expires_at as \"expiresAt\" from "+schema+".consent_events where scope_id="+literals(c.scopeId)+" and channel="+literals(channel)+" and destination_key="+literals(destination)+") e;");
 return {complete:true,destinationKey:destination,events:rows.map(e=>({...e,brand,at:new Date(e.at).toISOString(),expiresAt:e.expiresAt?new Date(e.expiresAt).toISOString():null}))};
};
const preview=(id=first,channel='email')=>individualPreparation({context:{brand,scopeId:contacts.get(id).scopeId,ownerId:owner,enabled:true,connectEnabled:true,sessionVerified:true,anonymous:false},draft:{id:'20000000-0000-4000-8000-000000000009',ownerId:owner,scopeId:contacts.get(id).scopeId,revision:1,channel,purpose:'marketing',contactIds:[id],title:'Fictif',body:'Test sans envoi'},contact:contacts.get(id),evidence:evidence(id,channel),secret,instant:new Date().toISOString(),noticeVersion});
let n=0;const check=(condition,label)=>{assert.ok(condition,label);n++;console.log('PASS '+label)};
const baseline=eventCount();
check((await flow.issue(request(first,'email',{verifiedRecipientInitiation:false}))).status==='unconfirmed','professional action is not recipient initiation');
check((await flow.issue(request(first,'email',{destinationKey:'f'.repeat(64)}))).status==='unconfirmed','wrong destination cannot start a challenge');
const firstIssue=await issue(),a=firstIssue.internalDeliveryOnly;
check(firstIssue.status==='challenge-created'&&a.confirmationToken.length===43&&a.withdrawalToken.length===43,'recipient challenge created with separate random tokens');
check(eventCount()===baseline&&preview().status==='blocked','challenge alone is not consent');
const hashes=readJson('select row_to_json(q) from (select confirm_hash,withdraw_hash from '+schema+'.consent_challenges limit 1) q;');
check(hashes.confirm_hash===consentTokenHash(secret,brand,'confirm',a.confirmationToken)&&hashes.withdraw_hash===consentTokenHash(secret,brand,'withdraw',a.withdrawalToken)&&!JSON.stringify(hashes).includes(a.confirmationToken),'only action-bound token hashes stored');
check((await act('confirm',a.confirmationToken,{method:'GET'})).status==='unconfirmed'&&eventCount()===baseline,'GET and link scanners cannot grant permission');
check((await act('confirm',a.confirmationToken,{explicit:false})).status==='unconfirmed'&&eventCount()===baseline,'unchecked confirmation cannot grant permission');
check((await act('confirm',a.withdrawalToken)).status==='unconfirmed','withdrawal token cannot confirm');
check((await act('confirm','x'.repeat(43))).status==='unconfirmed','unknown token rejected');
const race=await Promise.all([act('confirm',a.confirmationToken),act('confirm',a.confirmationToken)]);
check(race.filter(x=>x.status==='confirmed').length===1&&eventCount()===baseline+1,'concurrent confirmation creates exactly one proof');
check(preview().status==='preview-ready'&&!preview().sent,'real stored consent authorizes preview only');
check(preview(second).status==='blocked','same address on duplicate does not inherit grant');
check(preview(first,'whatsapp').status==='blocked','email consent does not authorize WhatsApp');
const pending=(await issue()).internalDeliveryOnly;
check((await act('withdraw',a.withdrawalToken)).status==='withdrawn'&&eventCount()===baseline+2,'withdrawal appends private denial');
check(preview().status==='blocked'&&preview(second).status==='blocked','withdrawal blocks all duplicate destinations');
check((await act('withdraw',a.withdrawalToken)).status==='withdrawn'&&eventCount()===baseline+2,'withdrawal retry is idempotent');
check((await act('confirm',pending.confirmationToken)).status==='unconfirmed'&&eventCount()===baseline+2,'challenge issued before withdrawal cannot re-enable');
check((await act('confirm',a.confirmationToken)).status==='unconfirmed','old confirmation cannot restore consent');
const renewed=(await issue()).internalDeliveryOnly;
check((await act('confirm',renewed.confirmationToken)).status==='confirmed'&&preview().status==='preview-ready','new explicit recipient confirmation after withdrawal restores only its grant');
const afterRenewal=eventCount();
check((await act('withdraw',a.withdrawalToken)).status==='withdrawn'&&eventCount()===afterRenewal+1&&preview().status==='blocked','old withdrawal link also revokes a new grant');
check((await act('withdraw',a.withdrawalToken)).status==='withdrawn'&&eventCount()===afterRenewal+1,'repeated old withdrawal remains idempotent until next grant');
check((await issue()).status==='unconfirmed','destination challenge quota enforced');
const mobile=(await issue(first,'whatsapp')).internalDeliveryOnly;
contacts.get(first).phone='+12025550109';
check((await act('confirm',mobile.confirmationToken)).status==='unconfirmed','changed contact coordinate blocks confirmation');
contacts.get(first).phone='+12025550100';
sql('update '+schema+'.consent_challenges set requested_at=clock_timestamp()-interval \'20 minutes\',expires_at=clock_timestamp()-interval \'5 minutes\' where confirm_hash='+literals(consentTokenHash(secret,brand,'confirm',mobile.confirmationToken))+';',null);
check((await act('confirm',mobile.confirmationToken)).status==='unconfirmed','expired challenge cannot confirm');
const current=(await issue(first,'whatsapp')).internalDeliveryOnly;
sql('update public.'+prefix+'_communications_pilots set enabled=false where scope_id='+literals(scope)+';',null);
check((await act('confirm',current.confirmationToken)).status==='unconfirmed','paused pilot cannot confirm');
check((await act('withdraw',renewed.withdrawalToken)).status==='withdrawn','opt-out remains available during suspension');
sql('update public.'+prefix+'_communications_pilots set enabled=true where scope_id='+literals(scope)+';',null);
check(preview().status==='blocked','resuming pilot does not restore withdrawn permission');
const changedNotice=createConsentLifecycle({repository:repo,brand,secret,noticeVersion:'fixture-v2'});
check((await changedNotice.act({method:'POST',action:'confirm',value:current.confirmationToken,explicit:true})).status==='unconfirmed','changed notice requires a fresh challenge');
const validMobile=(await issue(first,'whatsapp')).internalDeliveryOnly;
check((await act('confirm',validMobile.confirmationToken)).status==='confirmed'&&preview(first,'whatsapp').status==='preview-ready','separate WhatsApp confirmation enables its preview');
check(preview().status==='blocked','WhatsApp confirmation cannot restore email');
const foreignChallenge=(await issue(foreign,'email')).internalDeliveryOnly;
const foreignRace=await Promise.all([act('confirm',foreignChallenge.confirmationToken),act('withdraw',foreignChallenge.withdrawalToken)]);
check(foreignRace[1].status==='withdrawn'&&preview(foreign).status==='blocked','simultaneous confirmation and withdrawal always end blocked');
const beforeDelete=eventCount();
sql('delete from public.'+prefix+'_business_connect_contacts where id='+literals(first)+';',null);
check((await act('withdraw',validMobile.withdrawalToken)).status==='withdrawn'&&eventCount()===beforeDelete+1,'withdrawal still works after contact deletion');
check(evidence(first,'whatsapp').events.some(e=>e.status==='revoked'&&e.contactId===null),'deleted contact does not erase destination refusal');
const denyRole=(role,q)=>{try{sql(q,role);return false}catch{return true}};
check(denyRole('authenticated','select * from '+schema+'.consent_challenges;'),'professional cannot read private challenges');
check(denyRole('anon',call('withdraw_consent_challenge','f'.repeat(64))),'public role cannot invoke private withdrawal');
check(denyRole('authenticated',call('confirm_consent_challenge','f'.repeat(64),'e'.repeat(64),noticeVersion,true)),'professional cannot invoke private confirmation');
check(denyRole('service_role','update '+schema+'.consent_challenges set confirm_hash='+literals('f'.repeat(64))+';'),'service cannot rewrite challenge token hashes');
console.log(n+' consent lifecycle database assertions passed');
// Fresh fictional destination, unrelated to the previous consent and deletion scenarios.
const fixtureId=sql("select md5('fictional-contact-1')::uuid;");
contacts.set(fixtureId,{id:fixtureId,scopeId:scope,brand,email:'browser-recipient@fictional.test',phone:'+12025550180'});
const describe=async({action,digest})=>{
 const column=action==='confirm'?'confirm_hash':'withdraw_hash';
 const q=readJson("select row_to_json(q) from (select channel,notice_version as \"noticeVersion\", (confirmed_at is null and withdrawn_at is null and expires_at>clock_timestamp() and contact_id is not null) as pending from "+schema+".consent_challenges where "+column+"="+literals(digest)+") q;");
 return q?{businessName:'Entreprise fictive de recette',channel:q.channel,noticeVersion:q.noticeVersion,available:action==='withdraw'||q.pending===true}:null;
};
await runRecipientConsentBrowser({brand,secret,flow,describe,issue,fixtureId,eventCount,preview});

await runManualHandoffDatabase({brand,secret,noticeVersion,scope,owner,contacts,flow,issue,evidence,preview,sql,readJson,literals,schema,repo,describe,eventCount});
