import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

type Locale='fr'|'ar'|'en';
type Props={ownerId:string;scopeId:string;getClient:()=>SupabaseClient|Promise<SupabaseClient>;language:Locale;functionName?:'dalil-opportunities-pilot'|'dalil-opportunities-release'};
type Config={enabled:boolean;publicKey?:string};
const copy={
 fr:{heading:'Alertes d’opportunités',hint:'Facultatives sur cet appareil, indépendantes des commandes et rendez-vous. La réception est gratuite.',enable:'Activer les alertes d’opportunités',disable:'Désactiver les alertes d’opportunités',on:'Alertes autorisées sur cet appareil.',off:'Alertes désactivées sur cet appareil.',closed:'Le service n’est pas encore ouvert.',unsupported:'Ce navigateur ne prend pas en charge les notifications.',permission:'Autorisez les notifications dans les réglages du téléphone.',error:'Action non confirmée. Réessayez.',retry:'Vérifier les alertes',loading:'Vérification…'},
 ar:{heading:'إشعارات الفرص المهنية',hint:'اختيارية على هذا الجهاز ومستقلة عن الطلبات والمواعيد. استقبالها مجاني.',enable:'تفعيل إشعارات الفرص',disable:'إيقاف إشعارات الفرص',on:'تم السماح بالإشعارات على هذا الجهاز.',off:'الإشعارات معطلة على هذا الجهاز.',closed:'الخدمة غير متاحة بعد.',unsupported:'هذا المتصفح لا يدعم الإشعارات.',permission:'اسمح بالإشعارات في إعدادات الهاتف.',error:'لم يتم تأكيد الإجراء. أعد المحاولة.',retry:'التحقق من الإشعارات',loading:'جارٍ التحقق…'},
 en:{heading:'Opportunity alerts',hint:'Optional on this device, independent of order and appointment alerts. Receiving alerts is free.',enable:'Enable opportunity alerts',disable:'Disable opportunity alerts',on:'Alerts authorized on this device.',off:'Alerts disabled on this device.',closed:'The service is not open yet.',unsupported:'Notifications are not available in this browser.',permission:'Allow notifications in your device settings.',error:'Action not confirmed. Try again.',retry:'Check alerts',loading:'Checking…'}
} as const;
const trialCopy={
 fr:{heading:'Test des alertes d’opportunités',hint:'Essai privé : une seule alerte fictive par appareil, sans client ni paiement. Fermez l’application après activation pour vérifier la réception.',enable:'Activer et recevoir une alerte test',on:'Appareil autorisé. Fermez l’application pour le test.',off:'Alertes test désactivées sur cet appareil.'},
 ar:{heading:'اختبار إشعارات الفرص',hint:'اختبار خاص: إشعار تجريبي واحد لكل جهاز، دون حريف أو دفع. أغلق التطبيق بعد التفعيل للتحقق من الاستلام.',enable:'تفعيل واستلام إشعار تجريبي',on:'تم السماح للجهاز. أغلق التطبيق للاختبار.',off:'إشعارات الاختبار معطلة على هذا الجهاز.'},
 en:{heading:'Opportunity alert test',hint:'Private trial: one fictional alert per device, no customer or payment. Close the app after enabling to check delivery.',enable:'Enable and receive one test alert',on:'Device authorized. Close the app for the test.',off:'Test alerts disabled on this device.'}
} as const;
const button='min-h-11 rounded-xl border border-[#cbb485] bg-white px-3 py-2 text-sm font-semibold text-[#543b2e] disabled:opacity-50';
function keyBytes(value:unknown){
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]{87}$/.test(value))throw Error('key');
 const key=Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
 if(key.length!==65||key[0]!==4)throw Error('key');
 return key;
}
async function registration(){
 const reg=await navigator.serviceWorker.getRegistration();
 if(!reg?.active)throw Error('registration');
 return reg;
}
function credentials(sub:PushSubscription){
 const data=sub.toJSON();
 if(!data.endpoint||!data.keys?.p256dh||!data.keys?.auth)throw Error('subscription');
 return {endpoint:data.endpoint,p256dh:data.keys.p256dh,auth:data.keys.auth};
}
export default function BusinessOpportunityPushAlerts({ownerId,scopeId,getClient,language,functionName='dalil-opportunities-pilot'}:Props){
 const t=functionName==='dalil-opportunities-pilot'&&import.meta.env.VITE_BUSINESS_OPPORTUNITIES_PUSH_TRIAL==='true'?{...copy[language],...trialCopy[language]}:copy[language];
 const supported=typeof window!=='undefined'&&window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 const [config,setConfig]=useState<Config|null>(null);
 const [active,setActive]=useState<boolean|null>(null);
 const [busy,setBusy]=useState(false),[reload,setReload]=useState(0);
 const [error,setError]=useState<'error'|'permission'|null>(null);
 const generation=useRef(0),pending=useRef(false);
 async function api(action:string,fields:Record<string,unknown>={}){
  const client=await getClient();
  const session=await client.auth.getSession();
  const token=session.data?.session?.access_token;
  if(session.error||!token)throw Error('unauthorized');
  const verified=await client.auth.getUser(token);
  if(verified.error||verified.data.user?.id!==ownerId||verified.data.user?.is_anonymous!==false)throw Error('unauthorized');
  const result=await client.functions.invoke(functionName,{body:{action,scope_id:scopeId,...fields},headers:{Authorization:'Bearer '+token}});
  if(result.error||result.data?.code!=='ok'||!Object.prototype.hasOwnProperty.call(result.data,'data'))throw Error('unconfirmed');
  return result.data.data as unknown;
 }
 useEffect(()=>{
  const n=++generation.current;let mounted=true;
  pending.current=false;setBusy(false);setConfig(null);setActive(null);setError(null);
  if(!supported)return()=>{mounted=false;generation.current++;};
  void(async()=>{
   try{
    const c=await api('push_config') as Config;
    if(!c||typeof c.enabled!=='boolean')throw Error('config');
    if(c.enabled)keyBytes(c.publicKey);
    const reg=await registration(),sub=await reg.pushManager.getSubscription();
    const status=sub?await api('push_status',{endpoint:sub.endpoint}):false;
    if(typeof status!=='boolean')throw Error('status');
    if(mounted&&generation.current===n){setConfig(c);setActive(status);}
   }catch{if(mounted&&generation.current===n)setError('error');}
  })();
  return()=>{mounted=false;generation.current++;pending.current=false;};
  // Identity and stable client factory delimit all state.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[ownerId,scopeId,getClient,functionName,supported,reload]);
 const toggle=async()=>{
  if(pending.current||active===null||(!active&&!config?.enabled))return;
  pending.current=true;setBusy(true);setError(null);
  const n=generation.current,alive=()=>generation.current===n;
  try{
   if(!active){
    if(Notification.permission==='denied'){if(alive())setError('permission');return;}
    // Browser permission is requested directly from the user's click.
    const permission=await Notification.requestPermission();
    if(permission!=='granted'){if(alive())setError('permission');return;}
   }
   if(!alive())return;
   const reg=await registration();let sub=await reg.pushManager.getSubscription();
   if(active){
    if(!sub)throw Error('missing_device');
    if(await api('push_unsubscribe',{endpoint:sub.endpoint})!=='unsubscribed')throw Error('unconfirmed');
    // Keep the shared browser registration and every other service's consent.
    if(alive())setActive(false);
   }else{
    const key=keyBytes(config?.publicKey);
    if(sub){
      const existing=sub.options.applicationServerKey;
      if(!existing)throw Error('different_key');
      const bytes=new Uint8Array(existing);
      if(bytes.length!==key.length||bytes.some((v,i)=>v!==key[i]))throw Error('different_key');
    }
    sub??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key as BufferSource});
    if(!alive())return;
    const result=await api('push_subscribe',{...credentials(sub),language,consent:true});
    if(result!=='subscribed'&&result!=='already_subscribed')throw Error('unconfirmed');
    if(alive())setActive(true);
   }
  }catch{if(alive()){setError('error');setActive(null);}}
  finally{if(alive()){pending.current=false;setBusy(false);}}
 };
 return <section aria-label={t.heading} dir={language==='ar'?'rtl':'ltr'} className="mb-3 rounded-xl border border-[#dfcfaf] bg-[#fffcf8] p-3">
  <h3 className="text-sm font-semibold text-[#563a2b]">{t.heading}</h3>
  <p className="mt-1 text-xs text-[#655b51]">{t.hint}</p>
  {!supported?<p className="mt-2 text-xs">{t.unsupported}</p>:<>
   {active!==null&&(active||config?.enabled)&&<button type="button" className={'mt-2 '+button} disabled={busy} onClick={()=>void toggle()}>{busy?t.loading:active?t.disable:t.enable}</button>}
   {active!==null&&<p role="status" className="mt-2 text-xs">{active?t.on:config?.enabled?t.off:t.closed}</p>}
   {active===null&&!error&&<p role="status" className="mt-2 text-xs">{t.loading}</p>}
   {error&&<p role="alert" className="mt-2 text-xs">{t[error]}</p>}
   {error==='error'&&<button type="button" className={'mt-2 '+button} onClick={()=>setReload(v=>v+1)}>{t.retry}</button>}
  </>}
 </section>;
}
