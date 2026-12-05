import type { Language } from './i18n';
import type { PilotNeedError } from './businessNeedsPilot.mjs';

type PilotCopy = {
  notice:string; requester:string; individual:string; company:string; email:string;
  sameWhatsApp:string; otherWhatsApp:string; validity:string; validityHint:string;
  privacyHint:string; consent:string; send:string; successTitle:string; successText:string;
  simulatedExpiry:string; category:string; date:string;
  durations:Record<'low'|'normal'|'urgent',string>; errors:Record<PilotNeedError,string>;
};
const copy:Record<Language,PilotCopy> = {
fr:{
notice:'Recette gratuite : données fictives uniquement. Aucun envoi ni paiement réel.',
requester:'Vous êtes',individual:'Particulier',company:'Entreprise ou professionnel',email:'E-mail (facultatif)',
sameWhatsApp:'Mon téléphone est aussi mon numéro WhatsApp',otherWhatsApp:'Autre numéro WhatsApp (facultatif)',
validity:'Validité de la demande',validityHint:'À compter de la validation administrative. Ce délai ne garantit pas une intervention.',
privacyHint:'Ne saisissez pas de coordonnées personnelles dans le titre ou la description publique.',
consent:'J’accepte la transmission de mes coordonnées à trois professionnels maximum pour cette demande. Dalil Tounes ne garantit ni une réponse ni une vente.',
send:'Tester le dépôt gratuit',successTitle:'Demande fictive validée',successText:'Vérification en mémoire uniquement. Aucun enregistrement, message ou paiement réel.',
simulatedExpiry:'Exemple d’expiration si validée maintenant',category:'Catégorie / métier *',date:'Date souhaitée *',
durations:{urgent:'Urgent — 48 h',normal:'Standard — 7 jours',low:'Projet à venir — 30 jours'},
errors:{required:'Complétez les champs obligatoires.',phone:'Indiquez un téléphone valide.',whatsapp:'Vérifiez le numéro WhatsApp.',email:'Vérifiez l’adresse e-mail.',date:'Indiquez une date valide.',budget:'Vérifiez les budgets minimum et maximum.',consent:'Le consentement est nécessaire.'}},
ar:{
notice:'نسخة اختبار مجانية: بيانات وهمية فقط. لا إرسال ولا دفع حقيقي.',
requester:'أنت',individual:'فرد',company:'مؤسسة أو مهني',email:'البريد الإلكتروني (اختياري)',
sameWhatsApp:'رقم هاتفي هو نفسه رقم واتساب',otherWhatsApp:'رقم واتساب آخر (اختياري)',
validity:'مدة صلاحية الطلب',validityHint:'ابتداءً من الموافقة الإدارية. هذه المدة لا تضمن التدخل.',
privacyHint:'لا تكتب بيانات اتصال شخصية في العنوان أو الوصف العام.',
consent:'أوافق على مشاركة بيانات الاتصال مع ثلاثة مهنيين كحد أقصى لهذا الطلب. دليل تونس لا يضمن الرد أو إتمام البيع.',
send:'اختبار إرسال الطلب المجاني',successTitle:'تم التحقق من الطلب الوهمي',successText:'تم التحقق في الذاكرة فقط. لا تسجيل ولا رسائل ولا دفع حقيقي.',
simulatedExpiry:'مثال على انتهاء الصلاحية في حال الموافقة الآن',category:'الفئة / المهنة *',date:'التاريخ المطلوب *',
durations:{urgent:'عاجل — 48 ساعة',normal:'عادي — 7 أيام',low:'مشروع مستقبلي — 30 يوماً'},
errors:{required:'أكمل الحقول المطلوبة.',phone:'أدخل رقم هاتف صحيحاً.',whatsapp:'تحقق من رقم واتساب.',email:'تحقق من البريد الإلكتروني.',date:'أدخل تاريخاً صحيحاً.',budget:'تحقق من الميزانية الدنيا والقصوى.',consent:'الموافقة ضرورية.'}},
en:{
notice:'Free test mode: fictitious data only. No real submission or payment.',
requester:'You are',individual:'Individual',company:'Company or professional',email:'Email (optional)',
sameWhatsApp:'My phone is also my WhatsApp number',otherWhatsApp:'Other WhatsApp number (optional)',
validity:'Request validity',validityHint:'From administrative approval. This is not a guarantee of service.',
privacyHint:'Do not enter personal contact details in the public title or description.',
consent:'I agree to share my contact details with at most three professionals for this request. Dalil Tounes does not guarantee a response or sale.',
send:'Test free submission',successTitle:'Fictitious request validated',successText:'Checked in memory only. No real record, message or payment.',
simulatedExpiry:'Example expiry if approved now',category:'Category / profession *',date:'Desired date *',
durations:{urgent:'Urgent — 48 h',normal:'Standard — 7 days',low:'Future project — 30 days'},
errors:{required:'Complete required fields.',phone:'Enter a valid phone.',whatsapp:'Check WhatsApp number.',email:'Check email address.',date:'Enter a valid date.',budget:'Check minimum and maximum budget.',consent:'Consent is required.'}},
it:{
notice:'Test gratuito: solo dati fittizi. Nessun invio o pagamento reale.',
requester:'Sei',individual:'Privato',company:'Azienda o professionista',email:'E-mail (facoltativa)',
sameWhatsApp:'Il mio telefono è anche il mio numero WhatsApp',otherWhatsApp:'Altro numero WhatsApp (facoltativo)',
validity:'Validità della richiesta',validityHint:'Dall’approvazione amministrativa. Il termine non garantisce un intervento.',
privacyHint:'Non inserire recapiti personali nel titolo o nella descrizione pubblica.',
consent:'Acconsento alla condivisione dei recapiti con un massimo di tre professionisti per questa richiesta. Dalil Tounes non garantisce una risposta o una vendita.',
send:'Testa l’invio gratuito',successTitle:'Richiesta fittizia verificata',successText:'Verifica in memoria. Nessun dato salvato, messaggio o pagamento reale.',
simulatedExpiry:'Esempio di scadenza con approvazione immediata',category:'Categoria / professione *',date:'Data desiderata *',
durations:{urgent:'Urgente — 48 h',normal:'Standard — 7 giorni',low:'Progetto futuro — 30 giorni'},
errors:{required:'Completa i campi obbligatori.',phone:'Inserisci un telefono valido.',whatsapp:'Controlla il numero WhatsApp.',email:'Controlla l’e-mail.',date:'Inserisci una data valida.',budget:'Controlla il budget minimo e massimo.',consent:'Il consenso è necessario.'}},
ru:{
notice:'Бесплатный тест: только вымышленные данные. Нет реальной отправки или оплаты.',
requester:'Вы',individual:'Частное лицо',company:'Компания или специалист',email:'Электронная почта (необязательно)',
sameWhatsApp:'Телефон совпадает с номером WhatsApp',otherWhatsApp:'Другой номер WhatsApp (необязательно)',
validity:'Срок действия заявки',validityHint:'С момента одобрения. Срок не гарантирует оказание услуги.',
privacyHint:'Не указывайте личные контакты в публичном заголовке или описании.',
consent:'Согласен на передачу контактов не более чем трём специалистам по этой заявке. Dalil Tounes не гарантирует ответ или сделку.',
send:'Проверить бесплатную отправку',successTitle:'Вымышленная заявка проверена',successText:'Проверка только в памяти. Нет реальных записей, сообщений или платежей.',
simulatedExpiry:'Пример срока при одобрении сейчас',category:'Категория / профессия *',date:'Желаемая дата *',
durations:{urgent:'Срочно — 48 ч',normal:'Стандарт — 7 дней',low:'Будущий проект — 30 дней'},
errors:{required:'Заполните обязательные поля.',phone:'Укажите корректный телефон.',whatsapp:'Проверьте номер WhatsApp.',email:'Проверьте электронную почту.',date:'Укажите корректную дату.',budget:'Проверьте минимальный и максимальный бюджет.',consent:'Необходимо согласие.'}}
};
export const getBusinessNeedPilotTranslations=(language:Language)=>copy[language]||copy.fr;
