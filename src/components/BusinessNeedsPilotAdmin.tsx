import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import BusinessNeedForm from './BusinessNeedForm';
import type { PilotNeedInput } from '../lib/businessNeedsPilot.mjs';
import { MAX_UNLOCKS } from '../lib/businessNeedsPilot.mjs';
import { createPilotWorkflow, submitPilotRequest, approvePilotRequest, closePilotRequest, withdrawPilotConsent, unlockPilotRequest, readPilotContact, reportPilotRequest, decidePilotReport, PILOT_SOURCES } from '../lib/businessNeedsPilotWorkflow.mjs';
import type { PilotProfile, PilotSource, PilotTransition } from '../lib/businessNeedsPilotWorkflow.mjs';

const profiles: PilotProfile[] = [
  {id:'demo-a',name:'Coiffure A',categories:['Coiffure'],city:'Mahdia',governorate:'Mahdia',verified:true,optIn:true,active:true},
  {id:'demo-b',name:'Coiffure B',categories:['Coiffure'],city:'Chebba',governorate:'Mahdia',verified:true,optIn:true,active:true},
  {id:'demo-c',name:'Coiffure C',categories:['حلاقة'],city:'Mahdia',governorate:'Mahdia',verified:true,optIn:true,active:true},
  {id:'demo-d',name:'Coiffure D',categories:['Coiffure'],city:'Mahdia',governorate:'Mahdia',verified:true,optIn:true,active:true},
  {id:'demo-e',name:'Traiteur A',categories:['Traiteur'],city:'Sousse',governorate:'Sousse',verified:true,optIn:true,active:true},
  {id:'demo-f',name:'Traiteur B',categories:['تموين'],city:'Sousse',governorate:'Sousse',verified:true,optIn:true,active:true},
  {id:'demo-g',name:'Coiffure sans accord',categories:['Coiffure'],city:'Mahdia',governorate:'Mahdia',verified:true,optIn:false,active:true},
];
const now = () => new Date().toISOString();
const button = 'rounded-lg border border-[#D4AF37]/50 bg-white px-3 py-2 text-sm font-medium text-[#292725] disabled:opacity-40';
const primary = 'rounded-lg bg-[#4A1D43] px-3 py-2 text-sm font-medium text-white disabled:opacity-40';
const field = 'w-full rounded-lg border border-gray-300 bg-white p-2 text-sm';
const reasons = ['confirmed_fraud','invalid_contact','platform_error','quote_refused','no_reply','other'];
const sourceLabels:Record<PilotSource,[string,string]> = {site:['Site','الموقع'],app:['Application','التطبيق'],phone:['Téléphone','الهاتف'],whatsapp:['WhatsApp','واتساب']};
const statusLabels:Record<string,[string,string]> = {
  pending_review:['En attente de validation','في انتظار الموافقة'],published:['Validée','تمت الموافقة'],rejected:['Refusée','مرفوض'],closed:['Clôturée','مغلق'],
  pending:['En attente','قيد المراجعة'],refunded:['Crédit restitué','تم إرجاع الرصيد'],submitted:['Demande fictive enregistrée','تم تسجيل الطلب الوهمي'],approved:['Demande validée','تمت الموافقة على الطلب'],
  unlocked:['Contact fictif débloqué','تم فتح بيانات الاتصال الوهمية'],already_unlocked:['Déjà débloqué, aucun nouveau débit','تم الفتح سابقاً دون خصم جديد'],ineligible:['Professionnel non éligible','المهني غير مؤهل'],
  insufficient:['Crédit insuffisant','الرصيد غير كافٍ'],full:['Trois contacts déjà débloqués','تم بلوغ ثلاثة مهنيين'],unavailable:['Action indisponible','الإجراء غير متاح'],expired:['Demande expirée','انتهت صلاحية الطلب'],
  withdrawn:['Consentement retiré','تم سحب الموافقة'],reported:['Signalement enregistré, aucun crédit restitué','تم تسجيل البلاغ دون إرجاع الرصيد'],denied:['Restitution refusée','تم رفض الإرجاع'],
  duplicate:['Doublon détecté','تم اكتشاف طلب مكرر'],private_text:['Retirez les coordonnées du texte public.','احذف بيانات الاتصال من النص العام.'],
  confirmed_fraud:['Fraude confirmée après contrôle','احتيال مؤكد بعد التحقق'],invalid_contact:['Coordonnées invalides confirmées','بيانات اتصال غير صحيحة بعد التحقق'],platform_error:['Erreur de la plateforme confirmée','خطأ مؤكد في المنصة'],
  quote_refused:['Devis refusé','تم رفض العرض'],no_reply:['Pas de réponse','لا رد'],other:['Autre motif','سبب آخر'],
};

export default function BusinessNeedsPilotAdmin() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const t = (fr:string,arabic:string) => ar?arabic:fr;
  const label = (code:string) => statusLabels[code]?.[ar?1:0] || code;
  const [state,setState] = useState(()=>createPilotWorkflow(profiles));
  const [source,setSource] = useState<PilotSource>('phone');
  const [formOpen,setFormOpen] = useState(false);
  const [selectedId,setSelectedId] = useState('');
  const [professionalId,setProfessionalId] = useState('demo-a');
  const [reportReason,setReportReason] = useState('invalid_contact');
  const [decisions,setDecisions] = useState<Record<string,{reason:string;verified:boolean}>>({});
  const [feedback,setFeedback] = useState('');
  const selected = state.requests.find(row=>row.id===selectedId);
  const contact = selected ? readPilotContact(state,selected.id,professionalId,now()) : null;
  const run = (transition:PilotTransition) => {setState(transition.state);setFeedback(label(transition.result));};
  const submit = (input:PilotNeedInput):string|null => {
    const id=crypto.randomUUID();
    const transition=submitPilotRequest(state,input,source,id,now());
    if(transition.result!=='submitted')return label(transition.result);
    run(transition);setSelectedId(id);return null;
  };
  const loadExample = () => {
    const deadline=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
    const id=crypto.randomUUID();
    const input:PilotNeedInput={requesterKind:'individual',type:'service_provider_search',urgency:'normal',title:t('Coiffure pour un mariage fictif','حلاقة لحفل زفاف وهمي'),description:t('Exemple de demande sans coordonnées dans le texte public.','مثال دون بيانات اتصال في النص العام.'),contact_name:'Client DEMO',city:'Mahdia',governorate:'Mahdia',category:'Coiffure',deadline,company_name:'',contact_phone:'20000000',contact_email:'',sameWhatsApp:true,whatsapp:'',budget_min:'',budget_max:'',consent:true};
    const transition=submitPilotRequest(state,input,source,id,now());
    run(transition);if(transition.result==='submitted')setSelectedId(id);
  };
  return <main dir={ar?'rtl':'ltr'} className="min-h-screen bg-[#F8F6F2] p-4 md:p-6">
    <div className="mx-auto max-w-4xl space-y-4">
      <header>
        <h1 className="text-xl font-semibold text-[#4A1D43]">{t('Besoins professionnels — recette','الاحتياجات المهنية — اختبار')}</h1>
        <p className="mt-2 rounded-lg border border-[#D4AF37]/50 bg-[#FFF8E6] p-3 text-sm">{t('Simulation en mémoire : uniquement des données fictives. Aucun contact, crédit, message ni paiement réel. Recharger la page efface la recette.','محاكاة في الذاكرة: بيانات وهمية فقط. لا اتصالات ولا رصيد ولا رسائل ولا دفع حقيقي. تحديث الصفحة يمحو الاختبار.')}</p>
      </header>
      <section className="space-y-3 rounded-xl border border-[#D4AF37]/30 bg-white p-4">
        <h2 className="font-semibold">{t('1. Saisir une demande','١. إدخال طلب')}</h2>
        <label className="block text-sm">{t('Origine de la demande','مصدر الطلب')}
          <select className={field} value={source} onChange={event=>setSource(event.target.value as PilotSource)}>{PILOT_SOURCES.map(item=><option key={item} value={item}>{sourceLabels[item][ar?1:0]}</option>)}</select>
        </label>
        <div className="flex flex-wrap gap-2"><button type="button" className={primary} onClick={()=>setFormOpen(true)}>{t('Saisir une demande fictive','إدخال طلب وهمي')}</button><button type="button" className={button} onClick={loadExample}>{t('Charger un exemple fictif','تحميل مثال وهمي')}</button></div>
        <BusinessNeedForm isOpen={formOpen} onClose={()=>setFormOpen(false)} onPilotSubmit={submit}/>
      </section>
      {feedback&&<p role="status" className="rounded-lg border border-gray-200 bg-white p-3 text-sm">{feedback}</p>}
      <section className="space-y-3 rounded-xl border border-[#D4AF37]/30 bg-white p-4">
        <h2 className="font-semibold">{t('2. Modération des demandes','٢. مراجعة الطلبات')} ({state.requests.length})</h2>
        {!state.requests.length&&<p className="text-sm text-gray-500">{t('Aucune demande fictive.','لا توجد طلبات وهمية.')}</p>}
        {state.requests.map(row=><button type="button" key={row.id} className={button+' block w-full text-start '+(selectedId===row.id?'bg-[#FFF8E6]':'')} onClick={()=>setSelectedId(row.id)}>{row.title} — {label(row.status)} · {sourceLabels[row.source][ar?1:0]}</button>)}
        {selected&&<div className="space-y-2 border-t pt-3 text-sm">
          <p className="break-words font-medium">{selected.title}</p><p className="break-words">{selected.description}</p><p>{selected.category} · {selected.city} · {selected.governorate}</p>
          <p>{t('Consentement','الموافقة')} : {selected.consent?t('recueilli','تم الحصول عليها'):t('retiré','مسحوبة')}</p>
          <p>{t('Date souhaitée','التاريخ المطلوب')} : {selected.deadline}</p>
          <p>{t('Alertes simulées','تنبيهات محاكاة')} : {selected.matchedIds.length} · {t('Déblocages','فتح الاتصالات')} : {selected.unlocks.length}/{MAX_UNLOCKS}</p>
          {selected.expiresAt&&<p>{t('Expiration','انتهاء الصلاحية')} : {new Date(selected.expiresAt).toLocaleString(ar?'ar-TN':'fr-TN',{timeZone:'Africa/Tunis'})}</p>}
          <div className="flex flex-wrap gap-2">
            {selected.status==='pending_review'&&<button type="button" className={primary} onClick={()=>run(approvePilotRequest(state,selected.id,now()))}>{t('Valider et rechercher','الموافقة والبحث')}</button>}
            {['pending_review','published'].includes(selected.status)&&<button type="button" className={button} onClick={()=>run(closePilotRequest(state,selected.id))}>{selected.status==='pending_review'?t('Refuser','رفض'):t('Clôturer','إغلاق')}</button>}
            {selected.consent&&<button type="button" className={button} onClick={()=>run(withdrawPilotConsent(state,selected.id))}>{t('Simuler le retrait du consentement','محاكاة سحب الموافقة')}</button>}
          </div>
        </div>}
      </section>
      {selected&&<section className="space-y-3 rounded-xl border border-[#D4AF37]/30 bg-white p-4">
        <h2 className="font-semibold">{t('3. Tester le côté professionnel','٣. اختبار جانب المهني')}</h2>
        <p className="text-xs text-gray-500">{t('Choix d’un rôle fictif, pas un compte réel.','اختيار دور وهمي وليس حساباً حقيقياً.')}</p>
        <label className="block text-sm">{t('Professionnel fictif','مهني وهمي')}<select className={field} value={professionalId} onChange={event=>setProfessionalId(event.target.value)}>{state.profiles.map(profile=><option key={profile.id} value={profile.id}>{profile.name} — {profile.city} {selected.matchedIds.includes(profile.id)?'✓':''}</option>)}</select></label>
        <p className="font-medium">{t('Crédits disponibles','الرصيد المتاح')} : {state.balances[professionalId]??0}</p>
        <p className="text-sm">{t('Alertes reçues (simulées)','التنبيهات الوهمية')} : {state.alerts.filter(alert=>alert.professionalId===professionalId).length} · {t('Mes contacts (simulé)','جهات اتصالي الوهمية')} : {state.contacts.filter(item=>item.professionalId===professionalId).length}</p>
        <button type="button" className={primary} disabled={selected.status!=='published'||!selected.consent||!selected.matchedIds.includes(professionalId)} onClick={()=>run(unlockPilotRequest(state,selected.id,professionalId,now()))}>{t('Débloquer — 1 crédit fictif','فتح الاتصال — رصيد وهمي واحد')}</button>
        {contact?<div className="space-y-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm">
          <p className="font-semibold">{t('Coordonnées de démonstration — ne pas contacter','بيانات وهمية — لا تتصل')}</p><p>{contact.name}</p><p dir="ltr">{contact.phone}</p>{contact.whatsapp&&<p dir="ltr">WhatsApp: {contact.whatsapp}</p>}{contact.email&&<p>{contact.email}</p>}
          <label className="block">{t('Motif du signalement','سبب البلاغ')}<select className={field} value={reportReason} onChange={event=>setReportReason(event.target.value)}>{reasons.map(reason=><option key={reason} value={reason}>{label(reason)}</option>)}</select></label>
          <button type="button" className={button} onClick={()=>run(reportPilotRequest(state,selected.id,professionalId,reportReason,now()))}>{t('Signaler un problème','الإبلاغ عن مشكلة')}</button>
        </div>:<p className="text-sm text-gray-500">{t('Coordonnées protégées.','بيانات الاتصال محمية.')}</p>}
      </section>}
      <section className="space-y-3 rounded-xl border border-[#D4AF37]/30 bg-white p-4">
        <h2 className="font-semibold">{t('4. Vérifier les signalements','٤. التحقق من البلاغات')} ({state.reports.length})</h2>
        <p className="text-xs text-gray-500">{t('Aucun résultat commercial négatif ne déclenche de restitution automatique.','لا تؤدي النتيجة التجارية السلبية إلى إرجاع آلي.')}</p>
        {state.reports.map(report=>{ const decision=decisions[report.id]??{reason:'invalid_contact',verified:false}; return <div key={report.id} className="space-y-2 rounded-lg border p-3 text-sm">
          <p>{state.profiles.find(p=>p.id===report.professionalId)?.name} · {label(report.reason)} · {label(report.status)}</p>
          {report.status==='pending'&&<div className="space-y-2">
            <label className="block">{t('Motif vérifié par l’administration','سبب تم التحقق منه')}<select value={decision.reason} onChange={event=>setDecisions(prev=>({...prev,[report.id]:{reason:event.target.value,verified:false}}))} className={field}>{reasons.slice(0,3).map(reason=><option key={reason} value={reason}>{label(reason)}</option>)}</select></label>
            <label className="flex items-start gap-2"><input type="checkbox" checked={decision.verified} onChange={event=>setDecisions(prev=>({...prev,[report.id]:{...decision,verified:event.target.checked}}))}/>{t('Je simule une vérification administrative concluante.','أحاكي تحققاً إدارياً مؤكداً.')}</label>
            <div className="flex flex-wrap gap-2"><button type="button" className={primary} disabled={!decision.verified} onClick={()=>run(decidePilotReport(state,report.id,true,decision.reason,now()))}>{t('Restituer un crédit fictif','إرجاع رصيد وهمي')}</button><button type="button" className={button} onClick={()=>run(decidePilotReport(state,report.id,false,report.reason,now()))}>{t('Refuser la restitution','رفض الإرجاع')}</button></div>
          </div>}
        </div>;})}
        <p className="text-sm">{t('Mouvements de crédits fictifs','حركات الرصيد الوهمي')} : {state.ledger.length}</p>
      </section>
    </div>
  </main>;
}
