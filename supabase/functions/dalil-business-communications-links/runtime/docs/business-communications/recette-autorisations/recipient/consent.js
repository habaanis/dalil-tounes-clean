(()=>{'use strict';
const t=document.body.dataset,$=id=>document.getElementById(id);
const status=$('status'),choice=$('choice'),submit=$('submit'),accept=$('accept'),row=$('accept-row'),entry=$('code-entry'),requestBox=$('email-request');
window.addEventListener('hashchange',()=>{if(location.hash)location.reload()});
const raw=location.hash.slice(1),withdraw=/^withdraw\.([A-Za-z0-9_-]{43})$/.exec(raw),invite=/^invite\.([A-Za-z0-9_-]{43})$/.exec(raw),otp=/^code\.([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.exec(raw);
let busy=false,receipt=null,action=null,value=null,invitation=invite?.[1]??null,challengeRef=otp?.[1]??null;
const setStatus=k=>{status.textContent=t[k]??''};
const hide=()=>{choice.hidden=true;receipt=null;submit.disabled=true};
const invalid=()=>{hide();setStatus('invalid');if(entry)entry.hidden=false;};
try{history.replaceState(null,'',location.pathname+location.search)}catch{}
const refreshLanguage=lang=>{const u=new URL(location.pathname,location.origin);u.searchParams.set('lang',lang);if(invitation)u.hash='invite.'+invitation;else if(challengeRef)u.hash='code.'+challengeRef;else if(withdraw)u.hash='withdraw.'+withdraw[1];location.replace(u.href)};
for(const a of document.querySelectorAll('a[data-lang]'))a.addEventListener('click',e=>{e.preventDefault();if(!busy)refreshLanguage(a.dataset.lang)});
async function send(payload){
 const r=await fetch('/consentement/action',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 const data=await r.json();if(!r.ok||!data||typeof data.status!=='string')throw Error('unconfirmed');return data;
}
const post=(operation,extra={})=>send({operation,action,value,...extra});
function update(){submit.disabled=busy||!receipt||(action==='confirm'&&!accept.checked)}
accept.addEventListener('change',update);
function show(d,nextAction,proof){
 $('business').textContent=d.businessName;$('channel').textContent=t[d.channel];$('notice').textContent=t.notice+' : '+d.noticeVersion;
 action=nextAction;receipt=proof;row.hidden=action!=='confirm';accept.checked=false;accept.disabled=false;submit.textContent=t[action];submit.dataset.action=action;choice.hidden=false;status.textContent='';update();
}
submit.addEventListener('click',async()=>{
 if(submit.disabled||busy)return;
 busy=true;update();accept.disabled=true;setStatus('pending');
 try{
  const r=action==='confirm'
   ?await send({operation:'apply-email-code',challengeRef,code:value,explicit:true,receipt})
   :await post('apply',{explicit:true,receipt});
  if(r.status!==(action==='confirm'?'confirmed':'withdrawn'))throw Error('unconfirmed');
  hide();value=null;setStatus(r.status);
 }catch{hide();value=null;setStatus('uncertain');if(entry)entry.hidden=false;}
 finally{busy=false;update()}
});
async function inspectWithdrawal(token){
 if(busy)return;const m=/^([A-Za-z0-9_-]{43})$/.exec(token);if(!m){invalid();return;}
 action='withdraw';value=m[1];busy=true;receipt=null;accept.checked=false;accept.disabled=false;hide();if(entry)entry.hidden=true;if(requestBox)requestBox.hidden=true;setStatus('loading');
 try{const d=await post('inspect');if(d.status!=='ready'||typeof d.businessName!=='string'||!['email','whatsapp'].includes(d.channel)||typeof d.noticeVersion!=='string'||!/^[a-f0-9]{64}$/.test(d.receipt))throw Error('unconfirmed');show(d,'withdraw',d.receipt)}
 catch{value=null;invalid()}finally{busy=false;update()}
}
async function inspectOtp(code){
 if(busy||!challengeRef||! /^[0-9]{6}$/.test(code)){invalid();return;}
 busy=true;receipt=null;accept.checked=false;accept.disabled=false;hide();if(entry)entry.hidden=true;if(requestBox)requestBox.hidden=true;setStatus('loading');
 try{const d=await send({operation:'inspect-email-code',challengeRef,code});if(d.status!=='ready'||typeof d.businessName!=='string'||d.channel!=='email'||typeof d.noticeVersion!=='string'||!/^[a-f0-9]{64}$/.test(d.receipt))throw Error('unconfirmed');value=code;show(d,'confirm',d.receipt)}
 catch{value=null;invalid()}finally{busy=false;update()}
}
if(entry)$('check-code').addEventListener('click',()=>{if(busy)return;const input=$('consent-code'),code=input.value.trim();input.value='';void inspectOtp(code)});
if(entry)$('check-withdraw').addEventListener('click',()=>{if(busy)return;const input=$('withdraw-code'),code=input.value.trim();input.value='';const m=/^withdraw\.([A-Za-z0-9_-]{43})$/.exec(code);void inspectWithdrawal(m?.[1]??'')});
if(requestBox)$('request-code').addEventListener('click',async()=>{
 const address=$('request-address'),button=$('request-code');if(busy||!invitation||!address.reportValidity())return;
 busy=true;button.disabled=true;setStatus('pending');
 try{const r=await send({operation:'request-email',email:address.value.trim(),invitation,language:document.documentElement.lang});if(r.status!=='received'||typeof r.challengeRef!=='string')throw Error('unconfirmed');challengeRef=r.challengeRef;invitation=null;address.value='';requestBox.hidden=true;if(entry)entry.hidden=false;setStatus('requeststatus')}
 catch{invitation=null;address.value='';requestBox.hidden=true;if(entry)entry.hidden=false;setStatus('uncertain')}
 finally{busy=false;button.disabled=false;}
});
if(withdraw)void inspectWithdrawal(withdraw[1]);
else if(otp&&entry){entry.hidden=false;if(requestBox)requestBox.hidden=true;status.textContent=''}
else if(invitation&&requestBox){requestBox.hidden=false;status.textContent='';if(entry)entry.hidden=false}
else if(entry&&!raw){entry.hidden=false;status.textContent=''}
else invalid();
})();
