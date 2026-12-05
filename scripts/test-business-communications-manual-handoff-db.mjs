// End-to-end private handoff and opt-out on the existing disposable database.
import assert from 'node:assert/strict';
import {createManualHandoff} from '../docs/business-communications/recette-autorisations/server/manualHandoff.mjs';
import {createManualWithdrawalResolver} from '../docs/business-communications/recette-autorisations/server/manualWithdrawal.mjs';
import {createRecipientConsentHandler} from '../docs/business-communications/recette-autorisations/server/recipientConsentHandler.mjs';
export async function runManualHandoffDatabase({brand,secret,noticeVersion,scope,owner,contacts,flow,issue,evidence,preview,sql,readJson,literals,schema,repo,describe,eventCount}){
 const id=sql("select md5('fictional-contact-2')::uuid;");
 contacts.set(id,{id,scopeId:scope,brand,email:'handoff-recipient@fictional.test',phone:'+12025550181'});
 let draftId='20000000-0000-4000-8000-000000000099';const prefix=brand==='Dalil Tounes'?'dalil':'lienora';const origin='http://127.0.0.1:3100',withdrawalSecret=Buffer.alloc(32,92);
 const request={operation:'inspect',draftId,revision:1,language:'fr'};
 const actorSql=q=>sql("select set_config('request.jwt.claim.sub',"+literals(owner)+",false); select set_config('request.jwt.claims','{\"is_anonymous\":false}',false); "+q,'authenticated').split('\n').at(-1);
 let n=0,channel='email';const check=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
 const lookup=cid=>readJson("select row_to_json(q) from (select id::text, confirmed_at is not null as confirmed, withdraw_hash as \"withdrawHash\", scope_id::text as \"scopeId\", contact_id::text as \"contactId\",channel,destination_key as \"destinationKey\",notice_version as \"noticeVersion\" from "+schema+".consent_challenges where id="+literals(cid)+") q;");
 const snapshot=async({authContext})=>{
  if(authContext!=='fictional-owner')return null;
  const ev=evidence(id,channel),grant=ev.events.filter(e=>e.status==='allowed'&&e.contactId===id).at(-1);
  const raw=actorSql('select row_to_json(q) from (select d.id,d.revision,d.owner_id::text as "ownerId",d.scope_id::text as "scopeId",d.channel,d.purpose,d.title,d.body,(select json_agg(r.contact_id::text) from public.'+prefix+'_communications_draft_recipients r where r.draft_id=d.id) as "contactIds" from public.'+prefix+'_communications_drafts d where d.id='+literals(draftId)+') q;');
  const draft=raw?.startsWith('{')?JSON.parse(raw):null;
  return {context:{brand,ownerId:owner,scopeId:scope,enabled:true,connectEnabled:true,sessionVerified:true,anonymous:false},draft,contact:contacts.get(id),evidence:ev,challenge:grant?lookup(grant.proofId.replace(/:confirm$/,'')):null};
 };
 const handoff=createManualHandoff({brand,origin,secret,withdrawalSecret,noticeVersion,readSnapshot:snapshot,allowRequest:async()=>true,fixture:true});
 const resolver=createManualWithdrawalResolver({brand,secret:withdrawalSecret,readConfirmedChallenge:async cid=>lookup(cid),withdraw:repo.withdraw.bind(repo)});
 const handler=createRecipientConsentHandler({origin,brand,secret,lifecycle:flow,describe,manualWithdrawal:resolver,allowRequest:async()=>true});
 const act=async payload=>await handler(new Request(origin+'/consentement/action',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)}),{fixture:true});
 for(const c of ['email','whatsapp']){
  channel=c;draftId=c==='email'?'20000000-0000-4000-8000-000000000099':'20000000-0000-4000-8000-000000000098';request.draftId=draftId;
  actorSql('select public.'+prefix+'_communications_create_draft('+[draftId,scope,'Offre fictive','Un message fictif.',c,'marketing'].map(literals).join(',')+',array['+literals(id)+']::uuid[]);');
  const baseline=eventCount();
  check((await handoff(request,'fictional-owner')).status==='blocked','no '+c+' handoff before grant');
  const issued=await issue(id,c);
  assert.equal(issued.status,'challenge-created');
  assert.equal((await flow.act({method:'POST',action:'confirm',value:issued.internalDeliveryOnly.confirmationToken,explicit:true})).status,'confirmed');
  const ready=await handoff(request,'fictional-owner');
  check(ready.status==='ready'&&eventCount()===baseline+1,'real stored '+c+' proof enables preview');
  const opened=await handoff({...request,operation:'open',explicit:true,receipt:ready.receipt},'fictional-owner');
  check(opened.status==='composer-ready'&&opened.sent===false&&opened.url.startsWith(c==='email'?'mailto:':'https://wa.me/'),'real proof authorizes manual '+c+' composer only');
  const value=ready.body.split('#withdraw.')[1];
  const inspect={operation:'inspect',action:'withdraw',value};
  const page=await (await act(inspect)).json();
  check(page.status==='ready'&&page.channel===c,'message opt-out link resolves correct '+c+' consent');
  const result=await (await act({...inspect,operation:'apply',explicit:true,receipt:page.receipt})).json();
  check(result.status==='withdrawn'&&eventCount()===baseline+2&&preview(id,c).status==='blocked','message opt-out writes real '+c+' refusal');
  check((await handoff({...request,operation:'open',explicit:true,receipt:ready.receipt},'fictional-owner')).status==='blocked','stale '+c+' preview blocked after real refusal');
 }
 console.log(n+' manual handoff database assertions passed');
}
