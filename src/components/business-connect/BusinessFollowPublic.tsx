import {useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
// Reuse existing mobile/palette styles when inserted next to BusinessConnectPublicShare.
import './businessConnectCompact.css';
type Locale='fr'|'ar'|'en';
type Channel='push'|'email'|'whatsapp'|'sms';
type Widget={render:(element:HTMLElement,config:{sitekey:string;action:string;cData:string;size:'flexible';callback:(token:string)=>void;'expired-callback':()=>void;'error-callback':()=>void})=>string;remove:(id:string)=>void};
type TurnstileWindow=Window & {turnstile?:Widget};
type Availability={scope:string;endpoint:string;sitekey:string;channels:Channel[]};
let widgetPromise:Promise<Widget>|undefined;
function loadWidget():Promise<Widget>{
 const win=window as TurnstileWindow;
 if(win.turnstile)return Promise.resolve(win.turnstile);
 if(!widgetPromise)widgetPromise=new Promise<Widget>((resolve,reject)=>{
  const script=document.createElement('script');
  const fail=()=>{window.clearTimeout(timer);script.remove();widgetPromise=undefined;reject(new Error('challenge'));};
  const timer=window.setTimeout(fail,15000);
  script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
  script.onload=()=>{window.clearTimeout(timer);if(win.turnstile)resolve(win.turnstile);else fail();};script.onerror=fail;
  document.head.appendChild(script);
 });
 return widgetPromise;
}
const copy={
 fr:{title:'Suivre cet établissement',intro:'Recevez les nouveautés, les offres et les actualités de cet établissement.',choose:'Choisissez vos canaux de communication. Aucun choix n’est obligatoire.',push:'Notifications push',email:'E-mail',whatsapp:'WhatsApp',sms:'SMS',unavailable:'Pas encore disponible',address:'Votre adresse e-mail',permission:'J’accepte de recevoir par e-mail les nouveautés, les offres et les actualités de cet établissement. Je peux retirer mon accord à tout moment.',notice:'Aucun compte ni installation nécessaires pour recevoir les e-mails. Votre choix n’ajoute pas vos coordonnées au carnet de contacts du professionnel.',privacy:'Politique de confidentialité',start:'Recevoir mon code',confirm:'Confirmer mon abonnement',code:'Code à 6 chiffres',pending:'Vérifiez votre boîte e-mail. Le code est valable 15 minutes et comporte au maximum cinq tentatives.',done:'Votre abonnement e-mail est confirmé.',retry:'Recommencer',close:'Fermer',error:'Action non confirmée. Réessayez si nécessaire.',challenge:'Vérification indisponible. Réessayez.',manage:'Gérer mon abonnement',withdrawal:'Ce jeton privé figure aussi dans votre e-mail de vérification. Il permet de retirer votre accord à tout moment. Ne le partagez pas.',copy:'Copier le jeton',copied:'Jeton copié',token:'Jeton de désabonnement',withdraw:'Me désabonner',revoked:'Votre accord e-mail a été retiré.',busy:'Traitement…'},
 en:{title:'Follow this business',intro:'Receive news, offers and updates from this business.',choose:'Choose your communication channels. No option is mandatory.',push:'Push notifications',email:'Email',whatsapp:'WhatsApp',sms:'SMS',unavailable:'Not available yet',address:'Your email address',permission:'I agree to receive news, offers and updates from this business by email. I can withdraw my consent at any time.',notice:'No account or app installation is needed for email. Your choice does not add your details to the business contact book.',privacy:'Privacy policy',start:'Send my code',confirm:'Confirm my subscription',code:'6-digit code',pending:'Check your email inbox. The code is valid for 15 minutes with a maximum of five attempts.',done:'Your email subscription is confirmed.',retry:'Start over',close:'Close',error:'Action not confirmed. Please retry if needed.',challenge:'Verification unavailable. Please retry.',manage:'Manage my subscription',withdrawal:'Keep this private token to withdraw consent. Do not share it.',copy:'Copy token',copied:'Token copied',token:'Unsubscribe token',withdraw:'Unsubscribe',revoked:'Your email consent has been withdrawn.',busy:'Processing…'},
 ar:{title:'تابع هذه المؤسسة',intro:'تلقّ الأخبار والعروض والمستجدات من هذه المؤسسة.',choose:'اختر قنوات التواصل. لا يوجد خيار إلزامي.',push:'الإشعارات الفورية',email:'البريد الإلكتروني',whatsapp:'واتساب',sms:'رسائل قصيرة',unavailable:'غير متاح بعد',address:'عنوان بريدك الإلكتروني',permission:'أوافق على تلقي أخبار هذه المؤسسة وعروضها ومستجداتها عبر البريد الإلكتروني. يمكنني سحب موافقتي في أي وقت.',notice:'لا حاجة إلى حساب أو تثبيت تطبيق لتلقي البريد الإلكتروني. لا يضيف اختيارك بياناتك إلى دفتر جهات اتصال المهني.',privacy:'سياسة الخصوصية',start:'أرسل رمز التحقق',confirm:'تأكيد اشتراكي',code:'رمز من 6 أرقام',pending:'تحقق من بريدك الإلكتروني. الرمز صالح لمدة 15 دقيقة وبحد أقصى خمس محاولات.',done:'تم تأكيد اشتراكك عبر البريد الإلكتروني.',retry:'البدء من جديد',close:'إغلاق',error:'لم يتم تأكيد الإجراء. حاول مجدداً عند الحاجة.',challenge:'التحقق غير متاح. حاول مجدداً.',manage:'إدارة اشتراكي',withdrawal:'احتفظ بهذا الرمز الخاص لسحب موافقتك. لا تشاركه.',copy:'نسخ الرمز',copied:'تم نسخ الرمز',token:'رمز إلغاء الاشتراك',withdraw:'إلغاء الاشتراك',revoked:'تم سحب موافقتك على البريد الإلكتروني.',busy:'جارٍ المعالجة…'}
} as const;
const channels:Channel[]=['push','email','whatsapp','sms'];
const notice='business-follow-v1';
type Props={scopeId:string;language?:string;palette?:string|null;endpoint:string;privacyUrl:string};
export default function BusinessFollowPublic(props:Props){return <Follow key={props.scopeId+'|'+props.endpoint} {...props}/>;}
function Follow({scopeId,language='fr',palette='prestige',endpoint,privacyUrl}:Props){
 const locale:Locale=language==='ar'?'ar':language==='en'?'en':'fr',t=copy[locale];
 const [availability,setAvailability]=useState<Availability|null>(null),[open,setOpen]=useState(false),[stage,setStage]=useState<'choose'|'confirm'|'done'|'manage'|'revoked'>('choose');
 const [email,setEmail]=useState(''),[selected,setSelected]=useState(false),[challenge,setChallenge]=useState(''),[revision,setRevision]=useState(0),[code,setCode]=useState(''),[id,setId]=useState(''),[token,setToken]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[copied,setCopied]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),host=useRef<HTMLDivElement>(null),inFlight=useRef(false),pending=useRef<AbortController|null>(null),mounted=useRef(false);
 const avail=availability?.scope===scopeId&&availability?.endpoint===endpoint?availability:null;
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;pending.current?.abort();};},[]);
 useEffect(()=>{
  if(!endpoint||!/^[a-zA-Z0-9_-]{1,100}$/.test(scopeId))return;
  const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),8000);
  const url=new URL(endpoint,window.location.origin);url.searchParams.set('action','availability');url.searchParams.set('scope',scopeId);
  void fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store'}).then(async response=>{
   if(!response.ok)return;const data=await response.json();
   if(!controller.signal.aborted&&data.available===true&&typeof data.sitekey==='string'&&data.sitekey.length>0&&data.sitekey.length<=128&&Array.isArray(data.channels)&&data.channels.includes('email'))setAvailability({scope:scopeId,endpoint,sitekey:data.sitekey,channels:['email']});
  }).catch(()=>{}).finally(()=>window.clearTimeout(timer));
  return()=>{controller.abort();window.clearTimeout(timer);};
 },[scopeId,endpoint]);
 useEffect(()=>{
  const node=dialog.current;if(!open||!node)return;
  const viewport=window.visualViewport;
  const sync=()=>{node.style.setProperty('--bc-visible-height',Math.floor(viewport?.height??window.innerHeight)+'px');node.style.setProperty('--bc-visible-top',Math.floor(viewport?.offsetTop??0)+'px');};
  sync();node.showModal();viewport?.addEventListener('resize',sync);viewport?.addEventListener('scroll',sync);window.addEventListener('resize',sync);
  return()=>{viewport?.removeEventListener('resize',sync);viewport?.removeEventListener('scroll',sync);window.removeEventListener('resize',sync);if(node.open)node.close();};
 },[open]);
 useEffect(()=>{
  if(!open||stage!=='choose'||!avail?.sitekey||!host.current)return;
  let alive=true,widget:{api:Widget;id:string}|null=null;setChallenge('');
  void loadWidget().then(api=>{if(!alive||!host.current)return;const widgetId=api.render(host.current,{sitekey:avail.sitekey,action:'business_follow',cData:scopeId,size:'flexible',callback:value=>{if(alive)setChallenge(value);},'expired-callback':()=>{if(alive)setChallenge('');},'error-callback':()=>{if(alive){setChallenge('');setError(t.challenge);}}});widget={api,id:widgetId};}).catch(()=>{if(alive)setError(t.challenge);});
  return()=>{alive=false;if(widget)widget.api.remove(widget.id);};
 },[open,stage,avail?.sitekey,scopeId,t.challenge,revision]);
 const reset=()=>{setStage('choose');setSelected(false);setEmail('');setCode('');setId('');setToken('');setError('');setChallenge('');setCopied(false);setRevision(n=>n+1);};
 const close=()=>{if(!inFlight.current){setOpen(false);reset();}};
 async function post(data:Record<string,unknown>){
  if(inFlight.current||!endpoint)return;
  inFlight.current=true;setBusy(true);setError('');const controller=new AbortController();pending.current=controller;
  const timer=window.setTimeout(()=>controller.abort(),15000);
  try{const response=await fetch(endpoint,{method:'POST',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),credentials:'omit',cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('unconfirmed');const value=await response.json();if(!mounted.current||controller.signal.aborted||pending.current!==controller)return;return value;}
  catch{if(mounted.current&&!controller.signal.aborted)setError(t.error);return;}
  finally{window.clearTimeout(timer);if(pending.current===controller){pending.current=null;inFlight.current=false;if(mounted.current)setBusy(false);}}
 }
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(inFlight.current)return;
  if(stage==='choose'){
   if(!selected||!challenge||!avail?.channels.includes('email'))return;
   const result=await post({action:'start',scope:scopeId,locale,channel:'email',email,consent:true,notice,challenge});
   if(result?.status==='pending'&&typeof result.id==='string'){setId(result.id);setStage('confirm');setCode('');setChallenge('');}else{setError(t.error);setChallenge('');setRevision(n=>n+1);}
  }else if(stage==='confirm'){
   const result=await post({action:'confirm',scope:scopeId,channel:'email',email,id,code});
   if(result?.status==='allowed'&&typeof result.withdrawalToken==='string'&&/^[A-Za-z0-9_-]{43}$/.test(result.withdrawalToken)){setToken(result.withdrawalToken);setStage('done');setCode('');setEmail('');setId('');}else setError(t.error);
  }else if(stage==='manage'){
   const result=await post({action:'withdraw',token});if(result?.status==='revoked'){setToken('');setStage('revoked');}else setError(t.error);
  }
 }
 // Never show an operational subscription control if server readiness has not been confirmed.
 if(!avail)return null;
 return <div className="bc-public" data-palette={palette||'prestige'} dir={locale==='ar'?'rtl':'ltr'} lang={locale}>
  <button type="button" className="bc-primary" style={{display:'block',width:'100%'}} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}>{t.title}</button>
  <p className="bc-meta">{t.intro}</p>
  {open&&<dialog ref={dialog} className="bc-share-dialog" aria-label={t.title} onCancel={e=>{e.preventDefault();close();}}>
   <div className="bc-dialog-header"><strong>{t.title}</strong><button type="button" disabled={busy} onClick={close}>{t.close}</button></div>
   {(stage==='choose'||stage==='confirm'||stage==='manage')&&<form onSubmit={submit}>
    {stage==='choose'&&<><p className="bc-meta">{t.intro}</p><p className="bc-meta">{t.choose}</p>
      {channels.map(channel=><label key={channel} className="bc-consent"><input type="checkbox" checked={channel==='email'&&selected} disabled={busy||!avail.channels.includes(channel)} onChange={e=>setSelected(e.target.checked)}/><span>{t[channel]}{!avail.channels.includes(channel)&&<> — {t.unavailable}</>}</span></label>)}
      {selected&&<><label>{t.address}<input type="email" autoComplete="email" maxLength={254} required value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/></label><p className="bc-notice">{t.permission}</p></>}
      <p className="bc-meta">{t.notice} <a href={privacyUrl} target="_blank" rel="noreferrer noopener">{t.privacy}</a>.</p><div ref={host} className="bc-challenge"/>
      <button className="bc-primary" type="submit" disabled={busy||!selected||!challenge}>{busy?t.busy:t.start}</button>
      {!challenge&&error===t.challenge&&<button type="button" onClick={()=>setRevision(n=>n+1)}>{t.retry}</button>}
      <button type="button" disabled={busy} onClick={()=>{setStage('manage');setError('');setChallenge('');}}>{t.manage}</button></>}
    {stage==='confirm'&&<><p className="bc-notice">{t.pending}</p><label>{t.code}<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} required onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} disabled={busy}/></label><button className="bc-primary" type="submit" disabled={busy||code.length!==6}>{busy?t.busy:t.confirm}</button><button type="button" disabled={busy} onClick={reset}>{t.retry}</button></>}
    {stage==='manage'&&<><label>{t.token}<input autoComplete="off" type="password" required maxLength={43} value={token} onChange={e=>setToken(e.target.value)} disabled={busy}/></label><button className="bc-primary" type="submit" disabled={busy||!(/^[A-Za-z0-9_-]{43}$/.test(token))}>{busy?t.busy:t.withdraw}</button></>}
   </form>}
   {stage==='done'&&<><p className="bc-notice" role="status">{t.done}</p><p className="bc-meta">{t.withdrawal}</p><label>{t.token}<input type="text" value={token} readOnly/></label><button type="button" onClick={()=>void navigator.clipboard.writeText(token).then(()=>setCopied(true)).catch(()=>setError(t.error))}>{copied?t.copied:t.copy}</button><button type="button" onClick={()=>setStage('manage')}>{t.manage}</button></>}
   {stage==='revoked'&&<p className="bc-notice" role="status">{t.revoked}</p>}
   {error&&<p className="bc-error" role="alert">{error}</p>}
  </dialog>}
 </div>;
}
