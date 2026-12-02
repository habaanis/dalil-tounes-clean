import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { supabase } from '../../lib/supabaseClient';

const words = {
 fr: ['Mon profil talent','Nom complet (privé)','Téléphone (privé)','Métier recherché','Ville','Compétences (séparées par des virgules)','Années d’expérience','Langues','Contrats recherchés','Diplôme (privé)','Niveau d’études','Disponibilité','J’autorise la publication de mon profil anonymisé après validation. Mes coordonnées et mon CV restent privés.','Enregistrer mon profil','Retirer ma publication','CV PDF privé (2 Mo maximum)','Enregistrer le CV','Télécharger mon CV','Supprimer mon CV','Connectez-vous pour gérer votre profil gratuitement.','Connexion / inscription','Enregistré. Toute modification demande une nouvelle validation.','Une erreur est survenue. Réessayez.','Profil publié','En attente de validation','Profil privé','Demandes de mise en relation','Accepter','Refuser','Répondre au recruteur','Aucune demande reçue','Chargement…','Le CV doit être un PDF de 2 Mo maximum.','CV enregistré.','CV supprimé.','Retour aux offres','Enregistrement…'],
 ar: ['ملفي المهني','الاسم الكامل (خاص)','الهاتف (خاص)','المهنة المطلوبة','المدينة','المهارات (مفصولة بفواصل)','سنوات الخبرة','اللغات','العقود المطلوبة','الشهادة (خاصة)','المستوى الدراسي','التوفر','أوافق على نشر ملفي دون بيانات شخصية بعد الموافقة. تبقى بيانات الاتصال والسيرة الذاتية خاصة.','حفظ ملفي','سحب ملفي من النشر','سيرة ذاتية PDF خاصة (2 ميغابايت كحد أقصى)','حفظ السيرة الذاتية','تنزيل سيرتي الذاتية','حذف سيرتي الذاتية','سجّل الدخول لإدارة ملفك مجاناً.','الدخول / التسجيل','تم الحفظ. كل تعديل يحتاج إلى موافقة جديدة.','حدث خطأ. أعد المحاولة.','ملف منشور','في انتظار الموافقة','ملف خاص','طلبات التواصل','قبول','رفض','الرد على المشغّل','لا توجد طلبات','جارٍ التحميل…','يجب أن يكون الملف PDF بحجم لا يتجاوز 2 ميغابايت.','تم حفظ السيرة الذاتية.','تم حذف السيرة الذاتية.','العودة إلى العروض','جارٍ الحفظ…'],
 en: ['My talent profile','Full name (private)','Phone (private)','Desired profession','City','Skills (comma separated)','Years of experience','Languages','Desired contracts','Degree (private)','Education level','Availability','I consent to publication of my anonymised profile after review. My contact details and CV stay private.','Save my profile','Withdraw my publication','Private PDF CV (max 2 MB)','Save CV','Download my CV','Delete my CV','Sign in to manage your profile for free.','Sign in / register','Saved. Changes require new approval.','An error occurred. Try again.','Published profile','Awaiting approval','Private profile','Introduction requests','Accept','Decline','Reply to recruiter','No requests received','Loading…','The CV must be a PDF up to 2 MB.','CV saved.','CV deleted.','Back to jobs','Saving…'],
 it: ['Il mio profilo','Nome completo (privato)','Telefono (privato)','Professione desiderata','Città','Competenze (separate da virgole)','Anni di esperienza','Lingue','Contratti desiderati','Diploma (privato)','Livello di studi','Disponibilità','Acconsento alla pubblicazione del profilo anonimo dopo verifica. Contatti e CV restano privati.','Salva il profilo','Ritira la pubblicazione','CV PDF privato (max 2 MB)','Salva CV','Scarica il CV','Elimina CV','Accedi per gestire gratuitamente il profilo.','Accedi / registrati','Salvato. Le modifiche richiedono una nuova approvazione.','Errore. Riprova.','Profilo pubblicato','In attesa di approvazione','Profilo privato','Richieste di contatto','Accetta','Rifiuta','Rispondi al recruiter','Nessuna richiesta','Caricamento…','Il CV deve essere un PDF fino a 2 MB.','CV salvato.','CV eliminato.','Torna alle offerte','Salvataggio…'],
 ru: ['Мой профиль','Полное имя (закрыто)','Телефон (закрыто)','Желаемая профессия','Город','Навыки (через запятую)','Лет опыта','Языки','Желаемые договоры','Диплом (закрыто)','Образование','Доступность','Согласен на публикацию анонимной анкеты после проверки. Контакты и резюме закрыты.','Сохранить анкету','Снять с публикации','Закрытое резюме PDF (до 2 МБ)','Сохранить резюме','Скачать резюме','Удалить резюме','Войдите для бесплатного управления анкетой.','Вход / регистрация','Сохранено. Изменения требуют новой проверки.','Ошибка. Повторите попытку.','Анкета опубликована','Ожидает проверки','Закрытая анкета','Запросы на знакомство','Принять','Отклонить','Ответить работодателю','Нет запросов','Загрузка…','Резюме должно быть PDF до 2 МБ.','Резюме сохранено.','Резюме удалено.','К вакансиям','Сохранение…']
};
export const educationOptions = ['none','vocational','secondary','bac','bac2','licence','master','doctorate','other'];
const educationNames = {
 fr:['Sans diplôme','Formation professionnelle','Secondaire','Baccalauréat','Bac +2','Licence','Master / ingénieur','Doctorat','Autre'],
 ar:['دون شهادة','تكوين مهني','ثانوي','بكالوريا','بكالوريا +2','إجازة','ماجستير / مهندس','دكتوراه','أخرى'],
 en:['No diploma','Vocational training','Secondary','Baccalaureate','Two years higher education','Bachelor','Master / engineer','Doctorate','Other'],
 it:['Nessun diploma','Formazione professionale','Secondaria','Maturità','Due anni di studi superiori','Laurea','Master / ingegnere','Dottorato','Altro'],
 ru:['Без диплома','Профессиональное обучение','Среднее','Бакалавриат школы','Два года высшего образования','Бакалавр','Магистр / инженер','Докторантура','Другое']
};
export function educationLabel(value:string|null|undefined, lang:string) {
 const i=educationOptions.indexOf(value || '');
 return i<0?'':(educationNames[lang as keyof typeof educationNames] || educationNames.fr)[i];
}
const empty={full_name:'',phone:'',category:'',city:'',skills:'',experience_years:'0',languages:'',desired_contracts:'',diplome:'',education_level:'',availability:'',talent_publish_requested:false};
type Contact={id:string;company:string;email:string;message:string;status:string};
const split=(v:string)=>v.split(/[,،]/).map(s=>s.trim()).filter(Boolean).slice(0,20);
const fieldClass='w-full rounded-lg border border-[#D4AF37]/60 bg-white px-3 py-2 text-sm text-[#292725]';
const buttonClass='rounded-lg bg-[#292725] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50';
export default function CandidateForm({onSuccess}: {userId?:string; onSuccess?:()=>void}) {
 const {language}=useLanguage(); const t=words[language as keyof typeof words] || words.fr;
 const [uid,setUid]=useState(''), [email,setEmail]=useState(''), [id,setId]=useState(''), [form,setForm]=useState(empty);
 const [loading,setLoading]=useState(true), [busy,setBusy]=useState(false), [published,setPublished]=useState(false), [savedConsent,setSavedConsent]=useState(false);
 const [feedback,setFeedback]=useState(''), [file,setFile]=useState<File|null>(null), [hasCV,setHasCV]=useState(false), [contacts,setContacts]=useState<Contact[]>([]);
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
 let active=true;
 const load=async()=>{setLoading(true);setUid('');setId('');setForm(empty);setContacts([]);setHasCV(false);setPublished(false);setSavedConsent(false);
 try{
 const {data:{user},error}=await supabase.auth.getUser();
 if(!active)return;
 if(error || !user){return;}
 setUid(user.id);setEmail(user.email || '');
 const {data:p,error:pe}=await supabase.from('candidates').select('id,full_name,phone,category,city,skills,experience_years,languages,desired_contracts,diplome,education_level,availability,talent_publish_requested').eq('created_by',user.id).maybeSingle();
 if(!active)return;if(pe)throw pe;
 if(p){setId(p.id);setForm({...empty,full_name:p.full_name||'',phone:p.phone||'',category:p.category||'',city:p.city||'',skills:(p.skills||[]).join(', '),experience_years:String(p.experience_years??0),languages:(p.languages||[]).join(', '),desired_contracts:(p.desired_contracts||[]).join(', '),diplome:p.diplome||'',education_level:p.education_level||'',availability:p.availability||'',talent_publish_requested:!!p.talent_publish_requested});setSavedConsent(!!p.talent_publish_requested);
 const [pub,req]=await Promise.all([supabase.from('emploi_public_talents').select('id').eq('id',p.id).maybeSingle(),supabase.from('emploi_talent_contacts').select('id,company,email,message,status').eq('candidate_id',p.id).in('status',['approved','accepted','declined']).order('created_at',{ascending:false})]);
 if(!active)return;if(pub.error||req.error)throw pub.error||req.error;setPublished(!!pub.data);setContacts(req.data||[]);
 }
 const cv=await supabase.storage.from('dalil-candidate-cv').list(user.id,{search:'cv.pdf',limit:1});if(active&&!cv.error)setHasCV(!!cv.data?.some(o=>o.name==='cv.pdf'));
 }catch{if(active)setFeedback(t[22]);}finally{if(active)setLoading(false);}};
 void load();const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(!session){setUid('');setId('');setForm(empty);setContacts([]);setHasCV(false);setPublished(false);setSavedConsent(false);}});return()=>{active=false;subscription.unsubscribe();};
 },[revision,language]);
 const change=(key:keyof typeof empty,value:string|boolean)=>setForm(f=>({...f,[key]:value}));
 async function save(e:FormEvent){e.preventDefault();if(!uid||busy)return;setBusy(true);setFeedback('');
 try{const row={...form,full_name:form.full_name.trim(),phone:form.phone.trim(),email,city:form.city.trim(),category:form.category.trim(),skills:split(form.skills),languages:split(form.languages),desired_contracts:split(form.desired_contracts),experience_years:Number(form.experience_years),education_level:form.education_level||null,visibility:'private',updated_at:new Date().toISOString()};
 const result=id?await supabase.from('candidates').update(row).eq('id',id).eq('created_by',uid).select('id').single():await supabase.from('candidates').insert({...row,created_by:uid}).select('id').single();
 if(result.error||!result.data)throw result.error;setId(result.data.id);setFeedback(t[21]);setRevision(v=>v+1);onSuccess?.();
 }catch{setFeedback(t[22]);}finally{setBusy(false);}}
 async function withdraw(){if(!id||busy)return;setBusy(true);try{const r=await supabase.from('candidates').update({talent_publish_requested:false,visibility:'private'}).eq('id',id).eq('created_by',uid).select('id').single();if(r.error)throw r.error;setFeedback(t[25]);setRevision(v=>v+1);}catch{setFeedback(t[22]);}finally{setBusy(false);}}
 async function cvAction(action:'save'|'download'|'delete'){if(!uid||busy)return;setBusy(true);setFeedback('');try{
 const bucket=supabase.storage.from('dalil-candidate-cv');const path=uid+'/cv.pdf';
 if(action==='save'){if(!file||file.type!=='application/pdf'||file.size>2097152||!(await file.slice(0,5).text()).startsWith('%PDF-')){setFeedback(t[32]);return;}const r=await bucket.upload(path,file,{upsert:true,contentType:'application/pdf'});if(r.error)throw r.error;setHasCV(true);setFile(null);setFeedback(t[33]);}
 else if(action==='download'){const r=await bucket.download(path);if(r.error||!r.data)throw r.error;const url=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=url;a.download='CV.pdf';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
 else{const r=await bucket.remove([path]);if(r.error)throw r.error;setHasCV(false);setFeedback(t[34]);}
 }catch{setFeedback(t[22]);}finally{setBusy(false);}}
 async function answer(cid:string,status:'accepted'|'declined'){setBusy(true);try{const r=await supabase.from('emploi_talent_contacts').update({status}).eq('id',cid).eq('status','approved').select('id').single();if(r.error)throw r.error;setRevision(v=>v+1);}catch{setFeedback(t[22]);}finally{setBusy(false);}}
 if(loading)return <p role="status">{t[31]}</p>;
 if(!uid)return <div className="space-y-3"><p>{t[19]}</p><Link className={buttonClass} to="/login" state={{from:'/candidate-profile'}}>{t[20]}</Link></div>;
 const field=(key:keyof typeof empty,label:string,required=false,type='text')=><label className="block space-y-1 text-sm"><span>{label}</span><input className={fieldClass} type={type} required={required} maxLength={type==='number'?undefined:180} min={type==='number'?0:undefined} max={type==='number'?80:undefined} value={String(form[key])} onChange={e=>change(key,e.target.value)}/></label>;
 return <div dir={language==='ar'?'rtl':'ltr'} className="space-y-5 text-[#292725]"><p className="font-semibold">{published?t[23]:savedConsent?t[24]:t[25]}</p>{feedback&&<p role="status" className="rounded-lg bg-[#FFF8EA] p-3">{feedback}</p>}
 <form onSubmit={save} className="space-y-4"><div className="grid gap-3 md:grid-cols-2">{field('full_name',t[1],true)}{field('phone',t[2])}{field('category',t[3],true)}{field('city',t[4],true)}{field('skills',t[5])}{field('experience_years',t[6],true,'number')}{field('languages',t[7])}{field('desired_contracts',t[8])}{field('diplome',t[9])}<label className="space-y-1 text-sm"><span>{t[10]}</span><select className={fieldClass} value={form.education_level} onChange={e=>change('education_level',e.target.value)}><option value="">—</option>{educationOptions.map(o=><option key={o} value={o}>{educationLabel(o,language)}</option>)}</select></label>{field('availability',t[11])}</div>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={form.talent_publish_requested} onChange={e=>change('talent_publish_requested',e.target.checked)}/><span>{t[12]}</span></label>
 <div className="flex flex-wrap gap-2"><button className={buttonClass} disabled={busy}>{busy?t[36]:t[13]}</button>{savedConsent&&<button type="button" className="rounded-lg border border-[#D4AF37] px-3 py-2 text-sm" disabled={busy} onClick={withdraw}>{t[14]}</button>}</div></form>
 <section className="space-y-2 border-t border-[#D4AF37]/40 pt-4"><h2 className="font-semibold">{t[15]}</h2><input type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)} className="max-w-full text-sm"/><div className="flex flex-wrap gap-2"><button className={buttonClass} disabled={busy||!file} onClick={()=>cvAction('save')}>{t[16]}</button>{hasCV&&<><button className={buttonClass} disabled={busy} onClick={()=>cvAction('download')}>{t[17]}</button><button className={buttonClass} disabled={busy} onClick={()=>cvAction('delete')}>{t[18]}</button></>}</div></section>
 <section className="space-y-3 border-t border-[#D4AF37]/40 pt-4"><h2 className="font-semibold">{t[26]}</h2>{contacts.length===0&&<p className="text-sm">{t[30]}</p>}{contacts.map(c=><article key={c.id} className="rounded-lg border border-[#D4AF37]/50 p-3"><p className="font-semibold">{c.company}</p><p className="whitespace-pre-wrap break-words text-sm">{c.message}</p><div className="mt-2 flex gap-2">{c.status==='approved'&&<><button className={buttonClass} disabled={busy} onClick={()=>answer(c.id,'accepted')}>{t[27]}</button><button className={buttonClass} disabled={busy} onClick={()=>answer(c.id,'declined')}>{t[28]}</button></>}{c.status==='accepted'&&<a className={buttonClass} href={'mailto:'+c.email}>{t[29]}</a>}{c.status==='declined'&&<span>{t[28]}</span>}</div></article>)}</section></div>;
}
