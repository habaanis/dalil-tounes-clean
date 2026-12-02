import { useState } from 'react';
import { BoutiqueInteractive, type BoutiqueProduct } from '../components/boutique/BoutiqueInteractive';
import './businessServicesPreview.css';

type Language = 'fr' | 'en' | 'ar';
type ServiceDraft = { title: string; description: string; mode: 'order' | 'quote'; price: string };
const copy = {
 fr: {heading:'Business Services', preview:'Aperçu de démonstration — aucun enregistrement réel',settings:'Configuration professionnelle',activate:'Activer Mes prestations',hint:'Le bouton est masqué tant que le professionnel ne l’active pas.',title:'Nom de la prestation',description:'Description',mode:'Tarification',fixed:'Prix fixe',quote:'Sur devis',price:'Prix',add:'Ajouter une prestation',remove:'Supprimer',customer:'Aperçu client',button:'Mes prestations',off:'Les prestations ne sont pas affichées.',empty:'Ajoutez une prestation avant d’afficher le bouton.',invalid:'Saisissez un nom et, si nécessaire, un prix positif.',sample:'Atelier Démo',intro:'Exemple fictif — aucune donnée client.'},
 en: {heading:'Business Services', preview:'Demo preview — no real records',settings:'Business settings',activate:'Enable My services',hint:'The button is hidden until the business enables it.',title:'Service name',description:'Description',mode:'Pricing',fixed:'Fixed price',quote:'On request',price:'Price',add:'Add a service',remove:'Remove',customer:'Customer preview',button:'My services',off:'Services are hidden.',empty:'Add a service before displaying the button.',invalid:'Enter a name and a positive price if required.',sample:'Demo Studio',intro:'Fictional example — no customer data.'},
 ar: {heading:'خدمات الأعمال',preview:'عرض تجريبي — دون تسجيل فعلي',settings:'إعدادات المهني',activate:'تفعيل خدماتي',hint:'لا يظهر الزر إلا عند تفعيله من المهني.',title:'اسم الخدمة',description:'الوصف',mode:'التسعير',fixed:'سعر ثابت',quote:'طلب عرض سعر',price:'السعر',add:'إضافة خدمة',remove:'حذف',customer:'معاينة العميل',button:'خدماتي',off:'الخدمات مخفية.',empty:'أضف خدمة قبل عرض الزر.',invalid:'أدخل الاسم والسعر الإيجابي عند الحاجة.',sample:'استوديو تجريبي',intro:'مثال خيالي — دون بيانات عملاء.'}
} as const;
const initial: ServiceDraft = {title:'',description:'',mode:'quote',price:''};
const serviceImage = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><rect width="320" height="180" fill="#eae4d7"/><path d="M108 118h104M125 90h70M145 62h30" fill="none" stroke="#92733b" stroke-width="5" stroke-linecap="round"/></svg>');

export default function BusinessServicesPreview() {
 const [enabled,setEnabled]=useState(false);
 const [language,setLanguage]=useState<Language>('fr');
 const [draft,setDraft]=useState<ServiceDraft>(initial);
 const [services,setServices]=useState<BoutiqueProduct[]>([]);
 const [error,setError]=useState(false);
 const t=copy[language];
 const update=(patch:Partial<ServiceDraft>)=>{setDraft(old=>({...old,...patch}));setError(false);};
 const add=()=>{
   const title=draft.title.trim(), description=draft.description.trim(), price=Number(draft.price);
   if(!title || (draft.mode==='order' && (!draft.price.trim() || !Number.isFinite(price) || price<=0 || price>1000000))){setError(true);return;}
   setServices(old=>[...old,{id:crypto.randomUUID(),title,description,imageUrl:serviceImage,currency:'TND',mode:draft.mode,...(draft.mode==='order'?{price}:{} )}]);
   setDraft(initial);setError(false);
 };
 return <main className="bs-preview" lang={language} dir={language==='ar'?'rtl':'ltr'}>
   <header><small>Dalil Tounes · {t.preview}</small><h1>{t.heading}</h1><label>FR / EN / AR<select value={language} onChange={e=>setLanguage(e.target.value as Language)}><option value="fr">FR</option><option value="en">EN</option><option value="ar">AR</option></select></label></header>
   <section><h2>{t.settings}</h2><label className="bs-toggle"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>{t.activate}</label><p>{t.hint}</p>
   <form onSubmit={e=>{e.preventDefault();add();}}>
   <label>{t.title}<input value={draft.title} maxLength={150} onChange={e=>update({title:e.target.value})}/></label>
   <label>{t.description}<textarea value={draft.description} maxLength={1000} rows={2} onChange={e=>update({description:e.target.value})}/></label>
   <label>{t.mode}<select value={draft.mode} onChange={e=>update({mode:e.target.value as ServiceDraft['mode']})}><option value="quote">{t.quote}</option><option value="order">{t.fixed}</option></select></label>
   {draft.mode==='order'&&<label>{t.price} (TND)<input type="number" min="0.01" max="1000000" step="0.01" value={draft.price} onChange={e=>update({price:e.target.value})}/></label>}
   {error&&<p role="alert">{t.invalid}</p>}<button type="submit">{t.add}</button></form>
   {services.map(service=><div key={service.id} className="bs-service"><span>{service.title} · {service.mode==='quote'?t.quote:new Intl.NumberFormat(language,{style:'currency',currency:service.currency}).format(service.price!)}</span><button type="button" onClick={()=>setServices(old=>old.filter(item=>item.id!==service.id))}>{t.remove}</button></div>)}</section>
   <section aria-label={t.customer}><h2>{t.customer}</h2><h3>{t.sample}</h3><p>{t.intro}</p>
   {enabled && services.length>0?<BoutiqueInteractive config={{merchantName:t.sample,whatsapp:'',products:services,demoMode:true,paymentsVerified:false}} triggerLabel={t.button} triggerClassName="bs-cta" />:<p role="status">{enabled?t.empty:t.off}</p>}</section>
 </main>;
}
