import BusinessFollowPublic from './BusinessFollowPublic';
import { useEffect,useRef,useState } from 'react';
import type { FormEvent } from 'react';
import './businessConnectCompact.css';
type Locale='fr'|'en'|'ar';
type Brand='Dalil Tounes'|'Lienora France';
type Widget={render:(element:HTMLElement,options:{sitekey:string;action:string;cData:string;size:'flexible';callback:(token:string)=>void;'expired-callback':()=>void;'error-callback':()=>void})=>string;remove:(id:string)=>void;reset:(id:string)=>void};
type TurnstileWindow=Window & {turnstile?:Widget};
let widgetLoad:Promise<Widget>|undefined;
function loadWidget(){
  const win=window as TurnstileWindow;
  if(win.turnstile)return Promise.resolve(win.turnstile);
  if(!widgetLoad)widgetLoad=new Promise<Widget>((resolve,reject)=>{
    const script=document.createElement('script');
    const fail=()=>{script.remove();widgetLoad=undefined;reject(Error('challenge'));};
    const timer=window.setTimeout(fail,15000);
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async=true;
    script.onload=()=>{window.clearTimeout(timer);if(win.turnstile)resolve(win.turnstile);else fail();};
    script.onerror=()=>{window.clearTimeout(timer);fail();};
    document.head.appendChild(script);
  });
  return widgetLoad;
}
const copy={
 fr:{title:'Transmettre mes coordonnées',name:'Nom et prénom',company:'Entreprise (facultatif)',phone:'Téléphone',email:'E-mail',intro:'Indiquez les coordonnées par lesquelles vous souhaitez être recontacté.',consent:'J’accepte de transmettre ces coordonnées à ce professionnel afin qu’il me recontacte au sujet de ma demande.',notice:'Demande facultative, sans inscription ni accord publicitaire. Les demandes non traitées expirent après 30 jours.',send:'Envoyer mes coordonnées',sending:'Envoi…',sent:'Coordonnées transmises. Le professionnel pourra vous recontacter.',required:'Indiquez un nom ou une entreprise, et un téléphone ou un e-mail.',failed:'Envoi non confirmé. Veuillez réessayer.',challenge:'Vérification anti-abus indisponible. Réessayez.'},
 en:{title:'Share my contact details',name:'Full name',company:'Company (optional)',phone:'Phone',email:'Email',intro:'Enter the details you want this professional to use to contact you.',consent:'I agree to share these details with this professional so they can contact me about my request.',notice:'Optional request, no registration or marketing consent. Pending requests expire after 30 days.',send:'Share my details',sending:'Sending…',sent:'Details sent. The professional may contact you.',required:'Enter a name or company and a phone or email.',failed:'Submission not confirmed. Please retry.',challenge:'Verification unavailable. Please retry.'},
 ar:{title:'إرسال بيانات الاتصال',name:'الاسم واللقب',company:'الشركة (اختياري)',phone:'الهاتف',email:'البريد الإلكتروني',intro:'أدخل البيانات التي تريد أن يتواصل معك المهني من خلالها.',consent:'أوافق على إرسال هذه البيانات إلى هذا المهني للتواصل معي بشأن طلبي.',notice:'طلب اختياري دون تسجيل أو موافقة إعلانية. تنتهي الطلبات غير المعالجة بعد 30 يومًا.',send:'إرسال بياناتي',sending:'جارٍ الإرسال…',sent:'تم إرسال البيانات ويمكن للمهني التواصل معك.',required:'أدخل الاسم أو الشركة والهاتف أو البريد الإلكتروني.',failed:'لم يتم تأكيد الإرسال. حاول مرة أخرى.',challenge:'التحقق غير متاح. حاول مرة أخرى.'}
} as const;
const initial={name:'',company:'',phone:'',email:''};
// The owner has authorized one real pilot only. Never use hosted fixtures.
const pilotScope='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
const productionOrigin='https://kmvjegbtroksjqaqliyv.supabase.co';
const privacyUrl='https://dalil-tounes.com/politique-confidentialite';
const legal={
 fr:{privacy:'Confidentialité',rights:'Les coordonnées sont destinées au professionnel de cette vitrine. Si elles sont enregistrées dans son carnet, vous pouvez lui demander de les rectifier ou de les supprimer. Une vérification anti-robots est fournie par Cloudflare.',retry:'Relancer la vérification'},
 en:{privacy:'Privacy',rights:'Your details are intended for the professional shown on this profile. If saved in their address book, you can ask them to correct or delete them. Cloudflare provides bot verification.',retry:'Retry verification'},
 ar:{privacy:'الخصوصية',rights:'تُرسل البيانات إلى المهني صاحب هذه الواجهة. إذا حفظها في دليل اتصالاته، يمكنك طلب تصحيحها أو حذفها. توفر Cloudflare التحقق من الروبوتات.',retry:'إعادة التحقق'}
} as const;
function isLocalFixture(){return import.meta.env.VITE_BC_FIXTURE==='true'&&typeof window!=='undefined'&&window.location.hostname==='127.0.0.1';}
function endpoint(brand:Brand,scopeId:string){
 if(import.meta.env.VITE_BUSINESS_CONNECT_PUBLIC==='false'||brand!=='Dalil Tounes')return '';
 const fixture=isLocalFixture();
 if(!fixture&&scopeId!==pilotScope)return '';
 const origin=fixture?'https://bc-fixture.supabase.co':productionOrigin;
 return origin+'/functions/v1/dalil-business-connect-submit';
}
function LegacyBusinessConnectPublicShare({brand,scopeId,language='fr',palette='prestige'}:{brand:Brand;scopeId:string;language?:string;palette?:string|null}){
 const locale:Locale=language==='ar'?'ar':language==='en'?'en':'fr', t=copy[locale];
 const url=endpoint(brand,scopeId);
 const [availability,setAvailability]=useState<{scopeId:string;sitekey:string}|null>(null);
 const sitekey=availability?.scopeId===scopeId?availability.sitekey:'';
 const [challengeRevision,setChallengeRevision]=useState(0);
 const [open,setOpen]=useState(false),[values,setValues]=useState(initial),[consent,setConsent]=useState(false);
 const [token,setToken]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false);
 const host=useRef<HTMLDivElement>(null),widget=useRef<{api:Widget;id:string}|null>(null),inFlight=useRef(false);
 const mounted=useRef(false);
 const shareDialog=useRef<HTMLDialogElement>(null);
 const closeLabel=locale==='ar'?'إغلاق':locale==='en'?'Close':'Fermer';
 const submissionId=useRef<string|null>(null);
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
   pending.current?.abort();submissionId.current=null;setAvailability(null);setOpen(false);setValues(initial);setConsent(false);setSent(false);setToken('');setError('');
   if(!url||!scopeId||!/^[a-zA-Z0-9_-]{1,100}$/.test(scopeId))return;
   const ctrl=new AbortController(),timer=window.setTimeout(()=>ctrl.abort(),8000);
   void fetch(url+'?profileId='+encodeURIComponent(scopeId),{credentials:'omit',cache:'no-store',signal:ctrl.signal})
     .then(async r=>{
       if(!r.ok||ctrl.signal.aborted)return;
       const data=await r.json();
       if(!ctrl.signal.aborted&&data.available===true&&typeof data.sitekey==='string'&&data.sitekey.length>0&&data.sitekey.length<=128)setAvailability({scopeId,sitekey:data.sitekey});
     })
     .catch(()=>{}).finally(()=>window.clearTimeout(timer));
   return()=>{ctrl.abort();pending.current?.abort();window.clearTimeout(timer);};
 },[url,scopeId]);
 useEffect(()=>{
   if(!open||!sitekey||!shareDialog.current)return;
   const dialog=shareDialog.current,viewport=window.visualViewport;
   const syncViewport=()=>{
     dialog.style.setProperty('--bc-visible-height',Math.floor(viewport?.height??window.innerHeight)+'px');
     dialog.style.setProperty('--bc-visible-top',Math.floor(viewport?.offsetTop??0)+'px');
   };
   syncViewport();
   dialog.showModal();
   viewport?.addEventListener('resize',syncViewport);
   viewport?.addEventListener('scroll',syncViewport);
   window.addEventListener('resize',syncViewport);
   return()=>{
     viewport?.removeEventListener('resize',syncViewport);
     viewport?.removeEventListener('scroll',syncViewport);
     window.removeEventListener('resize',syncViewport);
     if(dialog.open)dialog.close();
   };
 },[open,sitekey]);
 useEffect(()=>{
   if(!open||sent||!sitekey||!host.current)return;
   let current=true;
   setToken('');
   void loadWidget().then(api=>{if(!current||!host.current)return;const id=api.render(host.current,{sitekey,action:'business_connect',cData:scopeId,size:'flexible',callback:value=>{if(current)setToken(value);},'expired-callback':()=>{if(current)setToken('');},'error-callback':()=>{if(current){setToken('');setError(t.challenge);}}});widget.current={api,id};}).catch(()=>{if(current)setError(t.challenge);});
   return()=>{current=false;if(widget.current){widget.current.api.remove(widget.current.id);widget.current=null;}};
 },[open,sent,scopeId,sitekey,t.challenge,challengeRevision]);
 if(!url||!sitekey)return null;
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
   e.preventDefault();if(inFlight.current||!consent||!token)return;
   const clean={name:values.name.trim(),company:values.company.trim(),phone:values.phone.trim(),email:values.email.trim()};
   if((!clean.name&&!clean.company)||(!clean.phone&&!clean.email)){setError(t.required);return;}
   const requestId=submissionId.current??crypto.randomUUID();
   submissionId.current=requestId;
   inFlight.current=true;setBusy(true);setError('');
   const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),15000);
   pending.current=controller;
   try{
     const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},credentials:'omit',cache:'no-store',signal:controller.signal,body:JSON.stringify({profileId:scopeId,submissionId:requestId,...clean,consent:true,notice:'bc-recontact-v1',challenge:token})});
     if(!response.ok||(await response.json()).accepted!==true)throw Error('unconfirmed');
     if(mounted.current&&pending.current===controller&&!controller.signal.aborted){setSent(true);setValues(initial);setConsent(false);}
    }catch{if(mounted.current&&pending.current===controller)setError(t.failed);}
   finally{
     window.clearTimeout(timer);
     if(pending.current===controller){
       pending.current=null;inFlight.current=false;
       if(mounted.current){setBusy(false);setToken('');try{widget.current?.api.reset(widget.current.id);}catch{setChallengeRevision(v=>v+1);}}
     }
   }
 };
 return <div className="bc-public" data-palette={palette||'prestige'} dir={locale==='ar'?'rtl':'ltr'} lang={locale}>
   <button type="button" className="bc-primary" style={{display:"block", width:"100%"}} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(true)}>{t.title}</button>
   {open&&<dialog ref={shareDialog} className="bc-share-dialog" aria-label={t.title} onCancel={e=>{e.preventDefault();if(!inFlight.current)setOpen(false);}}>
     <div className="bc-dialog-header"><strong>{t.title}</strong><button type="button" disabled={busy} onClick={()=>setOpen(false)}>{closeLabel}</button></div>
     {sent?<p className="bc-notice" role="status">{t.sent}</p>:<form onSubmit={submit}>
     <p className="bc-meta">{t.intro}</p>
     <div className="bc-grid">{(['name','company','phone','email'] as const).map(key=><label key={key}>{t[key]}<input type={key==='email'?'email':key==='phone'?'tel':'text'} maxLength={key==='email'?254:150} value={values[key]} disabled={busy} onChange={e=>{submissionId.current=null;setValues(v=>({...v,[key]:e.target.value}));setConsent(false);}}/></label>)}</div>
     <label className="bc-consent"><input type="checkbox" required checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>{t.consent}</label>
     <p className="bc-meta">{t.notice} {legal[locale].rights} <a href={privacyUrl} target="_blank" rel="noopener noreferrer">{legal[locale].privacy}</a>.</p><div className="bc-challenge" ref={host}/>
     {!token&&!busy&&error===t.challenge&&<button type="button" onClick={()=>{setError('');setChallengeRevision(v=>v+1);}}>{legal[locale].retry}</button>}
     {error&&<p className="bc-error" role="alert">{error}</p>}
     <button className="bc-primary" type="submit" disabled={busy||!consent||!token}>{busy?t.sending:t.send}</button>
   </form>}
   </dialog>}
 </div>;
}


// Candidate disabled by default; the legacy UI stays unchanged until the dedicated route is verified.
export default function BusinessConnectPublicShare(props:{brand:Brand;scopeId:string;language?:string;palette?:string|null}) {
 if(import.meta.env.VITE_BUSINESS_FOLLOW_PUBLIC==='true' && props.brand==='Dalil Tounes' && props.scopeId===pilotScope) {
  return <BusinessFollowPublic key={props.scopeId} scopeId={props.scopeId} language={props.language} palette={props.palette} endpoint={productionOrigin+'/functions/v1/dalil-business-follow'} privacyUrl={privacyUrl}/>;
 }
 return <LegacyBusinessConnectPublicShare {...props}/>;
}
