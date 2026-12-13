/** Pure message composition. No sending, account creation or publication side effects.
 * Callers must derive all evidence from committed, trusted server-side records.
 */
export type EssentialMessageContext = {
  type_demande: string;
  source_page: string;
  pack_type: string | null;
  nom_entreprise: string;
  submission_lang: string;
  id: string;
};
export type EssentialEvidence = {
  receiptStored: boolean;
  publicListingVerified: boolean;
  marketingAuthorized: boolean;
};
export type EssentialMessageStage = 'receipt' | 'admin_review' | 'published';
export type EssentialMessage = { subject: string; text: string; locale: 'fr' | 'ar'; key: string };

export function isEssentialRequest(row: EssentialMessageContext): boolean {
  return row.type_demande === 'inscription_entreprise' &&
    row.source_page === 'inscription-entreprise' &&
    (row.pack_type === null || row.pack_type === '');
}

export function composeEssentialMessage(row: EssentialMessageContext, stage: EssentialMessageStage, evidence: EssentialEvidence): EssentialMessage | null {
  if (!isEssentialRequest(row) || evidence.receiptStored !== true) return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id)) return null;
  const name = row.nom_entreprise.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!name) return null;
  if (stage === 'published' && evidence.publicListingVerified !== true) return null;
  if (stage !== 'receipt' && stage !== 'admin_review' && stage !== 'published') return null;
  const locale = stage === 'admin_review' || row.submission_lang !== 'ar' ? 'fr' : 'ar';
  const key = `dalil-essential/${row.id}/${stage}/v1`;
  if (stage === 'admin_review') return { locale, key, subject: 'Nouvelle inscription Essentielle a valider', text: `Établissement : ${name}\nRéférence : ${row.id}\nVotre confirmation est nécessaire avant la publication. Consultez le dossier dans l’administration Dalil Tounes.` };
  if (stage === 'receipt') return locale === 'ar'
    ? { locale, key, subject: 'تم استلام طلب تسجيلكم في دليل تونس', text: `مرحبًا،\n\nتم تسجيل طلب إدراج مؤسستكم ${name} في دليل تونس. بقي التحقق من المعلومات والموافقة عليها من فريقنا. سنعلمكم عند نشر المؤسسة في الدليل.\n\nمرجع الطلب: ${row.id}\n\nفريق دليل تونس` }
    : { locale, key, subject: 'Votre inscription a bien été enregistrée', text: `Bonjour,\n\nNous avons bien reçu votre demande d’inscription pour votre établissement ${name}. Il ne reste plus que la validation de vos informations par notre équipe. Vous serez informé dès que votre établissement sera référencé dans notre annuaire.\n\nRéférence : ${row.id}\n\nL’équipe Dalil Tounes` };
  const promo = evidence.marketingAuthorized === true;
  if (locale === 'ar') return { locale, key, subject: 'مرحبًا بكم في دليل تونس', text: `يسعدنا إعلامكم بأن مؤسستكم ${name} أصبحت مدرجة مجانًا في دليلنا.\n\nيمكن للعملاء اكتشاف نشاطكم من خلال الدليل.${promo ? '\n\nهل ترغبون في تطوير مؤسستكم أكثر؟ اكتشفوا تطبيقكم المهني المصغّر:\nالتعريف بنشاطكم · البيع · تعزيز ولاء العملاء · المتابعة\nhttps://dalil-tounes.com' : ''}\n\nشكرًا لثقتكم.\nفريق دليل تونس` };
  return { locale, key, subject: 'Bienvenue sur Dalil Tounes !', text: `Nous avons le plaisir de vous informer que votre établissement ${name} est désormais référencé gratuitement dans notre annuaire.\n\nDéveloppez votre visibilité et permettez à de nouveaux clients de découvrir votre activité.${promo ? '\n\nVous souhaitez aller plus loin dans le développement de votre entreprise ?\nDécouvrez votre mini-appli professionnelle Dalil Tounes :\nPrésenter · Vendre · Fidéliser · Suivre\nhttps://dalil-tounes.com' : ''}\n\nMerci pour votre confiance et bienvenue dans le réseau Dalil Tounes.\nL’équipe Dalil Tounes` };
}
