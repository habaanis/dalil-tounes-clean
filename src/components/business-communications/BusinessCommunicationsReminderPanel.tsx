import {useEffect,useRef,useState} from 'react';
import {readReminderPermission,saveReminderPermission,type ReminderPermissionCommand,type ReminderSubscriptionReader} from '../../lib/businessCommunicationsReminderClient.mjs';
type Locale='fr'|'en'|'ar';
const copy={
 fr:{heading:'Mes rappels commerciaux',notice:'Je peux choisir de recevoir sur cet appareil des rappels privés concernant mes tâches commerciales. Cette autorisation est distincte de Mon agenda et ne permet pas de contacter mes clients automatiquement.',unavailable:'Rappels indisponibles : raccordement serveur requis.',missing:'Aucun appareil enregistré ne peut être vérifié.',loading:'Vérification de l’autorisation…',on:'Rappels autorisés sur cet appareil.',off:'Rappels non autorisés sur cet appareil.',enable:'Autoriser les rappels',disable:'Désactiver les rappels',refresh:'Vérifier mon autorisation',error:'Autorisation non confirmée. Vérifiez à nouveau avant de réessayer.',saved:'Modification confirmée par le serveur.',notDelivery:'Une autorisation enregistrée ne confirme pas la réception d’une notification.'},
 en:{heading:'My sales reminders',notice:'I can choose to receive private reminders about sales tasks on this device. This permission is separate from My agenda and does not allow automatic contact with customers.',unavailable:'Reminders unavailable: server connection required.',missing:'No registered device can be verified.',loading:'Checking permission…',on:'Reminders allowed on this device.',off:'Reminders not allowed on this device.',enable:'Allow reminders',disable:'Disable reminders',refresh:'Check my permission',error:'Permission not confirmed. Check again before retrying.',saved:'Change confirmed by the server.',notDelivery:'Recorded permission does not confirm notification delivery.'},
 ar:{heading:'تذكيراتي التجارية',notice:'يمكنني اختيار تلقي تذكيرات خاصة بالمهام التجارية على هذا الجهاز. هذا الإذن منفصل عن مفكرتي ولا يسمح بالاتصال التلقائي بالحرفاء.',unavailable:'التذكيرات غير متاحة: يلزم ربط الخادم.',missing:'لا يمكن التحقق من جهاز مسجل.',loading:'جارٍ التحقق من الإذن…',on:'التذكيرات مسموحة على هذا الجهاز.',off:'التذكيرات غير مسموحة على هذا الجهاز.',enable:'السماح بالتذكيرات',disable:'إيقاف التذكيرات',refresh:'التحقق من الإذن',error:'لم يتم تأكيد الإذن. تحقق مجدداً قبل المحاولة.',saved:'أكد الخادم التغيير.',notDelivery:'تسجيل الإذن لا يؤكد استلام إشعار.'}
} as const;
type State={kind:'loading'|'missing'|'error'}|{kind:'ready';enabled:boolean};
export default function BusinessCommunicationsReminderPanel({scopeId,language,command,readSubscription}:{scopeId:string;language:Locale;command?:ReminderPermissionCommand;readSubscription?:ReminderSubscriptionReader}){
 const t=copy[language];
 const [state,setState]=useState<State>({kind:'loading'}),[revision,setRevision]=useState(0),[saved,setSaved]=useState(false);
 const active=useRef({generation:0,busy:false});
 const bound=useRef<{scopeId?:string;command?:ReminderPermissionCommand;readSubscription?:ReminderSubscriptionReader}>({});
 const available=!!command&&!!readSubscription;
 const current=bound.current.scopeId===scopeId&&bound.current.command===command&&bound.current.readSubscription===readSubscription;
 useEffect(()=>{
  const ref=active.current,generation=++ref.generation;ref.busy=true;bound.current={scopeId,command,readSubscription};
  setState({kind:'loading'});setSaved(false);
  if(command&&readSubscription)void readReminderPermission({scopeId,command,readSubscription}).then(enabled=>{if(generation===ref.generation){setState(enabled===null?{kind:'missing'}:{kind:'ready',enabled});ref.busy=false;}}).catch(()=>{if(generation===ref.generation){setState({kind:'error'});ref.busy=false;}});
  return()=>{ref.generation++;ref.busy=false;};
 },[scopeId,command,readSubscription,revision]);
 const save=async(enabled:boolean)=>{
  if(!available||!current||!command||!readSubscription||state.kind!=='ready'||active.current.busy)return;
  const ref=active.current,generation=ref.generation;ref.busy=true;setSaved(false);setState({kind:'loading'});
  try{const result=await saveReminderPermission({scopeId,command,readSubscription,enabled});if(generation===ref.generation){setState({kind:'ready',enabled:result});setSaved(true);}}
  catch{if(generation===ref.generation)setState({kind:'error'});}
  finally{if(generation===ref.generation)ref.busy=false;}
 };
 return <details className="bcc-sharing" data-communications-reminder-permission><summary>{t.heading}</summary>
  <p>{t.notice}</p>
  {!available?<p>{t.unavailable}</p>:<>
   {(!current||state.kind==='loading')&&<p role="status">{t.loading}</p>}
   {current&&state.kind==='missing'&&<p>{t.missing}</p>}
   {current&&state.kind==='error'&&<p role="alert">{t.error}</p>}
   {current&&state.kind==='ready'&&<><p>{state.enabled?t.on:t.off}</p><div className="bcc-actions"><button type="button" onClick={()=>void save(!state.enabled)}>{state.enabled?t.disable:t.enable}</button></div></>}
   <div className="bcc-actions"><button type="button" disabled={!current||state.kind==='loading'} onClick={()=>setRevision(v=>v+1)}>{t.refresh}</button></div>
   {current&&saved&&<p role="status">{t.saved}</p>}
   <p className="bcc-privacy">{t.notDelivery}</p>
  </>}
 </details>;
}
