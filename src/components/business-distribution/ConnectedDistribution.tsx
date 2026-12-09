import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {createAccessRefresh,productDescription,type AccessRefresh} from './distributionPresentation';
import {parseDecimalMinor} from './tn-contract.mjs';
import './distributionPresentation.css';
import '../business-connect/businessConnectCompact.css';
import type {ReactNode} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import BusinessDistributionAccount from './BusinessDistributionAccount';
import CommercialPanels from './CommercialPanels';
import DistributionTools from './DistributionTools';
import type {ToolDestinations} from './distribution-tools.mjs';
import {identityKey,getLocale,distributionMode,type Access,type Identity,type Locale,type Panel} from './distributionAccess';
import {createDistributionGateway,DistributionError,rows,object,type Dict,type Resource,type DistributionGateway,type Command} from './distributionGateway';
import {createSupabaseDistributionPort} from './distributionSupabasePort';

type Props={identity:Identity|null;locale:Locale;getClient:()=>SupabaseClient|Promise<SupabaseClient>;destinations?:ToolDestinations;fixtureNetwork?:boolean};
// Closed in all production builds by default; enabling a preview still requires server approval.
export default function ConnectedDistribution(p:Props){
  if(import.meta.env.VITE_BUSINESS_DISTRIBUTION_PILOT!=='true'||!p.identity)return null;
  return <Connected key={JSON.stringify([identityKey(p.identity),p.fixtureNetwork===true])} {...p} identity={p.identity}/>;
}
const lang={
 fr:{loading:'Vérification des droits…',error:'Accès ou données indisponibles. Actualisez avant de réessayer.',retry:'Actualiser',empty:'Aucun élément pour le moment.',price:'Prix professionnel (hors taxes)',minimum:'Quantité minimale',save:'Enregistrer',select:'Sélectionner',verified:'Vérifié',unverified:'À vérifier',saved:'Opération confirmée.',unconfirmed:'Opération non confirmée. Actualisez avant toute nouvelle tentative.',contacts:'Contacts existants',relations:'Revendeurs',stock:'Stock disponible',orders:'Commandes',deposits:'Dépôts-vente',agents:'Agents disponibles',mandates:'Mandats',introductions:'Mises en relation',points:'Points de vente privés',mapNote:'Liste des points. La carte géographique réelle reste à raccorder.',readOnly:'Consultation en recette ; les autres actions restent à raccorder.',available:'Disponible',reserved:'Réservé',replenish:'À réapprovisionner',remaining:'Restant',due:'À reverser',busy:'En cours…',status:'État',publication:'Publication'},
 en:{loading:'Checking access…',error:'Access or data unavailable. Refresh before retrying.',retry:'Refresh',empty:'No entries yet.',price:'Wholesale price (excl. tax)',minimum:'Minimum quantity',save:'Save',select:'Select',verified:'Verified',unverified:'Needs verification',saved:'Operation confirmed.',unconfirmed:'Operation not confirmed. Refresh before trying again.',contacts:'Existing contacts',relations:'Retailers',stock:'Available stock',orders:'Orders',deposits:'Consignments',agents:'Available agents',mandates:'Mandates',introductions:'Introductions',points:'Private points of sale',mapNote:'Point list. Geographic map integration pending.',readOnly:'Preview read-only; remaining actions are not connected.',available:'Available',reserved:'Reserved',replenish:'To restock',remaining:'Remaining',due:'Due to producer',busy:'Working…',status:'Status',publication:'Publication'},
 ar:{loading:'جارٍ التحقق من الصلاحيات…',error:'البيانات أو الصلاحيات غير متاحة. حدّث الصفحة قبل إعادة المحاولة.',retry:'تحديث',empty:'لا توجد عناصر حالياً.',price:'سعر مهني دون الأداءات',minimum:'الحد الأدنى للكمية',save:'حفظ',select:'اختيار',verified:'تم التحقق',unverified:'يحتاج إلى تحقق',saved:'تم تأكيد العملية.',unconfirmed:'لم يتم تأكيد العملية. حدّث البيانات قبل إعادة المحاولة.',contacts:'جهات الاتصال الحالية',relations:'الموزّعون',stock:'المخزون المتاح',orders:'الطلبات',deposits:'البضاعة المودعة للبيع',agents:'الوكلاء المتاحون',mandates:'التفويضات',introductions:'الربط التجاري',points:'نقاط البيع الخاصة',mapNote:'قائمة النقاط. ربط الخريطة الجغرافية قيد الإعداد.',readOnly:'عرض تجريبي للقراءة؛ ربط باقي الإجراءات قيد الإعداد.',available:'متاح',reserved:'محجوز',replenish:'إعادة التزويد',remaining:'المتبقي',due:'المبلغ المستحق للمنتج',busy:'جارٍ التنفيذ…',status:'الحالة',publication:'النشر'}
} as const;
const extra={
 fr:{unconnected:'Cette fonction reste fermée dans cette recette PostgreSQL.',stockCount:'Stock compté',threshold:'Seuil de réapprovisionnement',reason:'Motif / preuve de la déclaration',stage:'Évolution du suivi (déclaration du professionnel)',choose:'Choisir une étape',notCounted:'Stock non encore compté',ordersPending:'Commandes B2B non raccordées à ce stockage.',depositsPending:'Dépôt-vente non raccordé à ce stockage.'},
 en:{unconnected:'This feature is still closed in this PostgreSQL preview.',stockCount:'Counted stock',threshold:'Restock threshold',reason:'Reason / declaration evidence',stage:'Update relationship (professional declaration)',choose:'Select a stage',notCounted:'Stock not counted yet',ordersPending:'B2B orders are not connected to this storage.',depositsPending:'Consignments are not connected to this storage.'},
 ar:{unconnected:'هذه الوظيفة غير متصلة بعد بقاعدة البيانات التجريبية.',stockCount:'المخزون المحسوب',threshold:'حد إعادة التزويد',reason:'سبب التصريح أو إثباته',stage:'تحديث المتابعة (تصريح المهني)',choose:'اختر المرحلة',notCounted:'لم يتم جرد المخزون بعد',ordersPending:'الطلبات المهنية غير متصلة بهذا التخزين بعد.',depositsPending:'البضاعة المودعة للبيع غير متصلة بهذا التخزين بعد.'}
} as const;
function Connected({identity,locale,getClient,destinations,fixtureNetwork=false}:Props&{identity:Identity}){
 const {market,ownerId,scopeId}=identity;
 const gateway=useMemo(()=>{const bound:Identity={market,ownerId,scopeId};const p=createSupabaseDistributionPort(bound,getClient);return createDistributionGateway(bound,{currentUser:p.currentUser,access:p.access,read:p.read,command:p.command});},[market,ownerId,scopeId,getClient]);
 const [sharedRevision,setSharedRevision]=useState(0);
 const changed=()=>setSharedRevision(n=>n+1);
 const [access,setAccess]=useState<Access|null>(null);
 const controllerRef=useRef<AccessRefresh|null>(null);
 const denyAccess=useCallback(()=>{controllerRef.current?.deny();setAccess(null);},[]);
 useEffect(()=>{
  let alive=true,subscription:{unsubscribe:()=>void}|undefined;
  const controller=createAccessRefresh<Access>({verify:gateway.verify,publish:setAccess,schedule:callback=>window.setTimeout(callback,0),cancel:handle=>window.clearTimeout(handle)});
  controllerRef.current=controller;
  void Promise.resolve().then(getClient).then(client=>{
    if(!alive)return;
    subscription=client.auth.onAuthStateChange((event,session)=>{
      if(!alive)return;
      if(!session||session.user.id!==ownerId||session.user.is_anonymous!==false||event==='SIGNED_OUT'||document.visibilityState!=='visible'){controller.deny();return;}
      controller.request(event==='INITIAL_SESSION');
    }).data.subscription;
    if(document.visibilityState==='visible')controller.request(true);
  }).catch(()=>{if(alive)controller.deny();});
  const focus=()=>{if(document.visibilityState==='visible')controller.request();else controller.deny();};
  const hide=()=>controller.deny();
  window.addEventListener('focus',focus);window.addEventListener('blur',hide);document.addEventListener('visibilitychange',focus);
  return ()=>{alive=false;controller.dispose();if(controllerRef.current===controller)controllerRef.current=null;subscription?.unsubscribe();window.removeEventListener('focus',focus);window.removeEventListener('blur',hide);document.removeEventListener('visibilitychange',focus);};
 },[gateway,getClient,ownerId]);
 // The legacy network is a disposable-fixture-only path; production remains catalog/stock.
 if(distributionMode(access)==='network'&&!fixtureNetwork)return null;
 const networkOpen=fixtureNetwork&&distributionMode(access)==='network';
 return <BusinessDistributionAccount identity={identity} access={access} locale={locale} renderPanel={(panel)=><div key={panel}>{panel!=='agents'&&panel!=='map'&&<NativePanel panel={panel} identity={identity} locale={locale} gateway={gateway} sharedRevision={sharedRevision} changed={changed} deny={denyAccess}/>} {networkOpen&&(['retailers','activity','agents','map'] as const).some(p=>p===panel)&&<CommercialPanels panel={panel} identity={identity} locale={getLocale(identity.market,locale)} getClient={getClient} gateway={gateway} sharedRevision={sharedRevision} changed={changed} deny={denyAccess}/>} {networkOpen&&panel==='retailers'&&destinations&&<DistributionTools identity={identity} locale={getLocale(identity.market,locale)} destinations={destinations} verify={gateway.verify} onDenied={denyAccess}/>}</div>}/>;
}
const stringify=(v:unknown)=>typeof v==='string'||typeof v==='number'?String(v):'—';
const statuses:Record<string,[string,string,string]>={identified:['Identifié','Identified','تم التعرف'],interested:['Intéressé','Interested','مهتم'],negotiating:['En négociation','Negotiating','قيد التفاوض'],active:['Actif','Active','نشط'],declined:['Refusé','Declined','مرفوض'],inactive:['Inactif','Inactive','غير نشط'],requested:['Demandé','Requested','مطلوب'],confirmed:['Confirmé','Confirmed','مؤكد'],dispatched:['Expédié','Dispatched','تم الإرسال'],cancelled:['Annulé','Cancelled','ملغى'],pending:['En attente','Pending','قيد الانتظار'],accepted:['Accepté','Accepted','مقبول'],approved:['Approuvé','Approved','مصادق عليه'],withdrawn:['Retiré','Withdrawn','مسحوب'],invalidated:['Invalidé','Invalidated','غير صالح'],published:['Publié','Published','منشور'],none:['Non publié','Unpublished','غير منشور'],expired:['Expiré','Expired','منتهي'],revoked:['Révoqué','Revoked','ملغى']};
function status(v:unknown,l:Locale){return typeof v==='string'?(statuses[v]?.[l==='fr'?0:l==='en'?1:2]??'—'):'—';}
const descriptionCopy={fr:{more:'Voir la description',less:'Masquer la description'},en:{more:'View description',less:'Hide description'},ar:{more:'عرض الوصف',less:'إخفاء الوصف'}} as const;
function ProductDescription({value,l}:{value:unknown;l:Locale}){
 const {full,short,expandable}=productDescription(value);
 if(!full)return null;
 if(!expandable)return <p>{full}</p>;
 const t=descriptionCopy[l];
 return <details className="distribution-product-description"><summary><span className="distribution-description-preview">{short}</span><span className="distribution-description-more">{t.more}</span><span className="distribution-description-less">{t.less}</span></summary><p>{full}</p></details>;
}
function OfferForm({p,identity,l,run,busy}:{p:Dict;identity:Identity;l:Locale;run:(c:Command)=>void;busy:boolean}){
 const b=p.b2b?object(p.b2b):null;const scale=identity.market==='FR'?100:1000;const t=lang[l];
 const [price,setPrice]=useState(b?String(Number(b.priceMinor)/scale):'');const [min,setMin]=useState(b?String(b.minimumUnits):'1');
 const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();let minor:number;try{minor=parseDecimalMinor(price,scale);}catch{return;}const qty=Number(min);if(minor>100000*scale||!Number.isSafeInteger(qty)||qty<1||qty>100000)return;run({kind:'offer',productId:String(p.id),priceMinor:minor,minimumUnits:qty,expectedVersion:b?Number(b.version):0});};
 return <form className="bc-grid" onSubmit={submit}><label>{t.price}<input type="number" required min="0" max="100000" step={1/scale} value={price} onChange={e=>setPrice(e.target.value)} disabled={busy}/></label><label>{t.minimum}<input type="number" required min="1" max="100000" step="1" value={min} onChange={e=>setMin(e.target.value)} disabled={busy}/></label><button type="submit" className="bc-primary" disabled={busy}>{t.save}</button></form>;
}
function StockForm({item,l,run,busy}:{item:Dict;l:Locale;run:(c:Command)=>void;busy:boolean}){
 const t=extra[l]; const [count,setCount]=useState(Number(item.version)===0?'':String(item.onHand));const [threshold,setThreshold]=useState(String(item.threshold??0));const [why,setWhy]=useState('');
 const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();if(!count.trim()||!threshold.trim())return;run({kind:'stock',productId:String(item.productId),onHand:Number(count),threshold:Number(threshold),expectedVersion:Number(item.version),reason:why});};
 return <form className="bc-grid" onSubmit={submit}><label>{t.stockCount}<input type="number" min="0" max="1000000" step="1" required value={count} disabled={busy} onChange={e=>setCount(e.target.value)}/></label><label>{t.threshold}<input type="number" min="0" max="1000000" step="1" required value={threshold} disabled={busy} onChange={e=>setThreshold(e.target.value)}/></label><label>{t.reason}<input required minLength={3} maxLength={240} value={why} disabled={busy} onChange={e=>setWhy(e.target.value)}/></label><button type="submit" className="bc-primary" disabled={busy}>{lang[l].save}</button></form>;
}
function StageForm({item,l,run,busy}:{item:Dict;l:Locale;run:(c:Command)=>void;busy:boolean}){
 const t=extra[l];const [next,setNext]=useState<''|'interested'|'negotiating'|'declined'>('');const [why,setWhy]=useState('');
 const stages:('interested'|'negotiating'|'declined')[]=item.stage==='identified'?['interested','declined']:item.stage==='interested'?['negotiating','declined']:item.stage==='negotiating'?['declined']:[];
 if(!stages.length)return null;
 const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();if(next&&stages.includes(next))run({kind:'relation-stage',relationId:String(item.id),stage:next,expectedVersion:Number(item.version),reason:why});};
 return <form className="bc-grid" onSubmit={submit}><label>{t.stage}<select required value={next} disabled={busy} onChange={e=>setNext(e.target.value as typeof next)}><option value="">{t.choose}</option>{stages.map(x=><option key={x} value={x}>{status(x,l)}</option>)}</select></label><label>{t.reason}<input required minLength={3} maxLength={240} value={why} disabled={busy} onChange={e=>setWhy(e.target.value)}/></label><button type="submit" className="bc-primary" disabled={busy}>{lang[l].save}</button></form>;
}
function NativePanel({panel,identity,locale,gateway,deny,sharedRevision,changed}:{panel:Panel;identity:Identity;locale:Locale;gateway:DistributionGateway;deny:()=>void;sharedRevision:number;changed:()=>void}){
 const l=getLocale(identity.market,locale),t=lang[l],x=extra[l];const [data,setData]=useState<Partial<Record<Resource,Dict>>|null>(null);const [state,setState]=useState<'loading'|'ready'|'error'|'unconnected'>('loading');const [revision,setRevision]=useState(0);const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');const active=useRef(false),lock=useRef(false);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 useEffect(()=>{let current=true;setData(null);setState('loading');void gateway.panel(panel).then(v=>{if(current){setData(v);setState('ready');}},e=>{if(current){setData(null);setState(e instanceof DistributionError&&e.code==='not-connected'?'unconnected':'error');if(e instanceof DistributionError&&e.code==='denied')deny();}});return()=>{current=false;};},[panel,gateway,revision,sharedRevision,deny]);
 const reload=()=>{setNotice('');setRevision(n=>n+1);};
 const run=(c:Command)=>{if(lock.current)return;lock.current=true;setBusy(true);setNotice('');void gateway.execute(c).then(()=>{if(active.current){setData(null);setNotice(t.saved);changed();}},e=>{if(active.current){setNotice(t.unconfirmed);setData(null);setState('error');if(e instanceof DistributionError&&e.code==='denied')deny();}}).finally(()=>{lock.current=false;if(active.current)setBusy(false);});};
 const arr=(r:Resource,k:string)=>rows(data?.[r]?.[k]??[]);
 const list=(items:Dict[],render:(x:Dict)=>ReactNode)=>items.length?items.map((x,i)=><article key={String(x.id??x.productId??x.relationId??i)}>{render(x)}</article>):<p>{t.empty}</p>;
 const cap=(r:Resource,k:string)=>data?.[r]?.capabilities?object(data[r]!.capabilities)[k]:undefined;
 return <div className="bc-preview bc-live" dir={l==='ar'?'rtl':'ltr'}>
 <button type="button" onClick={reload} disabled={state==='loading'||busy}>{t.retry}</button>{notice&&<p role="status">{notice}</p>}
 {state==='loading'?<p role="status">{t.loading}</p>:state==='unconnected'?<p role="status">{x.unconnected}</p>:state==='error'||!data?<p role="alert">{t.error}</p>:<>
 {panel==='catalog'&&list(arr('workspace','products'),p=><><strong>{stringify(p.title)}</strong><ProductDescription value={p.description} l={l}/><OfferForm key={`${p.id}:${p.b2b?object(p.b2b).version:0}`} p={p} identity={identity} l={l} run={run} busy={busy}/></>)}
 {panel==='search'&&list(arr('workspace','candidates'),c=><><strong>{stringify(c.establishment)}</strong><p>{c.verified?t.verified:t.unverified} · {stringify(c.evidence)}</p><button disabled={busy||c.verified!==true||!String(c.evidence).trim()} type="button" onClick={()=>run({kind:'select',candidateId:String(c.id)})}>{t.select}</button></>)}
 {panel==='retailers'&&<><h3>{t.relations}</h3>{list(arr('network','relations'),r=><><strong>{stringify(arr('workspace','candidates').find(c=>c.id===r.candidate)?.establishment??r.candidate)}</strong><p>{status(r.stage,l)}</p>{cap('network','stages')===true&&<StageForm key={`${r.id}:${r.version}`} item={r} l={l} run={run} busy={busy}/>}</>)}<h3>{t.contacts}</h3>{list(arr('workspace','contacts'),c=><strong>{stringify(c.company||c.name)}</strong>)}</>}
 {panel==='activity'&&<><h3>{t.stock}</h3>{list(arr('network','inventory'),s=><><strong>{stringify(s.product??s.productId)}</strong>{Number(s.version)===0?<p>{x.notCounted}</p>:<p>{t.available} : {stringify(s.available)} · {t.replenish} : {stringify(s.replenishUnits)} · {t.reserved} : {stringify(s.reserved)}</p>}{cap('network','stock')===true&&<StockForm key={`${s.productId}:${s.version}`} item={s} l={l} run={run} busy={busy}/>}</>)}</>}
 </>}
 </div>;
}
