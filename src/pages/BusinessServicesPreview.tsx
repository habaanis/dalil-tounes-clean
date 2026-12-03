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

const accountantCopy = {
 fr:{load:'Charger l’exemple comptable',name:'Cabinet Horizon — Démo',intro:'Comptabilité · Fiscalité · Conseil',presentation:'Présentation du cabinet',about:'Un cabinet fictif qui accompagne les entrepreneurs et les entreprises.',reset:'Revenir à un aperçu vide',confirm:'Effacer les éléments de cette simulation ?'},
 en:{load:'Load accounting example',name:'Horizon Accounting — Demo',intro:'Accounting · Tax · Advisory',presentation:'About the firm',about:'A fictional practice supporting entrepreneurs and businesses.',reset:'Return to empty preview',confirm:'Clear the items in this simulation?'},
 ar:{load:'تحميل مثال مكتب المحاسبة',name:'مكتب أفق — عرض تجريبي',intro:'المحاسبة · الضرائب · الاستشارات',presentation:'عن المكتب',about:'مكتب افتراضي يرافق رواد الأعمال والشركات.',reset:'العودة إلى عرض فارغ',confirm:'حذف عناصر هذه المحاكاة؟'}
} as const;
const accountantEntries = ():CatalogueEntry[] => [
 {id:'demo-start',title:'Création d’entreprise',description:'Accompagnement au démarrage et choix de la structure.',category:'Conseil',mode:'quote'},
 {id:'demo-book',title:'Tenue comptable',description:'Gestion et suivi de votre comptabilité.',category:'Comptabilité',mode:'quote'},
 {id:'demo-annual',title:'Bilan annuel',description:'Préparation des comptes annuels.',category:'Comptabilité',mode:'quote'},
 {id:'demo-payroll',title:'Gestion de la paie',description:'Bulletins de salaire et suivi des obligations sociales.',category:'Social',mode:'quote'},
 {id:'demo-consult',title:'Entretien conseil',description:'Consultation de 45 minutes, tarif de démonstration.',category:'Conseil',mode:'order',price:100}
].map(item=>({...item,mode:item.mode as 'order'|'quote',kind:'service',published:true,imageUrl:'',currency:'TND'}));

const labelCopy = {
 fr:{title:'Intitulé du bouton',custom:'Personnalisé',reset:'Intitulé par défaut',hint:'28 caractères maximum. Seul le texte change.',choices:['Nos services','Nos missions','Nos expertises','Nos accompagnements']},
 en:{title:'Button label',custom:'Custom',reset:'Default label',hint:'28 characters maximum. Only the text changes.',choices:['Our services','Our missions','Our expertise','Our support']},
 ar:{title:'عنوان الزر',custom:'عنوان مخصص',reset:'العنوان الافتراضي',hint:'28 حرفًا كحد أقصى. يتغير النص فقط.',choices:['خدماتنا','مهامنا','خبراتنا','مرافقتنا']}
} as const;

export default function BusinessServicesPreview() {
 const [enabled,setEnabled]=useState(false);
 const [customLabels,setCustomLabels]=useState<Partial<Record<Language,string>>>({});
 const [accountant,setAccountant]=useState(false);
 const [language,setLanguage]=useState<Language>('fr');
 const [draft,setDraft]=useState<CatalogueDraft>(initial);
 const [entries,setEntries]=useState<CatalogueEntry[]>([]);
 const [editing,setEditing]=useState<string|null>(null);
 const [error,setError]=useState(false);
 const t=copy[language], m=managementCopy[language], a=accountantCopy[language];
 const merchant=accountant?a.name:t.sample;
 const lc=labelCopy[language], buttonLabel=customLabels[language]?.trim()||t.button;
 const setButtonLabel=(value:string)=>setCustomLabels(old=>({...old,[language]:Array.from(value).filter(c=>{const code=c.codePointAt(0)??0;return code>=32&&code!==127&&!(code>=0x202a&&code<=0x202e)&&!(code>=0x2066&&code<=0x2069);}).join('').slice(0,28)}));
 const {products,services}=splitBusinessCatalogue(entries,enabled);
 const reset=()=>{setDraft(initial);setEditing(null);setError(false);};
 const loadAccountant=()=>{if(entries.length||editing)return;setEntries(accountantEntries());setAccountant(true);setEnabled(true);reset();};
 const clearPreview=()=>{if(entries.length&&!window.confirm(a.confirm))return;setEntries([]);setAccountant(false);setEnabled(false);setCustomLabels({});reset();};
 const update=(patch:Partial<CatalogueDraft>)=>{setDraft(old=>({...old,...patch}));setError(false);};
 const add=()=>{
   const value=normalizeServiceDraft(draft);
   if(!value){setError(true);return;}
   const item:CatalogueEntry={id:editing??crypto.randomUUID(),...value,imageUrl:value.kind==='service'?'':serviceImage,currency:'TND',published:false};
   setEntries(old=>editing?old.map(entry=>entry.id===editing?{...item,published:entry.published}:entry):[...old,item]);
   reset();
 };
 const edit=(entry:CatalogueEntry)=>{setEditing(entry.id);setDraft({title:entry.title,description:entry.description||'',category:entry.category||'',kind:entry.kind,mode:entry.mode,price:entry.price===undefined?'':String(entry.price)});setError(false);};
 return <main className="bs-preview" lang={language} dir={language==='ar'?'rtl':'ltr'}>
   <header><small>Dalil Tounes · {t.preview}</small><h1>{t.heading}</h1><label>FR / EN / AR<select value={language} onChange={e=>setLanguage(e.target.value as Language)}><option value="fr">FR</option><option value="en">EN</option><option value="ar">AR</option></select></label><div className="bs-entry-actions"><button type="button" disabled={entries.length>0||Boolean(editing)} onClick={loadAccountant}>{a.load}</button>{(accountant||entries.length>0)&&<button type="button" onClick={clearPreview}>{a.reset}</button>}</div></header>
   <section><h2>{t.settings}</h2><label className="bs-toggle"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>{t.activate}</label><p>{t.hint}</p>
   <details><summary>{lc.title}</summary><div className="bs-entry-actions">{lc.choices.map(name=><button type="button" key={name} onClick={()=>setButtonLabel(name)}>{name}</button>)}<button type="button" onClick={()=>setButtonLabel('')}>{lc.reset}</button></div><label>{lc.custom}<input value={customLabels[language]??''} maxLength={28} placeholder={t.button} onChange={e=>setButtonLabel(e.target.value)}/></label><small>{lc.hint}</small></details>
   <form onSubmit={e=>{e.preventDefault();add();}}>
   <label>{m.kind}<select value={draft.kind} onChange={e=>update({kind:e.target.value as CatalogueDraft['kind']})}><option value="service">{m.service}</option><option value="product">{m.product}</option></select></label>
   <label>{t.title}<input value={draft.title} maxLength={120} onChange={e=>update({title:e.target.value})}/></label>
   <label>{t.description}<textarea value={draft.description} maxLength={1000} rows={2} onChange={e=>update({description:e.target.value})}/></label>
   <label>{m.category}<input value={draft.category} maxLength={60} onChange={e=>update({category:e.target.value})}/></label>
   <label>{t.mode}<select value={draft.mode} onChange={e=>update({mode:e.target.value as CatalogueDraft['mode']})}><option value="quote">{t.quote}</option><option value="order">{t.fixed}</option></select></label>
   {draft.mode==='order'&&<label>{t.price} (TND)<input type="number" min="0.01" max="100000" step="0.01" value={draft.price} onChange={e=>update({price:e.target.value})}/></label>}
   {error&&<p role="alert">{t.invalid}</p>}<button type="submit">{editing?m.save:m.add}</button>{editing&&<button type="button" onClick={reset}>{m.cancel}</button>}</form>
   {entries.map(entry=><div key={entry.id} className="bs-service"><div><strong>{entry.title}</strong><p>{entry.kind==='service'?m.service:m.product} · {entry.mode==='quote'?t.quote:new Intl.NumberFormat(language,{style:'currency',currency:entry.currency}).format(entry.price!)} · {entry.published?m.published:m.draft}</p><div className="bs-entry-actions"><button type="button" onClick={()=>edit(entry)}>{m.edit}</button><button type="button" onClick={()=>setEntries(old=>old.map(item=>item.id===entry.id?{...item,published:!item.published}:item))}>{entry.published?m.hide:m.publish}</button><button type="button" onClick={()=>{setEntries(old=>old.filter(item=>item.id!==entry.id));if(editing===entry.id)reset();}}>{t.remove}</button></div></div></div>)}</section>
   <section aria-label={t.customer}><h2>{t.customer}</h2><h3>{merchant}</h3><p>{t.intro}</p>{accountant&&<><p>{a.intro}</p><details><summary>{a.presentation}</summary><p>{a.about}</p></details></>}
   {products.length>0&&<BoutiqueInteractive config={{merchantName:merchant,whatsapp:'',products,demoMode:true,paymentsVerified:false}} triggerLabel={m.shop} triggerClassName="bs-cta" />}
   {enabled && services.length>0?<BoutiqueInteractive config={{merchantName:merchant,whatsapp:'',products:services,catalogueKind:'service',demoMode:true,paymentsVerified:false}} triggerLabel={buttonLabel} triggerClassName="bs-cta" />:<p role="status">{enabled?t.empty:t.off}</p>}</section>
 </main>;
}
