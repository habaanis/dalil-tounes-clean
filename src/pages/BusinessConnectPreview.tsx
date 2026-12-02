import { useState } from 'react';
import type { FormEvent } from 'react';

type Kind = 'client' | 'prospect' | 'partner' | 'supplier';
type Language = 'fr' | 'en' | 'ar';
type Contact = { id: string; name: string; company: string; phone: string; email: string; kind: Kind; note: string; followUp: string };
type Draft = Omit<Contact, 'id'>;
type ShareDraft = Pick<Draft, 'name' | 'company' | 'phone' | 'email'>;
type Incoming = ShareDraft & { id: string };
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
const fixtures: Contact[] = [
  { ...empty, id: 'demo-1', name: 'Client Démo A', email: 'client-a@example.test', kind: 'client' },
  { ...empty, id: 'demo-2', name: 'Prospect Démo B', email: 'prospect-b@example.test', kind: 'prospect' },
  { ...empty, id: 'demo-3', company: 'Partenaire Démo C', email: 'partenaire-c@example.test', kind: 'partner' }
];
const normalize = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const phoneKey = (v: string) => v.replace(/[^\d+]/g, '').replace(/^00/, '+');
const csvCell = (value: string) => '"' + (/^[\s]*[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';

export default function BusinessConnectPreview({ brand = 'Dalil Tounes' }: { brand?: 'Dalil Tounes' | 'Lienora France' }) {
  const [language, setLanguage] = useState<Language>('fr');
  const [contacts, setContacts] = useState<Contact[]>(fixtures);
  const [query, setQuery] = useState('');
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
  const visible = contacts.filter(c => (filter === 'all' || c.kind === filter) && normalize([c.name, c.company, c.phone, c.email].join(' ')).includes(normalize(query)));
  const start = (contact?: Contact) => {
    setReviewing(null);
    setShare(null);
    setEditing(contact?.id ?? null);
    setDraft(contact ? { name: contact.name, company: contact.company, phone: contact.phone, email: contact.email, kind: contact.kind, note: contact.note, followUp: contact.followUp } : { ...empty });
    setError(''); setDuplicate(false);
  };
  const change = <K extends keyof Draft,>(key: K, value: Draft[K]) => {
    setDraft(d => d ? { ...d, [key]: value } : d);
    setDuplicate(false); setError('');
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    const clean = { ...draft, name: draft.name.trim(), company: draft.company.trim(), phone: draft.phone.trim(), email: draft.email.trim(), note: draft.note.trim() };
    if ((!clean.name && !clean.company) || (!clean.phone && !clean.email)) { setError(t.required); return; }
    if (clean.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) { setError(t.invalidEmail); return; }
    const match = contacts.some(c => c.id !== editing && ((clean.email && normalize(c.email) === normalize(clean.email)) || (phoneKey(clean.phone) && phoneKey(c.phone) === phoneKey(clean.phone))));
    if (match && !duplicate) { setDuplicate(true); setError(t.duplicate); return; }
    const contact = { ...clean, id: editing || crypto.randomUUID() };
    setContacts(current => editing ? current.map(c => c.id === editing ? contact : c) : [...current, contact]);
    if (reviewing) setIncoming(current => current.filter(x => x.id !== reviewing));
    setReviewing(null);
    setFilter('all'); setQuery('');
    setDraft(null); setError(''); setDuplicate(false);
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
  const exportCsv = () => {
    const rows = [[t.name, t.company, t.phone, t.email, t.kind, t.note, t.followUp], ...contacts.map(c => [c.name, c.company, c.phone, c.email, t[c.kind], c.note, c.followUp])];
    const blob = new Blob(['\uFEFF' + rows.map(row => row.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'business-connect-demo.csv';
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="bc-preview" lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}>
    <style>{`
      .bc-preview{box-sizing:border-box;max-width:760px;margin:20px auto;padding:16px;color:#242b29;background:#faf8f1;border:1px solid #d5c49a;border-radius:20px;font:inherit;line-height:1.45}
      .bc-preview *{box-sizing:border-box}.bc-preview h1,.bc-preview h2,.bc-preview p{margin:0}.bc-preview header{background:#123d32;color:#f4dfb1;padding:20px;border-radius:14px;display:grid;gap:6px}.bc-preview header h1{font-size:clamp(23px,5vw,32px);line-height:1.15}.bc-preview header p{color:#fff;font-size:15px}.bc-preview .bc-notice{margin:12px 0;padding:10px 12px;border:1px solid #d5c49a;border-radius:9px;font-size:13px}.bc-preview label{display:grid;gap:5px;font-weight:600;font-size:13px}.bc-preview input,.bc-preview select,.bc-preview textarea{width:100%;min-width:0;min-height:44px;background:white;color:#242b29;border:1px solid #bcbfb9;border-radius:8px;padding:9px;font:inherit}.bc-preview textarea{min-height:88px}.bc-preview button{min-height:44px;padding:8px 13px;border:1px solid #b9a36d;border-radius:8px;background:#fff;color:#123d32;font:inherit;cursor:pointer;font-weight:600}.bc-preview button.bc-primary,.bc-preview button[aria-pressed=true]{background:#123d32;color:#fff;border-color:#123d32}.bc-preview button:focus-visible,.bc-preview input:focus-visible,.bc-preview select:focus-visible,.bc-preview textarea:focus-visible{outline:3px solid #98762c;outline-offset:2px}.bc-preview .bc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}.bc-preview .bc-row label{flex:1;min-width:170px}.bc-preview .bc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px}.bc-preview form,.bc-preview article{background:#fff;border:1px solid #dfd6bf;border-radius:12px;padding:14px;margin:10px 0}.bc-preview article{overflow-wrap:anywhere;display:grid;gap:4px}.bc-preview .bc-meta{font-size:13px;color:#535d58}.bc-preview .bc-error{color:#9e2929;margin-top:8px}.bc-preview .bc-foot{border-top:1px solid #d5c49a;padding-top:12px;margin-top:18px;font-size:13px}.bc-preview .bc-note{white-space:pre-wrap;font-size:14px}.bc-preview .bc-consent{display:flex;align-items:flex-start;gap:8px;margin:12px 0}.bc-preview .bc-consent input{width:20px;height:20px;min-height:20px;flex-shrink:0;margin:0}
    `}</style>
    <header><span>{brand}</span><h1>Business Connect</h1><p>{t.title}</p></header>
    <p className="bc-notice">{t.notice}</p>
    <div className="bc-row"><label>{t.language}<select value={language} onChange={e => { setLanguage(e.target.value as Language); setError(''); setDuplicate(false); setShareError(''); setShareMessage(''); }}><option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option></select></label></div>
    <div className="bc-row"><button type="button" className="bc-primary" onClick={() => start()}>{t.add}</button><button type="button" onClick={() => { setDraft(null); setReviewing(null); setShare({ ...emptyShare }); setConsent(false); setShareError(''); setShareMessage(''); }}>{q.open}</button><button type="button" onClick={exportCsv}>{t.export}</button></div>
    {share && <form onSubmit={submitShare} aria-label={q.heading}>
      <h2>{q.heading}</h2><p className="bc-notice">{q.explanation}</p>
      <div className="bc-grid">
        {(['name', 'company', 'phone', 'email'] as const).map(key => <label key={key}>{t[key]}<input maxLength={key === 'email' ? 254 : 150} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} autoComplete="off" value={share[key]} onChange={e => { setShare(current => current ? { ...current, [key]: e.target.value } : current); setConsent(false); setShareError(''); }} /></label>)}
      </div>
      <label className="bc-consent"><input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setShareError(''); }} />{q.permission}</label><p className="bc-meta">{q.note}</p>
      {shareError && <p role="alert" className="bc-error">{shareError}</p>}
      <div className="bc-row"><button type="submit" className="bc-primary">{q.send}</button><button type="button" onClick={() => { setShare(null); setConsent(false); }}>{t.cancel}</button></div>
    </form>}
    {shareMessage && <p role="status" className="bc-notice">{shareMessage}</p>}
    <div className="bc-foot"><h2>{q.inbox} ({incoming.length})</h2>
      {!incoming.length && <p className="bc-meta">{q.noRequests}</p>}
      {incoming.map(request => <article key={request.id}><strong>{request.name || request.company}</strong>{request.name && request.company && <p>{request.company}</p>}{request.phone && <span dir="ltr">{request.phone}</span>}{request.email && <span dir="ltr">{request.email}</span>}<div className="bc-row"><button type="button" onClick={() => review(request)}>{q.review}</button><button type="button" onClick={() => { if (window.confirm(q.reject)) { setIncoming(current => current.filter(x => x.id !== request.id)); if (reviewing === request.id) { setDraft(null); setReviewing(null); } } }}>{q.refuse}</button></div></article>)}
    </div>
    {draft && <form onSubmit={save} aria-label={editing ? t.edit : t.add}>
      <h2>{editing ? t.edit : t.add}</h2>{reviewing && <p className="bc-notice">{q.label}</p>}
      <div className="bc-grid">
        {(['name', 'company', 'phone', 'email', 'followUp'] as const).map(key => <label key={key}>{t[key]}<input maxLength={key === 'email' ? 254 : 150} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : key === 'followUp' ? 'date' : 'text'} value={draft[key]} onChange={e => change(key, e.target.value)} /></label>)}
        <label>{t.kind}<select value={draft.kind} onChange={e => change('kind', e.target.value as Kind)}>{kinds.map(k => <option key={k} value={k}>{t[k]}</option>)}</select></label>
      </div>
      <label>{t.note}<textarea maxLength={2000} value={draft.note} onChange={e => change('note', e.target.value)} /></label>
      {error && <p role="alert" className="bc-error">{error}</p>}
      <div className="bc-row"><button className="bc-primary" type="submit">{duplicate ? t.proceed : t.save}</button><button type="button" onClick={() => { setDraft(null); setReviewing(null); }}>{t.cancel}</button></div>
    </form>}
    <div className="bc-row"><label>{t.search}<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label></div>
    <div className="bc-row" role="group" aria-label={t.kind}>{(['all', ...kinds] as const).map(k => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}>{t[k]} ({k === 'all' ? contacts.length : contacts.filter(c => c.kind === k).length})</button>)}</div>
    <p role="status" className="bc-meta">{visible.length} {t.count}</p>
    {!visible.length && <p>{t.none}</p>}
    {visible.map(c => <article key={c.id}><strong>{c.name || c.company}</strong>{c.name && c.company && <p>{c.company}</p>}<p className="bc-meta">{t[c.kind]}</p>{c.phone && <span dir="ltr">{c.phone}</span>}{c.email && <span dir="ltr">{c.email}</span>}{c.note && <p className="bc-note">{c.note}</p>}{c.followUp && <p className="bc-meta">{t.followUp} : {c.followUp}</p>}<div className="bc-row"><button type="button" onClick={() => start(c)}>{t.edit}</button><button type="button" onClick={() => { if (window.confirm(t.confirm)) { setContacts(current => current.filter(x => x.id !== c.id)); if (editing === c.id) setDraft(null); } }}>{t.remove}</button></div></article>)}
    <div className="bc-foot"><strong>{t.qr}</strong><p>{q.later}</p></div>
  </section>;
}
