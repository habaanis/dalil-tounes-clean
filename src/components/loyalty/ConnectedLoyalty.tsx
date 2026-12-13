import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {LoyaltyBenefits} from './LoyaltyBenefits';
import {CommercialLoyalty} from './CommercialLoyalty';
import {usePagedChoices} from './usePagedChoices';
import {CreateLoyaltyCard,LoyaltySources} from './LoyaltySetup';
import {ProfessionalLoyalty,CustomerLoyalty} from './LoyaltyPanels';
import {createGatewayTransport,customerLink,parseLink} from './hostedTransport.mjs';
type Language='fr'|'ar'|'en';
const labels={fr:{title:'Ma fidélisation',card:'Choisir une carte',loading:'Vérification des droits…',none:'Aucune carte disponible',failed:'Espace indisponible',reload:'Actualiser les cartes',more:'Charger plus de cartes'},ar:{title:'برنامج الولاء',card:'اختر بطاقة',loading:'جارٍ التحقق من الصلاحيات…',none:'لا توجد بطاقة متاحة',failed:'الخدمة غير متاحة',reload:'تحديث البطاقات',more:'عرض المزيد من البطاقات'},en:{title:'My loyalty',card:'Select a card',loading:'Checking access…',none:'No card available',failed:'Area unavailable',reload:'Refresh cards',more:'Load more cards'}};
type Props={enabled:boolean;ownerId:string;scopeId:string;getAccessToken:()=>Promise<string|null|undefined>;language:Language;buildLink?:(origin:string,business:string,token:string)=>string};
// enabled is only a UI gate, never authorization. The server independently checks the pilot, membership and session.
export function ConnectedLoyalty(props:Props){if(!props.enabled||!props.ownerId||!props.scopeId)return null;return <AuthorizedPanel key={props.ownerId+':'+props.scopeId} {...props}/>;}
function AuthorizedPanel({ownerId,scopeId,getAccessToken,language,buildLink=customerLink}:Props){
 const w=labels[language];const transport=useMemo(()=>createGatewayTransport(scopeId,{getAccessToken}),[scopeId,getAccessToken]);
 const [card,setCard]=useState(''),[revision,setRevision]=useState(0),[ordersRevision,setOrdersRevision]=useState(0),[creationPending,setCreationPending]=useState(false);
 const requestedCard=useRef('');
 const cards=usePagedChoices(useCallback(async(after:string|null,signal:AbortSignal)=>{
  void revision;const p=await transport.choicePage('cards',null,after,signal);
  const wanted=requestedCard.current;
  if(after===null&&wanted&&!p.items.some(x=>x.id===wanted)){
   const exact=await transport.choicePage('card',wanted,null,signal);
   if(exact.items.length===1)p.items.push(exact.items[0]);
  }
  return p;
 },[transport,revision]));
 useEffect(()=>{if(cards.items&&requestedCard.current){setCard(cards.items.some(a=>a.id===requestedCard.current)?requestedCard.current:'');requestedCard.current='';}},[cards.items]);
 const cardAllowed=Boolean(card&&cards.items?.some(x=>x.id===card));
 const loadOrders=useCallback((after:string|null,signal:AbortSignal)=>{void ordersRevision;return transport.choicePage('orders',card,after,signal);},[transport,card,ordersRevision]);
 const orders=usePagedChoices(cardAllowed?loadOrders:null);
 const reload=()=>{requestedCard.current=card;setRevision(x=>x+1);};
 if(!cards.items&&cards.error)return <section dir={language==='ar'?'rtl':'ltr'}><p role="status">{w.failed}</p><button type="button" onClick={reload}>{w.reload}</button></section>;
 if(!cards.items)return <p role="status">{w.loading}</p>;
 return <section dir={language==='ar'?'rtl':'ltr'} className="space-y-3"><h2>{w.title}</h2><CreateLoyaltyCard transport={transport} language={language} onPending={setCreationPending} onCreated={id=>{requestedCard.current=id;setRevision(x=>x+1);}}/><button type="button" disabled={creationPending} onClick={reload}>{w.reload}</button>{cards.items.length===0?<p>{w.none}</p>:<label>{w.card}<select data-testid="card" value={cardAllowed?card:''} onChange={e=>setCard(e.target.value)}><option value="">—</option>{cards.items.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}{cards.next&&<button data-page="cards" type="button" disabled={cards.busy} onClick={cards.more}>{w.more}</button>}{cards.error&&<p role="status">{w.failed}</p>}{cardAllowed&&<><LoyaltySources key={card} card={card} transport={transport} language={language} orders={orders.items??[]} moreOrders={orders.more} ordersBusy={orders.busy} hasMoreOrders={Boolean(orders.next)} onChanged={()=>setOrdersRevision(x=>x+1)}/><ProfessionalLoyalty ownerId={ownerId} scopeId={scopeId} cardId={card} orders={orders.items??[]} transport={transport} language={language} linkOrigin={window.location.origin} buildLink={buildLink} onConsumed={()=>setOrdersRevision(x=>x+1)}/></>}{orders.error&&<p role="status">{w.failed}</p>}<CommercialLoyalty transport={transport} language={language} cards={cards.items} moreCards={cards.more} hasMoreCards={Boolean(cards.next)}/><LoyaltyBenefits transport={transport} language={language}/></section>;

}
// Dedicated route only: must be excluded from analytics, service-worker caching and welcome redirects.
export function LoyaltyCustomerEntry({language}:{language:Language}){const [link,setLink]=useState(()=>parseLink(window.location.hash));useEffect(()=>{const change=()=>setLink(parseLink(window.location.hash));window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);const transport=useMemo(()=>link?createGatewayTransport(link.business):null,[link]);return link&&transport?<CustomerLoyalty key={link.business+':'+link.token} scopeId={link.business} token={link.token} language={language} transport={transport}/>:<p role="status">{labels[language].failed}</p>;}
