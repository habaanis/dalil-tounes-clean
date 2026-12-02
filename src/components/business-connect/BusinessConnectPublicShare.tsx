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
function endpoint(brand:Brand){
 if(import.meta.env.VITE_BUSINESS_CONNECT_PUBLIC!=='true')return '';
 try{const u=new URL(String(import.meta.env.VITE_SUPABASE_URL||''));
 if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||u.username||u.password||u.search||u.hash)return '';
 return u.origin+'/functions/v1/'+(brand==='Dalil Tounes'?'dalil':'lienora')+'-business-connect-submit';
 }catch{return '';}
}
export default function BusinessConnectPublicShare({brand,scopeId,language='fr',palette='prestige'}:{brand:Brand;scopeId:string;language?:string;palette?:string|null}){
 const locale:Locale=language==='ar'?'ar':language==='en'?'en':'fr', t=copy[locale];
 const url=endpoint(brand);
 const sitekey=String(import.meta.env.VITE_BUSINESS_CONNECT_TURNSTILE_SITE_KEY||'');
 const apiKey=String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||import.meta.env.VITE_SUPABASE_ANON_KEY||'');
 const [availability,setAvailability]=useState('');
 const [open,setOpen]=useState(false),[values,setValues]=useState(initial),[consent,setConsent]=useState(false);
 const [token,setToken]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false);
 const host=useRef<HTMLDivElement>(null),widget=useRef<{api:Widget;id:string}|null>(null),inFlight=useRef(false);
 const mounted=useRef(false);
 const submissionId=useRef<string|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
   submissionId.current=null;setAvailability('');setOpen(false);setValues(initial);setConsent(false);setSent(false);setToken('');setError('');
   if(!url||!sitekey||!apiKey||!scopeId||!/^[a-zA-Z0-9_-]{1,100}$/.test(scopeId))return;
   const ctrl=new AbortController(),timer=window.setTimeout(()=>ctrl.abort(),8000);
   void fetch(url+'?profileId='+encodeURIComponent(scopeId),{headers:{apikey:apiKey},credentials:'omit',cache:'no-store',signal:ctrl.signal})
     .then(async r=>{if(r.ok&&(await r.json()).available===true&&!ctrl.signal.aborted)setAvailability(scopeId);})
     .catch(()=>{}).finally(()=>window.clearTimeout(timer));
   return()=>{ctrl.abort();window.clearTimeout(timer);};
 },[url,scopeId,sitekey,apiKey]);
 useEffect(()=>{
   if(!open||sent||availability!==scopeId||!host.current)return;
   let current=true;
   setToken('');
   void loadWidget().then(api=>{if(!current||!host.current)return;const id=api.render(host.current,{sitekey,action:'business_connect',cData:scopeId,size:'flexible',callback:value=>{if(current)setToken(value);},'expired-callback':()=>{if(current)setToken('');},'error-callback':()=>{if(current){setToken('');setError(t.challenge);}}});widget.current={api,id};}).catch(()=>{if(current)setError(t.challenge);});
   return()=>{current=false;if(widget.current){widget.current.api.remove(widget.current.id);widget.current=null;}};
 },[open,sent,availability,scopeId,sitekey,t.challenge]);
 if(!url||availability!==scopeId)return null;
 const submit=async(e:FormEvent<HTMLFormElement>)=>{
   e.preventDefault();if(inFlight.current||!consent||!token)return;
   const clean={name:values.name.trim(),company:values.company.trim(),phone:values.phone.trim(),email:values.email.trim()};
   if((!clean.name&&!clean.company)||(!clean.phone&&!clean.email)){setError(t.required);return;}
   const requestId=submissionId.current??crypto.randomUUID();
   submissionId.current=requestId;
   inFlight.current=true;setBusy(true);setError('');
   const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),15000);
   try{
     const response=await fetch(url,{method:'POST',headers:{apikey:apiKey,'content-type':'application/json'},credentials:'omit',cache:'no-store',signal:controller.signal,body:JSON.stringify({profileId:scopeId,submissionId:requestId,...clean,consent:true,notice:'bc-recontact-v1',challenge:token})});
     if(!response.ok||(await response.json()).accepted!==true)throw Error('unconfirmed');
     if(mounted.current){setSent(true);setValues(initial);setConsent(false);}
   }catch{if(mounted.current)setError(t.failed);}
   finally{window.clearTimeout(timer);inFlight.current=false;if(mounted.current){setBusy(false);setToken('');widget.current?.api.reset(widget.current.id);}}
 };
 return <details className="bc-public" data-palette={palette||'prestige'} dir={locale==='ar'?'rtl':'ltr'} lang={locale} open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
   <summary>{t.title}</summary>
   {open&&(sent?<p className="bc-notice" role="status">{t.sent}</p>:<form onSubmit={submit}>
     <p className="bc-meta">{t.intro}</p>
     <div className="bc-grid">{(['name','company','phone','email'] as const).map(key=><label key={key}>{t[key]}<input type={key==='email'?'email':key==='phone'?'tel':'text'} maxLength={key==='email'?254:150} value={values[key]} disabled={busy} onChange={e=>{submissionId.current=null;setValues(v=>({...v,[key]:e.target.value}));setConsent(false);}}/></label>)}</div>
     <label className="bc-consent"><input type="checkbox" required checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>{t.consent}</label>
     <p className="bc-meta">{t.notice}</p><div className="bc-challenge" ref={host}/>
     {error&&<p className="bc-error" role="alert">{error}</p>}
     <button className="bc-primary" type="submit" disabled={busy||!consent||!token}>{busy?t.sending:t.send}</button>
   </form>)}
 </details>;
}
