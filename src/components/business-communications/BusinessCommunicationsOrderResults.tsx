import {useEffect,useState} from 'react';
import {readOrderResults,type OrderResults,type OrderResultsCommand} from '../../lib/businessCommunicationsOrderResults.mjs';
import type {CommunicationsBrand} from '../../lib/businessCommunicationsContacts.mjs';
type Locale='fr'|'en'|'ar';
const copy={
 fr:{heading:'Activité de ma boutique · 30 derniers jours',notice:'Demandes effectivement enregistrées pour votre boutique, hors demandes retirées ou supprimées. Les commandes traitées ne sont pas une preuve de paiement ni des ventes attribuées à une campagne.',quotes:'Demandes de devis reçues',orders:'Demandes de commande reçues',completed:'Commandes marquées terminées',unavailable:'Données boutique indisponibles.',loading:'Vérification des demandes…',refresh:'Actualiser les résultats boutique'},
 en:{heading:'My store activity · last 30 days',notice:'Requests actually stored for your store, excluding removed or deleted requests. Completed orders are not proof of payment or sales attributed to a campaign.',quotes:'Quote requests received',orders:'Order requests received',completed:'Orders marked completed',unavailable:'Store data unavailable.',loading:'Checking requests…',refresh:'Refresh store results'},
 ar:{heading:'نشاط متجري · آخر 30 يوماً',notice:'الطلبات المسجلة فعلياً لمتجرك دون الطلبات المسحوبة أو المحذوفة. الطلبات المكتملة لا تثبت الدفع ولا تُنسب إلى حملة.',quotes:'طلبات عروض الأسعار المستلمة',orders:'طلبات الشراء المستلمة',completed:'الطلبات المعلّمة كمكتملة',unavailable:'بيانات المتجر غير متاحة.',loading:'جارٍ التحقق من الطلبات…',refresh:'تحديث نتائج المتجر'}
} as const;
export default function BusinessCommunicationsOrderResults({brand,scopeId,language,command}:{brand:CommunicationsBrand;scopeId?:string;language:Locale;command?:OrderResultsCommand}){
 const t=copy[language],[revision,setRevision]=useState(0);
 type State={brand:CommunicationsBrand;scopeId?:string;command?:OrderResultsCommand;revision:number;kind:'loading'|'unavailable'|'ready';data?:OrderResults};
 const [state,setState]=useState<State>({brand,scopeId,command,revision,kind:'loading'});
 useEffect(()=>{
  let active=true;const context={brand,scopeId,command,revision};
  if(!command||!scopeId){setState({...context,kind:'unavailable'});return;}
  setState({...context,kind:'loading'});
  void readOrderResults({brand,scopeId,command}).then(data=>{if(active)setState({...context,kind:'ready',data});}).catch(()=>{if(active)setState({...context,kind:'unavailable'});});
  return()=>{active=false;};
 },[brand,scopeId,command,revision]);
 const current=state.brand===brand&&state.scopeId===scopeId&&state.command===command&&state.revision===revision;
 const data=current&&state.kind==='ready'?state.data:undefined;
 return <section data-boutique-results><h3>{t.heading}</h3><p className="bcc-eyebrow">{t.notice}</p>
  {!command||!scopeId||current&&state.kind==='unavailable'?<p>{t.unavailable}</p>:!data?<p role="status">{t.loading}</p>:<div className="bcc-stats">{([[t.quotes,data.quotes],[t.orders,data.orders],[t.completed,data.completedOrders]] as const).map(([label,value])=><div key={label}><small>{label}</small><strong>{new Intl.NumberFormat(language).format(value)}</strong></div>)}</div>}
  {command&&scopeId&&<div className="bcc-actions"><button type="button" disabled={!current||state.kind==='loading'} onClick={()=>setRevision(v=>v+1)}>{t.refresh}</button></div>}
 </section>;
}
