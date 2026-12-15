'use strict';
(() => {
 const text={
 fr:{title:'Retirer mon accord',intro:'Saisissez le jeton privé de désabonnement reçu dans votre e-mail. Aucun compte n’est nécessaire.',token:'Jeton privé',submit:'Me désabonner',busy:'Traitement…',done:'Votre accord a été retiré ou votre demande annulée.',error:'Retrait non confirmé. Vérifiez le jeton et réessayez.'},
 en:{title:'Withdraw my consent',intro:'Enter the private unsubscribe token from your email. No account is needed.',token:'Private token',submit:'Unsubscribe',busy:'Processing…',done:'Your consent has been withdrawn or your request cancelled.',error:'Withdrawal not confirmed. Check your token and try again.'},
 ar:{title:'سحب موافقتي',intro:'أدخل رمز الإلغاء الخاص الذي تلقيته عبر البريد الإلكتروني. لا حاجة إلى حساب.',token:'الرمز الخاص',submit:'إلغاء الاشتراك',busy:'جارٍ المعالجة…',done:'تم سحب موافقتك أو إلغاء طلبك.',error:'لم يتم تأكيد الإلغاء. تحقق من الرمز وحاول مجدداً.'}
 };
 const main=document.querySelector('main'),form=document.getElementById('withdraw'),input=document.getElementById('token'),submit=document.getElementById('submit'),status=document.getElementById('status'),language=document.getElementById('language');
 const requested=new URLSearchParams(location.search).get('lang');let locale=Object.hasOwn(text,requested)?requested:'fr',busy=false,done=false;
 const valid=()=>/^[A-Za-z0-9_-]{43}$/.test(input.value);
 const endpoint=main.dataset.endpoint;
 function render(){const t=text[locale];document.documentElement.lang=locale;document.documentElement.dir=locale==='ar'?'rtl':'ltr';language.value=locale;document.getElementById('title').textContent=t.title;document.getElementById('intro').textContent=t.intro;document.getElementById('token-label').textContent=t.token;submit.textContent=busy?t.busy:t.submit;submit.disabled=busy||done||!valid();if(done)status.textContent=t.done;}
 language.addEventListener('change',()=>{if(Object.hasOwn(text,language.value)){locale=language.value;if(!done)status.textContent='';render();}});
 input.addEventListener('input',render);
 form.addEventListener('submit',async e=>{e.preventDefault();if(busy||done||!valid())return;busy=true;status.textContent='';delete status.dataset.error;input.disabled=true;render();
  try{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000),body:JSON.stringify({action:'withdraw',token:input.value})});if(!response.ok||(await response.json()).status!=='revoked')throw Error('unconfirmed');done=true;input.value='';form.hidden=true;status.textContent=text[locale].done;}
  catch{status.textContent=text[locale].error;status.dataset.error='true';}
  finally{busy=false;input.disabled=false;render();}
 });
 render();
})();
