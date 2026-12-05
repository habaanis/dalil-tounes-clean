import {useEffect,useRef,useState} from 'react';
import {callAgendaPilot,type AgendaPilotClient} from '../../lib/businessAgendaPilot.mjs';

type Locale='fr'|'ar'|'en';
type PushConfig={enabled:boolean;publicKey?:string};
type DeviceStatus={subscribed:boolean};
const copy={
 fr:{heading:'Alertes de rendez-vous',hint:'Activation volontaire sur cet appareil, indépendante des commandes. Alertes de test uniquement, sans coordonnées du client.',enable:'Activer les alertes de rendez-vous',disable:'Désactiver les alertes de rendez-vous',active:'Alertes autorisées sur cet appareil.',inactive:'Alertes désactivées sur cet appareil.',unavailable:'Le service d’alertes agenda n’est pas encore ouvert.',unsupported:'Les alertes mobiles ne sont pas disponibles sur ce navigateur.',permission:'Autorisez les notifications dans les réglages du téléphone.',error:'Action non confirmée. Réessayez.',retry:'Vérifier les alertes',loading:'Vérification…'},
 en:{heading:'Appointment alerts',hint:'Optional on this device, independent of order alerts. Test alerts only, without customer details.',enable:'Enable appointment alerts',disable:'Disable appointment alerts',active:'Alerts authorized on this device.',inactive:'Alerts disabled on this device.',unavailable:'Agenda alerts are not open yet.',unsupported:'Mobile alerts are unavailable in this browser.',permission:'Allow notifications in your device settings.',error:'Action not confirmed. Try again.',retry:'Check alerts',loading:'Checking…'},
 ar:{heading:'إشعارات المواعيد',hint:'تفعيل اختياري على هذا الجهاز ومستقل عن إشعارات الطلبات. إشعارات تجريبية فقط دون بيانات العميل.',enable:'تفعيل إشعارات المواعيد',disable:'إيقاف إشعارات المواعيد',active:'تم السماح بالإشعارات على هذا الجهاز.',inactive:'الإشعارات معطلة على هذا الجهاز.',unavailable:'خدمة إشعارات المواعيد غير متاحة بعد.',unsupported:'إشعارات الهاتف غير متاحة في هذا المتصفح.',permission:'اسمح بالإشعارات في إعدادات الهاتف.',error:'لم يتم تأكيد الإجراء. أعد المحاولة.',retry:'التحقق من الإشعارات',loading:'جارٍ التحقق…'}
} as const;
const button='min-h-11 rounded-xl border border-[#cbb485] bg-white px-3 py-2 text-sm font-semibold text-[#543b2e] disabled:opacity-50';
function publicKey(value:string|undefined){
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(value))throw Error('key');
 const key=Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
 if(key.length!==65||key[0]!==4)throw Error('key');
 return key;
}
function subscriptionInput(sub:PushSubscription){
 const data=sub.toJSON();
 if(!data.endpoint||!data.keys?.p256dh||!data.keys?.auth)throw Error('subscription');
 return {endpoint:data.endpoint,p256dh:data.keys.p256dh,auth:data.keys.auth};
}
async function registration(){
 const r=await navigator.serviceWorker.getRegistration();
 if(!r?.active)throw Error('registration');
 return r;
}
export default function BusinessAgendaPushAlerts({ownerId,scopeId,getClient,language,live=false,showTestControls=false}:{ownerId:string;scopeId:string;getClient:AgendaPilotClient;language:Locale;live?:boolean;showTestControls?:boolean}){
 const t=copy[language];
 const supported=typeof window!=='undefined'&&window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 const [config,setConfig]=useState<PushConfig|null>(null);
 const [subscribed,setSubscribed]=useState<boolean|null>(null);
 const [busy,setBusy]=useState(false),[reload,setReload]=useState(0);
 const [message,setMessage]=useState<'error'|'permission'|null>(null);
 const pending=useRef(false),generation=useRef(0);
 const api=(input:Record<string,unknown>)=>callAgendaPilot(getClient,ownerId,scopeId,input);
 useEffect(()=>{
  const n=++generation.current;let alive=true;
  pending.current=false;setBusy(false);setConfig(null);setSubscribed(null);setMessage(null);
  if(!supported)return()=>{alive=false;generation.current++;};
  void(async()=>{
   try{
    const c=await api({op:'push_config'}) as PushConfig;
    if(!c||typeof c.enabled!=='boolean')throw Error('config');
    if(c.enabled)publicKey(c.publicKey);
    const reg=await registration(),sub=await reg.pushManager.getSubscription();
    const status=sub?await api({op:'push_status',endpoint:sub.endpoint}) as DeviceStatus:{subscribed:false};
    if(typeof status?.subscribed!=='boolean')throw Error('status');
    if(alive&&generation.current===n){setConfig(c);setSubscribed(status.subscribed);}
   }catch{if(alive&&generation.current===n)setMessage('error');}
  })();
  return()=>{alive=false;generation.current++;pending.current=false;};
  // Account identity and the stable client factory delimit all state.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[ownerId,scopeId,getClient,supported,reload]);
 const toggle=async()=>{
  if(pending.current||subscribed===null||(!subscribed&&!config?.enabled))return;
  pending.current=true;setBusy(true);setMessage(null);
  const n=generation.current,alive=()=>generation.current===n;
  try{
   if(!subscribed){
    if(Notification.permission==='denied'){if(alive())setMessage('permission');return;}
    // Called directly from the click, before any asynchronous server operation.
    const permission=await Notification.requestPermission();
    if(permission!=='granted'){if(alive())setMessage('permission');return;}
   }
   if(!alive())return;
   const reg=await registration();
   let sub=await reg.pushManager.getSubscription();
   if(subscribed){
    if(!sub)throw Error('missing_device');
    const result=await api({op:'push_unsubscribe',endpoint:sub.endpoint}) as DeviceStatus;
    if(result?.subscribed!==false)throw Error('unconfirmed');
    // Keep the browser subscription: another service may use it for orders.
    if(alive())setSubscribed(false);
   }else{
    const key=publicKey(config?.publicKey);
    if(sub?.options.applicationServerKey){
      const existing=new Uint8Array(sub.options.applicationServerKey);
      if(existing.length!==key.length||existing.some((v,i)=>v!==key[i]))throw Error('different_key');
    }
    sub??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key as BufferSource});
    if(!alive())return;
    const result=await api({op:'push_subscribe',...subscriptionInput(sub)}) as DeviceStatus;
    if(result?.subscribed!==true)throw Error('unconfirmed');
    if(alive())setSubscribed(true);
   }
  }catch{if(alive()){setMessage('error');setSubscribed(null);}}
  finally{if(alive()){pending.current=false;setBusy(false);}}
 };
 return <section aria-label={t.heading} className="rounded-xl border border-[#dfcfaf] bg-[#fffcf8] p-3">
  <h3 className="text-sm font-semibold text-[#563a2b]">{t.heading}</h3>
  <p className="mt-1 text-xs text-[#655b51]">{live||!showTestControls?({fr:'Alertes facultatives, indépendantes des commandes, sans coordonnées du client.',en:'Optional alerts, independent of orders, without customer details.',ar:'إشعارات اختيارية مستقلة عن الطلبات دون بيانات العميل.'}[language]):t.hint}</p>
  {!supported?<p className="mt-2 text-xs">{t.unsupported}</p>:<>
   {subscribed!==null&&(subscribed||config?.enabled)&&<button type="button" className={'mt-2 '+button} disabled={busy} onClick={()=>void toggle()}>{busy?t.loading:subscribed?t.disable:t.enable}</button>}
   {subscribed!==null&&<p role="status" className="mt-2 text-xs">{subscribed?t.active:config?.enabled?t.inactive:t.unavailable}</p>}
   {subscribed===null&&!message&&<p role="status" className="mt-2 text-xs">{t.loading}</p>}
   {message&&<p role="alert" className="mt-2 text-xs">{t[message]}</p>}
   {message==='error'&&<button type="button" className={'mt-2 '+button} disabled={busy} onClick={()=>setReload(v=>v+1)}>{t.retry}</button>}
  </>}
 </section>;
}
