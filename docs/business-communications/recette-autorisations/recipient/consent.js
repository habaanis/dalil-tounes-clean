(()=>{'use strict';
const t=document.body.dataset,$=id=>document.getElementById(id);
const status=$('status'),choice=$('choice'),submit=$('submit'),accept=$('accept'),row=$('accept-row');
// A second link can open in the same tab, changing only the fragment.
window.addEventListener('hashchange',()=>{if(location.hash)location.reload()});
const raw=location.hash.slice(1);const m=/^(confirm|withdraw)\.([A-Za-z0-9_-]{43})$/.exec(raw);
let busy=false,receipt=null;
const setStatus=k=>{status.textContent=t[k]};
const hide=()=>{choice.hidden=true;receipt=null;submit.disabled=true};
const invalid=()=>{hide();setStatus('invalid')};
if(!m){invalid();return}
const action=m[1],value=m[2];
// Keep the capability in memory only. Do not send it in URL, cookies or referrers.
try{history.replaceState(null,'',location.pathname+location.search)}catch{}
const refreshLanguage=lang=>{const u=new URL(location.pathname,location.origin);u.searchParams.set('lang',lang);u.hash=raw;location.replace(u.href)};
for(const a of document.querySelectorAll('a[data-lang]'))a.addEventListener('click',e=>{e.preventDefault();if(!busy)refreshLanguage(a.dataset.lang)});
async function post(operation,extra={}){
 const r=await fetch('/consentement/action',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,action,value,...extra})});
 const data=await r.json();if(!r.ok||!data||typeof data.status!=='string')throw Error('unconfirmed');return data;
}
function update(){submit.disabled=busy||!receipt||(action==='confirm'&&!accept.checked)}
accept.addEventListener('change',update);
submit.addEventListener('click',async()=>{
 if(submit.disabled||busy)return;
 busy=true;update();accept.disabled=true;setStatus('pending');
 try{const r=await post('apply',{explicit:true,receipt});if(r.status!==(action==='confirm'?'confirmed':'withdrawn'))throw Error('unconfirmed');hide();setStatus(r.status)}
 catch{hide();setStatus('uncertain')}
 finally{busy=false;update()}
});
(async()=>{try{
 const d=await post('inspect');
 if(d.status!=='ready'||typeof d.businessName!=='string'||!['email','whatsapp'].includes(d.channel)||typeof d.noticeVersion!=='string'||!/^[a-f0-9]{64}$/.test(d.receipt))throw Error('unconfirmed');
 $('business').textContent=d.businessName;$('channel').textContent=t[d.channel];$('notice').textContent=t.notice+' : '+d.noticeVersion;
 receipt=d.receipt;row.hidden=action!=='confirm';submit.textContent=t[action];submit.dataset.action=action;choice.hidden=false;status.textContent='';update();
}catch{invalid()}})();
})();