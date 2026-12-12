// Shared pure rules for the isolated communications prototype. No I/O, no dispatch, no authentication.
// A future trusted server adapter must supply scope, permission evidence and requests; recheck before every actual send.
export function recipientPlan({scope, contacts, selectedIds, channel, purpose, maxRecipients=50, requestId=null, enabledChannels=["email","whatsapp"]}) {
  if(typeof scope!=="string"||!scope.trim()||!Array.isArray(contacts)||!Array.isArray(selectedIds)||!Array.isArray(enabledChannels))throw Error("invalid-input");
  if(!["email","whatsapp","push","sms"].includes(channel)||!["marketing","request"].includes(purpose))throw Error("invalid-channel-purpose");
  if(!Number.isInteger(maxRecipients)||maxRecipients<1||maxRecipients>100)throw Error("invalid-limit");
  const ids=[...new Set(selectedIds)];
  if(ids.some(id=>typeof id!=="string"||!id.trim())||ids.length>maxRecipients)throw Error("invalid-selection");
  const within=contacts.filter(c=>c&&c.scope===scope&&typeof c.id==="string"&&c.id);
  const target=c=>{
    if(channel==="email"){
      const v=typeof c.email==="string"?c.email.trim().toLowerCase():"";
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)&&v.length<=254?v:"";
    }
    if(channel==="whatsapp"||channel==="sms"){
      const v=typeof c.phone==="string"?c.phone.trim().replace(/[ ()-]/g,""):"";
      return /^\+[1-9]\d{6,14}$/.test(v)?v:"";
    }
    return c.pushVerified===true&&typeof c.pushSubscriptionId==="string"&&c.pushSubscriptionId?c.pushSubscriptionId:"";
  };
  const preference=c=>c.preferences?.[channel];
  const deniedTargets=new Set(within.filter(c=>preference(c)?.status==="refused"||preference(c)?.status==="revoked").map(target).filter(Boolean));
  const result={eligible:[],excluded:[]}, seen=new Set();
  for(const id of ids){
    const same=within.filter(c=>c.id===id);
    const c=same[0];
    let reason="";
    if(same.length!==1)reason="unknown-or-ambiguous-contact";
    else if(channel==="sms"||!enabledChannels.includes(channel))reason="channel-disabled";
    else if(purpose==="request"&&(ids.length!==1||channel==="push"))reason="request-individual-only";
    else if(!target(c))reason="unverified-destination";
    else if(deniedTargets.has(target(c)))reason="refused";
    else if(purpose==="marketing"){
      const p=preference(c);
      if(p?.status!=="allowed"||typeof p.evidenceId!=="string"||!p.evidenceId.trim()||typeof p.recordedAt!=="string"||!Number.isFinite(Date.parse(p.recordedAt))||p.purpose!=="marketing")reason="marketing-permission-required";
    } else {
      const match=Array.isArray(c.requests)&&c.requests.some(r=>r&&r.id===requestId&&r.scope===scope&&r.contactId===id&&r.open===true&&Array.isArray(r.channels)&&r.channels.includes(channel));
      if(typeof requestId!=="string"||!requestId.trim()||!match)reason="verified-request-required";
    }
    if(!reason&&seen.has(target(c)))reason="duplicate-destination";
    if(reason)result.excluded.push({id,reason});
    else{seen.add(target(c));result.eligible.push(id);}
  }
  return result;
}

export function dailyActions({scope,contacts,today}){
  const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  if(typeof scope!=="string"||!scope.trim()||!Array.isArray(contacts)||!validDate(today))throw Error("invalid-day");
  const counts=new Map();
  for(const c of contacts)if(c&&c.scope===scope&&typeof c.id==="string"&&c.id)counts.set(c.id,(counts.get(c.id)||0)+1);
  return contacts.filter(c=>c&&c.scope===scope&&counts.get(c.id)===1&&c.archived!==true&&validDate(c.followUp)&&c.followUp<=today)
    .map(c=>({id:c.id,due:c.followUp,priority:c.followUp<today?"overdue":"today",source:"business-connect"}))
    .sort((a,b)=>a.due.localeCompare(b.due)||a.id.localeCompare(b.id));
}

export function localMarketDay(market,instant){
  const zones={TN:"Africa/Tunis",FR:"Europe/Paris",AE:"Asia/Dubai"};
  if(!Object.prototype.hasOwnProperty.call(zones,market)||typeof instant!=="string"||!/(Z|[+-]\d{2}:\d{2})$/.test(instant)||!Number.isFinite(Date.parse(instant)))throw Error("invalid-time");
  const p=new Intl.DateTimeFormat("en-GB",{timeZone:zones[market],year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(instant));
  const get=type=>p.find(x=>x.type===type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function preparationRecord({title,body,plan,draft=false,manualReminderDate=null}){
  if(typeof title!=="string"||!title.trim()||title.length>100||typeof body!=="string"||!body.trim()||body.length>2000)throw Error("invalid-message");
  if(typeof draft!=="boolean"||!plan||!Array.isArray(plan.eligible)||!Array.isArray(plan.excluded)||plan.eligible.some(x=>typeof x!=="string"||!x.trim()))throw Error("invalid-plan");
  if(!draft&&!plan.eligible.length)throw Error("no-eligible-recipient");
  if(manualReminderDate!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(manualReminderDate)||!Number.isFinite(Date.parse(manualReminderDate))||new Date(manualReminderDate).toISOString().slice(0,10)!==manualReminderDate))throw Error("invalid-reminder");
  return {state:draft?"draft":manualReminderDate?"manual-reminder":"prepared",title:title.trim(),body:body.trim(),contactIds:[...new Set(plan.eligible)],excludedCount:plan.excluded.length,manualReminderDate,sent:false,deliveryVerified:false};
}
