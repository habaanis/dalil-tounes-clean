import {useEffect,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {readPublicOutlets} from './commercial-port.mjs';
import type {Locale,Market} from './distributionAccess';
const uuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const copy={fr:{title:'Où trouver ce produit ?',map:'Voir sur la carte',fresh:'Vérifiez la disponibilité auprès du commerce.'},en:{title:'Where to find this product?',map:'View on map',fresh:'Check availability with the retailer.'},ar:{title:'أين أجد هذا المنتج؟',map:'عرض على الخريطة',fresh:'تحقق من توفر المنتج لدى التاجر.'}};
type Props={market:Market;scopeId:string;productId:string;locale:Locale;getClient:()=>SupabaseClient|Promise<SupabaseClient>};
// No new route, no data fallback. Hidden unless explicitly enabled and the public API returns consented outlets.
export default function PublicDistributionOutlets(p:Props){
 if(import.meta.env.VITE_BUSINESS_DISTRIBUTION_PUBLIC_PILOT!=='true'||!p.scopeId||!uuid(p.productId)||(p.market==='FR'&&!uuid(p.scopeId)))return null;
 return <VerifiedOutlets key={JSON.stringify([p.market,p.scopeId,p.productId])} {...p}/>;
}
function VerifiedOutlets({market,scopeId,productId,locale,getClient}:Props){
 const [points,setPoints]=useState<Awaited<ReturnType<typeof readPublicOutlets>>>([]);const t=copy[locale];
 useEffect(()=>{let alive=true,seq=0;const reload=()=>{const n=++seq;setPoints([]);void Promise.resolve().then(getClient).then(c=>readPublicOutlets(c,market,scopeId,productId)).then(r=>{if(alive&&n===seq)setPoints(r);},()=>{if(alive&&n===seq)setPoints([]);});};reload();const focus=()=>{if(document.visibilityState==='visible')reload();else{++seq;setPoints([]);}};window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);return()=>{alive=false;++seq;window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};},[market,scopeId,productId,getClient]);
 if(!points.length)return null;
 return <details lang={locale} dir={locale==='ar'?'rtl':'ltr'} style={{padding:10,margin:'10px 0',border:'1px solid var(--boutique-accent,#dfcda8)',borderRadius:10,color:'inherit',fontSize:12}}><summary style={{fontWeight:600,cursor:'pointer'}}>{t.title}</summary>{points.map((p,i)=><div key={`${p.latitude}:${p.longitude}:${i}`} style={{padding:'8px 0',overflowWrap:'anywhere'}}><strong>{p.name}</strong><p style={{margin:'4px 0'}}>{p.address}</p><a style={{color:'inherit',textDecoration:'underline'}} href={`https://www.openstreetmap.org/?mlat=${p.latitude}&mlon=${p.longitude}#map=16/${p.latitude}/${p.longitude}`} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t.map}</a></div>)}<p style={{margin:0}}>{t.fresh}</p></details>;
}
