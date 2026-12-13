// Display only after submitBusinessRegistration confirms success and a valid server UUID.
const COPY = {
  fr: { title: 'Votre inscription a bien été enregistrée.', message: 'Votre demande est en attente de validation par notre équipe. Conservez votre référence de dossier.', reference: 'Référence du dossier' },
  ar: { title: 'تم تسجيل طلبكم بنجاح.', message: 'طلبكم في انتظار موافقة فريقنا. يرجى الاحتفاظ بمرجع الطلب.', reference: 'مرجع الطلب' },
  en: { title: 'Your registration request has been recorded.', message: 'Your request is awaiting our team’s approval. Please keep your reference number.', reference: 'Request reference' },
  it: { title: 'La richiesta di iscrizione è stata registrata.', message: 'La richiesta è in attesa di approvazione. Conserva il riferimento della pratica.', reference: 'Riferimento della pratica' },
  ru: { title: 'Ваша заявка на регистрацию сохранена.', message: 'Заявка ожидает проверки нашей командой. Сохраните номер заявки.', reference: 'Номер заявки' },
} as const;
export function essentialReceiptCopy(language: string, receiptId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(receiptId)) return null;
  const copy = Object.prototype.hasOwnProperty.call(COPY,language) ? COPY[language as keyof typeof COPY] : COPY.fr;
  return {...copy,id:receiptId};
}
