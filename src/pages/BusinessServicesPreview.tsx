import { useState } from 'react';
import { BoutiqueInteractive, type BoutiqueProduct } from '../components/boutique/BoutiqueInteractive';
import './businessServicesPreview.css';
import { splitBusinessCatalogue, normalizeServiceDraft, type CatalogueDraft } from '../lib/businessServicesCatalogue.mjs';

type Language = 'fr' | 'en' | 'ar';
type CatalogueEntry = BoutiqueProduct & { kind: 'product' | 'service'; published: boolean };
const copy = {
 fr: {heading:'Business Services', preview:'Aperçu de démonstration — aucun enregistrement réel',settings:'Configuration professionnelle',activate:'Activer Mes prestations',hint:'Le bouton est masqué tant que le professionnel ne l’active pas.',title:'Nom de la prestation',description:'Description',mode:'Tarification',fixed:'Prix fixe',quote:'Sur devis',price:'Prix',add:'Ajouter une prestation',remove:'Supprimer',customer:'Aperçu client',button:'Mes prestations',off:'Les prestations ne sont pas affichées.',empty:'Ajoutez une prestation avant d’afficher le bouton.',invalid:'Saisissez un nom et, si nécessaire, un prix positif.',sample:'Atelier Démo',intro:'Exemple fictif — aucune donnée client.'},
 en: {heading:'Business Services', preview:'Demo preview — no real records',settings:'Business settings',activate:'Enable My services',hint:'The button is hidden until the business enables it.',title:'Service name',description:'Description',mode:'Pricing',fixed:'Fixed price',quote:'On request',price:'Price',add:'Add a service',remove:'Remove',customer:'Customer preview',button:'My services',off:'Services are hidden.',empty:'Add a service before displaying the button.',invalid:'Enter a name and a positive price if required.',sample:'Demo Studio',intro:'Fictional example — no customer data.'},
 ar: {heading:'خدمات الأعمال',preview:'عرض تجريبي — دون تسجيل فعلي',settings:'إعدادات المهني',activate:'تفعيل خدماتي',hint:'لا يظهر الزر إلا عند تفعيله من المهني.',title:'اسم الخدمة',description:'الوصف',mode:'التسعير',fixed:'سعر ثابت',quote:'طلب عرض سعر',price:'السعر',add:'إضافة خدمة',remove:'حذف',customer:'معاينة العميل',button:'خدماتي',off:'الخدمات مخفية.',empty:'أضف خدمة قبل عرض الزر.',invalid:'أدخل الاسم والسعر الإيجابي عند الحاجة.',sample:'استوديو تجريبي',intro:'مثال خيالي — دون بيانات عملاء.'}
} as const;
const initial: CatalogueDraft = {title:'',description:'',category:'',kind:'service',mode:'quote',price:''};
const managementCopy = {
 fr:{kind:'Type',product:'Produit',service:'Prestation',category:'Catégorie',publish:'Publier',hide:'Masquer',draft:'Brouillon',published:'Publié',edit:'Modifier',cancel:'Annuler',save:'Enregistrer',shop:'Boutique',add:'Ajouter un élément'},
 en:{kind:'Type',product:'Product',service:'Service',category:'Category',publish:'Publish',hide:'Hide',draft:'Draft',published:'Published',edit:'Edit',cancel:'Cancel',save:'Save',shop:'Shop',add:'Add item'},
 ar:{kind:'النوع',product:'منتج',service:'خدمة',category:'الفئة',publish:'نشر',hide:'إخفاء',draft:'مسودة',published:'منشور',edit:'تعديل',cancel:'إلغاء',save:'حفظ',shop:'المتجر',add:'إضافة عنصر'}
} as const;
const serviceImage = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#eae4d7"/><path d="M108 118h104M125 90h70M145 62h30" fill="none" stroke="#92733b" stroke-width="5" stroke-linecap="round"/></svg>');

export default function BusinessServicesPreview() {
 const [enabled,setEnabled]=useState(false);
 const [language,setLanguage]=useState<Language>('fr');
 const [draft,setDraft]=useState<CatalogueDraft>(initial);
 const [entries,setEntries]=useState<CatalogueEntry[]>([]);
 const [editing,setEditing]=useState<string|null>(null);
 const [error,setError]=useState(false);
 const t=copy[language], m=managementCopy[language];
 const {products,services}=splitBusinessCatalogue(entries,enabled);
 const reset=()=>{setDraft(initial);setEditing(null);setError(false);};
 const update=(patch:Partial<CatalogueDraft>)=>{setDraft(old=>({...old,...patch}));setError(false);};
 const add=()=>{
   const value=normalizeServiceDraft(draft);
   if(!value){setError(true);return;}
   const item:CatalogueEntry={id:editing??crypto.randomUUID(),...value,imageUrl:serviceImage,currency:'TND',published:false};
   setEntries(old=>editing?old.map(entry=>entry.id===editing?{...item,published:entry.published}:entry):[...old,item]);
   reset();
 };
 const edit=(entry:CatalogueEntry)=>{setEditing(entry.id);setDraft({title:entry.title,description:entry.description||'',category:entry.category||'',kind:entry.kind,mode:entry.mode,price:entry.price===undefined?'':String(entry.price)});setError(false);};
 return <main className="bs-preview" lang={language} dir={language==='ar'?'rtl':'ltr'}>
   <header><small>Dalil Tounes · {t.preview}</small><h1>{t.heading}</h1><label>FR / EN / AR<select value={language} onChange={e=>setLanguage(e.target.value as Language)}><option value="fr">FR</option><option value="en">EN</option><option value="ar">AR</option></select></label></header>
   <section><h2>{t.settings}</h2><label className="bs-toggle"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>{t.activate}</label><p>{t.hint}</p>
   <form onSubmit={e=>{e.preventDefault();add();}}>
   <label>{m.kind}<select value={draft.kind} onChange={e=>update({kind:e.target.value as CatalogueDraft['kind']})}><option value="service">{m.service}</option><option value="product">{m.product}</option></select></label>
   <label>{t.title}<input value={draft.title} maxLength={120} onChange={e=>update({title:e.target.value})}/></label>
   <label>{t.description}<textarea value={draft.description} maxLength={1000} rows={2} onChange={e=>update({description:e.target.value})}/></label>
   <label>{m.category}<input value={draft.category} maxLength={60} onChange={e=>update({category:e.target.value})}/></label>
   <label>{t.mode}<select value={draft.mode} onChange={e=>update({mode:e.target.value as CatalogueDraft['mode']})}><option value="quote">{t.quote}</option><option value="order">{t.fixed}</option></select></label>
   {draft.mode==='order'&&<label>{t.price} (TND)<input type="number" min="0.01" max="100000" step="0.01" value={draft.price} onChange={e=>update({price:e.target.value})}/></label>}
   {error&&<p role="alert">{t.invalid}</p>}<button type="submit">{editing?m.save:m.add}</button>{editing&&<button type="button" onClick={reset}>{m.cancel}</button>}</form>
   {entries.map(entry=><div key={entry.id} className="bs-service"><div><strong>{entry.title}</strong><p>{entry.kind==='service'?m.service:m.product} · {entry.mode==='quote'?t.quote:new Intl.NumberFormat(language,{style:'currency',currency:entry.currency}).format(entry.price!)} · {entry.published?m.published:m.draft}</p><div className="bs-entry-actions"><button type="button" onClick={()=>edit(entry)}>{m.edit}</button><button type="button" onClick={()=>setEntries(old=>old.map(item=>item.id===entry.id?{...item,published:!item.published}:item))}>{entry.published?m.hide:m.publish}</button><button type="button" onClick={()=>{setEntries(old=>old.filter(item=>item.id!==entry.id));if(editing===entry.id)reset();}}>{t.remove}</button></div></div></div>)}</section>
   <section aria-label={t.customer}><h2>{t.customer}</h2><h3>{t.sample}</h3><p>{t.intro}</p>
   {products.length>0&&<BoutiqueInteractive config={{merchantName:t.sample,whatsapp:'',products,demoMode:true,paymentsVerified:false}} triggerLabel={m.shop} triggerClassName="bs-cta" />}
   {enabled && services.length>0?<BoutiqueInteractive config={{merchantName:t.sample,whatsapp:'',products:services,demoMode:true,paymentsVerified:false}} triggerLabel={t.button} triggerClassName="bs-cta" />:<p role="status">{enabled?t.empty:t.off}</p>}</section>
 </main>;
}
