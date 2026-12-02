import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { supabase } from '../../lib/supabaseClient';

const copy={
 fr:['Entreprise','Votre message au candidat','Envoyer la demande','Connectez-vous pour envoyer une demande.','Connexion / inscription','Demande enregistrée. Elle est directement accessible au candidat.','Vous avez déjà demandé une mise en relation avec ce candidat.','Impossible d’enregistrer la demande. Vérifiez que le profil est toujours publié.','Envoi…','Votre adresse e-mail de connexion sera transmise directement au candidat.'],
 ar:['المؤسسة','رسالتك للمترشح','إرسال الطلب','سجّل الدخول لإرسال الطلب.','الدخول / التسجيل','تم تسجيل الطلب. سيظهر مباشرة للمترشح.','سبق أن طلبت التواصل مع هذا المترشح.','تعذّر تسجيل الطلب. تأكد من أن الملف ما زال منشوراً.','جارٍ الإرسال…','سيتم عرض بريد تسجيل الدخول مباشرة للمترشح.'],
 en:['Company','Your message to the candidate','Send request','Sign in to send a request.','Sign in / register','Request saved. The candidate can see it directly.','You have already requested an introduction to this candidate.','Unable to save the request. Check that the profile is still published.','Sending…','Your sign-in email will be shown directly to the candidate.'],
 it:['Azienda','Il tuo messaggio al candidato','Invia richiesta','Accedi per inviare una richiesta.','Accedi / registrati','Richiesta salvata. Il candidato la vedrà direttamente.','Hai già richiesto un contatto con questo candidato.','Impossibile salvare la richiesta. Verifica che il profilo sia ancora pubblicato.','Invio…','L’e-mail di accesso sarà mostrata direttamente al candidato.'],
 ru:['Компания','Ваше сообщение кандидату','Отправить запрос','Войдите, чтобы отправить запрос.','Вход / регистрация','Запрос сохранён. Кандидат увидит его сразу.','Вы уже отправили запрос этому кандидату.','Не удалось сохранить запрос. Проверьте, опубликована ли анкета.','Отправка…','Ваш адрес входа будет показан кандидату сразу.']
};
export default function TalentContactForm({candidateId}:{candidateId:string}){
 const {language}=useLanguage();const t=copy[language as keyof typeof copy]||copy.fr;
 const [company,setCompany]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState(''),[login,setLogin]=useState(false),[done,setDone]=useState(false);
 const submit=async(e:FormEvent)=>{e.preventDefault();if(busy||done)return;setBusy(true);setFeedback('');
 try{const {data:{user}}=await supabase.auth.getUser();if(!user?.email){setLogin(true);setFeedback(t[3]);return;}
 const r=await supabase.from('emploi_talent_contacts').insert({candidate_id:candidateId,company:company.trim(),email:user.email,message:message.trim()});
 if(r.error){const limit=({fr:'Limite de 10 demandes par 24 heures atteinte.',ar:'بلغت الحد الأقصى: 10 طلبات خلال 24 ساعة.',en:'Limit of 10 requests per 24 hours reached.',it:'Limite di 10 richieste ogni 24 ore raggiunto.',ru:'Достигнут лимит: 10 запросов за 24 часа.'}[language] || 'Limite de demandes atteinte.');setFeedback(r.error.code==='23505'?t[6]:r.error.code==='P0001'?limit:t[7]);return;}setDone(true);setFeedback(t[5]);}catch{setFeedback(t[7]);}finally{setBusy(false);}};
 return <form onSubmit={submit} className="space-y-3 text-[#292725]"><p className="text-sm">{t[9]}</p>{feedback&&<p role="status" className="rounded-lg bg-[#FFF8EA] p-3 text-sm">{feedback}</p>}{login&&<Link to="/login" state={{from:'/candidats'}} className="block underline">{t[4]}</Link>}{!done&&<><label className="block text-sm">{t[0]}<input className="mt-1 w-full rounded-lg border border-[#D4AF37] p-2" required minLength={2} maxLength={180} value={company} onChange={e=>setCompany(e.target.value)}/></label><label className="block text-sm">{t[1]}<textarea className="mt-1 w-full rounded-lg border border-[#D4AF37] p-2" required minLength={10} maxLength={2000} rows={5} value={message} onChange={e=>setMessage(e.target.value)}/></label><button disabled={busy} className="w-full rounded-lg bg-[#292725] p-3 text-white disabled:opacity-50">{busy?t[8]:t[2]}</button></>}</form>;
}
