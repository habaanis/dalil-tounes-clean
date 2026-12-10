import {useCallback,useEffect,useRef,useState} from 'react';
import {freshPublicMap,mapProjection,type MapUrls} from './outlet-map.mjs';
import type {Locale} from './distributionAccess';
const labels={
 fr:{open:'Afficher la carte',close:'Fermer la carte',loading:'Vérification de la publication…',unavailable:'Carte indisponible. Actualisez le point de vente.',notice:'Ouvre une carte OpenStreetMap externe avec les coordonnées publiques. Votre adresse IP peut être transmise au service.',external:'Ouvrir dans OpenStreetMap'},
 en:{open:'Show map',close:'Close map',loading:'Checking publication…',unavailable:'Map unavailable. Refresh the outlet.',notice:'Opens an external OpenStreetMap using the published coordinates. Your IP address may be shared with the service.',external:'Open in OpenStreetMap'},
 ar:{open:'عرض الخريطة',close:'إغلاق الخريطة',loading:'جارٍ التحقق من النشر…',unavailable:'الخريطة غير متاحة. حدّث نقطة البيع.',notice:'يفتح خريطة OpenStreetMap خارجية بالإحداثيات المنشورة. قد يُرسل عنوان IP الخاص بك إلى الخدمة.',external:'فتح في OpenStreetMap'}
};
type Props={point:unknown;locale:Locale;load:()=>Promise<unknown>};
// A fresh server projection is mandatory before creating an external iframe or link.
// The frame is never preloaded. A short local lease and unmount/visibility cleanup bound stale display.
export default function PublicOutletMap({point,locale,load}:Props){
 const p=mapProjection(point);if(!p)return null;
 return <VerifiedMap key={JSON.stringify(p)} point={p} locale={locale} load={load}/>;
}
function VerifiedMap({point,locale,load}:Props){
 const t=labels[locale],live=useRef(false),seq=useRef(0),lock=useRef(false);
 const [urls,setUrls]=useState<MapUrls|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const invalidate=useCallback(()=>{seq.current++;},[]);
 const clear=useCallback(()=>{invalidate();lock.current=false;setUrls(null);setBusy(false);setError(false);},[invalidate]);
 useEffect(()=>{live.current=true;const hide=()=>{if(document.visibilityState!=='visible')clear();};document.addEventListener('visibilitychange',hide);return()=>{live.current=false;invalidate();document.removeEventListener('visibilitychange',hide);};},[clear,invalidate]);
 useEffect(()=>{if(!urls)return;const id=window.setTimeout(clear,60000);return()=>window.clearTimeout(id);},[urls,clear]);
 const show=()=>{if(lock.current)return;lock.current=true;const n=++seq.current;setBusy(true);setError(false);
  void freshPublicMap({point,load,eligible:()=>live.current&&seq.current===n&&document.visibilityState==='visible'}).then(result=>{
   if(!live.current||seq.current!==n)return;lock.current=false;setBusy(false);setUrls(result);setError(!result);
  });
 };
 return <div style={{marginTop:8,display:'grid',gap:6,minWidth:0}}>
  <p style={{fontSize:12,margin:0}}>{t.notice}</p>
  <button type="button" disabled={busy} onClick={urls?clear:show}>{urls?t.close:t.open}</button>
  {busy&&<p role="status">{t.loading}</p>}{error&&<p role="alert">{t.unavailable}</p>}
  {urls&&<><iframe title={t.open} src={urls.frame} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" style={{width:'100%',height:240,border:'1px solid #dfcda8',borderRadius:8}}/><a href={urls.link} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t.external}</a><small>© OpenStreetMap contributors</small></>}
 </div>;
}
