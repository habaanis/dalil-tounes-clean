import { useEffect, useMemo, useRef, useState } from 'react';
import '../components/business-connect/businessConnectCompact.css';
import { parseContactCsv, guessContactColumns, prepareContactImport, makeContactVCard } from '../lib/businessConnectTransfer.mjs';
import type { ContactCsv, TransferColumns } from '../lib/businessConnectTransfer.mjs';
import type { FormEvent } from 'react';

type Kind = 'client' | 'prospect' | 'partner' | 'supplier';
type Language = 'fr' | 'en' | 'ar';
export type Contact = { id: string; name: string; company: string; phone: string; email: string; kind: Kind; note: string; followUp: string };
export type LiveContactBook = { contacts: Contact[]; writable: boolean; busy: boolean; save: (contact: Contact, editing: boolean)=>Promise<void>; importContacts: (contacts: Contact[])=>Promise<void>; remove: (id: string)=>Promise<void> };
type Draft = Omit<Contact, 'id'>;
type ShareDraft = Pick<Draft, 'name' | 'company' | 'phone' | 'email'>;
type Incoming = ShareDraft & { id: string };

type ScannedFields = Pick<Draft,'name'|'company'|'phone'|'email'|'note'>;
type NativeDetector = new(options:{formats:string[]})=>{detect:(source:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
type NativeContacts = {select:(properties:string[],options:{multiple:boolean})=>Promise<{name?:string[];tel?:string[];email?:string[]}[]>};
function readContactQR(raw:string):ScannedFields|null {
  const value=raw.trim();
  if(!value||value.length>12000)return null;
  const result={name:'',company:'',phone:'',email:'',note:''};
  if(/^BEGIN:VCARD(?:\r?\n)/i.test(value)){
    if(!/\r?\nEND:VCARD$/i.test(value)||/BEGIN:VCARD[\s\S]+BEGIN:VCARD/i.test(value))return null;
    const unescape=(s:string)=>s.replace(/\\[nN]/g,' ').replace(/\\([,;\\])/g,'$1').trim();
    for(const line of value.replace(/\r?\n[ \t]/g,'').split(/\r?\n/)){
      const at=line.indexOf(':');if(at<0)continue;
      const key=line.slice(0,at).split(';')[0].split('.').pop()?.toUpperCase();
      const field=unescape(line.slice(at+1));
      if(key==='FN'&&!result.name)result.name=field;
      if(key==='ORG'&&!result.company)result.company=field.replace(/;/g,' ');
      if(key==='TEL'&&!result.phone)result.phone=field.replace(/^tel:/i,'');
      if(key==='EMAIL'&&!result.email)result.email=field.replace(/^mailto:/i,'');
    }
    if(!result.name&&!result.company&&!result.phone&&!result.email)return null;
  }else if(/^https?:\/\//i.test(value)){
    try{const url=new URL(value);if(url.username||url.password||url.href.length>1000)return null;result.note=url.href;}catch{return null;}
  }else return null;
  return {name:result.name.slice(0,150),company:result.company.slice(0,150),phone:result.phone.slice(0,150),email:result.email.slice(0,254),note:result.note};
}
const scanCopy={
 fr:{open:'Scanner un QR code',camera:'Activer la caméra',stop:'Arrêter la caméra',paste:'Coller le contenu du QR ou un lien',review:'Vérifier et ajouter',pick:'Choisir un contact du téléphone',unsupported:'Caméra ou répertoire non compatible. Utilisez le contenu du QR, la saisie manuelle ou le CSV.',invalid:'QR non reconnu. Utilisez une vCard ou un lien Internet.',link:'Lien récupéré dans les notes. Complétez le nom et les coordonnées avant d’enregistrer.',check:'Vérifiez les coordonnées avant d’enregistrer.',help:'Aucune image ni donnée n’est envoyée pendant le scan.'},
 en:{open:'Scan QR code',camera:'Enable camera',stop:'Stop camera',paste:'Paste QR contents or link',review:'Review and add',pick:'Choose a phone contact',unsupported:'Camera or contacts unavailable. Paste QR contents, enter details manually or import CSV.',invalid:'Unsupported QR. Use a vCard or website link.',link:'Link copied to notes. Complete the name and contact details before saving.',check:'Review details before saving.',help:'No image or data is sent during scanning.'},
 ar:{open:'مسح رمز QR',camera:'تشغيل الكاميرا',stop:'إيقاف الكاميرا',paste:'ألصق محتوى QR أو الرابط',review:'مراجعة وإضافة',pick:'اختيار جهة اتصال من الهاتف',unsupported:'الكاميرا أو دليل الهاتف غير متاح. استخدم اللصق أو الإدخال اليدوي أو CSV.',invalid:'رمز غير مدعوم. استخدم vCard أو رابط موقع.',link:'تم وضع الرابط في الملاحظات. أكمل الاسم وبيانات الاتصال قبل الحفظ.',check:'راجع البيانات قبل الحفظ.',help:'لا يتم إرسال الصور أو البيانات أثناء المسح.'}
} as const;

const emptyShare: ShareDraft = { name: '', company: '', phone: '', email: '' };
const kinds: Kind[] = ['client', 'prospect', 'partner', 'supplier'];
const empty: Draft = { name: '', company: '', phone: '', email: '', kind: 'client', note: '', followUp: '' };
const translations = {
  fr: { title: 'Mon réseau & mes clients', notice: 'Démonstration uniquement. Utilisez des coordonnées fictives. Rien n’est conservé après actualisation.', add: 'Ajouter un contact', edit: 'Modifier', remove: 'Supprimer', confirm: 'Supprimer ce contact fictif ?', search: 'Rechercher un nom, une entreprise, un téléphone…', all: 'Tous', client: 'Client', prospect: 'Prospect', partner: 'Partenaire', supplier: 'Fournisseur', name: 'Nom et prénom', company: 'Entreprise', phone: 'Téléphone', email: 'E-mail', kind: 'Type de contact', note: 'Notes privées', followUp: 'Prochaine relance', save: 'Enregistrer', cancel: 'Annuler', export: 'Exporter CSV', none: 'Aucun contact trouvé.', required: 'Indiquez un nom ou une entreprise, et un téléphone ou un e-mail.', invalidEmail: 'Vérifiez l’adresse e-mail.', duplicate: 'Un contact possède déjà ce téléphone ou cet e-mail. Vérifiez avant de poursuivre.', proceed: 'Enregistrer quand même', language: 'Langue', count: 'contact(s)', qr: 'Échange QR Business', later: 'Prochain lot : transmission volontaire des coordonnées et connexion sécurisée au compte pro.' },
  en: { title: 'My network & customers', notice: 'Demo only. Use fictional contact details. Nothing is retained after refreshing.', add: 'Add contact', edit: 'Edit', remove: 'Delete', confirm: 'Delete this demo contact?', search: 'Search name, company, phone…', all: 'All', client: 'Customer', prospect: 'Prospect', partner: 'Partner', supplier: 'Supplier', name: 'Full name', company: 'Company', phone: 'Phone', email: 'Email', kind: 'Contact type', note: 'Private notes', followUp: 'Next follow-up', save: 'Save', cancel: 'Cancel', export: 'Export CSV', none: 'No contacts found.', required: 'Enter a name or company, and a phone or email.', invalidEmail: 'Check the email address.', duplicate: 'A contact already has this phone or email. Check before continuing.', proceed: 'Save anyway', language: 'Language', count: 'contact(s)', qr: 'QR Business exchange', later: 'Next milestone: voluntary contact sharing and secure professional account integration.' },
  ar: { title: 'شبكتي وحرفائي', notice: 'نسخة تجريبية فقط. استعمل بيانات وهمية. لا يتم حفظ البيانات بعد تحديث الصفحة.', add: 'إضافة جهة اتصال', edit: 'تعديل', remove: 'حذف', confirm: 'هل تريد حذف جهة الاتصال التجريبية؟', search: 'ابحث بالاسم أو الشركة أو الهاتف…', all: 'الكل', client: 'حريف', prospect: 'حريف محتمل', partner: 'شريك', supplier: 'مزود', name: 'الاسم واللقب', company: 'الشركة', phone: 'الهاتف', email: 'البريد الإلكتروني', kind: 'نوع جهة الاتصال', note: 'ملاحظات خاصة', followUp: 'المتابعة القادمة', save: 'حفظ', cancel: 'إلغاء', export: 'تصدير CSV', none: 'لا توجد جهات اتصال.', required: 'أدخل الاسم أو الشركة ورقم الهاتف أو البريد الإلكتروني.', invalidEmail: 'تحقق من البريد الإلكتروني.', duplicate: 'رقم الهاتف أو البريد الإلكتروني موجود بالفعل. تحقق قبل المتابعة.', proceed: 'حفظ على أي حال', language: 'اللغة', count: 'جهة اتصال', qr: 'تبادل QR Business', later: 'المرحلة القادمة: تبادل طوعي للبيانات وربط آمن بالحساب المهني.' }
} as const;
const shareTranslations = {
  fr: { open: 'Simuler un échange QR', heading: 'Transmettre mes coordonnées', explanation: 'Vous jouez ici le rôle du visiteur qui vient de scanner le QR Business. Choisissez les coordonnées fictives à transmettre. Aucun message réel ne sera envoyé.', permission: 'J’accepte de transmettre ces coordonnées au professionnel pour être recontacté au sujet de ma demande.', missingConsent: 'Votre accord est nécessaire.', send: 'Transmettre (simulation)', sent: 'Demande fictive reçue dans le carnet professionnel.', inbox: 'Nouveaux contacts reçus', review: 'Examiner et ajouter', refuse: 'Refuser', reject: 'Refuser cette demande fictive ?', noRequests: 'Aucune demande en attente.', label: 'Données reçues par QR (simulation). Vérifiez avant d’enregistrer.', note: 'Cette transmission ne constitue pas un accord pour des communications publicitaires.', later: 'L’envoi réel depuis le QR et la conservation sécurisée seront ajoutés après validation de ce parcours.' },
  en: { open: 'Simulate QR exchange', heading: 'Share my contact details', explanation: 'You are simulating a visitor who scanned the Business QR. Choose fictional contact details to share. No real message will be sent.', permission: 'I agree to share these details with the professional so they can contact me about my request.', missingConsent: 'Your agreement is required.', send: 'Share (simulation)', sent: 'Demo request received in the professional address book.', inbox: 'New incoming contacts', review: 'Review and add', refuse: 'Decline', reject: 'Decline this demo request?', noRequests: 'No pending requests.', label: 'Details received via QR (simulation). Review before saving.', note: 'Sharing does not constitute agreement to receive marketing communications.', later: 'Real QR submission and secure storage will follow validation of this flow.' },
  ar: { open: 'محاكاة التبادل عبر QR', heading: 'إرسال بيانات الاتصال', explanation: 'هذه محاكاة لزائر قام بمسح رمز QR المهني. اختر بيانات وهمية لإرسالها. لن يتم إرسال أي رسالة حقيقية.', permission: 'أوافق على إرسال هذه البيانات إلى المهني للتواصل معي بشأن طلبي.', missingConsent: 'موافقتك ضرورية.', send: 'إرسال (محاكاة)', sent: 'تم استلام طلب تجريبي في دليل الاتصال المهني.', inbox: 'جهات الاتصال الجديدة', review: 'مراجعة وإضافة', refuse: 'رفض', reject: 'هل تريد رفض هذا الطلب التجريبي؟', noRequests: 'لا توجد طلبات في الانتظار.', label: 'بيانات مستلمة عبر QR (محاكاة). تحقق منها قبل الحفظ.', note: 'لا تعني مشاركة البيانات الموافقة على الرسائل الإعلانية.', later: 'سيتم ربط الإرسال الحقيقي عبر QR والحفظ الآمن بعد التحقق من هذا المسار.' }
} as const;
const transferTranslations = {
  fr: { open: 'Importer CSV', vcard: 'Vers mon téléphone (.vcf)', heading: 'Importer un fichier de contacts', help: 'CSV UTF-8 avec en-têtes, séparé par virgules, points-virgules ou tabulations. Maximum 2 Mo et 5 000 contacts. Utilisez uniquement des données fictives dans cet aperçu.', file: 'Choisir un fichier CSV', mapping: 'Vérifier la correspondance des colonnes', ignore: 'Ne pas importer', first: 'Prénom', last: 'Nom', defaultKind: 'Catégorie par défaut', valid: 'Prêts', duplicate: 'Doublons ignorés', invalid: 'À corriger', chosen: 'Sélectionnés', line: 'Ligne', confirm: 'Importer les contacts sélectionnés', done: 'Contacts ajoutés', encoding: 'Enregistrez le fichier au format CSV UTF-8.', limit: 'Fichier trop volumineux (2 Mo, 5 000 lignes de contacts, 100 colonnes maximum).', format: 'Le format CSV est illisible. Vérifiez le séparateur, les guillemets et les en-têtes.', empty: 'Aucun contact à importer.', read: 'Lecture du fichier…', readError: 'Impossible de lire le fichier.', selectAll: 'Tout sélectionner', deselect: 'Tout désélectionner', prev: 'Précédent', next: 'Suivant', columns: 'Nombre de colonnes différent des en-têtes', required: 'Nom ou entreprise et téléphone ou e-mail requis', email: 'E-mail invalide', phone: 'Téléphone invalide', length: 'Champ trop long', date: 'Date attendue : AAAA-MM-JJ', safe: 'Les doublons et les lignes incorrectes ne sont pas importés. Aucune fiche existante n’est écrasée.', private: 'La vCard contient uniquement les coordonnées de tous vos contacts, sans notes ni dates de relance. Ouvrez le fichier sur votre téléphone pour l’importer.' },
  en: { open: 'Import CSV', vcard: 'To my phone (.vcf)', heading: 'Import a contact file', help: 'UTF-8 CSV with headers, comma, semicolon or tab separated. Up to 2 MB and 5,000 contacts. Use fictional data only in this preview.', file: 'Choose CSV file', mapping: 'Review column mapping', ignore: 'Do not import', first: 'First name', last: 'Last name', defaultKind: 'Default category', valid: 'Ready', duplicate: 'Skipped duplicates', invalid: 'Needs correction', chosen: 'Selected', line: 'Row', confirm: 'Import selected contacts', done: 'Contacts added', encoding: 'Save the file as UTF-8 CSV.', limit: 'File too large (up to 2 MB, 5,000 contact rows, 100 columns).', format: 'Unreadable CSV. Check the delimiter, quotes and headers.', empty: 'No contacts to import.', read: 'Reading file…', readError: 'Unable to read the file.', selectAll: 'Select all', deselect: 'Clear selection', prev: 'Previous', next: 'Next', columns: 'Column count does not match headers', required: 'Name or company and phone or email required', email: 'Invalid email', phone: 'Invalid phone', length: 'Field too long', date: 'Expected date: YYYY-MM-DD', safe: 'Duplicates and invalid rows are skipped. Existing contacts are never overwritten.', private: 'The vCard contains only contact details, without notes or follow-up dates. Open it on your phone to import.' },
  ar: { open: 'استيراد CSV', vcard: 'إلى هاتفي (.vcf)', heading: 'استيراد ملف جهات الاتصال', help: 'ملف CSV بترميز UTF-8 مع رؤوس الأعمدة، مفصول بفاصلة أو فاصلة منقوطة أو علامة تبويب. حتى 2 ميغابايت و5000 جهة اتصال. استخدم بيانات وهمية فقط.', file: 'اختيار ملف CSV', mapping: 'مراجعة مطابقة الأعمدة', ignore: 'عدم الاستيراد', first: 'الاسم', last: 'اللقب', defaultKind: 'الفئة الافتراضية', valid: 'جاهزة', duplicate: 'مكررات مستبعدة', invalid: 'تحتاج إلى تصحيح', chosen: 'محددة', line: 'السطر', confirm: 'استيراد جهات الاتصال المحددة', done: 'تمت إضافة جهات الاتصال', encoding: 'احفظ الملف بصيغة CSV بترميز UTF-8.', limit: 'الملف كبير جدًا (2 ميغابايت و5000 جهة اتصال و100 عمود كحد أقصى).', format: 'تعذرت قراءة CSV. تحقق من الفواصل وعلامات الاقتباس والرؤوس.', empty: 'لا توجد جهات اتصال للاستيراد.', read: 'جارٍ قراءة الملف…', readError: 'تعذرت قراءة الملف.', selectAll: 'تحديد الكل', deselect: 'إلغاء التحديد', prev: 'السابق', next: 'التالي', columns: 'عدد الأعمدة غير مطابق للرؤوس', required: 'الاسم أو الشركة والهاتف أو البريد الإلكتروني مطلوب', email: 'بريد إلكتروني غير صالح', phone: 'هاتف غير صالح', length: 'الحقل طويل جدًا', date: 'صيغة التاريخ المطلوبة YYYY-MM-DD', safe: 'يتم استبعاد المكررات والأسطر غير الصالحة. لا يتم استبدال جهات الاتصال الموجودة.', private: 'يحتوي ملف vCard على بيانات الاتصال فقط، دون الملاحظات أو تواريخ المتابعة. افتح الملف على هاتفك لاستيراده.' }
} as const;
const fixtures: Contact[] = [
  { ...empty, id: 'demo-1', name: 'Client Démo A', email: 'client-a@example.test', kind: 'client' },
  { ...empty, id: 'demo-2', name: 'Prospect Démo B', email: 'prospect-b@example.test', kind: 'prospect' },
  { ...empty, id: 'demo-3', company: 'Partenaire Démo C', email: 'partenaire-c@example.test', kind: 'partner' }
];
const normalize = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const phoneKey = (v: string) => v.replace(/[^\d+]/g, '').replace(/^00/, '+');
const csvCell = (value: string) => '"' + (/^[\s]*[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';

const liveTranslations = {
  fr: { notice: 'Carnet privé de votre établissement. Les contacts sont conservés dans votre compte professionnel. N’ajoutez que des informations nécessaires à votre relation professionnelle.', readOnly: 'Les ajouts et modifications sont suspendus. Vous pouvez encore consulter, exporter et supprimer vos contacts.', help: 'CSV UTF-8 avec en-têtes : virgules, points-virgules ou tabulations. Maximum 2 Mo et 5 000 contacts par fichier. Importez uniquement des données que vous êtes autorisé à traiter.', confirm: 'Supprimer définitivement ce contact de votre carnet ?', failed: 'Opération non confirmée. Actualisez le carnet avant de réessayer.', duplicate: 'Ce numéro ou cet e-mail est déjà utilisé dans votre carnet. Vérifiez le contact existant.', waiting: 'Enregistrement en cours…', later: 'La réception des demandes est préparée. L’envoi public depuis le QR n’est pas encore activé.' },
  en: { notice: 'Private address book for your business. Contacts are stored in your professional account. Only enter information needed for your business relationship.', readOnly: 'New contacts and edits are paused. You can still view, export and delete your contacts.', help: 'UTF-8 CSV with headers: commas, semicolons or tabs. Up to 2 MB and 5,000 contacts per file. Only import data you are entitled to process.', confirm: 'Permanently remove this contact from your address book?', failed: 'Operation not confirmed. Refresh the address book before retrying.', duplicate: 'This phone number or email is already in your address book. Check the existing contact.', waiting: 'Saving…', later: 'Incoming requests are prepared. Public QR submissions are not active yet.' },
  ar: { notice: 'دليل خاص بمؤسستك. تُحفظ جهات الاتصال في حسابك المهني. أضف فقط المعلومات الضرورية لعلاقتك المهنية.', readOnly: 'تم تعليق الإضافة والتعديل. يمكنك الاطلاع على جهات الاتصال وتصديرها وحذفها.', help: 'ملف CSV بترميز UTF-8 مع رؤوس الأعمدة، مفصول بفاصلة أو فاصلة منقوطة أو علامة تبويب. حتى 2 ميغابايت و5000 جهة اتصال لكل ملف. استورد فقط البيانات التي يحق لك معالجتها.', confirm: 'هل تريد حذف جهة الاتصال نهائيًا من دليلك؟', failed: 'لم يتم تأكيد العملية. حدّث الدليل قبل إعادة المحاولة.', duplicate: 'رقم الهاتف أو البريد الإلكتروني موجود بالفعل في دليلك. تحقق من جهة الاتصال الموجودة.', waiting: 'جارٍ الحفظ…', later: 'تم إعداد استقبال الطلبات. لم يتم تفعيل الإرسال العام عبر QR بعد.' }
} as const;

export default function BusinessConnectPreview({ brand = 'Dalil Tounes', live, initialLanguage = 'fr' }: { brand?: 'Dalil Tounes' | 'Lienora France'; live?: LiveContactBook; initialLanguage?: Language }) {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [demoContacts, setContacts] = useState<Contact[]>(()=>live ? [] : fixtures);
  const contacts = live?.contacts ?? demoContacts;
  const writable = live?.writable ?? true;
  const busy = live?.busy ?? false;
  const l = liveTranslations[language];
  const [liveError,setLiveError] = useState('');
  const [query, setQuery] = useState('');
  const [contactPage,setContactPage]=useState(0);
  const [filter, setFilter] = useState<Kind | 'all'>('all');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [duplicate, setDuplicate] = useState(false);
  const [share, setShare] = useState<ShareDraft | null>(null);
  const [consent, setConsent] = useState(false);
  const [shareError, setShareError] = useState('');
  const [shareMessage, setShareMessage] = useState('');
  const [incoming, setIncoming] = useState<Incoming[]>([]);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const t = translations[language];
  const q = shareTranslations[language];
  const tr = transferTranslations[language];
  const [importOpen, setImportOpen] = useState(false);
  const [csv, setCsv] = useState<ContactCsv | null>(null);
  const [columns, setColumns] = useState<TransferColumns | null>(null);
  const [importKind, setImportKind] = useState<Kind>('client');
  const [excluded, setExcluded] = useState<Set<number>>(() => new Set());
  const [importPage, setImportPage] = useState(0);
  const [importError, setImportError] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const fileRequest = useRef(0);

  const [scanOpen,setScanOpen]=useState(false);
  const [scanText,setScanText]=useState('');
  const [scanMessage,setScanMessage]=useState('');
  const [cameraOn,setCameraOn]=useState(false);
  const videoRef=useRef<HTMLVideoElement>(null);
  const scanSession=useRef<{generation:number;stream:MediaStream|null;timer:number|null}>({generation:0,stream:null,timer:null});
  const sc=scanCopy[language];
  const stopCamera=()=>{
    const active=scanSession.current;
    active.generation++;
    if(active.timer!==null)window.clearTimeout(active.timer);
    active.timer=null;
    active.stream?.getTracks().forEach(track=>track.stop());
    active.stream=null;
    if(videoRef.current)videoRef.current.srcObject=null;
    setCameraOn(false);
  };
  useEffect(()=>{
    const active=scanSession.current;
    return()=>{active.generation++;if(active.timer!==null)window.clearTimeout(active.timer);active.stream?.getTracks().forEach(track=>track.stop());active.stream=null;};
  },[]);
  useEffect(()=>{
    if(writable&&!busy)return;
    const active=scanSession.current;
    active.generation++;
    if(active.timer!==null)window.clearTimeout(active.timer);
    active.timer=null;active.stream?.getTracks().forEach(track=>track.stop());active.stream=null;
    if(videoRef.current)videoRef.current.srcObject=null;
    setCameraOn(false);setScanOpen(false);
  },[writable,busy]);

  const transferRows = useMemo(() => csv && columns ? prepareContactImport(csv, columns, contacts, importKind) : [], [csv, columns, contacts, importKind]);
  const readyRows = transferRows.filter(row => row.status === 'valid');
  const selectedRows = readyRows.filter(row => !excluded.has(row.rowNumber));
  const pages = Math.max(1, Math.ceil(transferRows.length / 20));
  const currentPage = Math.min(importPage, pages - 1);
  const transferFields: {key:keyof TransferColumns;label:string}[] = [{key:'name',label:t.name},{key:'first',label:tr.first},{key:'last',label:tr.last},{key:'company',label:t.company},{key:'phone',label:t.phone},{key:'email',label:t.email},{key:'kind',label:t.kind},{key:'note',label:t.note},{key:'followUp',label:t.followUp}];
  const readImport = async (file?: File) => {
    const request = ++fileRequest.current;
    setCsv(null); setColumns(null); setExcluded(new Set()); setImportPage(0); setImportError(''); setImportedCount(null); setImportBusy(false);
    if (!file) return;
    if (file.size > 2_000_000) { setImportError('limit'); return; }
    setImportBusy(true);
    try {
      const data = parseContactCsv(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
      if (fileRequest.current !== request) return;
      setCsv(data); setColumns(guessContactColumns(data.headers));
    } catch (err) {
      if (fileRequest.current !== request) return;
      const code = err instanceof Error ? err.message : '';
      setImportError(['encoding','limit','format','empty'].includes(code) ? code : err instanceof TypeError ? 'encoding' : 'readError');
    } finally { if (fileRequest.current === request) setImportBusy(false); }
  };
  const closeImport = () => { ++fileRequest.current; setImportOpen(false); setCsv(null); setColumns(null); setExcluded(new Set()); setImportBusy(false); setImportError(''); };
  const applyImport = async () => {
    if (!csv || !columns || !selectedRows.length || importBusy || busy || !writable) return;
    const added = selectedRows.map(row => ({...row.draft,id:crypto.randomUUID()}));
    setLiveError('');
    if (live) {
      try { await live.importContacts(added); }
      catch (err) { setLiveError(err instanceof Error && err.message==='duplicate' ? l.duplicate : l.failed); return; }
    } else setContacts(current => {
      const eligible = new Set(prepareContactImport(csv, columns, current, importKind).filter(row => row.status === 'valid' && !excluded.has(row.rowNumber)).map(row=>row.rowNumber));
      return [...current,...added.filter((_,index)=>eligible.has(selectedRows[index].rowNumber))];
    });
    setFilter('all'); setQuery(''); setImportedCount(added.length); closeImport();
  };
  const exportVCard = () => {
    if (!contacts.length) return;
    const url = URL.createObjectURL(new Blob([makeContactVCard(contacts)],{type:'text/vcard;charset=utf-8'}));
    const a = document.createElement('a'); a.href=url; a.download=live ? 'business-connect-contacts.vcf' : 'business-connect-contacts-demo.vcf'; document.body.appendChild(a); a.click(); a.remove(); window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const visible = contacts.filter(c => (filter === 'all' || c.kind === filter) && normalize([c.name, c.company, c.phone, c.email].join(' ')).includes(normalize(query)));
  const contactPages=Math.max(1,Math.ceil(visible.length/10));
  const shownContactPage=Math.min(contactPage,contactPages-1);
  const start = (contact?: Contact) => {
    if (!writable || busy) return;
    stopCamera();setScanOpen(false);
    setLiveError(''); setReviewing(null);
    setShare(null);
    setEditing(contact?.id ?? null);
    setDraft(contact ? { name: contact.name, company: contact.company, phone: contact.phone, email: contact.email, kind: contact.kind, note: contact.note, followUp: contact.followUp } : { ...empty });
    setError(''); setDuplicate(false);
  };

  const fillScanned=(fields:ScannedFields)=>{
    if(!writable||busy)return;
    stopCamera();closeImport();setScanOpen(false);setScanText('');
    start();setDraft({...empty,...fields,kind:'prospect'});
    setScanMessage(fields.note?sc.link:sc.check);
  };
  const decodeScanned=(value:string)=>{
    const fields=readContactQR(value);
    if(!fields){setScanMessage(sc.invalid);return;}
    fillScanned(fields);
  };
  const activateCamera=async()=>{
    stopCamera();setScanMessage('');
    const active=scanSession.current,generation=active.generation;
    const Detector=(window as Window & {BarcodeDetector?:NativeDetector}).BarcodeDetector;
    if(!Detector||!navigator.mediaDevices?.getUserMedia){setScanMessage(sc.unsupported);return;}
    try{
      const detector=new Detector({formats:['qr_code']});
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(active.generation!==generation||!videoRef.current){stream.getTracks().forEach(track=>track.stop());return;}
      active.stream=stream;videoRef.current.srcObject=stream;setCameraOn(true);
      await videoRef.current.play();
      const tick=async()=>{
        if(active.generation!==generation||!videoRef.current)return;
        try{
          const values=await detector.detect(videoRef.current);
          if(active.generation!==generation)return;
          if(values[0]?.rawValue){stopCamera();setScanText(values[0].rawValue.slice(0,12000));decodeScanned(values[0].rawValue);return;}
          active.timer=window.setTimeout(()=>void tick(),250);
        }catch{if(active.generation===generation){stopCamera();setScanMessage(sc.unsupported);}}
      };
      void tick();
    }catch{if(active.generation===generation){stopCamera();setScanMessage(sc.unsupported);}}
  };
  const pickPhoneContact=async()=>{
    stopCamera();setScanMessage('');
    const generation=scanSession.current.generation;
    const picker=(navigator as Navigator & {contacts?:NativeContacts}).contacts;
    if(!picker){setScanMessage(sc.unsupported);return;}
    try{
      const [person]=await picker.select(['name','tel','email'],{multiple:false});
      if(!person||scanSession.current.generation!==generation)return;
      fillScanned({name:(person.name?.[0]||'').slice(0,150),company:'',phone:(person.tel?.[0]||'').slice(0,150),email:(person.email?.[0]||'').slice(0,254),note:''});
    }catch{if(scanSession.current.generation===generation)setScanMessage(sc.unsupported);}
  };

  const change = <K extends keyof Draft,>(key: K, value: Draft[K]) => {
    setDraft(d => d ? { ...d, [key]: value } : d);
    setDuplicate(false); setError('');
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || busy || !writable) return;
    setLiveError('');
    const clean = { ...draft, name: draft.name.trim(), company: draft.company.trim(), phone: draft.phone.trim(), email: draft.email.trim(), note: draft.note.trim() };
    if ((!clean.name && !clean.company) || (!clean.phone && !clean.email)) { setError(t.required); return; }
    if (clean.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) { setError(t.invalidEmail); return; }
    const match = contacts.some(c => c.id !== editing && ((clean.email && normalize(c.email) === normalize(clean.email)) || (phoneKey(clean.phone) && phoneKey(c.phone) === phoneKey(clean.phone))));
    if (match && live) { setError(l.duplicate); return; }
    if (match && !duplicate) { setDuplicate(true); setError(t.duplicate); return; }
    const contact = { ...clean, id: editing || crypto.randomUUID() };
    if (live) {
      try { await live.save(contact,Boolean(editing)); }
      catch (err) { setError(err instanceof Error && err.message==='duplicate' ? l.duplicate : l.failed); return; }
    } else setContacts(current => editing ? current.map(c => c.id === editing ? contact : c) : [...current, contact]);
    if (reviewing) setIncoming(current => current.filter(x => x.id !== reviewing));
    setReviewing(null);
    setFilter('all'); setQuery('');
    setDraft(null); setError(''); setDuplicate(false);setScanMessage('');
  };
  const submitShare = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!share) return;
    const clean = { name: share.name.trim(), company: share.company.trim(), phone: share.phone.trim(), email: share.email.trim() };
    if ((!clean.name && !clean.company) || (!clean.phone && !clean.email)) { setShareError(t.required); return; }
    if (clean.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) { setShareError(t.invalidEmail); return; }
    if (!consent) { setShareError(q.missingConsent); return; }
    setIncoming(current => [...current, { ...clean, id: crypto.randomUUID() }]);
    setShare(null); setConsent(false); setShareError(''); setShareMessage(q.sent);
  };
  const review = (request: Incoming) => {
    setShare(null); setEditing(null); setReviewing(request.id); setDuplicate(false); setError('');
    setDraft({ ...empty, name: request.name, company: request.company, phone: request.phone, email: request.email, kind: 'prospect' });
  };
  const removeContact = async (id:string) => {
    if (busy || !window.confirm(live ? l.confirm : t.confirm)) return;
    setLiveError('');
    if (live) {
      try { await live.remove(id); }
      catch { setLiveError(l.failed); return; }
    } else setContacts(current => current.filter(c => c.id !== id));
    if (editing===id) { setDraft(null); setEditing(null); }
  };
  const exportCsv = () => {
    const rows = [[t.name, t.company, t.phone, t.email, t.kind, t.note, t.followUp], ...contacts.map(c => [c.name, c.company, c.phone, c.email, t[c.kind], c.note, c.followUp])];
    const blob = new Blob(['\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = live ? 'business-connect-contacts.csv' : 'business-connect-demo.csv';
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className={`bc-preview${live?' bc-live':''}`} lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}>
    {!live && <header><span>{brand}</span><h1>Business Connect</h1><p>{t.title}</p></header>}
    <p className="bc-notice">{live ? l.notice : t.notice}</p>
    {live && !writable && <p className="bc-notice">{l.readOnly}</p>}
    {busy && <p role="status">{l.waiting}</p>}
    {liveError && <p className="bc-error" role="alert">{liveError}</p>}
    <fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
    <div className="bc-row"><label>{t.language}<select value={language} onChange={e => { setLanguage(e.target.value as Language); setError(''); setDuplicate(false); setShareError(''); setShareMessage(''); }}><option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option></select></label></div>
    <div className="bc-row">{writable && <button type="button" className="bc-primary" onClick={() => {stopCamera();setScanOpen(false);setScanMessage('');start();}}>{t.add}</button>}{writable && <button type="button" onClick={()=>{stopCamera();closeImport();setDraft(null);setShare(null);setReviewing(null);setScanMessage('');setScanOpen(v=>!v);}}>{sc.open}</button>}{writable && live && <button type="button" onClick={()=>void pickPhoneContact()}>{sc.pick}</button>}{!live && <button type="button" onClick={() => { setDraft(null); setReviewing(null); setShare({ ...emptyShare }); setConsent(false); setShareError(''); setShareMessage(''); }}>{q.open}</button>}</div>

    {scanMessage && <p className="bc-notice" role="status">{scanMessage}</p>}
    {writable && scanOpen && <article aria-label={sc.open}>
      <p className="bc-meta">{sc.help}</p>
      <video ref={videoRef} muted playsInline style={{display:cameraOn?'block':'none',width:'100%',maxHeight:240,objectFit:'contain'}} />
      <div className="bc-row"><button type="button" onClick={()=>cameraOn?stopCamera():void activateCamera()}>{cameraOn?sc.stop:sc.camera}</button></div>
      <label>{sc.paste}<textarea maxLength={12000} value={scanText} onChange={e=>setScanText(e.target.value)}/></label>
      <div className="bc-row"><button type="button" className="bc-primary" disabled={!scanText.trim()} onClick={()=>decodeScanned(scanText)}>{sc.review}</button><button type="button" onClick={()=>{stopCamera();setScanOpen(false);setScanText('');setScanMessage('');}}>{t.cancel}</button></div>
    </article>}
    <details className="bc-tools"><summary>{language==='ar'?'استيراد وتصدير':language==='en'?'Import and export':'Import et export'}</summary>
      <div className="bc-row"><button type="button" disabled={!contacts.length} onClick={exportCsv}>{t.export}</button>{writable && <button type="button" onClick={()=>{stopCamera();setScanOpen(false);setScanMessage('');setImportOpen(true);setImportedCount(null);setDraft(null);setReviewing(null);setShare(null);}}>{tr.open}</button>}<button type="button" disabled={!contacts.length} onClick={exportVCard}>{tr.vcard}</button></div>
      <p className="bc-meta">{tr.private}</p>
    </details>
    {importedCount !== null && <p className="bc-notice" role="status">{tr.done} : {importedCount}</p>}
    {writable && importOpen && <article aria-label={tr.heading}>
      <h2>{tr.heading}</h2><p className="bc-notice">{live ? l.help : tr.help}</p>
      <label>{tr.file}<input type="file" accept=".csv,text/csv,text/plain" disabled={importBusy} onChange={event=>void readImport(event.target.files?.[0])}/></label>
      {importBusy && <p role="status">{tr.read}</p>}
      {importError && <p role="alert" className="bc-error">{tr[importError as keyof typeof tr] || tr.readError}</p>}
      {csv && columns && <>
        <details open><summary>{tr.mapping}</summary><div className="bc-grid">
          {transferFields.map(field=><label key={field.key}>{field.label}<select value={columns[field.key]} onChange={event=>{const index=Number(event.target.value);setColumns(current=>{if(!current)return current;const next={...current};if(index>=0)for(const key of Object.keys(next) as (keyof TransferColumns)[])if(next[key]===index)next[key]=-1;next[field.key]=index;return next;});setExcluded(new Set());setImportPage(0);}}><option value={-1}>{tr.ignore}</option>{csv.headers.map((header,index)=><option key={index} value={index}>{header || String(index+1)}</option>)}</select></label>)}
          <label>{tr.defaultKind}<select value={importKind} onChange={event=>{setImportKind(event.target.value as Kind);setExcluded(new Set());}}>{kinds.map(k=><option key={k} value={k}>{t[k]}</option>)}</select></label>
        </div></details>
        <p className="bc-notice">{tr.safe}</p>
        <p className="bc-meta" role="status">{tr.valid} : {readyRows.length} · {tr.duplicate} : {transferRows.filter(row=>row.status==='duplicate').length} · {tr.invalid} : {transferRows.filter(row=>row.status==='invalid').length} · {tr.chosen} : {selectedRows.length}</p>
        <div className="bc-row"><button type="button" onClick={()=>setExcluded(new Set())}>{tr.selectAll}</button><button type="button" onClick={()=>setExcluded(new Set(readyRows.map(row=>row.rowNumber)))}>{tr.deselect}</button></div>
        {transferRows.slice(currentPage*20,currentPage*20+20).map(row=><div key={row.rowNumber} className="bc-import-row">
          {row.status==='valid' ? <label className="bc-consent"><input type="checkbox" checked={!excluded.has(row.rowNumber)} onChange={event=>{const checked=event.target.checked;setExcluded(current=>{const next=new Set(current);if(checked)next.delete(row.rowNumber);else next.add(row.rowNumber);return next;});}}/>{tr.line} {row.rowNumber} — {row.draft.name||row.draft.company}</label> : <strong>{tr.line} {row.rowNumber} — {row.draft.name||row.draft.company||'—'}</strong>}
          <p className="bc-meta" dir="auto">{[row.draft.phone,row.draft.email].filter(Boolean).join(' · ')}</p>
          {row.status!=='valid' && <p className="bc-error">{tr[row.reason as keyof typeof tr] || tr.invalid}</p>}
        </div>)}
        <div className="bc-row"><button type="button" disabled={currentPage===0} onClick={()=>setImportPage(currentPage-1)}>{tr.prev}</button><span>{currentPage+1}/{pages}</span><button type="button" disabled={currentPage>=pages-1} onClick={()=>setImportPage(currentPage+1)}>{tr.next}</button></div>
        <button type="button" className="bc-primary" disabled={!selectedRows.length} onClick={applyImport}>{tr.confirm} ({selectedRows.length})</button>
      </>}
      <div className="bc-row"><button type="button" onClick={closeImport}>{t.cancel}</button></div>
    </article>}
    {!live && share && <form onSubmit={submitShare} aria-label={q.heading}>
      <h2>{q.heading}</h2><p className="bc-notice">{q.explanation}</p>
      <div className="bc-grid">
        {(['name', 'company', 'phone', 'email'] as const).map(key => <label key={key}>{t[key]}<input maxLength={key === 'email' ? 254 : 150} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} autoComplete="off" value={share[key]} onChange={e => { setShare(current => current ? { ...current, [key]: e.target.value } : current); setConsent(false); setShareError(''); }} /></label>)}
      </div>
      <label className="bc-consent"><input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setShareError(''); }} />{q.permission}</label><p className="bc-meta">{q.note}</p>
      {shareError && <p role="alert" className="bc-error">{shareError}</p>}
      <div className="bc-row"><button type="submit" className="bc-primary">{q.send}</button><button type="button" onClick={() => { setShare(null); setConsent(false); }}>{t.cancel}</button></div>
    </form>}
    {!live && shareMessage && <p role="status" className="bc-notice">{shareMessage}</p>}
    {!live && <div className="bc-foot"><h2>{q.inbox} ({incoming.length})</h2>
      {!incoming.length && <p className="bc-meta">{q.noRequests}</p>}
      {incoming.map(request => <article key={request.id}><strong>{request.name || request.company}</strong>{request.name && request.company && <p>{request.company}</p>}{request.phone && <span dir="ltr">{request.phone}</span>}{request.email && <span dir="ltr">{request.email}</span>}<div className="bc-row"><button type="button" onClick={() => review(request)}>{q.review}</button><button type="button" onClick={() => { if (window.confirm(q.reject)) { setIncoming(current => current.filter(x => x.id !== request.id)); if (reviewing === request.id) { setDraft(null); setReviewing(null); } } }}>{q.refuse}</button></div></article>)}
    </div>}
    {writable && draft && <form onSubmit={save} aria-label={editing ? t.edit : t.add}>
      <h2>{editing ? t.edit : t.add}</h2>{reviewing && <p className="bc-notice">{q.label}</p>}
      <div className="bc-grid">
        {(['name', 'company', 'phone', 'email', 'followUp'] as const).map(key => <label key={key}>{t[key]}<input maxLength={key === 'email' ? 254 : 150} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : key === 'followUp' ? 'date' : 'text'} value={draft[key]} onChange={e => change(key, e.target.value)} /></label>)}
        <label>{t.kind}<select value={draft.kind} onChange={e => change('kind', e.target.value as Kind)}>{kinds.map(k => <option key={k} value={k}>{t[k]}</option>)}</select></label>
      </div>
      <label>{t.note}<textarea aria-label={t.note} maxLength={2000} value={draft.note} onChange={e => change('note', e.target.value)} /></label>
      {error && <p role="alert" className="bc-error">{error}</p>}
      <div className="bc-row"><button className="bc-primary" type="submit">{duplicate ? t.proceed : t.save}</button><button type="button" onClick={() => { setDraft(null); setReviewing(null);setScanMessage(''); }}>{t.cancel}</button></div>
    </form>}
    <div className="bc-row"><label>{t.search}<input type="search" value={query} onChange={e => {setQuery(e.target.value);setContactPage(0);}} /></label></div>
    <div className="bc-row" role="group" aria-label={t.kind}>{(['all', ...kinds] as const).map(k => <button key={k} type="button" aria-pressed={filter === k} onClick={() => {setFilter(k);setContactPage(0);}}>{t[k]} ({k === 'all' ? contacts.length : contacts.filter(c => c.kind === k).length})</button>)}</div>
    <p role="status" className="bc-meta">{visible.length} {t.count}</p>
    {!visible.length && <p>{t.none}</p>}
    {visible.slice(shownContactPage*10,shownContactPage*10+10).map(c => <article key={c.id} className="bc-contact-row"><strong>{c.name || c.company}</strong>{c.name && c.company && <p>{c.company}</p>}<p className="bc-meta">{t[c.kind]}</p>{c.phone && <span dir="ltr">{c.phone}</span>}{c.email && <span dir="ltr">{c.email}</span>}{c.note && <p className="bc-note">{c.note}</p>}{c.followUp && <p className="bc-meta">{t.followUp} : {c.followUp}</p>}<div className="bc-contact-actions">{writable && <button type="button" onClick={() => start(c)}>{t.edit}</button>}<button type="button" onClick={() => void removeContact(c.id)}>{t.remove}</button></div></article>)}
    {contactPages>1 && <div className="bc-row"><button type="button" disabled={shownContactPage===0} onClick={()=>setContactPage(shownContactPage-1)}>{tr.prev}</button><span className="bc-meta">{shownContactPage+1}/{contactPages}</span><button type="button" disabled={shownContactPage+1>=contactPages} onClick={()=>setContactPage(shownContactPage+1)}>{tr.next}</button></div>}
    <div className="bc-foot"><strong>{t.qr}</strong><p>{live ? l.later : q.later}</p></div>
    </fieldset>
  </section>;
}
