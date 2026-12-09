import {useCallback,useEffect,useId,useMemo,useRef,useState,type FormEvent} from 'react';
import {Handshake} from 'lucide-react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {identityKey,type Identity} from './distributionAccess';
import {useTNDistributionCopy,type TNLocale} from './distributionCopyTN';
import TNDistributionLocale from './TNDistributionLocale';
import {createAccessRefresh,type AccessRefresh} from './distributionPresentation';
import {bilateralActions,createBilateralPort,type BilateralAction,type BilateralView} from './bilateral-port.mjs';
import {createFulfillmentPort,type Fulfillment,type FulfillmentAction} from './fulfillment-port.mjs';
import BilateralFulfillmentPanel from './BilateralFulfillmentPanel';
import '../business-connect/businessConnectCompact.css';
import './distributionPresentation.css';

type Props={identity:Identity;getClient:()=>SupabaseClient|Promise<SupabaseClient>;withdrawOnly?:boolean;locale:TNLocale};
type Snapshot={agreement:BilateralView;fulfillment:Fulfillment|null};
// Independent of the old individual pilot. Off by default, including all live builds
// until the operator explicitly approves the matching reviewed server migration.
export default function ConnectedBilateralDistribution(p:Props){
 if(import.meta.env.VITE_BUSINESS_DISTRIBUTION_BILATERAL_PILOT!=='true'||p.identity.market!=='TN')return null;
 return <TNDistributionLocale locale={p.locale}><Connected key={JSON.stringify([identityKey(p.identity),p.withdrawOnly===true,p.locale])} {...p}/></TNDistributionLocale>;
}
function Connected({identity,getClient,withdrawOnly=false}:Props){
 const {t}=useTNDistributionCopy();
 const {market,ownerId,scopeId}=identity;
 const port=useMemo(()=>createBilateralPort({market,ownerId,scopeId},getClient),[market,ownerId,scopeId,getClient]);
 const fulfillmentPort=useMemo(()=>import.meta.env.VITE_BUSINESS_DISTRIBUTION_FULFILLMENT_PILOT==='true'&&!withdrawOnly?createFulfillmentPort({market,ownerId,scopeId},getClient):null,[market,ownerId,scopeId,getClient,withdrawOnly]);
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const view=snapshot?.agreement??null;
 const [expanded,setExpanded]=useState(false);
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const lock=useRef(false),active=useRef(false),epoch=useRef(0),refresh=useRef<AccessRefresh|null>(null);
 // Invalidate the current generation, not a captured generation, on every teardown.
 const invalidateEpoch=useCallback(()=>{++epoch.current;},[]);
 const id=useId();
 useEffect(()=>{
  let alive=true,sub:{unsubscribe:()=>void}|undefined;
  active.current=true;
  const controller=createAccessRefresh<Snapshot>({verify:async()=>{
   const agreement=await port.read();let fulfillment:Fulfillment|null=null;
   if(fulfillmentPort&&['accepted','revoked'].includes(agreement.state)){
    try{fulfillment=await fulfillmentPort.read(agreement);}catch{if(JSON.stringify(agreement)!==JSON.stringify(await port.read()))throw Error('consent changed');}
   }
   return {agreement,fulfillment};
  },publish:setSnapshot,schedule:f=>window.setTimeout(f,0),cancel:n=>window.clearTimeout(n)});
  refresh.current=controller;
  const resume=()=>{if((document.visibilityState==='visible'&&document.hasFocus())){if(!lock.current)controller.request();}else controller.deny();};
  void Promise.resolve().then(getClient).then(client=>{
   if(!alive)return;
   sub=client.auth.onAuthStateChange((event,session)=>{
    if(!alive)return;
    if(!session||session.user.id!==ownerId||session.user.is_anonymous!==false||event==='SIGNED_OUT'){
     invalidateEpoch();controller.deny();setExpanded(false);setNotice('');return;
    }
    if(event!=='INITIAL_SESSION'){invalidateEpoch();setNotice('');}
    if((document.visibilityState==='visible'&&document.hasFocus())&&!lock.current)controller.request(event==='INITIAL_SESSION');
    else controller.deny();
   }).data.subscription;
   if((document.visibilityState==='visible'&&document.hasFocus()))controller.request(true);
  }).catch(()=>{if(alive)controller.deny();});
  const hide=()=>{invalidateEpoch();controller.deny();setNotice('');};
  window.addEventListener('blur',hide);window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);
  return ()=>{alive=false;active.current=false;invalidateEpoch();controller.dispose();refresh.current=null;sub?.unsubscribe();window.removeEventListener('blur',hide);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);};
 },[port,fulfillmentPort,getClient,ownerId,invalidateEpoch]);
 // Only a verified, open panel gets a short lifetime; no polling of other accounts.
 useEffect(()=>{
  if(!view||!expanded)return;
  const timeout=window.setTimeout(()=>{if((document.visibilityState==='visible'&&document.hasFocus())&&!lock.current)refresh.current?.request();else refresh.current?.deny();},60000);
  return ()=>window.clearTimeout(timeout);
 },[view,expanded]);
 const runOperation=(execute:()=>Promise<void>)=>{
  if(lock.current||!view||(document.visibilityState!=='visible'||!document.hasFocus()))return;
  const generation=epoch.current;
  lock.current=true;setBusy(true);setNotice('');refresh.current?.deny();
  void Promise.resolve().then(execute).then(()=>{
   if(active.current&&generation===epoch.current)setNotice(t("Opération confirmée."));
  },()=>{
   if(active.current&&generation===epoch.current)setNotice(t("Opération non confirmée. Consultez le nouvel état avant toute nouvelle tentative."));
  }).finally(()=>{
   lock.current=false;
   if(active.current){setBusy(false);if((document.visibilityState==='visible'&&document.hasFocus()))refresh.current?.request();}
  });
 };
 const run=(action:BilateralAction)=>{if(!view||(withdrawOnly&&action.kind!=='revoke'))return;runOperation(()=>port.execute(view,action));};
 const runFulfillment=(action:FulfillmentAction,requestId:string)=>{if(!view||!snapshot?.fulfillment||!fulfillmentPort||withdrawOnly)return;const f=snapshot.fulfillment;runOperation(()=>fulfillmentPort.execute(view,f,action,requestId));};
 if(!view||(withdrawOnly&&!['offered','accepted'].includes(view.state)))return null;
 return <section className="merchant-dashboard-group" aria-label={t("Mes partenariats professionnels")} data-expanded={expanded}>
  <button type="button" className="merchant-dashboard-group-button" aria-expanded={expanded} aria-controls={id} onClick={()=>{setExpanded(!expanded);if(!expanded&&!busy)refresh.current?.request();}}>
   <span className="merchant-dashboard-icon"><Handshake size={22} strokeWidth={1.7} aria-hidden="true"/></span>
   <span className="merchant-dashboard-label"><strong>{t("Mes partenariats professionnels")}</strong><small>{t("Accords et conditions professionnelles")}</small></span>
   <span className="merchant-dashboard-action">{expanded?t("Réduire −"):t("Agrandir +")}</span>
  </button>
  <div id={id} className="merchant-dashboard-body" hidden={!expanded}>
   {expanded&&<PartnerDetails key={JSON.stringify([view.linkId,view.version,view.terms?.version??0])} view={view} busy={busy} notice={notice} run={run} refresh={()=>refresh.current?.request()} withdrawOnly={withdrawOnly}/>} 
   {expanded&&!withdrawOnly&&snapshot?.fulfillment&&<BilateralFulfillmentPanel view={snapshot.fulfillment} agreement={view} busy={busy} run={runFulfillment}/>}
  </div>
 </section>;
}
const status={verified:'À proposer',offered:'En attente d’accord',accepted:'Accord accepté',revoked:'Accord retiré'};
function PartnerDetails({view,busy,notice,run,refresh,withdrawOnly}:{view:BilateralView;busy:boolean;notice:string;run:(a:BilateralAction)=>void;refresh:()=>void;withdrawOnly:boolean}){
 const {t,money}=useTNDistributionCopy();
 const actions=bilateralActions(view).filter(k=>!withdrawOnly||k==='revoke'),has=(k:BilateralAction['kind'])=>actions.includes(k);
 const [price,setPrice]=useState(view.terms?String(view.terms.priceMinor/1000):'');
 const [minimum,setMinimum]=useState(view.terms?String(view.terms.minimumUnits):'1');
 const [confirm,setConfirm]=useState<'invite'|'accept'|'revoke'|null>(null);
 const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();run({kind:'set-offer',price,minimum});};
 const formattedPrice=view.terms?money(view.terms.priceMinor):'';
 return <div className="bc-preview bc-live">
  <h2 className="distribution-panel-title">{t("Partenariat professionnel")}</h2>
  {notice&&<p role="status">{notice}</p>}
  <button type="button" disabled={busy} onClick={refresh}>{t("Actualiser")}</button>
  <article>
   <p><strong>{t(status[view.state])}</strong> · {view.side==='producer'?t("Producteur"):t("Revendeur")}</p>
   {view.live&&!withdrawOnly?<><p>{t("Partenaire :")} <strong>{view.peerName}</strong></p><p>{t("Produit :")} <strong>{view.productTitle}</strong></p></>:<p role="status">{withdrawOnly?t("Accès suspendu. Vous pouvez retirer votre accord sans renouveler."):t("Conditions indisponibles. L’accord a expiré, a été retiré ou doit être revérifié.")}</p>}
   {!withdrawOnly&&view.terms&&<><p>{t("Prix professionnel HT :")} <strong>{formattedPrice}</strong></p><p>{t("Quantité minimale :")} {view.terms.minimumUnits}</p></>}
   {!withdrawOnly&&view.live&&view.side==='recipient'&&view.state==='offered'&&<p>{t("Le tarif sera consultable après acceptation de l’accès aux conditions. Aucun achat ni engagement de commande.")}</p>}
   {has('set-offer')&&<form onSubmit={submit}><label>{t("Prix professionnel HT (DT)")}<input type="text" inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)} required pattern="[0-9]{1,6}([.,][0-9]{1,3})?" /></label><label>{t("Quantité minimale")}<input type="number" min="1" max="100000" step="1" value={minimum} onChange={e=>setMinimum(e.target.value)} required/></label><button type="submit" disabled={busy} className="bc-primary">{t("Enregistrer le tarif")}</button></form>}
   <div className="bc-row">
    {has('invite')&&<button type="button" disabled={busy} onClick={()=>setConfirm('invite')}>{t("Proposer le partenariat")}</button>}
    {has('accept')&&<button type="button" disabled={busy} onClick={()=>setConfirm('accept')}>{t("Accepter l’accès aux conditions")}</button>}
    {has('revoke')&&<button type="button" disabled={busy} onClick={()=>setConfirm('revoke')}>{t("Retirer mon accord")}</button>}
   </div>
   {confirm&&has(confirm)&&<div className="bc-notice" role="group" aria-label={t("Confirmation du consentement")}><p>{confirm==='revoke'?t("Retirer votre accord et fermer le partage des conditions ?"):confirm==='invite'?t("Partager uniquement le tarif de ce produit avec le partenaire indiqué, après son accord ?"):t("Autoriser la consultation des conditions de ce produit avec ce partenaire ? Ceci ne constitue pas un achat.")}</p><div className="bc-row"><button type="button" className="bc-primary" disabled={busy} onClick={()=>run({kind:confirm})}>{t("Confirmer")}</button><button type="button" onClick={()=>setConfirm(null)}>{t("Annuler")}</button></div></div>}
  </article>
  <p className="bc-meta">{t("L’accord de partenariat seul ne déclenche aucune commande ni paiement. Les accords sont révocables.")}</p>
 </div>;
}
