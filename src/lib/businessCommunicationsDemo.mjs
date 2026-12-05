// Strictly fictional data adapter for the standalone preview, not production.
import {recipientPlan,dailyActions} from './businessCommunications.mjs';
export function demoScope(market,scenario){
  if(!["dalil","lienora"].includes(market)||!["auto","cater","multi"].includes(scenario))throw Error("invalid-demo-scope");
  return "simulation:"+market+":"+scenario;
}

export function demoRequestId(contact){
  return contact?.request===true&&["quote","agenda"].includes(contact.type)?"demo-request:"+contact.id+":"+contact.type:"";
}

export function demoContactRows({market,scenario,contacts,revocations={}}){
  const scope=demoScope(market,scenario);
  if(!Array.isArray(contacts))throw Error("invalid-demo-contacts");
  return contacts.map((c,i)=>{
    const allowed=Array.isArray(c.allows)?c.allows.filter(x=>["email","whatsapp","push"].includes(x)):[];
    const preferences=Object.fromEntries(["email","whatsapp","push"].map(channel=>[channel,
      revocations[scope+":"+c.id+":"+channel]===true?{status:"revoked"}:
      allowed.includes(channel)?{status:"allowed",purpose:"marketing",evidenceId:"simulation:"+c.id+":"+channel,recordedAt:"2026-12-01T10:00:00Z"}:{status:"unknown"}]));
    const rid=demoRequestId(c);
    return {id:c.id,scope,email:"contact-"+i+"@example.test",phone:"+120255501"+String(i).padStart(2,"0"),
      pushVerified:allowed.includes("push"),pushSubscriptionId:"simulation:"+scope+":"+c.id,preferences,
      requests:rid?[{id:rid,scope,contactId:c.id,open:true,channels:allowed.filter(x=>x!=="push")}]:[],
      followUp:c.type==="quote"?"2026-12-04":c.type==="follow"?"2026-12-05":""};
  });
}

export function demoRecipientPlan({market,scenario,contacts,selectedIds,channel,purpose,requestId="",revocations={}}){
  const scope=demoScope(market,scenario);
  return recipientPlan({scope,contacts:demoContactRows({market,scenario,contacts,revocations}),selectedIds,channel,purpose,requestId,enabledChannels:["email","whatsapp","push"]});
}

export function demoFollowUps({market,scenario,contacts}){
  const scope=demoScope(market,scenario);
  return dailyActions({scope,contacts:demoContactRows({market,scenario,contacts}),today:"2026-12-05"});
}

export function demoManualPreview({channel,record,attachmentLabel=""}){
  if(!["email","whatsapp"].includes(channel)||record?.state!=="prepared"||record.sent!==false||record.deliveryVerified!==false||!Array.isArray(record.contactIds)||record.contactIds.length!==1)return null;
  if(typeof attachmentLabel!=="string"||attachmentLabel.length>200)throw Error("invalid-demo-attachment");
  return {channel,contactId:record.contactIds[0],subject:record.title,text:[record.title,record.body,attachmentLabel].filter(Boolean).join("\n\n"),simulation:true,opensExternalApp:false,sent:false};
}
