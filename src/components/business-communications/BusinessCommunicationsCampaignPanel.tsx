import {useEffect,useId,useRef,useState} from 'react';
import {QRCodeSVG} from 'qrcode.react';
import type {ShareBrand,ShareOption} from '../../lib/businessCommunicationsSharing.mjs';
type Locale='fr'|'en'|'ar';
type LinkRow={code:string;label:string;targetId:string;active:boolean;url:string|null;redirectCount?:number|null};
export type CampaignCommand=(request:{operation:'list'|'create'|'revoke';scopeId:string;targetId?:string;label?:string;code?:string})=>Promise<unknown>;
const copy={
 fr:{title:'Mes liens et QR commerciaux',load:'Afficher mes liens commerciaux',name:'Nom du lien commercial',create:'Créer le lien commercial',choice:'Choisissez et vérifiez un contenu public ci-dessus.',hint:'QR distinct de votre QR Business. Aucun envoi. Le compteur indique des redirections générées, pas des visiteurs uniques ni des ventes.',active:'Actif',inactive:'Désactivé',select:'Sélectionner le lien court',download:'Télécharger le QR SVG',revoke:'Désactiver le lien',confirm:'Confirmer la désactivation définitive',cancel:'Annuler',error:'Opération non confirmée. Actualisez les liens.',busy:'Vérification en cours…',none:'Aucun lien commercial.'},
 en:{title:'My campaign links and QR codes',load:'Show my campaign links',name:'Campaign link name',create:'Create campaign link',choice:'Choose and verify public content above.',hint:'Separate from your Business QR. No sending. Counts are generated redirects, not unique visitors or sales.',active:'Active',inactive:'Disabled',select:'Select short link',download:'Download QR SVG',revoke:'Disable link',confirm:'Confirm permanent deactivation',cancel:'Cancel',error:'Operation not confirmed. Refresh links.',busy:'Checking…',none:'No campaign links.'},
 ar:{title:'روابطي ورموز QR التجارية',load:'عرض الروابط التجارية',name:'اسم الرابط التجاري',create:'إنشاء الرابط التجاري',choice:'اختر محتوى عامًا وتحقق منه أعلاه.',hint:'رمز مستقل عن رمز العمل. دون إرسال. العداد يحصي عمليات إعادة التوجيه وليس الزوار الفريدين أو المبيعات.',active:'نشط',inactive:'معطل',select:'تحديد الرابط القصير',download:'تنزيل رمز QR بصيغة SVG',revoke:'تعطيل الرابط',confirm:'تأكيد التعطيل النهائي',cancel:'إلغاء',error:'لم يتم تأكيد العملية. حدّث الروابط.',busy:'جارٍ التحقق…',none:'لا توجد روابط تجارية.'}
} as const;
const countCopy={fr:{label:'Redirections générées',unknown:'Non mesuré'},en:{label:'Generated redirects',unknown:'Not measured'},ar:{label:'عمليات إعادة التوجيه',unknown:'غير مقاس'}} as const;
const domain=(brand:ShareBrand)=>brand==='Dalil Tounes'?'https://dalil-tounes.com':'https://lienora.fr';
function valid(v:unknown,brand:ShareBrand):v is LinkRow{
 if(!v||typeof v!=='object')return false;
 const r=v as Partial<LinkRow>;
 return typeof r.code==='string'&&/^[A-Za-z0-9_-]{12}$/.test(r.code)&&typeof r.label==='string'&&r.label.length>0&&r.label.length<=80&&typeof r.targetId==='string'&&typeof r.active==='boolean'&&(r.redirectCount==null||(typeof r.redirectCount==='number'&&Number.isSafeInteger(r.redirectCount)&&r.redirectCount>=0&&r.redirectCount<=1000000000000))&&(r.active?r.url===domain(brand)+'/c/'+r.code:r.url===null);
}
function CampaignQr({row,language}:{row:LinkRow;language:Locale}){
 const t=copy[language],wrap=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
 function download(){
  const svg=wrap.current?.querySelector('svg');if(!svg||!row.url)return;
  const u=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
  const a=document.createElement('a');a.href=u;a.download='QR-commercial-'+row.code+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 return <><input aria-label={t.select} ref={input} readOnly dir="ltr" value={row.url??''} onFocus={e=>e.target.select()}/><div className="bcc-campaign-qr" ref={wrap}><QRCodeSVG value={row.url??''} size={208} level="Q" marginSize={4} title={row.label}/></div><div className="bcc-actions"><button type="button" onClick={()=>{input.current?.focus();input.current?.select()}}>{t.select}</button><button type="button" onClick={download}>{t.download}</button></div></>;
}
export default function BusinessCommunicationsCampaignPanel({brand,scopeId,language,prepared,command}:{brand:ShareBrand;scopeId:string;language:Locale;prepared:ShareOption|null;command:CampaignCommand}){
 const t=copy[language],id=useId(),generation=useRef(0),working=useRef(false);
 const [rows,setRows]=useState<LinkRow[]>([]),[loaded,setLoaded]=useState(false),[name,setName]=useState(''),[pending,setPending]=useState(''),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 useEffect(()=>()=>{generation.current++;working.current=false},[]);
 async function run(operation:'list'|'create'|'revoke',code?:string){
  if(working.current)return;
  working.current=true;const g=++generation.current;setBusy(true);setFailed(false);setPending('');
  try{
   if(operation==='create'&&(!prepared||!name.trim()))throw Error('invalid');
   const result=await command({operation,scopeId,...(operation==='create'?{targetId:prepared!.id,label:name.trim()}:operation==='revoke'?{code}:{})});
   if(generation.current!==g)return;
   const r=result as {status?:string;links?:unknown;link?:unknown}|null;
   if(operation==='create'&&(r?.status!=='created'||!valid(r.link,brand)||!r.link.active||r.link.targetId!==prepared!.id||r.link.label!==name.trim()))throw Error('unconfirmed');
   if(operation==='revoke'&&(r?.status!=='revoked'||!valid(r.link,brand)||r.link.active||r.link.code!==code))throw Error('unconfirmed');
   const fresh=operation==='list'?r:await command({operation:'list',scopeId}) as {status?:string;links?:unknown}|null;
   if(generation.current!==g)return;
   if(fresh?.status!=='ready'||!Array.isArray(fresh.links)||fresh.links.length>200||!fresh.links.every(x=>valid(x,brand))||new Set(fresh.links.map(x=>x.code)).size!==fresh.links.length)throw Error('unconfirmed');
   if(operation!=='list'){const changed=r?.link;if(!valid(changed,brand)||!fresh.links.some(x=>x.code===changed.code&&x.active===(operation==='create')))throw Error('unconfirmed');}
   setRows(fresh.links);setLoaded(true);if(operation==='create')setName('');
  }catch{if(generation.current===g){setRows([]);setLoaded(false);setFailed(true)}}
  finally{if(generation.current===g){working.current=false;setBusy(false)}}
 }
 return <section className="bcc-campaign-panel" data-campaign-panel><h3>{t.title}</h3><p>{t.hint}</p><div className="bcc-actions"><button type="button" disabled={busy} onClick={()=>void run('list')}>{t.load}</button></div>
 {prepared?<><label htmlFor={id}>{t.name}</label><input id={id} maxLength={80} value={name} onChange={e=>setName(e.target.value)} disabled={busy}/><div className="bcc-actions"><button type="button" disabled={busy||!name.trim()} onClick={()=>void run('create')}>{t.create}</button></div></>:<small>{t.choice}</small>}
 {busy&&<p role="status">{t.busy}</p>}{failed&&<p role="alert">{t.error}</p>}{loaded&&!rows.length&&<p>{t.none}</p>}
 {!busy&&rows.map(row=><div key={row.code} className="bcc-campaign-row"><strong>{row.label}</strong><small>{row.active?t.active:t.inactive}</small><small data-redirect-count>{countCopy[language].label} : {row.redirectCount==null?countCopy[language].unknown:new Intl.NumberFormat(language).format(row.redirectCount)}</small>{row.active&&<><CampaignQr row={row} language={language}/><div className="bcc-actions">{pending===row.code?<><button type="button" onClick={()=>void run('revoke',row.code)}>{t.confirm}</button><button type="button" onClick={()=>setPending('')}>{t.cancel}</button></>:<button type="button" onClick={()=>setPending(row.code)}>{t.revoke}</button>}</div></>}</div>)}
 </section>;
}
