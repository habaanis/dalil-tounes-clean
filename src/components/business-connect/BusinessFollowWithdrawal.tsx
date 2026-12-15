import {useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
const copy={fr:{title:'Retirer mon accord',notice:'Vous pouvez retirer votre abonnement sans compte. Saisissez votre jeton privé de désabonnement.',token:'Jeton privé',submit:'Me désabonner',busy:'Traitement…',done:'Votre accord a été retiré.',error:'Retrait non confirmé. Vérifiez le jeton.'},en:{title:'Withdraw my consent',notice:'You can unsubscribe without an account. Enter your private unsubscribe token.',token:'Private token',submit:'Unsubscribe',busy:'Processing…',done:'Your consent has been withdrawn.',error:'Withdrawal not confirmed. Check the token.'},ar:{title:'سحب موافقتي',notice:'يمكنك إلغاء الاشتراك دون حساب. أدخل رمز الإلغاء الخاص بك.',token:'الرمز الخاص',submit:'إلغاء الاشتراك',busy:'جارٍ المعالجة…',done:'تم سحب موافقتك.',error:'لم يتم تأكيد السحب. تحقق من الرمز.'}} as const;
// Intended for a stable, brand-specific management page. No acquisition availability check.
// This candidate does not create that route yet. GET never withdraws and the token stays out of URLs.
export default function BusinessFollowWithdrawal({endpoint,language}:{endpoint:string;language?:string}){
 const locale=language==='ar'?'ar':language==='en'?'en':'fr',t=copy[locale];
 const [token,setToken]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[error,setError]=useState(false);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[]);
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(pending.current||!/^[A-Za-z0-9_-]{43}$/.test(token)||!endpoint)return;
  const ctrl=new AbortController();pending.current=ctrl;setBusy(true);setError(false);const timer=window.setTimeout(()=>ctrl.abort(),15000);
  try{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',signal:ctrl.signal,body:JSON.stringify({action:'withdraw',token})});if(!response.ok||(await response.json()).status!=='revoked')throw Error('unconfirmed');if(pending.current===ctrl&&!ctrl.signal.aborted){setDone(true);setToken('');}}
  catch{if(pending.current===ctrl)setError(true);}finally{window.clearTimeout(timer);if(pending.current===ctrl){pending.current=null;setBusy(false);}}
 }
 return <section lang={locale} dir={locale==='ar'?'rtl':'ltr'}><h1>{t.title}</h1>{done?<p role="status">{t.done}</p>:<form onSubmit={submit}><p>{t.notice}</p><label>{t.token}<input type="password" autoComplete="off" required maxLength={43} value={token} onChange={e=>setToken(e.target.value)} disabled={busy}/></label><button type="submit" disabled={busy||!/^[A-Za-z0-9_-]{43}$/.test(token)}>{busy?t.busy:t.submit}</button>{error&&<p role="alert">{t.error}</p>}</form>}</section>;
}
