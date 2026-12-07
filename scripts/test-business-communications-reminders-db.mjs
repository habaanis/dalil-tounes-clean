// Real Auth + SQL fixture. No push endpoint, real device, customer, or network transport.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
export async function runDailyReminderDatabase({brand,scope,owner,store,sql}){
 const prefix=brand==='Dalil Tounes'?'dalil':'lienora',schema=prefix+'_communications_internal',contact='10000000-0000-4000-8000-000000000001';
 const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
 const privateSql=q=>sql('set role service_role; '+q).split('\n').at(-1);
 const invoke=(name,...args)=>privateSql('select '+schema+'.'+name+'('+args.map(lit).join(',')+');');
 const count=()=>Number(invoke('reminder_due_count',scope,owner.id));
 const claim=device=>invoke('claim_daily_reminder',scope,owner.id,device);
 const prepared=id=>Number(invoke('prepare_daily_reminder',id));
 const ack=(id,outcome)=>invoke('ack_daily_reminder',id,outcome)==='t';
 const day=privateSql('select '+schema+'.reminder_market_day()'),tomorrow=privateSql('select '+schema+'.reminder_market_day()+1');
 const session=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url')).session_id;
 assert.match(session,/^[a-f0-9-]{36}$/);
 const device=randomUUID(),device2=randomUUID(),device3=randomUUID(),device4=randomUUID();
 const opt=(id,on=true,sessionId=session)=>sql('insert into '+schema+'.reminder_optins(scope_id,owner_id,device_id,session_id,enabled) values('+[scope,owner.id,id,sessionId].map(lit).join(',')+','+(on?'true':'false')+');');
 const setOpt=(id,on)=>sql('update '+schema+'.reminder_optins set enabled='+(on?'true':'false')+' where device_id='+lit(id));
 let n=0;const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
 const draft={id:randomUUID(),contactIds:[contact],title:'Rappel fictif',body:'Ne rien envoyer.',channel:'email',purpose:'marketing',reminderDate:day};
 const later={...draft,id:randomUUID(),reminderDate:tomorrow};
 const opp={id:randomUUID(),contactId:contact,title:'Opportunité fictive',stage:'quote',reminderDate:day};
 ok(count()===0,'no due reminders initially');
 await store.createDraft(draft);await store.createDraft(later);await store.createOpportunity(opp);
 ok(count()===2,'stored due draft and opportunity counted; future draft excluded');
 ok(claim(device)==='','no claim without explicit opt-in');
 opt(device,false);ok(claim(device)==='','disabled opt-in blocks claim');
 setOpt(device,true);const id=claim(device);ok(/^[a-f0-9-]{36}$/.test(id)&&prepared(id)===2,'authorized device claims current local day and rechecks stored tasks');
 ok(claim(device)==='','duplicate daily claim denied');
 setOpt(device,false);ok(prepared(id)===0,'withdrawal immediately blocks prepared reminder');
 setOpt(device,true);ok(prepared(id)===2,'valid current registration permits preparation');
 ok(ack(id,'unknown')&&!ack(id,'accepted')&&claim(device)===''&&prepared(id)===0,'ambiguous transport cannot retry or overwrite claim');
 opt(device2,true,randomUUID());ok(claim(device2)==='','missing session blocks device');
 opt(device3);const third=claim(device3);ok(!!third&&prepared(third)===2,'separate explicit device has independent claim');
 const loaded=await store.load();
 await store.updateDraft({id:draft.id,revision:loaded.drafts.find(x=>x.id===draft.id).revision,changes:{reminderDate:tomorrow,reminderDone:false}});
 await store.updateOpportunity({id:opp.id,revision:loaded.opportunities.find(x=>x.id===opp.id).revision,changes:{stage:'won'}});
 ok(count()===0&&prepared(third)===0,'rescheduled draft and completed opportunity stop due reminder');
 opt(device4);ok(claim(device4)==='','no task due means no daily claim');
 sql('update public.'+prefix+'_communications_pilots set enabled=false where scope_id='+lit(scope));
 try{ok(prepared(third)===0&&claim(device4)===''&&count()===0,'pilot suspension stops reminder')}finally{sql('update public.'+prefix+'_communications_pilots set enabled=true where scope_id='+lit(scope))}
 const deny=(role,q)=>{try{sql('set role '+role+'; '+q);return false}catch{return true}};
 ok(deny('authenticated','select * from '+schema+'.reminder_daily_claims;')&&deny('anon','select * from '+schema+'.reminder_optins;'),'client cannot inspect private reminder data');
 ok(deny('authenticated','select '+schema+'.claim_daily_reminder('+[scope,owner.id,device4].map(lit).join(',')+');'),'client cannot claim reminder directly');
 ok(deny('service_role','update '+schema+'.reminder_optins set enabled=true;'),'transport service cannot grant itself consent');
 console.log(n+' daily reminder database assertions passed');
}
