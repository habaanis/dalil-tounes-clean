// Real React/client port with fictitious RPC projections; no external calls.
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import type {SupabaseClient} from '@supabase/supabase-js';
import ConnectedNetworkPilots from '../../../src/components/business-distribution/ConnectedNetworkPilots';
import '../../../src/index.css';
const a='10000000-0000-4000-8000-000000000001',c='10000000-0000-4000-8000-000000000003',d='10000000-0000-4000-8000-000000000004',e='10000000-0000-4000-8000-000000000005';
const pa='tn-fixture-producer',pc='tn-fixture-retailer',pe='tn-fixture-agent';
const link='50000000-0000-4000-8000-000000000001',outlet='60000000-0000-4000-8000-000000000001',referral='70000000-0000-4000-8000-000000000001';
const product='Produit fictif Alpha',producer='Producteur fictif Alpha',agent='Agent fictif',retailer='Revendeur fictif',address='Adresse professionnelle fictive 28';
const expiry=new Date(Date.now()+5*86400000).toISOString();
let owner:string|null=a,restricted=false,refState:'verified'|'requested'|'producer_ok'|'accepted'|'revoked'='verified',refVersion=1,disclosed=false,refReads=0,refCommands=0,mapState:'staged'|'retailer_ok'|'accepted'|'withdrawn'='staged',mapVersion=1,mapReads=0,mapCommands=0,driftOnce=false,outside=false;
const callbacks=new Set<(event:string,session:unknown)=>void>();
const user=()=>owner?{id:owner,is_anonymous:false}:null;
const ok=(data:unknown)=>({data:JSON.parse(JSON.stringify(data)),error:null});
const denied=()=>({data:null,error:{code:'42501'}});
const scope=()=>owner===a?pa:owner===c?pc:owner===e?pe:pa;
function referralView(){
 const side=owner===a?'producer':owner===e?'agent':'recipient',available=!restricted&&refState!=='revoked',active=available&&refState==='accepted';
 return {ownerId:owner,scopeId:scope(),id:referral,side,version:refVersion,state:refState,available,active,productTitle:available?product:null,territory:available?'TN-SOUSSE':null,validUntil:expiry,producerName:active?producer:null,agentName:active?agent:null,retailerName:active?retailer:null};
}
function outletView(){
 const side=owner===a?'producer':'recipient',available=!restricted&&mapState!=='withdrawn';
 return {ownerId:owner,scopeId:scope(),id:outlet,linkId:link,side,version:mapVersion,addressVersion:1,state:mapState,available,mapAllowed:available&&mapState==='accepted',point:available&&(side==='recipient'||mapState==='retailer_ok'||mapState==='accepted')?{name:retailer,address,latitude:outside?1.234567:35.825600,longitude:outside?2.345678:10.636990}:null,public:false};
}
const client={
 auth:{getUser:async()=>owner?ok({user:user()}):denied(),onAuthStateChange:(callback:(event:string,s:unknown)=>void)=>{callbacks.add(callback);window.setTimeout(()=>{if(callbacks.has(callback))callback('INITIAL_SESSION',owner?{user:user()}:null);},0);return {data:{subscription:{unsubscribe:()=>callbacks.delete(callback)}}};}},
 rpc:async(name:string,args:Record<string,unknown>)=>{
  if(!owner||args.p_scope!==scope()||!name.startsWith('dalil_distribution_'))return denied();
  const cmd=args.p_command as Record<string,unknown>|undefined;
  if(name.endsWith('referral_pilot_read')){refReads++;return owner===a||owner===e||owner===c&&disclosed?ok(referralView()):denied();}
  if(name.endsWith('private_outlet_read')){
   mapReads++;if(owner!==a&&owner!==c)return denied();
   const v=outletView();
   if(driftOnce){driftOnce=false;return ok({...v,addressVersion:2});}
   return ok(v);
  }
  if(name.endsWith('referral_pilot_command')&&cmd&&(owner===a||owner===e||owner===c&&disclosed)){
   if(cmd.referralId!==referral||cmd.expectedVersion!==refVersion||refState==='revoked')return denied();
   if(cmd.kind==='revoke')refState='revoked';
   else if(!restricted&&owner===e&&refState==='verified'&&cmd.kind==='request')refState='requested';
   else if(!restricted&&owner===a&&refState==='requested'&&cmd.kind==='approve'){refState='producer_ok';disclosed=true;}
   else if(!restricted&&owner===c&&refState==='producer_ok'&&cmd.kind==='accept')refState='accepted';
   else return denied();
   refVersion++;refCommands++;return ok(referralView());
  }
  if(name.endsWith('private_outlet_command')&&cmd&&(owner===a||owner===c)){
   if(cmd.outletId!==outlet||cmd.expectedVersion!==mapVersion||cmd.addressVersion!==1||mapState==='withdrawn')return denied();
   if(cmd.kind==='withdraw')mapState='withdrawn';
   else if(!restricted&&owner===c&&mapState==='staged'&&cmd.kind==='retailer-approve')mapState='retailer_ok';
   else if(!restricted&&owner===a&&mapState==='retailer_ok'&&cmd.kind==='producer-approve')mapState='accepted';
   else return denied();
   mapVersion++;mapCommands++;return ok(outletView());
  }
  return denied();
 }
} as unknown as SupabaseClient;
const getClient=()=>client;
export function Fixture(){
 const [account,setAccount]=useState(a),[withdrawOnly,setWithdrawOnly]=useState(false),[locale,setLocale]=useState<'fr'|'ar'>('fr');
 const choose=(next:string)=>{owner=next;restricted=false;setWithdrawOnly(false);setAccount(next);for(const cb of callbacks)cb('SIGNED_IN',{user:user()});};
 return <main dir={locale==='ar'?'rtl':'ltr'} className="mx-auto max-w-xl p-3" style={{background:'#fbf8f0',minHeight:'100vh'}}>
 <p>Recette fictive isolée · lot 33 TN</p>
 <div>{[[a,'Fixture Alpha'],[e,'Fixture agent'],[c,'Fixture revendeur'],[d,'Fixture tiers']].map(([id,label])=><button type="button" key={id} onClick={()=>choose(id)}>{label}</button>)}<button type="button" onClick={()=>{restricted=true;setWithdrawOnly(true);}}>Suspendre maintenance fixture</button><button type="button" onClick={()=>{owner=null;for(const cb of callbacks)cb('SIGNED_OUT',null);}}>Déconnecter fixture</button></div>
 <button type="button" onClick={()=>setLocale(l=>l==='fr'?'ar':'fr')}>Changer langue fixture</button>
 <div id="network-fixture" data-account={account} data-locale={locale}><ConnectedNetworkPilots locale={locale} withdrawOnly={withdrawOnly} identity={{market:'TN',ownerId:account,scopeId:account===a?pa:account===c?pc:account===e?pe:pa}} getClient={getClient}/></div>
 </main>;
}
const root=document.getElementById('root');if(!root)throw Error('fixture root missing');
flushSync(()=>createRoot(root).render(<Fixture/>));
const region=()=>document.getElementById('network-fixture');
const ref='Mes apports d’affaires',map='Mes points de vente privés';
const section=(label:string)=>Array.from(region()?.querySelectorAll('section')??[]).find(x=>x.getAttribute('aria-label')===label);
const content=(label:string)=>section(label)?.innerText??'';
const pause=(ms=40)=>new Promise(resolve=>window.setTimeout(resolve,ms));
const wait=async(predicate:()=>boolean,label:string)=>{for(let i=0;i<100;i++){if(predicate())return;await pause();}throw Error(label);};
const visible=(x:Element)=>x.getClientRects().length>0;
const btn=(label:string,within:ParentNode=document)=>Array.from(within.querySelectorAll('button')).find(x=>(x.innerText.includes(label)||x.getAttribute('aria-label')===label)&&!x.disabled&&visible(x));
const click=async(label:string,within:()=>ParentNode|undefined=()=>document)=>{await wait(()=>{const r=within();return !!r&&!!btn(label,r);},label);const r=within(),target=r&&btn(label,r);if(!target)throw Error('button disappeared: '+label);flushSync(()=>target.click());};
const open=async(label:string,title:string)=>{await wait(()=>!!section(label),label);if(section(label)?.dataset.expanded!=='true')await click(label,()=>section(label));await wait(()=>content(label).includes(title),title);};
const switchAccount=async(label:string,id:string)=>{await click(label);await wait(()=>region()?.dataset.account===id,'account changed');};
const confirm=async(label:string)=>click('Confirmer',()=>section(label));
const svg=()=>section(map)?.querySelector('svg[role="img"]');
const marker=()=>section(map)?.querySelector('[data-private-marker]');
const noNames=()=>[producer,agent,retailer].every(n=>!content(ref).includes(n));
const checks:string[]=[];
const check=(v:boolean,label:string)=>{if(!v)throw Error(label);checks.push(label);};
void(async()=>{try{
 await open(ref,'Suivi des apports d’affaires');await open(map,'Point de vente privé');
 check(content(ref).includes('Prêt à demander')&&noNames()&&!btn('Approuver la mise en relation',section(ref)),'producer sees no commercial names or premature approval');
 check(!content(map).includes(address)&&!btn('Afficher le point privé',section(map)),'private map unavailable before consent');
 await switchAccount('Fixture revendeur',c);await open(map,'Point de vente privé');await pause(100);
 check(!section(ref)&&content(map).includes(address)&&!btn('Afficher le point privé',section(map)),'retailer sees own address but not undisclosed referral');
 await switchAccount('Fixture agent',e);await open(ref,'Suivi des apports d’affaires');
 check(noNames()&&!section(map)&&!!btn('Demander la validation',section(ref)),'agent has only authorized referral and no map');
 await click('Demander la validation',()=>section(ref));check(refCommands===0&&content(ref).includes('Aucun achat, paiement ni commission automatique'),'request requires explicit confirmation');
 await click('Annuler',()=>section(ref));await wait(()=>!btn('Confirmer',section(ref)),'request cancelled');check(refCommands===0,'cancel leaves introduction unchanged');
 await click('Demander la validation',()=>section(ref));await confirm(ref);await wait(()=>refCommands===1&&content(ref).includes('En attente du producteur'),'agent request');
 check(noNames()&&refCommands===1,'agent request stored once');
 await switchAccount('Fixture Alpha',a);await open(ref,'Suivi des apports d’affaires');await click('Approuver la mise en relation',()=>section(ref));await confirm(ref);await wait(()=>refCommands===2&&content(ref).includes('En attente du revendeur'),'producer approval');
 check(noNames()&&!btn('Accepter la mise en relation',section(ref)),'producer approves but cannot accept for retailer');
 await switchAccount('Fixture revendeur',c);await open(ref,'Suivi des apports d’affaires');
 check(noNames()&&!!btn('Accepter la mise en relation',section(ref)),'only disclosed recipient may accept');
 await click('Accepter la mise en relation',()=>section(ref));await confirm(ref);await wait(()=>refCommands===3&&content(ref).includes('Apport confirmé'),'recipient acceptance');
 check([producer,agent,retailer].every(n=>content(ref).includes(n))&&content(ref).includes('Validé — Accord du revendeur'),'names and three agreements visible only after acceptance');
 await open(map,'Point de vente privé');await click('Autoriser le partage de mon adresse',()=>section(map));await confirm(map);await wait(()=>mapCommands===1&&content(map).includes('En attente du producteur'),'retailer map approval');
 check(!btn('Afficher le point privé',section(map)),'first map consent alone insufficient');
 await switchAccount('Fixture Alpha',a);await open(map,'Point de vente privé');await click('Accepter le point de vente privé',()=>section(map));await confirm(map);await wait(()=>mapCommands===2&&!!btn('Afficher le point privé',section(map)),'second map consent');
 check(!marker()&&!content(map).includes('35.825600'),'no automatic map or coordinates after consent');
 driftOnce=true;await click('Afficher le point privé',()=>section(map));await wait(()=>content(map).includes('Point indisponible'),'stale fresh projection rejected');
 check(!marker()&&!content(map).includes('35.825600'),'changed address version fails closed');
 const before=mapReads;await click('Afficher le point privé',()=>section(map));await wait(()=>!!marker()&&!!svg(),'local map loaded');
 check(mapReads>before&&svg()?.querySelectorAll('path').length===24&&content(map).includes('35.825600')&&content(map).includes('OpenStreetMap contributors'),'fresh consent and 24 local governorates');
 check(!region()?.querySelector('iframe')&&Array.from(region()?.querySelectorAll('a[href]')??[]).every(x=>['https://www.openstreetmap.org/copyright','https://github.com/Alaa-Taieb/map-tunisia','/open-data/distribution/tn-governorates.geojson'].includes(x.getAttribute('href')??''))&&content(map).includes('Aucune coordonnée transmise'),'no external map or URL with coordinates');
 const initial=svg()?.getAttribute('viewBox');await click('Zoom avant',()=>section(map));await wait(()=>svg()?.getAttribute('viewBox')!==initial,'zoom applied');
 const zoomed=svg()?.getAttribute('viewBox');await click('Déplacer vers le nord',()=>section(map));await wait(()=>svg()?.getAttribute('viewBox')!==zoomed,'pan applied');await click('Centrer sur le point',()=>section(map));await wait(()=>!!marker(),'recentered');
 check(svg()?.getAttribute('viewBox')!==initial&&!!marker(),'interactive zoom pan and recenter');
 window.dispatchEvent(new Event('blur'));await wait(()=>!marker()&&!content(map).includes('35.825600'),'blur hides point');
 check(!marker(),'loss of focus removes map');
 window.dispatchEvent(new Event('focus'));await open(map,'Point de vente privé');
 outside=true;await click('Actualiser',()=>section(map));await wait(()=>!!btn('Afficher le point privé',section(map)),'outside projection refreshed');
 await click('Afficher le point privé',()=>section(map));await wait(()=>content(map).includes('Hors couverture'),'outside map fallback');
 check(!marker()&&content(map).includes('1.234567'),'out of coverage displays coordinates only');
 await switchAccount('Fixture agent',e);await open(ref,'Suivi des apports d’affaires');
 check(content(ref).includes('Apport confirmé')&&!section(map),'accepted agent sees commercial names but no map');
 await click('Changer langue fixture');await wait(()=>region()?.dataset.locale==='ar','locale switched');
 const arRef='عمليات الربط التجاري الخاصة بي';await open(arRef,'متابعة الربط التجاري');
 check(content(arRef).includes('تم تأكيد الربط التجاري')&&region()?.closest('main')?.dir==='rtl'&&!content(arRef).includes('Apport confirmé'),'Arabic accepted status and RTL');
 await click('سحب موافقتي',()=>section(arRef));await wait(()=>!!btn('تأكيد',section(arRef)),'Arabic confirmation');
 check(refCommands===3&&!!btn('إلغاء',section(arRef)),'Arabic consent no write before confirmation');
 await click('إلغاء',()=>section(arRef));await click('Changer langue fixture');await wait(()=>region()?.dataset.locale==='fr','locale restored');await open(ref,'Suivi des apports d’affaires');
 await click('Suspendre maintenance fixture');await open(ref,'Suivi des apports d’affaires');
 check(noNames()&&!content(ref).includes(product)&&!!btn('Retirer mon accord',section(ref)),'suspended maintenance masks all referral data');
 const beforeRef=refReads;await click('Retirer mon accord',()=>section(ref));await confirm(ref);await wait(()=>refCommands===4&&refState==='revoked','referral withdrawal recorded');await wait(()=>refReads>=beforeRef+2&&!section(ref),'referral withdrawal refreshed');
 check(refCommands===4&&!section(ref),'withdrawal confirmed without renewal');
 await switchAccount('Fixture Alpha',a);await open(map,'Point de vente privé');outside=false;await click('Actualiser',()=>section(map));await wait(()=>!!btn('Afficher le point privé',section(map)),'restored map projection');
 await click('Afficher le point privé',()=>section(map));await wait(()=>!!marker(),'map independent of referral');
 check(mapCommands===2&&!!marker(),'withdrawn referral does not revoke independent point');
 await click('Retirer l’accord du point',()=>section(map));await confirm(map);await wait(()=>mapState==='withdrawn'&&mapCommands===3&&content(map).includes('Point retiré'),'point withdrawn');
 check(!marker()&&!content(map).includes(address)&&!btn('Afficher le point privé',section(map)),'map withdrawal removes all point data');
 await switchAccount('Fixture tiers',d);await pause(150);check(!section(map)&&!section(ref),'unrelated owner has no panels');
 await switchAccount('Fixture Alpha',a);await open(ref,'Suivi des apports d’affaires');await click('Déconnecter fixture');window.dispatchEvent(new Event('focus'));await pause(150);
 check(!section(ref)&&!section(map)&&refCommands===4&&mapCommands===3,'logout clears panels without extra writes');
 if(checks.length!==27)throw Error('unexpected check count '+checks.length);document.body.dataset.result='PASS '+checks.length;document.body.dataset.checks=checks.join('; ');
 }catch(e){document.body.dataset.result='FAIL after '+checks.length+': '+String(e);document.body.dataset.checks=checks.join('; ');}})();
