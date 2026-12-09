import {lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {MapPin} from 'lucide-react';
import {sameVerifiedOutlet,type OutletView} from './network-pilot-port.mjs';
const RegionalMap=lazy(()=>import('./PrivateRegionalMap'));
type Props={view:OutletView;verify:()=>Promise<OutletView>;disabled:boolean;locale:'fr'|'ar'};
// Fresh exact consent check before revealing coordinates or loading the local map.
// No external map provider, local persistence, geolocation or address-bearing URLs.
export default function PrivateOutletMap(props:Props){
 // A new consent/address/role revision must never inherit the previous visible state.
 return <VerifiedMap key={JSON.stringify(props.view)} {...props}/>;
}
function VerifiedMap({view,verify,disabled,locale}:Props){
 const ar=locale==='ar';
 const [shown,setShown]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const live=useRef(false),seq=useRef(0),lock=useRef(false);
 const invalidate=useCallback(()=>{seq.current++;},[]);
 useEffect(()=>{
  live.current=true;
  const clear=()=>{seq.current++;lock.current=false;setShown(false);setBusy(false);setError(false);};
  const hide=()=>{if(document.visibilityState!=='visible')clear();};
  document.addEventListener('visibilitychange',hide);window.addEventListener('blur',clear);
  return ()=>{live.current=false;invalidate();document.removeEventListener('visibilitychange',hide);window.removeEventListener('blur',clear);};
 },[invalidate]);
 useEffect(()=>{
  if(!shown)return;
  const timeout=window.setTimeout(()=>{seq.current++;lock.current=false;setShown(false);setBusy(false);},60000);
  return ()=>window.clearTimeout(timeout);
 },[shown]);
 useEffect(()=>{if(disabled){seq.current++;lock.current=false;setShown(false);setBusy(false);setError(false);}},[disabled]);
 const p=view.point;
 if(!p||!view.available||view.state!=='accepted'||!view.mapAllowed||view.public!==false)return null;
 const toggle=()=>{
  if(shown){seq.current++;lock.current=false;setShown(false);return;}
  if(lock.current||disabled||document.visibilityState!=='visible')return;
  lock.current=true;const n=++seq.current;setBusy(true);setError(false);
  void Promise.resolve().then(verify).then(fresh=>sameVerifiedOutlet(view,fresh),()=>false).then(ok=>{
   if(!live.current||seq.current!==n)return;
   lock.current=false;setBusy(false);
   const permitted=ok&&document.visibilityState==='visible';
   setShown(permitted);setError(!permitted);
  });
 };
 
 return <div dir={ar?'rtl':'ltr'}>
  <button type="button" disabled={disabled||busy} onClick={toggle}>{shown?(ar?'إخفاء الإحداثيات':'Masquer les coordonnées'):(ar?'عرض نقطة البيع الخاصة':'Afficher le point privé')}</button>
  {busy&&<p role="status">{ar?'جارٍ التحقق من الموافقة…':'Vérification de l’accord…'}</p>}{error&&<p role="alert">{ar?'النقطة غير متاحة. حدّث الموافقات.':'Point indisponible. Actualisez les accords.'}</p>}
  {shown&&!disabled&&<div className="bc-card" aria-label={ar?'موقع خاص تم التحقق منه':'Position privée vérifiée'}><p><MapPin size={16} aria-hidden="true"/> {ar?'موقع تم التحقق منه':'Position vérifiée'}</p>
   <p>{ar?'خط العرض':'Latitude'} : <bdi>{p.latitude.toFixed(6)}</bdi> · {ar?'خط الطول':'Longitude'} : <bdi>{p.longitude.toFixed(6)}</bdi></p>
   <Suspense fallback={<p role="status">{ar?'جارٍ تحميل الخريطة المحلية…':'Chargement du fond régional local…'}</p>}><RegionalMap point={p} locale={locale}/></Suspense>
   <small>{ar?'لا تُرسل أي إحداثيات إلى مزوّد خارجي. الخريطة مدمجة في دليل تونس.':'Aucune coordonnée transmise à un fournisseur. Le fond est embarqué dans Dalil Tounes.'}</small>
  </div>}
 </div>;
}
