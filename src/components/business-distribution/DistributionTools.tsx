import {useEffect,useRef,useState} from 'react';
import {distributionTargets,openDistributionTool,type CurrentTools,type ToolDestinations,type ToolTarget} from './distribution-tools.mjs';
import type {Identity,Locale,Access} from './distributionAccess';
const labels={
 fr:{heading:'Poursuivre dans mes outils',contacts:'Ouvrir Mes contacts',agenda:'Ouvrir Mon agenda',communications:'Ouvrir Mes communications',note:'Aucune donnée transmise ni action automatique.',busy:'Vérification…',error:'Outil indisponible. Actualisez votre compte.'},
 en:{heading:'Continue in my tools',contacts:'Open My contacts',agenda:'Open My calendar',communications:'Open My communications',note:'No data transferred or automatic action.',busy:'Checking…',error:'Tool unavailable. Refresh your account.'},
 ar:{heading:'المتابعة في أدواتي',contacts:'فتح جهات الاتصال',agenda:'فتح مواعيدي',communications:'فتح اتصالاتي',note:'لا تُنقل بيانات ولا تُنفّذ إجراءات تلقائياً.',busy:'جارٍ التحقق…',error:'الأداة غير متاحة. حدّث حسابك.'}
};
type Props={identity:Identity;locale:Locale;destinations:ToolDestinations;verify:()=>Promise<Access>;onDenied:()=>void};
export default function DistributionTools({identity,locale,destinations,verify,onDenied}:Props){
 const current=useRef<CurrentTools|null>(null),lock=useRef(false),mounted=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{current.current={identity,destinations};return()=>{current.current=null;};},[identity,destinations]);
 const t=labels[locale],targets=distributionTargets.filter(k=>Object.prototype.hasOwnProperty.call(destinations,k)&&typeof destinations[k]==='function');
 const open=(target:ToolTarget)=>{if(lock.current)return;lock.current=true;setBusy(true);setError(false);
  void openDistributionTool({identity,target,verify,getCurrent:()=>current.current}).then(result=>{if(!mounted.current)return;if(result==='denied')onDenied();else if(result==='unavailable')setError(true);},()=>{if(mounted.current)setError(true);}).finally(()=>{lock.current=false;if(mounted.current)setBusy(false);});};
 if(!targets.length)return null;
 return <section className="bc-preview bc-live" dir={locale==='ar'?'rtl':'ltr'} aria-label={t.heading}><h3>{t.heading}</h3><p className="bc-meta">{t.note}</p><div className="bc-row">{targets.map(target=><button type="button" key={target} disabled={busy} onClick={()=>open(target)}>{t[target]}</button>)}</div>{busy&&<p role="status">{t.busy}</p>}{error&&<p role="alert">{t.error}</p>}</section>;
}
