import BusinessCommunicationsCampaignPanel,{type CampaignCommand} from './BusinessCommunicationsCampaignPanel';
import { useId, useRef, useState, useEffect } from 'react';
import { revalidatedShareOption, type ShareOption, type ShareBrand } from '../../lib/businessCommunicationsSharing.mjs';
type Locale='fr'|'en'|'ar';
const copy={
 fr:{title:'Contenus à partager',intro:'Uniquement les contenus publiés et approuvés. Préparer un lien ne déclenche aucun envoi.',load:'Afficher les contenus publiés',choice:'Contenu',choose:'Choisir un contenu',showcase:'Ma vitrine',catalogue:'Mon catalogue',product:'Produit',service:'Prestation',prepare:'Vérifier et préparer le lien',loading:'Vérification en cours…',none:'Aucun contenu publié disponible.',error:'Le contenu ou l’accès ne peut pas être confirmé. Actualisez la liste.',link:'Lien public à partager',hint:'Ce lien ouvre la vitrine : le destinataire choisira ensuite le contenu.',copy:'Sélectionner le lien',agenda:'Inviter depuis Mon agenda',agendaHint:'Les invitations privées restent dans Mon agenda, pour un destinataire identifié.'},
 en:{title:'Content to share',intro:'Published and approved content only. Preparing a link never sends a message.',load:'Show published content',choice:'Content',choose:'Choose content',showcase:'My showcase',catalogue:'My catalogue',product:'Product',service:'Service',prepare:'Verify and prepare link',loading:'Checking…',none:'No published content available.',error:'Content or access could not be confirmed. Refresh the list.',link:'Public link to share',hint:'This link opens the showcase so the recipient can choose the content.',copy:'Select link',agenda:'Invite from My agenda',agendaHint:'Private invitations remain in My agenda for an identified recipient.'},
 ar:{title:'محتويات للمشاركة',intro:'المحتويات المنشورة والمعتمدة فقط. تحضير الرابط لا يرسل أي رسالة.',load:'عرض المحتويات المنشورة',choice:'المحتوى',choose:'اختر المحتوى',showcase:'واجهتي',catalogue:'الكتالوج',product:'منتج',service:'خدمة',prepare:'التحقق وتحضير الرابط',loading:'جارٍ التحقق…',none:'لا توجد محتويات منشورة متاحة.',error:'تعذر التحقق من المحتوى أو الصلاحية. حدّث القائمة.',link:'رابط عام للمشاركة',hint:'يفتح الرابط الواجهة ليختار المستلم المحتوى.',copy:'تحديد الرابط',agenda:'الدعوة من مواعيدي',agendaHint:'تبقى الدعوات الخاصة في مواعيدي لمستلم محدد.'}
} as const;
export default function BusinessCommunicationsSharePanel({brand,scopeId,language,load,onOpenAgenda,campaignCommand}:{brand:ShareBrand;scopeId:string;language:Locale;load:()=>Promise<ShareOption[]>;onOpenAgenda?:()=>void;campaignCommand?:CampaignCommand}){
 const t=copy[language],choiceId=useId(),linkId=useId(),linkRef=useRef<HTMLInputElement>(null),generation=useRef(0),working=useRef(false);
 const [items,setItems]=useState<ShareOption[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false),[selected,setSelected]=useState(''),[prepared,setPrepared]=useState<ShareOption|null>(null);
 useEffect(()=>()=>{generation.current++;working.current=false},[]);
 async function run(prepare:boolean){
   if(working.current)return;
   working.current=true;const n=++generation.current;setBusy(true);setFailed(false);setPrepared(null);
   const previous=prepare?items.find(x=>x.id===selected)??null:null;
   try{
     const fresh=await load();if(n!==generation.current)return;
     setItems(fresh);setLoaded(true);
     if(prepare){const item=revalidatedShareOption(previous,fresh);setPrepared(item);if(!item){setSelected('');setFailed(true);}}
     else setSelected('');
   }catch{if(n===generation.current){setFailed(true);setItems([]);setLoaded(false);setSelected('');}}
   finally{if(n===generation.current){working.current=false;setBusy(false);}}
 }
 return <div className="bcc-sharing">
  <h3>{t.title}</h3><p>{t.intro}</p>
  <div className="bcc-actions"><button type="button" disabled={busy} onClick={()=>void run(false)}>{t.load}</button>{onOpenAgenda&&<button type="button" onClick={onOpenAgenda}>{t.agenda}</button>}</div>
  {onOpenAgenda&&<p className="bcc-eyebrow">{t.agendaHint}</p>}
  {busy&&<p role="status">{t.loading}</p>}
  {failed&&<p role="alert">{t.error}</p>}
  {loaded&&!items.length&&!busy&&!failed&&<p>{t.none}</p>}
  {items.length>0&&<><label htmlFor={choiceId}>{t.choice}</label><select id={choiceId} value={selected} disabled={busy} onChange={e=>{setSelected(e.target.value);setPrepared(null);setFailed(false)}}><option value="">{t.choose}</option>{items.map(i=><option key={i.id} value={i.id}>{t[i.kind]}{i.title?' · '+i.title:''}</option>)}</select><div className="bcc-actions"><button type="button" disabled={busy||!selected} onClick={()=>void run(true)}>{t.prepare}</button></div></>}
  {prepared&&<><label htmlFor={linkId}>{t.link}</label><input ref={linkRef} id={linkId} dir="ltr" readOnly value={prepared.url} onFocus={e=>e.target.select()} autoComplete="off"/>{prepared.target==='showcase'&&prepared.kind!=='showcase'&&<small>{t.hint}</small>}<div className="bcc-actions"><button type="button" onClick={()=>{linkRef.current?.focus();linkRef.current?.select()}}>{t.copy}</button></div></>}
  {campaignCommand&&<BusinessCommunicationsCampaignPanel brand={brand} scopeId={scopeId} language={language} prepared={prepared} command={campaignCommand}/>}
 </div>;
}
