import {useCallback,useEffect,useId,useMemo,useRef,useState,type ReactNode} from 'react';
import PrivateOutletMap from './PrivateOutletMap';
import {ClipboardCheck,MapPin} from 'lucide-react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {identityKey,type Identity} from './distributionAccess';
import {useTNDistributionCopy,type TNLocale} from './distributionCopyTN';
import TNDistributionLocale from './TNDistributionLocale';
import {createAccessRefresh,type AccessRefresh} from './distributionPresentation';
import {ActionForm,Field,Btn} from './CommercialPanels';
import {agencyActions,outletActions,createAgencyPilotPort,createPrivateOutletPort,createReferralPilotPort,referralActions,type ReferralView,type ReferralAction,type AgencyView,type AgencyAction,type OutletView,type OutletAction,type PilotPort} from './network-pilot-port.mjs';
import '../business-connect/businessConnectCompact.css';
import './distributionPresentation.css';

type Props={identity:Identity;getClient:()=>SupabaseClient|Promise<SupabaseClient>;withdrawOnly?:boolean;locale:TNLocale};
type PanelProps<V,A>={view:V;busy:boolean;withdrawOnly:boolean;run:(a:A)=>void};

const mandateState={offered:'Proposé',accepted:'Accepté',revoked:'Retiré'};
const mapState={staged:'En attente du revendeur',retailer_ok:'En attente du producteur',accepted:'Accord des deux professionnels',withdrawn:'Point retiré'};
function useVerifiedPanel<V,A>(port:PilotPort<V,A>,getClient:Props['getClient'],ownerId:string){
 const {t}=useTNDistributionCopy();
 const [view,setView]=useState<V|null>(null),[busy,setBusy]=useState(false),[expanded,setExpanded]=useState(false),[notice,setNotice]=useState('');
 const active=useRef(false),lock=useRef(false),epoch=useRef(0),refresh=useRef<AccessRefresh|null>(null);
 // Invalidate the current generation, not a captured generation, on every teardown.
 const invalidateEpoch=useCallback(()=>{++epoch.current;},[]);
 useEffect(()=>{
  let alive=true,sub:{unsubscribe:()=>void}|undefined;
  active.current=true;
  const controller=createAccessRefresh<V>({verify:port.read,publish:setView,schedule:f=>window.setTimeout(f,0),cancel:n=>window.clearTimeout(n)});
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
    if((document.visibilityState==='visible'&&document.hasFocus())&&!lock.current)controller.request(event==='INITIAL_SESSION');else controller.deny();
   }).data.subscription;
   if((document.visibilityState==='visible'&&document.hasFocus()))controller.request(true);
  }).catch(()=>{if(alive)controller.deny();});
  const hide=()=>{invalidateEpoch();controller.deny();setNotice('');};
  window.addEventListener('blur',hide);window.addEventListener('focus',resume);document.addEventListener('visibilitychange',resume);
  return ()=>{alive=false;active.current=false;invalidateEpoch();controller.dispose();refresh.current=null;sub?.unsubscribe();window.removeEventListener('blur',hide);window.removeEventListener('focus',resume);document.removeEventListener('visibilitychange',resume);};
 },[port,getClient,ownerId,invalidateEpoch]);
 useEffect(()=>{
  if(!view||!expanded)return;
  const timer=window.setTimeout(()=>{if((document.visibilityState==='visible'&&document.hasFocus())&&!lock.current)refresh.current?.request();else refresh.current?.deny();},60000);
  return ()=>window.clearTimeout(timer);
 },[view,expanded]);
 const run=(action:A)=>{
  if(!view||lock.current||(document.visibilityState!=='visible'||!document.hasFocus()))return;
  const generation=epoch.current;
  lock.current=true;setBusy(true);setNotice('');refresh.current?.deny();
  void port.execute(view,action).then(()=>{
   if(active.current&&generation===epoch.current)setNotice(t("Accord enregistré."));
  },()=>{if(active.current&&generation===epoch.current)setNotice(t("Opération non confirmée. Vérifiez le nouvel état avant toute nouvelle tentative."));}).finally(()=>{
   lock.current=false;
   if(active.current){setBusy(false);if((document.visibilityState==='visible'&&document.hasFocus()))refresh.current?.request();}
  });
 };
 return {view,busy,expanded,notice,run,refresh:()=>refresh.current?.request(),toggle:()=>{setExpanded(!expanded);if(!expanded&&!busy)refresh.current?.request();}};
}
function Section({title,summary,kind,expanded,toggle,notice,refresh,busy,children}:{title:string;summary:string;kind:'agency'|'map';expanded:boolean;toggle:()=>void;notice:string;refresh:()=>void;busy:boolean;children:ReactNode}){
 const {t}=useTNDistributionCopy();
 const id=useId();
 return <section className="merchant-dashboard-group" aria-label={title} data-expanded={expanded}>
  <button type="button" className="merchant-dashboard-group-button" aria-expanded={expanded} aria-controls={id} onClick={toggle}>
   <span className="merchant-dashboard-icon">{kind==='agency'?<ClipboardCheck size={22} strokeWidth={1.7} aria-hidden="true"/>:<MapPin size={22} strokeWidth={1.7} aria-hidden="true"/>}</span>
   <span className="merchant-dashboard-label"><strong>{title}</strong><small>{summary}</small></span><span className="merchant-dashboard-action">{expanded?t("Réduire −"):t("Agrandir +")}</span>
  </button>
  <div id={id} className="merchant-dashboard-body" hidden={!expanded}>
   {expanded&&<div className="bc-preview bc-live">{notice&&<p role="status">{notice}</p>}<button type="button" disabled={busy} onClick={refresh}>{t("Actualiser")}</button>{children}</div>}
  </div>
 </section>;
}
function Confirm({message,busy,confirm,cancel}:{message:string;busy:boolean;confirm:()=>void;cancel:()=>void}){
 const {t}=useTNDistributionCopy();
 const ref=useRef<HTMLButtonElement>(null);
 useEffect(()=>{ref.current?.focus();},[]);
 return <div className="bc-notice" role="group" aria-label={t("Confirmation du consentement")}><p>{message}</p><div className="bc-row"><button type="button" ref={ref} className="bc-primary" disabled={busy} onClick={confirm}>{t("Confirmer")}</button><button type="button" disabled={busy} onClick={cancel}>{t("Annuler")}</button></div></div>;
}
function AgencyDetails({view,busy,withdrawOnly,run}:PanelProps<AgencyView,AgencyAction>){
 const {t,money,day}=useTNDistributionCopy();
 const [pending,setPending]=useState<{action:AgencyAction;message:string}|null>(null);
 const [error,setError]=useState('');
 const locked=busy||pending!==null;
 const connections=withdrawOnly?view.connections.filter(c=>view.mandates.some(m=>m.connectionId===c.id&&m.state!=='revoked')):view.connections;
 return <><h2 className="distribution-panel-title">{t("Mandats commerciaux multimarques")}</h2>
  <p>{withdrawOnly?t("Accès suspendu. Vous pouvez retirer vos mandats sans renouveler."):t("Chaque mandat concerne un produit et un territoire. Aucun pouvoir de commander ou de payer au nom du producteur.")}</p>
  {error&&<p role="alert">{error}</p>}
  {connections.map((c,index)=>{
   const m=view.mandates.find(x=>x.connectionId===c.id),actions=agencyActions(c,m,withdrawOnly);
   const name=withdrawOnly||!c.available?t("Mandat ")+(index+1):c.peerName??t("Professionnel");
   const days=Math.max(0,Math.min(30,Math.floor((Date.parse(c.validUntil)-Date.now()-60000)/86400000)));
   return <article key={c.id} className="bc-card">
    <strong>{name}</strong>
    {!withdrawOnly&&c.available&&<><p>{c.side==='producer'?t("Agent commercial"):t("Producteur")} · {c.productTitle}</p><p>{t("Territoire :")} {c.territory} {t("· Vérification jusqu’au")} {day(c.validUntil)}</p></>}
    {m&&<p>{t("Mandat :")} {t(mandateState[m.state])}{!withdrawOnly&&m.available?t(" · Jusqu’au ")+day(m.validUntil):''}</p>}
    {!withdrawOnly&&m?.active&&m.terms&&<p>{t("Tarif professionnel autorisé :")} {money(m.terms.priceMinor)} {t("HT · minimum")} {m.terms.minimumUnits}</p>}
    {!withdrawOnly&&m?.active&&m.priceAllowed&&!m.terms&&<p>{t("Le tarif autorisé n’est plus disponible. Aucun nouveau tarif n’est partagé.")}</p>}
    {!withdrawOnly&&m?.available&&m.state==='offered'&&<p>{m.priceAllowed?t("Le tarif autorisé sera partagé uniquement après acceptation."):t("Ce mandat ne donne aucun accès au tarif.")}</p>}
    {actions.includes('propose')&&days>0&&<ActionForm busy={locked} label={t("Proposer le mandat")} onSubmit={f=>{
     const durationDays=Number(f.get('days')),priceAllowed=f.get('sharePrice')==='on';
     if(!Number.isInteger(durationDays)||durationDays<1||durationDays>days||priceAllowed&&!c.ownOffer){setError(t("Durée ou autorisation invalide."));return;}
     setError('');setPending({action:{kind:'propose',connectionId:c.id,durationDays,priceAllowed},message:t("Proposer à ")+name+t(" le mandat pour ")+c.productTitle+' ('+c.territory+'), '+durationDays+t(" jour(s). ")+(priceAllowed&&c.ownOffer?t("Tarif autorisé après acceptation : ")+money(c.ownOffer.priceMinor)+t(" HT."):t("Sans partage du tarif."))});
    }}><Field label={t("Durée du mandat (jours)")} name="days" min={1} max={days} initial={Math.min(days,3)}/>{c.ownOffer&&<label><input type="checkbox" name="sharePrice"/> {t("Autoriser le tarif actuel (")}{money(c.ownOffer.priceMinor)} {t("HT")}{t(") après acceptation")}</label>}</ActionForm>}
    {actions.includes('accept')&&<Btn disabled={locked} onClick={()=>setPending({action:{kind:'accept',connectionId:c.id},message:t("Accepter le mandat de ")+name+t(" pour ")+c.productTitle+' ('+c.territory+t("). Aucun achat ni paiement.")})}>{t("Accepter le mandat")}</Btn>}
    {actions.includes('revoke')&&<Btn disabled={locked} onClick={()=>setPending({action:{kind:'revoke',connectionId:c.id},message:t("Retirer cet accord pour ")+name+t(" ? Les autres mandats restent indépendants.")})}>{t("Retirer le mandat")}</Btn>}
   </article>;
  })}
  {pending&&<Confirm message={pending.message} busy={busy} confirm={()=>{const a=pending.action;setPending(null);run(a);}} cancel={()=>setPending(null)}/>}
 </>;
}
function Agency({identity,getClient,withdrawOnly=false}:Props){
 const {t}=useTNDistributionCopy();
 const {market,ownerId,scopeId}=identity;
 const port=useMemo(()=>createAgencyPilotPort({market,ownerId,scopeId},getClient,withdrawOnly),[market,ownerId,scopeId,getClient,withdrawOnly]);
 const v=useVerifiedPanel(port,getClient,ownerId);
 if(!v.view||withdrawOnly&&!v.view.mandates.some(m=>m.state!=='revoked'))return null;
 return <Section title={t("Mes mandats commerciaux")} summary={withdrawOnly?t("Retirer un accord"):t("Producteurs, produits et territoires")} kind="agency" {...v}><AgencyDetails key={JSON.stringify(v.view)} view={v.view} busy={v.busy} withdrawOnly={withdrawOnly} run={v.run}/></Section>;
}
function OutletDetails({view,busy,withdrawOnly,run,verify}:PanelProps<OutletView,OutletAction>&{verify:()=>Promise<OutletView>}){
 const {t,locale}=useTNDistributionCopy();
 const [pending,setPending]=useState<OutletAction|null>(null);
 const actions=outletActions(view,withdrawOnly),p=withdrawOnly?null:view.point;
 const locked=busy||pending!==null;
 return <><h2 className="distribution-panel-title">{t("Point de vente privé")}</h2><p>{t(mapState[view.state])}</p>
  {withdrawOnly?<p>{t("Accès suspendu. Vous pouvez retirer l’accord sans renouveler.")}</p>:<p>{t("Adresse commerciale vérifiée, jamais publiée automatiquement. L’accord porte sur cette version de l’adresse uniquement.")}</p>}
  {p&&<article className="bc-card"><strong>{p.name}</strong><p>{p.address}</p></article>}
  {!withdrawOnly&&view.available&&!p&&<p>{t("Le revendeur doit d’abord autoriser la consultation de son adresse.")}</p>}
  {!withdrawOnly&&view.mapAllowed&&p&&<PrivateOutletMap view={view} verify={verify} disabled={locked} locale={locale}/>}
  {actions.includes('retailer-approve')&&<Btn disabled={locked} onClick={()=>setPending({kind:'retailer-approve'})}>{t("Autoriser le partage de mon adresse")}</Btn>}
  {actions.includes('producer-approve')&&<Btn disabled={locked} onClick={()=>setPending({kind:'producer-approve'})}>{t("Accepter le point de vente privé")}</Btn>}
  {actions.includes('withdraw')&&<Btn disabled={locked} onClick={()=>setPending({kind:'withdraw'})}>{t("Retirer l’accord du point")}</Btn>}
  {pending&&<Confirm message={pending.kind==='withdraw'?t("Retirer définitivement cet accord de partage privé ?"):pending.kind==='retailer-approve'?t("Autoriser ce producteur à consulter cette adresse professionnelle précise ? Aucun affichage public."):t("Accepter cette adresse professionnelle pour la consultation privée des deux parties ? Aucune publication.")} busy={busy} confirm={()=>{const a=pending;setPending(null);run(a);}} cancel={()=>setPending(null)}/>}
 </>;
}
function Outlet({identity,getClient,withdrawOnly=false}:Props){
 const {t}=useTNDistributionCopy();
 const {market,ownerId,scopeId}=identity;
 const port=useMemo(()=>createPrivateOutletPort({market,ownerId,scopeId},getClient,withdrawOnly),[market,ownerId,scopeId,getClient,withdrawOnly]);
 const v=useVerifiedPanel(port,getClient,ownerId);
 if(!v.view||withdrawOnly&&v.view.state==='withdrawn')return null;
 return <Section title={t("Mes points de vente privés")} summary={t("Adresses vérifiées et accords")} kind="map" {...v}><OutletDetails key={JSON.stringify(v.view)} view={v.view} busy={v.busy} withdrawOnly={withdrawOnly} run={v.run} verify={port.read}/></Section>;
}

const referralStates={verified:'Prêt à demander',requested:'En attente du producteur',producer_ok:'En attente du revendeur',accepted:'Apport confirmé',revoked:'Accord retiré'};
const referralRoles={agent:'Agent commercial',producer:'Producteur',recipient:'Revendeur'};
const referralLabels={request:'Demander la validation de mon apport',approve:'Approuver la mise en relation',accept:'Accepter la mise en relation',revoke:'Retirer mon accord'};
function ReferralDetails({view,busy,withdrawOnly,run}:PanelProps<ReferralView,ReferralAction>){
 const {t,day}=useTNDistributionCopy();
 const [pending,setPending]=useState<ReferralAction|null>(null);
 const actions=referralActions(view,withdrawOnly),show=!withdrawOnly&&view.available;
 const steps=['Demande de l’agent','Accord du producteur','Accord du revendeur'];
 const completed={verified:0,requested:1,producer_ok:2,accepted:3,revoked:0}[view.state];
 return <><h2 className="distribution-panel-title">{t("Suivi des apports d’affaires")}</h2>
  <p>{withdrawOnly?t("Accès suspendu. Vous pouvez retirer votre accord sans renouveler."):t("Confirmation d’une mise en relation déjà vérifiée. Aucun paiement, commande ou droit à commission automatique.")}</p>
  <article className="bc-card">
   <strong>{t(referralStates[view.state])}</strong>
   <p>{t("Votre rôle :")} {t(referralRoles[view.side])}</p>
   {show&&<><p>{view.productTitle} · {view.territory}</p><p>{t("Vérification jusqu’au")} {day(view.validUntil)}</p>
    <ol aria-label={t("Progression des accords")}>{steps.map((step,i)=><li key={step}>{i<completed?t("Validé — "):i===completed?t("À confirmer — "):t("À venir — ")}{t(step)}</li>)}</ol>
    {view.active?<dl><dt>{t("Producteur")}</dt><dd>{view.producerName}</dd><dt>{t("Agent commercial")}</dt><dd>{view.agentName}</dd><dt>{t("Revendeur")}</dt><dd>{view.retailerName}</dd></dl>:<p>{t("Les noms commerciaux seront accessibles après les trois accords.")}</p>}
   </>}
   {!show&&view.state!=='revoked'&&<p>{t("Informations indisponibles. Le retrait reste possible.")}</p>}
   {actions.map(kind=><Btn key={kind} disabled={busy||pending!==null} onClick={()=>setPending({kind})}>{t(referralLabels[kind])}</Btn>)}
  </article>
  {pending&&<Confirm message={pending.kind==='revoke'?t("Retirer définitivement votre accord sur cet apport ? Le mandat et le partenariat existants restent indépendants."):t(referralLabels[pending.kind])+t(" pour ")+(view.productTitle??t("cet apport"))+t(" ? Aucun achat, paiement ni commission automatique.")} busy={busy} confirm={()=>{const a=pending;setPending(null);run(a);}} cancel={()=>setPending(null)}/>}
 </>;
}
function Referral({identity,getClient,withdrawOnly=false}:Props){
 const {t}=useTNDistributionCopy();
 const {market,ownerId,scopeId}=identity;
 const port=useMemo(()=>createReferralPilotPort({market,ownerId,scopeId},getClient,withdrawOnly),[market,ownerId,scopeId,getClient,withdrawOnly]);
 const v=useVerifiedPanel(port,getClient,ownerId);
 if(!v.view||withdrawOnly&&v.view.state==='revoked')return null;
 return <Section title={t("Mes apports d’affaires")} summary={withdrawOnly?t("Retirer un accord"):t("Suivi des mises en relation")} kind="agency" {...v}><ReferralDetails key={JSON.stringify(v.view)} view={v.view} busy={v.busy} withdrawOnly={withdrawOnly} run={v.run}/></Section>;
}

// Independent flags, absent/false by default. Existing commercial panels are unchanged.
export default function ConnectedNetworkPilots(props:Props){
 if(props.identity.market!=='TN')return null;
 const key=JSON.stringify([identityKey(props.identity),props.withdrawOnly===true,props.locale]);
 return <TNDistributionLocale locale={props.locale}>{import.meta.env.VITE_BUSINESS_DISTRIBUTION_AGENCY_PILOT==='true'&&<Agency key={'agency'+key} {...props}/>}
 {import.meta.env.VITE_BUSINESS_DISTRIBUTION_PRIVATE_OUTLET_PILOT==='true'&&<Outlet key={'outlet'+key} {...props}/>}
 {import.meta.env.VITE_BUSINESS_DISTRIBUTION_REFERRAL_PILOT==='true'&&<Referral key={'referral'+key} {...props}/>}</TNDistributionLocale>;
}
