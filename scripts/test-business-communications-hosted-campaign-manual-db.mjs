// Run only after the existing isolated Auth/REST fixture, never against a hosted project.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBytes,randomUUID} from 'node:crypto';
import {destinationKey} from '../docs/business-communications/recette-autorisations/server/individualPreparation.mjs';
import {consentTokenHash} from '../docs/business-communications/recette-autorisations/server/consentLifecycle.mjs';
import {consentDecision} from '../src/lib/businessCommunicationsConsent.mjs';
export async function runHostedCampaignManualDatabase({brand,scope,otherScope,owner,other,sql,serviceClient,anonClient}){
 assert.equal(process.env.PGHOST,'127.0.0.1');assert.equal(process.env.PGDATABASE,'communications_auth_test');assert.equal(process.env.PGUSER,'postgres');
 assert.equal(sql("select current_database()='communications_auth_test' and exists(select 1 from pg_roles where rolname='communications_fixture_authenticator')"),'t');
 assert.ok(['Dalil Tounes','Lienora France'].includes(brand));
 assert.match(scope,/^00000000-0000-4000-8000-0000000000(?:11|22)$/);assert.match(otherScope,/^00000000-0000-4000-8000-0000000000(?:11|22)$/);assert.notEqual(scope,otherScope);
 const dt=brand==='Dalil Tounes',prefix=dt?'dalil':'lienora',schema=prefix+'_communications_internal',registrar=prefix+'_hosted_reminder_registrar';
 const liveScope=dt?'36f84b99-2c37-47d1-91ba-4c35cda8c1af':'4e86d9c2-b44a-4d94-867e-e491c2f67a1a';
 const source=readFileSync(new URL('../docs/business-communications/recette-autorisations/55-hosted-campaign-manual-http.sql',import.meta.url),'utf8');
 assert.equal((source.match(new RegExp(liveScope,'g'))??[]).length,12);
 sql(source.replaceAll(liveScope,scope));
 const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
 const name=suffix=>prefix+'_communications_'+suffix;
 const parse=v=>!v?null:v==='t'||v==='f'?v==='t':JSON.parse(v);
 const call=(suffix,args,role='service_role')=>{assert.match(suffix,/^[a-z_]+$/);return parse(sql('set role '+role+'; select public.'+name(suffix)+'('+args.map(lit).join(',')+');').split('\n').at(-1));};
 const privateCall=(suffix,args)=>parse(sql('set role service_role; select '+schema+'.'+suffix+'('+args.map(lit).join(',')+');').split('\n').at(-1));
 const session=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url')).session_id,foreignSession=JSON.parse(Buffer.from(other.token.split('.')[1],'base64url')).session_id;
 const suffixes=['campaign_find','campaign_list','campaign_change','campaign_publication','campaign_redirect','campaign_public_rate','manual_base','manual_snapshot','withdraw_challenge','withdraw_descriptor','withdraw_consent','recipient_rate'];
 let count=0;const ok=(v,label)=>{assert.ok(v,label);count++;console.log('PASS '+label);};
 const acl=sql("select count(*)=12 and bool_and(not p.prosecdef and p.proconfig @> array['search_path=\"\"'] and has_function_privilege('service_role',p.oid,'execute') and not has_function_privilege('anon',p.oid,'execute') and not has_function_privilege('authenticated',p.oid,'execute') and not has_function_privilege("+lit(registrar)+",p.oid,'execute')) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ("+suffixes.map(x=>lit(name(x))).join(',')+")");
 ok(acl==='t','12 exact service-only invoker RPCs with fixed search_path');
 const code=randomBytes(9).toString('base64url'),id=randomUUID(),digest=randomBytes(32).toString('hex'),notice='communications-hosted-fixture-v1',identity=[scope,owner.id,session];
 const negative=[['campaign_find',[otherScope,code],null],['campaign_list',[otherScope,other.id,foreignSession],null],['campaign_change',[otherScope,other.id,foreignSession,'create',code,'showcase','Fixture'],false],['campaign_publication',[otherScope,other.id],null],['campaign_redirect',[otherScope,code,other.id,'showcase','{}'],false],['campaign_public_rate',[otherScope],false],['manual_base',[otherScope,other.id,foreignSession,id],null],['manual_snapshot',[otherScope,other.id,foreignSession,id,digest,'test@example.invalid',notice],null],['withdraw_challenge',[otherScope,id],null],['withdraw_descriptor',[otherScope,digest],null],['withdraw_consent',[otherScope,digest],false],['recipient_rate',[otherScope],false]];
 for(const [suffix,params,expected] of negative)ok(call(suffix,params)===expected,'foreign scope denied: '+suffix);
 ok(call('campaign_list',[scope,other.id,foreignSession])===null&&call('campaign_list',[scope,owner.id,randomUUID()])===null,'foreign owner and missing Auth session denied');
 sql('truncate '+schema+'.request_limits;'); // disposable fixture only
 ok(call('campaign_public_rate',[scope])===true,'public rate limiter is available for enabled pilot');
 const publication=call('campaign_publication',[scope,owner.id]);
 ok(publication?.eligible===true&&publication.profile?.published===true,'real published fixture snapshot through service RPC');
 ok(call('campaign_change',[...identity,'create',code,'showcase','Hosted bridge fixture'])===true,'create scoped campaign with live Auth session');
 const row=call('campaign_find',[scope,code]);ok(row?.active===true&&row.ownerId===owner.id&&row.redirectCount===0,'new campaign readback');
 ok(call('campaign_redirect',[scope,code,owner.id,'showcase',JSON.stringify({...publication,profile:{...publication.profile,identifier:'forged'}})])===false,'forged publication snapshot denied');
 ok(call('campaign_redirect',[scope,code,owner.id,'showcase',JSON.stringify(publication)])===true&&call('campaign_find',[scope,code]).redirectCount===1,'real checked redirect counter increments once');
 ok(call('campaign_list',identity).some(x=>x.code===code&&x.redirectCount===1),'list includes owned campaign and checked counter');
 ok(call('campaign_change',[...identity,'revoke',code,'',''])===true&&call('campaign_redirect',[scope,code,owner.id,'showcase',JSON.stringify(publication)])===false,'revoked link cannot increment or redirect');
 // Actual PostgREST service JWT and browser denial, in the existing loopback fixture.
 const restArgs={p_scope:scope,p_owner:owner.id,p_session:session};let rest;
 for(let i=0;i<20;i++){rest=await serviceClient.rpc(name('campaign_list'),restArgs);if(!rest.error)break;if(rest.error.code!=='PGRST202')break;await new Promise(r=>setTimeout(r,200));}
 ok(!rest?.error&&Array.isArray(rest.data)&&rest.data.some(x=>x.code===code),'real PostgREST service JWT reaches scoped wrapper');
 ok(!!(await owner.client.rpc(name('campaign_list'),restArgs)).error&&!!(await anonClient.rpc(name('campaign_list'),restArgs)).error,'real browser JWTs cannot call service RPC');
 // Fictitious contacts and proof only: no acquisition transport, provider or delivery.
 const contact=randomUUID(),email='hosted-bridge-recipient@example.invalid',phone=dt?'+21600000000':'+33100000997',secret=randomBytes(32);
 sql('insert into public.'+prefix+'_business_connect_contacts(id,scope_id,name,email,phone) values('+[contact,scope,'Fictif recette passerelle',email,phone].map(lit).join(',')+');');
 for(const channel of ['email','whatsapp']){
  const draft=randomUUID(),coordinate=channel==='email'?email:phone,key=destinationKey({secret,brand,scope,channel,coordinate});
  const created=await owner.client.rpc(name('create_draft'),{p_id:draft,p_scope:scope,p_title:'Offre fictive',p_body:'Aucun envoi.',p_channel:channel,p_purpose:'marketing',p_contact_ids:[contact]});
  assert.equal(created.error,null);
  const baseArgs=[...identity,draft],snapshotArgs=[...baseArgs,key,coordinate,notice];
  ok(call('manual_base',baseArgs)?.draft?.id===draft&&call('manual_base',[scope,other.id,foreignSession,draft])===null,'draft ownership: '+channel);
  ok(call('manual_snapshot',snapshotArgs)?.challenge===null,'no proof before fixture consent: '+channel);
  const confirm=consentTokenHash(secret,brand,'confirm',randomBytes(32).toString('base64url')),withdraw=consentTokenHash(secret,brand,'withdraw',randomBytes(32).toString('base64url'));
  assert.equal(privateCall('start_consent_challenge',[scope,contact,channel,key,notice,confirm,withdraw]),true);
  assert.equal(privateCall('confirm_consent_challenge',[confirm,key,notice,true]),true);
  const snapshot=call('manual_snapshot',snapshotArgs);const challenge=snapshot?.challenge;
  ok(challenge?.confirmed===true&&challenge.destinationKey===key&&snapshot.evidence.events.some(x=>x.status==='allowed'),'real stored fictitious proof: '+channel);
  ok(call('manual_snapshot',[...baseArgs,key,'wrong@example.invalid',notice])===null,'changed coordinate denied: '+channel);
  ok(call('withdraw_challenge',[scope,challenge.id])?.withdrawHash===withdraw&&call('withdraw_descriptor',[scope,withdraw])?.channel===channel,'scoped withdrawal descriptor: '+channel);
  sql('update public.'+prefix+'_communications_pilots set enabled=false where scope_id='+lit(scope));
  try{
   ok(call('campaign_public_rate',[scope])===false&&call('manual_base',baseArgs)===null,'suspension blocks professional and public campaign: '+channel);
   ok(call('recipient_rate',[scope])===true&&call('withdraw_consent',[scope,withdraw])===true,'withdrawal works despite pilot suspension: '+channel);
  }finally{sql('update public.'+prefix+'_communications_pilots set enabled=true where scope_id='+lit(scope));}
  const after=call('manual_snapshot',snapshotArgs);
  ok(after.evidence.events.some(x=>x.status==='revoked')&&consentDecision({brand,scope,contactId:contact,channel,destinationKey:key,events:after.evidence.events,instant:new Date().toISOString(),noticeVersion:notice}).status==='refused','stored refusal prevents new preparation: '+channel);
 }
 console.log(count+' hosted campaign/manual SQL + Auth + REST assertions passed');
}
