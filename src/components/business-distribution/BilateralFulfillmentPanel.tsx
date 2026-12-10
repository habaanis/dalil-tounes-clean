import {useEffect,useRef,useState} from 'react';
import {ActionForm,Field,TextField,Btn} from './CommercialPanels';
import {buildFulfillmentCommand,decimalMinor,depositActions,orderActions,type Deposit,type DepositKind,type Fulfillment,type FulfillmentAction} from './fulfillment-port.mjs';
import type {BilateralView} from './bilateral-port.mjs';
import {useTNDistributionCopy} from './distributionCopyTN';
const orderStatus={requested:'Demandée',confirmed:'Confirmée',shipped:'Expédiée',cancelled:'Annulée'};
const orderVerb={confirmed:'Confirmer la commande',shipped:'Déclarer l’expédition',cancelled:'Annuler la commande'};
const depositStatus={proposed:'Proposé',accepted:'Accepté',deposited:'Marchandise confiée',cancelled:'Annulé',closed:'Clôturé'};
const verbs:Record<DepositKind,string>={accept:'Accepter le dépôt',dispatch:'Déclarer la remise',cancel:'Annuler le dépôt',sale:'Déclarer une vente',return:'Déclarer un retour',loss:'Déclarer une perte',count:'Compter le stock chez le revendeur',settle:'Déclarer un règlement reçu',close:'Clôturer le dépôt'};
const num=(f:FormData,k:string)=>{const v=f.get(k);if(typeof v!=='string'||!/^\d+$/.test(v))throw Error('invalid');return Number(v);};
const reason=(f:FormData)=>String(f.get('reason')??'');
type Pending={action:FulfillmentAction;requestId:string;label:string};
export default function BilateralFulfillmentPanel({agreement,view,busy,run}:{agreement:BilateralView;view:Fulfillment;busy:boolean;run:(action:FulfillmentAction,requestId:string)=>void}){
 const {t,money}=useTNDistributionCopy();
 const [pending,setPending]=useState<Pending|null>(null),[error,setError]=useState('');
 const locked=busy||pending!==null;
 const confirmation=useRef<HTMLButtonElement>(null);
 useEffect(()=>{if(pending)confirmation.current?.focus();},[pending]);
 const ask=(label:string,make:()=>FulfillmentAction)=>{
  if(locked)return;
  try{const action=make(),requestId=crypto.randomUUID();buildFulfillmentCommand(agreement,view,action,requestId);setError('');setPending({label,action,requestId});}
  catch{setError(t("Valeurs incorrectes ou opération non autorisée. Vérifiez le registre."));}
 };
 const producer=view.side==='producer';
 const movement=(d:Deposit,k:DepositKind)=>{
  const label=t(verbs[k]),context=label+' — '+d.productTitle+' · '+d.lotRef;
  if(k==='sale'||k==='return'||k==='loss'||k==='count'||k==='settle')return <details key={k}><summary>{label}</summary><ActionForm busy={locked} label={label} onSubmit={f=>ask(context,()=>{
   if(k==='settle')return {kind:k,id:d.id,amountMinor:decimalMinor(f.get('amount')),reason:reason(f)};
   if(k==='return')return {kind:k,id:d.id,quantity:num(f,'quantity'),resellable:num(f,'resellable'),reason:reason(f)};
   return {kind:k,id:d.id,quantity:num(f,'quantity'),reason:reason(f)};
  })}>{k==='settle'?<Field label={t("Montant déclaré (DT)")} name="amount" min={0.001} max={d.dueMinor/1000} step={0.001}/>:<><Field label={t("Quantité")} name="quantity" min={k==='count'?0:1} max={k==='count'?1000000:d.remaining}/>{k==='return'&&<Field label={t("Quantité revendable")} name="resellable" min={0} max={d.remaining}/>}</>}<TextField label={t("Motif / justificatif")} name="reason" min={3}/></ActionForm></details>;
  return <Btn key={k} disabled={locked} onClick={()=>ask(context,()=>({kind:k,id:d.id}))}>{label}</Btn>;
 };
 return <div className="bc-preview bc-live">
  <h3>{t("Commandes et dépôts-vente")}</h3>
  <p>{t("Déclarations professionnelles uniquement. Aucun paiement, facture fiscale ou envoi automatique.")}</p>
  {error&&<p role="alert">{error}</p>}
  {producer&&(view.ordersEnabled||view.depositsEnabled)&&<details><summary>{t("Stock du produit partenaire")}</summary>
   {view.stock?<p>{t("Compté :")} {view.stock.onHand} {t("· Réservé :")} {view.stock.reserved} {t("· Disponible :")} {view.stock.available}</p>:<p>{t("Aucun comptage enregistré pour ce produit.")}</p>}
   <ActionForm busy={locked} label={t("Enregistrer le stock compté")} onSubmit={f=>ask(t("Enregistrer le stock compté"),()=>({kind:'set-stock',onHand:num(f,'onHand'),threshold:num(f,'threshold'),reason:reason(f)}))}><Field label={t("Stock compté")} name="onHand" min={view.stock?.reserved??0} initial={view.stock?.onHand}/><Field label={t("Seuil de réapprovisionnement")} name="threshold" initial={view.stock?.threshold}/><TextField label={t("Motif du comptage")} name="reason" min={3}/></ActionForm>
  </details>}
  <details open><summary>{t("Commandes professionnelles")}</summary>
   {!view.ordersEnabled&&<p>{t("Nouvelles commandes indisponibles. L’historique reste consultable.")}</p>}
   {!producer&&view.ordersEnabled&&agreement.terms&&<ActionForm busy={locked} label={t("Demander une commande")} onSubmit={f=>ask(t("Demander une commande"),()=>({kind:'order-request',quantity:num(f,'quantity')}))}><Field label={t("Quantité")} name="quantity" min={agreement.terms.minimumUnits} max={100000} initial={agreement.terms.minimumUnits}/></ActionForm>}
   {!view.orders.length&&<p>{t("Aucune commande enregistrée.")}</p>}
   {view.orders.map(o=><article className="bc-card" key={o.id}><strong>{o.productTitle}</strong><p>{t(orderStatus[o.stage])} · {o.quantity} {t("unités ·")} {money(o.unitPriceMinor)} {t("HT / unité")}</p><p>{t("Total HT :")} {money(o.totalMinor)}</p>{orderActions(view,o).map(stage=><Btn key={stage} disabled={locked} onClick={()=>ask(t(orderVerb[stage])+' — '+o.productTitle+' · '+o.quantity+t(" unités · ")+money(o.totalMinor)+t(" HT"),()=>({kind:'order-transition',id:o.id,stage}))}>{t(orderVerb[stage])}</Btn>)}</article>)}
  </details>
  <details><summary>{t("Dépôt-vente et commissions")}</summary>
   {!view.depositsEnabled&&<p>{t("Nouveaux dépôts indisponibles. Le rapprochement des dépôts existants reste possible selon les droits.")}</p>}
   {producer&&view.depositsEnabled&&<ActionForm busy={locked} label={t("Proposer un dépôt")} onSubmit={f=>ask(t("Proposer un dépôt"),()=>({kind:'propose',quantity:num(f,'quantity'),unitPriceMinor:decimalMinor(f.get('unit')),commissionBps:decimalMinor(f.get('commission'),100),lotRef:String(f.get('lot')??'')}))}><TextField label={t("Référence du lot")} name="lot" max={80}/><Field label={t("Quantité")} name="quantity" min={1} max={100000}/><Field label={t("Prix de vente unitaire convenu (DT)")} name="unit" min={0.001} max={100000} step={0.001}/><Field label={t("Commission (%)")} name="commission" max={100} step={0.01}/></ActionForm>}
   {!view.deposits.length&&<p>{t("Aucun dépôt enregistré.")}</p>}
   {view.deposits.map(d=><article className="bc-card" key={d.id}><strong>{d.productTitle} · {d.lotRef}</strong><p>{t(depositStatus[d.state])} · {d.quantity} {t("unités ·")} {money(d.unitPriceMinor)} {t("/ unité · Commission")} {d.commissionBps/100} %</p><p>{t("Vendus :")} {d.sold} {t("· Retours :")} {d.returned} {t("(revendables :")} {d.resellable}) {t("· Pertes :")} {d.lost} {t("· Restant :")} {d.remaining}</p><p>{t("Ventes déclarées :")} {money(d.grossMinor)} {t("· Commission :")} {money(d.commissionMinor)} {t("· Règlements déclarés :")} {money(d.paidMinor)} {t("· À reverser :")} {money(d.dueMinor)}</p>{d.discrepancy&&<p role="status">{t("Écart de comptage à régulariser.")}</p>}{depositActions(view,d).map(k=>movement(d,k))}</article>)}
  </details>
  {pending&&<div className="bc-notice" role="group" aria-label={t("Confirmation commerciale")}><strong>{pending.label}</strong>
   <p>{'quantity' in pending.action&&<>{t("Quantité :")} <bdi>{pending.action.quantity}</bdi>. </>}{pending.action.kind==='order-request'&&agreement.terms&&<>{t("Total HT :")} <bdi>{money(agreement.terms.priceMinor*pending.action.quantity)}</bdi>. </>}{pending.action.kind==='propose'&&<>{t("Lot :")} {pending.action.lotRef}, {t("prix unitaire :")} <bdi>{money(pending.action.unitPriceMinor)}</bdi>, {t("commission :")} <bdi>{pending.action.commissionBps/100} %</bdi>. </>}{pending.action.kind==='set-stock'&&<>{t("Stock :")} <bdi>{pending.action.onHand}</bdi>, {t("seuil :")} <bdi>{pending.action.threshold}</bdi>. </>}{pending.action.kind==='return'&&<>{t("Revendables :")} <bdi>{pending.action.resellable}</bdi>. </>}{pending.action.kind==='settle'&&<>{t("Règlement déclaré :")} <bdi>{money(pending.action.amountMinor)}</bdi>. </>}{'reason' in pending.action&&<>{t("Motif :")} {pending.action.reason}. </>}{t("Confirmer uniquement si cette opération est exacte.")}</p>
   <div className="bc-row"><button ref={confirmation} type="button" className="bc-primary" disabled={busy} onClick={()=>{const p=pending;setPending(null);run(p.action,p.requestId);}}>{t("Confirmer l’opération")}</button><button type="button" disabled={busy} onClick={()=>setPending(null)}>{t("Annuler")}</button></div>
  </div>}
 </div>;
}
