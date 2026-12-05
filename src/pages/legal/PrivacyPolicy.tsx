import React from 'react';
import { SEOHead } from '../../components/SEOHead';
import { useLanguage } from '../../context/LanguageContext';

type PublicLanguage = 'fr' | 'ar' | 'en' | 'it' | 'ru';

type Item = { lead?: string; text: string };
type Section = { title: string; paragraphs?: string[]; bullets?: Item[] };
type Copy = {
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  title: string;
  updated: string;
  contactPrefix: string;
  contactSuffix: string;
  consentPrefix: string;
  consentSuffix: string;
  sections: Section[];
};

const COPY: Record<PublicLanguage, Copy> = {
  fr: {
    seoTitle: 'Politique de Confidentialité — Dalil Tounes',
    seoDescription: 'Politique de confidentialité et protection des données personnelles du site dalil-tounes.com, conformément au RGPD.',
    eyebrow: 'Informations légales',
    title: 'Politique de Confidentialité',
    updated: 'Dernière mise à jour : 5 décembre 2026',
    contactPrefix: "Pour exercer l'un de ces droits, adressez votre demande par e-mail à :",
    contactSuffix: "Nous nous engageons à répondre dans un délai d'un mois à compter de la réception de votre demande.",
    consentPrefix: 'En utilisant le site dalil-tounes.com, vous reconnaissez avoir pris connaissance de la présente Politique de Confidentialité et consentez au traitement de vos données personnelles conformément aux conditions décrites ci-dessus. Ce consentement est révocable à tout moment en adressant une demande à l’adresse :',
    consentSuffix: '',
    sections: [
      { title: '1. Collecte des données', paragraphs: ['Nous collectons des informations lorsque vous utilisez la plateforme dalil-tounes.com, notamment :'], bullets: [
        { lead: "Données d'inscription :", text: 'nom, adresse e-mail, lorsque vous créez un compte ou remplissez un formulaire sur la plateforme.' },
        { lead: 'Données de navigation :', text: "adresse IP, type de navigateur et pages visitées, collectées via des cookies afin d'améliorer votre expérience utilisateur." },
      ] },
      { title: '2. Utilisation des informations', paragraphs: ['Les informations que nous recueillons peuvent être utilisées aux fins suivantes :'], bullets: [
        { text: 'Personnaliser votre expérience sur dalil-tounes.com.' },
        { text: "Vous fournir des informations relatives aux services de santé, d'éducation ou de loisirs disponibles sur la plateforme." },
        { text: 'Améliorer notre site web et la qualité du support client.' },
        { text: 'Vous contacter par e-mail dans le cadre de notre newsletter, uniquement si vous avez donné votre consentement explicite.' },
      ] },
      { title: '3. Protection des données — RGPD', paragraphs: [
        "En tant qu'éditeur basé en France (Anis Taieb HABA), nous nous engageons à respecter le Règlement Général sur la Protection des Données (RGPD — Règlement UE 2016/679). Vos données personnelles sont traitées de manière sécurisée et ne sont en aucun cas vendues, louées ou cédées à des tiers à des fins commerciales.",
        'Hébergement des données : Vos données sont stockées sur les serveurs de Namecheap, Inc. (4600 East Washington Street, Suite 300, Phoenix, AZ 85034, États-Unis), qui applique des mesures de sécurité techniques et organisationnelles conformes aux standards internationaux en vigueur. Ce transfert de données hors de l’Union européenne est encadré par les garanties appropriées prévues par le RGPD.',
      ] },
      { title: '4. Vos droits', paragraphs: ['Conformément au RGPD, vous disposez des droits suivants concernant vos données personnelles :'], bullets: [
        { lead: "Droit d'accès :", text: 'obtenir une copie des données vous concernant.' },
        { lead: 'Droit de rectification :', text: 'corriger toute information inexacte ou incomplète.' },
        { lead: "Droit à l'effacement :", text: 'demander la suppression de vos données (« droit à l’oubli »).' },
        { lead: 'Droit à la limitation :', text: 'restreindre le traitement de vos données dans certains cas.' },
        { lead: 'Droit à la portabilité :', text: 'recevoir vos données dans un format structuré et lisible.' },
      ] },
      { title: '5. Cookies', paragraphs: [
        "Nous utilisons des cookies afin d'améliorer l'accès à notre site et d'identifier les visiteurs réguliers. Les cookies sont de petits fichiers texte déposés sur votre appareil qui ne collectent aucune information personnelle identifiable.",
        'Vous pouvez à tout moment configurer votre navigateur pour refuser les cookies ou être averti de leur dépôt. Le refus des cookies peut toutefois limiter certaines fonctionnalités du site.',
      ] },
      { title: '6. Consentement' },
    ],
  },
  ar: {
    seoTitle: 'سياسة الخصوصية — دليل تونس',
    seoDescription: 'سياسة الخصوصية وحماية البيانات الشخصية على dalil-tounes.com وفقاً للائحة العامة لحماية البيانات.',
    eyebrow: 'معلومات قانونية',
    title: 'سياسة الخصوصية',
    updated: 'آخر تحديث: 5 ديسمبر 2026',
    contactPrefix: 'لممارسة أي من هذه الحقوق، أرسل طلبك عبر البريد الإلكتروني إلى:',
    contactSuffix: 'نلتزم بالرد خلال شهر واحد من تاريخ استلام طلبك.',
    consentPrefix: 'باستخدام موقع dalil-tounes.com، فإنك تقر بأنك اطلعت على سياسة الخصوصية هذه وتوافق على معالجة بياناتك الشخصية وفق الشروط الموضحة أعلاه. ويمكنك سحب هذه الموافقة في أي وقت بإرسال طلب إلى:',
    consentSuffix: '',
    sections: [
      { title: '1. جمع البيانات', paragraphs: ['نجمع بعض المعلومات عند استخدامك لمنصة dalil-tounes.com، ومنها:'], bullets: [
        { lead: 'بيانات التسجيل:', text: 'الاسم وعنوان البريد الإلكتروني عند إنشاء حساب أو تعبئة نموذج على المنصة.' },
        { lead: 'بيانات التصفح:', text: 'عنوان IP ونوع المتصفح والصفحات التي تمت زيارتها، ويتم جمعها عبر ملفات تعريف الارتباط لتحسين تجربة المستخدم.' },
      ] },
      { title: '2. استخدام المعلومات', paragraphs: ['يمكن استخدام المعلومات التي نجمعها للأغراض التالية:'], bullets: [
        { text: 'تخصيص تجربتك على dalil-tounes.com.' },
        { text: 'تزويدك بمعلومات حول خدمات الصحة والتعليم والترفيه المتاحة على المنصة.' },
        { text: 'تحسين موقعنا وجودة دعم العملاء.' },
        { text: 'التواصل معك عبر البريد الإلكتروني في إطار النشرة البريدية فقط إذا منحت موافقتك الصريحة.' },
      ] },
      { title: '3. حماية البيانات — RGPD', paragraphs: [
        'بصفتنا ناشراً مقره فرنسا (Anis Taieb HABA)، نلتزم باحترام اللائحة العامة لحماية البيانات (RGPD — اللائحة الأوروبية 2016/679). وتتم معالجة بياناتك الشخصية بشكل آمن ولا يتم بيعها أو تأجيرها أو التنازل عنها لأطراف ثالثة لأغراض تجارية.',
        'استضافة البيانات: تُخزَّن بياناتك على خوادم Namecheap, Inc. (4600 East Washington Street, Suite 300, Phoenix, AZ 85034, الولايات المتحدة)، التي تطبق تدابير أمنية تقنية وتنظيمية وفق المعايير الدولية المعمول بها. ويخضع نقل البيانات خارج الاتحاد الأوروبي للضمانات المناسبة المنصوص عليها في RGPD.',
      ] },
      { title: '4. حقوقك', paragraphs: ['وفقاً لـ RGPD، تتمتع بالحقوق التالية فيما يتعلق ببياناتك الشخصية:'], bullets: [
        { lead: 'حق الوصول:', text: 'الحصول على نسخة من البيانات المتعلقة بك.' },
        { lead: 'حق التصحيح:', text: 'تصحيح أي معلومات غير دقيقة أو غير مكتملة.' },
        { lead: 'حق المحو:', text: 'طلب حذف بياناتك («الحق في النسيان»).' },
        { lead: 'حق تقييد المعالجة:', text: 'تقييد معالجة بياناتك في بعض الحالات.' },
        { lead: 'حق نقل البيانات:', text: 'استلام بياناتك بصيغة منظمة وقابلة للقراءة.' },
      ] },
      { title: '5. ملفات تعريف الارتباط', paragraphs: [
        'نستخدم ملفات تعريف الارتباط لتحسين الوصول إلى الموقع والتعرف على الزوار المنتظمين. وهي ملفات نصية صغيرة تُخزَّن على جهازك ولا تجمع بحد ذاتها معلومات شخصية محددة للهوية.',
        'يمكنك في أي وقت إعداد متصفحك لرفض ملفات تعريف الارتباط أو تنبيهك عند إيداعها، إلا أن رفضها قد يحد من بعض وظائف الموقع.',
      ] },
      { title: '6. الموافقة' },
    ],
  },
  en: {
    seoTitle: 'Privacy Policy — Dalil Tounes',
    seoDescription: 'Privacy and personal-data protection policy for dalil-tounes.com in accordance with the GDPR.',
    eyebrow: 'Legal information',
    title: 'Privacy Policy',
    updated: 'Last updated: December 5, 2026',
    contactPrefix: 'To exercise any of these rights, send your request by email to:',
    contactSuffix: 'We undertake to reply within one month of receiving your request.',
    consentPrefix: 'By using dalil-tounes.com, you acknowledge that you have read this Privacy Policy and consent to the processing of your personal data under the conditions described above. You may withdraw this consent at any time by sending a request to:',
    consentSuffix: '',
    sections: [
      { title: '1. Data collection', paragraphs: ['We collect information when you use dalil-tounes.com, including:'], bullets: [
        { lead: 'Registration data:', text: 'name and email address when you create an account or complete a form on the platform.' },
        { lead: 'Browsing data:', text: 'IP address, browser type and pages visited, collected through cookies to improve your user experience.' },
      ] },
      { title: '2. Use of information', paragraphs: ['The information we collect may be used to:'], bullets: [
        { text: 'Personalize your experience on dalil-tounes.com.' },
        { text: 'Provide information about health, education or leisure services available on the platform.' },
        { text: 'Improve our website and the quality of customer support.' },
        { text: 'Contact you by email as part of our newsletter, only where you have given explicit consent.' },
      ] },
      { title: '3. Data protection — GDPR', paragraphs: [
        'As a publisher based in France (Anis Taieb HABA), we undertake to comply with the General Data Protection Regulation (GDPR — EU Regulation 2016/679). Your personal data is processed securely and is never sold, rented or transferred to third parties for commercial purposes.',
        'Data hosting: Your data is stored on servers operated by Namecheap, Inc. (4600 East Washington Street, Suite 300, Phoenix, AZ 85034, United States), which applies technical and organizational security measures in line with applicable international standards. This transfer of data outside the European Union is governed by the appropriate safeguards provided for by the GDPR.',
      ] },
      { title: '4. Your rights', paragraphs: ['Under the GDPR, you have the following rights regarding your personal data:'], bullets: [
        { lead: 'Right of access:', text: 'obtain a copy of the data concerning you.' },
        { lead: 'Right to rectification:', text: 'correct inaccurate or incomplete information.' },
        { lead: 'Right to erasure:', text: 'request deletion of your data (“right to be forgotten”).' },
        { lead: 'Right to restriction:', text: 'restrict the processing of your data in certain circumstances.' },
        { lead: 'Right to data portability:', text: 'receive your data in a structured and readable format.' },
      ] },
      { title: '5. Cookies', paragraphs: [
        'We use cookies to improve access to our site and identify regular visitors. Cookies are small text files stored on your device and do not by themselves collect personally identifiable information.',
        'You can configure your browser at any time to refuse cookies or notify you when they are placed. Refusing cookies may nevertheless limit certain site features.',
      ] },
      { title: '6. Consent' },
    ],
  },
  it: {
    seoTitle: 'Informativa sulla Privacy — Dalil Tounes',
    seoDescription: 'Informativa sulla privacy e protezione dei dati personali di dalil-tounes.com, in conformità al GDPR.',
    eyebrow: 'Informazioni legali',
    title: 'Informativa sulla Privacy',
    updated: 'Ultimo aggiornamento: 5 dicembre 2026',
    contactPrefix: 'Per esercitare uno di questi diritti, invia la tua richiesta via e-mail a:',
    contactSuffix: 'Ci impegniamo a rispondere entro un mese dalla ricezione della richiesta.',
    consentPrefix: 'Utilizzando dalil-tounes.com, dichiari di aver letto la presente Informativa sulla Privacy e acconsenti al trattamento dei tuoi dati personali alle condizioni sopra descritte. Puoi revocare questo consenso in qualsiasi momento inviando una richiesta a:',
    consentSuffix: '',
    sections: [
      { title: '1. Raccolta dei dati', paragraphs: ['Raccogliamo informazioni quando utilizzi dalil-tounes.com, in particolare:'], bullets: [
        { lead: 'Dati di registrazione:', text: 'nome e indirizzo e-mail quando crei un account o compili un modulo sulla piattaforma.' },
        { lead: 'Dati di navigazione:', text: 'indirizzo IP, tipo di browser e pagine visitate, raccolti tramite cookie per migliorare la tua esperienza utente.' },
      ] },
      { title: '2. Utilizzo delle informazioni', paragraphs: ['Le informazioni raccolte possono essere utilizzate per:'], bullets: [
        { text: 'Personalizzare la tua esperienza su dalil-tounes.com.' },
        { text: 'Fornirti informazioni sui servizi sanitari, educativi o per il tempo libero disponibili sulla piattaforma.' },
        { text: 'Migliorare il nostro sito e la qualità dell’assistenza clienti.' },
        { text: 'Contattarti via e-mail nell’ambito della newsletter solo se hai prestato il tuo consenso esplicito.' },
      ] },
      { title: '3. Protezione dei dati — GDPR', paragraphs: [
        'In qualità di editore con sede in Francia (Anis Taieb HABA), ci impegniamo a rispettare il Regolamento generale sulla protezione dei dati (GDPR — Regolamento UE 2016/679). I tuoi dati personali sono trattati in modo sicuro e non vengono mai venduti, affittati o ceduti a terzi per finalità commerciali.',
        'Hosting dei dati: I tuoi dati sono archiviati sui server di Namecheap, Inc. (4600 East Washington Street, Suite 300, Phoenix, AZ 85034, Stati Uniti), che applica misure di sicurezza tecniche e organizzative conformi agli standard internazionali vigenti. Il trasferimento di dati fuori dall’Unione europea è disciplinato dalle garanzie appropriate previste dal GDPR.',
      ] },
      { title: '4. I tuoi diritti', paragraphs: ['Ai sensi del GDPR, disponi dei seguenti diritti sui tuoi dati personali:'], bullets: [
        { lead: 'Diritto di accesso:', text: 'ottenere una copia dei dati che ti riguardano.' },
        { lead: 'Diritto di rettifica:', text: 'correggere informazioni inesatte o incomplete.' },
        { lead: 'Diritto alla cancellazione:', text: 'richiedere la cancellazione dei tuoi dati (“diritto all’oblio”).' },
        { lead: 'Diritto alla limitazione:', text: 'limitare il trattamento dei tuoi dati in determinati casi.' },
        { lead: 'Diritto alla portabilità:', text: 'ricevere i tuoi dati in un formato strutturato e leggibile.' },
      ] },
      { title: '5. Cookie', paragraphs: [
        'Utilizziamo cookie per migliorare l’accesso al sito e identificare i visitatori abituali. I cookie sono piccoli file di testo memorizzati sul dispositivo e non raccolgono di per sé informazioni personali identificabili.',
        'Puoi configurare il browser in qualsiasi momento per rifiutare i cookie o essere avvisato quando vengono memorizzati. Il rifiuto dei cookie può tuttavia limitare alcune funzionalità del sito.',
      ] },
      { title: '6. Consenso' },
    ],
  },
  ru: {
    seoTitle: 'Политика конфиденциальности — Dalil Tounes',
    seoDescription: 'Политика конфиденциальности и защиты персональных данных dalil-tounes.com в соответствии с GDPR.',
    eyebrow: 'Юридическая информация',
    title: 'Политика конфиденциальности',
    updated: 'Последнее обновление: 5 декабря 2026 г.',
    contactPrefix: 'Чтобы воспользоваться любым из этих прав, отправьте запрос по электронной почте на адрес:',
    contactSuffix: 'Мы обязуемся ответить в течение одного месяца с момента получения вашего запроса.',
    consentPrefix: 'Используя dalil-tounes.com, вы подтверждаете, что ознакомились с настоящей Политикой конфиденциальности и соглашаетесь на обработку персональных данных на описанных выше условиях. Вы можете отозвать согласие в любое время, направив запрос на адрес:',
    consentSuffix: '',
    sections: [
      { title: '1. Сбор данных', paragraphs: ['Мы собираем информацию при использовании dalil-tounes.com, в том числе:'], bullets: [
        { lead: 'Регистрационные данные:', text: 'имя и адрес электронной почты при создании аккаунта или заполнении формы на платформе.' },
        { lead: 'Данные о просмотре:', text: 'IP-адрес, тип браузера и посещенные страницы, собираемые с помощью cookie для улучшения пользовательского опыта.' },
      ] },
      { title: '2. Использование информации', paragraphs: ['Собранная информация может использоваться для следующих целей:'], bullets: [
        { text: 'Персонализация вашего опыта на dalil-tounes.com.' },
        { text: 'Предоставление информации о доступных на платформе услугах в области здравоохранения, образования и досуга.' },
        { text: 'Улучшение сайта и качества поддержки клиентов.' },
        { text: 'Связь с вами по электронной почте в рамках рассылки только при наличии вашего явного согласия.' },
      ] },
      { title: '3. Защита данных — GDPR', paragraphs: [
        'Как издатель, зарегистрированный во Франции (Anis Taieb HABA), мы обязуемся соблюдать Общий регламент по защите данных (GDPR — Регламент ЕС 2016/679). Ваши персональные данные обрабатываются безопасно и не продаются, не сдаются в аренду и не передаются третьим лицам в коммерческих целях.',
        'Хостинг данных: Ваши данные хранятся на серверах Namecheap, Inc. (4600 East Washington Street, Suite 300, Phoenix, AZ 85034, США), где применяются технические и организационные меры безопасности, соответствующие действующим международным стандартам. Передача данных за пределы Европейского союза регулируется надлежащими гарантиями, предусмотренными GDPR.',
      ] },
      { title: '4. Ваши права', paragraphs: ['В соответствии с GDPR вы имеете следующие права в отношении своих персональных данных:'], bullets: [
        { lead: 'Право доступа:', text: 'получить копию данных, относящихся к вам.' },
        { lead: 'Право на исправление:', text: 'исправить неточную или неполную информацию.' },
        { lead: 'Право на удаление:', text: 'потребовать удаления ваших данных («право быть забытым»).' },
        { lead: 'Право на ограничение:', text: 'ограничить обработку ваших данных в определенных случаях.' },
        { lead: 'Право на переносимость:', text: 'получить данные в структурированном и читаемом формате.' },
      ] },
      { title: '5. Cookie', paragraphs: [
        'Мы используем cookie для улучшения доступа к сайту и распознавания постоянных посетителей. Cookie — это небольшие текстовые файлы, сохраняемые на устройстве; сами по себе они не собирают персонально идентифицирующую информацию.',
        'Вы можете в любое время настроить браузер на отказ от cookie или получение уведомлений об их размещении. Однако отказ от cookie может ограничить некоторые функции сайта.',
      ] },
      { title: '6. Согласие' },
    ],
  },
};

const PROFESSIONAL_PRIVACY: Record<PublicLanguage, Section> = {
  "fr": {
    "title": "7. Mes contacts et Mon agenda",
    "paragraphs": [
      "Ces modules facultatifs sont réservés aux professionnels autorisés. Le professionnel détermine les finalités de son carnet et de ses rendez-vous ; Dalil Tounes fournit les outils techniques nécessaires à leur fonctionnement et à leur sécurité. Les données sont accessibles au professionnel destinataire, à ses utilisateurs habilités et aux prestataires techniques dans la mesure nécessaire. Pour ces modules, l’interface est hébergée par Vercel et la base de données par Supabase.",
      "Mes contacts : le professionnel peut enregistrer le nom, l’entreprise, le téléphone, l’adresse e-mail, des notes et des dates de relance. La transmission volontaire par QR code sert à être recontacté par le professionnel au sujet de sa demande, avec son accord, sans inscription publicitaire. Cloudflare Turnstile intervient pour prévenir les abus. Les demandes non traitées expirent après 30 jours. Les contacts intégrés au carnet restent gérés par le professionnel, qui doit les supprimer lorsqu’ils ne sont plus nécessaires. La lecture d’un QR ou la sélection d’un contact du répertoire, lorsque le navigateur le permet, prépare un ajout que le professionnel vérifie avant enregistrement.",
      "Mon agenda : le parcours client par invitation privée est en préparation et n’est pas encore ouvert aux rendez-vous réels. Lorsqu’il sera activé, le nom, le téléphone, le motif, le créneau et le caractère urgent serviront uniquement à gérer la demande, sa confirmation, son report ou son annulation. Ces données sont nécessaires pour demander un rendez-vous. Ne renseignez pas de données sensibles. Aucun compte client, paiement ou abonnement marketing n’est requis. L’invitation est valable sept jours pour une demande ; conservez le lien privé. Le professionnel destinataire pourra consulter les données et vous recontacter.",
      "Les demandes de rendez-vous servent aux démarches sollicitées par le client et à la gestion de la relation avec le professionnel. Les contrôles techniques servent à la sécurité et à la prévention des abus. La règle prévue pour le service réel est de remplacer les nom, téléphone et motif dans l’agenda 90 jours après la fin du rendez-vous, sous réserve de la mise en service effective du mécanisme de conservation. Elle ne supprime pas automatiquement les données conservées séparément par le professionnel pour une finalité légitime.",
      "Les notifications professionnelles de rendez-vous nécessitent une activation facultative distincte sur chaque appareil compatible. Les identifiants d’abonnement, informations techniques de livraison Web Push et preuve d’autorisation servent à l’envoi et à la gestion de ces alertes. Le professionnel peut retirer l’autorisation dans les réglages de son navigateur ou de son appareil. Les données de livraison sont conservées le temps nécessaire au service et au traitement des incidents. Ces alertes ne valent pas accord publicitaire.",
      "Pour rectifier ou supprimer les données gérées dans le carnet ou le rendez-vous, adressez-vous au professionnel destinataire. Pour les traitements techniques de Dalil Tounes ou être orienté vers le bon interlocuteur, écrivez à contact@dalil-tounes.com. Les droits applicables à vos données restent inchangés."
    ]
  },
  "ar": {
    "title": "7. جهات الاتصال والمواعيد",
    "paragraphs": [
      "هذه الخدمات اختيارية ومخصصة للمهنيين المصرح لهم. يحدد المهني أغراض استخدام دليل اتصالاته ومواعيده، ويوفر دليل تونس الأدوات التقنية اللازمة لتشغيلها وأمنها. يقتصر الوصول إلى البيانات على المهني المعني ومستخدميه المصرح لهم ومزودي الخدمات التقنية عند الضرورة. تستخدم هذه الخدمات Vercel لاستضافة الواجهة وSupabase لقاعدة البيانات.",
      "جهات الاتصال: يمكن للمهني حفظ الاسم والمؤسسة والهاتف والبريد الإلكتروني والملاحظات وتواريخ المتابعة. يتيح إرسال البيانات طوعًا عبر رمز QR للمهني التواصل بشأن الطلب بموافقة صاحبه، دون تسجيل إعلاني. تُستخدم Cloudflare Turnstile للحد من إساءة الاستخدام. تنتهي صلاحية الطلبات غير المعالجة بعد 30 يومًا. يدير المهني جهات الاتصال المحفوظة ويحذفها عند انتفاء الحاجة إليها. تُراجع بيانات رمز QR أو جهة الاتصال المختارة من الجهاز قبل حفظها.",
      "المواعيد: خدمة الدعوة الخاصة للعملاء قيد الإعداد ولم تُفتح بعد للمواعيد الحقيقية. عند تفعيلها، يُستخدم الاسم والهاتف وسبب الموعد والوقت المطلوب وصفة الاستعجال لتنظيم الطلب وتأكيده أو تأجيله أو إلغائه فقط. هذه المعلومات ضرورية لتقديم الطلب. لا تُدخل بيانات حساسة. لا يلزم حساب عميل أو دفع أو اشتراك تسويقي. الدعوة صالحة سبعة أيام لطلب واحد، ويجب الحفاظ على سرية الرابط. يستطيع المهني المعني الاطلاع على المعلومات والتواصل مع العميل.",
      "تُستخدم الطلبات لتنفيذ الإجراءات التي يطلبها العميل وإدارة العلاقة مع المهني، وتُستخدم الضوابط التقنية للأمن والحد من التجاوزات. القاعدة المقررة للخدمة الحقيقية هي استبدال الاسم والهاتف وسبب الموعد في سجل المواعيد بعد 90 يومًا من انتهاء الموعد، بشرط التشغيل الفعلي لآلية الاحتفاظ بالبيانات. لا تحذف هذه العملية البيانات التي يحتفظ بها المهني بصورة منفصلة لغرض مشروع.",
      "تتطلب إشعارات المواعيد المهنية تفعيلًا اختياريًا مستقلًا لكل جهاز متوافق. تُستخدم معرفات الاشتراك والبيانات التقنية للإرسال عبر Web Push وإثبات الإذن لإدارة التنبيهات. يمكن سحب الإذن من إعدادات المتصفح أو الجهاز. تُحفظ بيانات الإرسال للمدة اللازمة للخدمة ومعالجة الأعطال. لا تُعد هذه التنبيهات موافقة إعلانية.",
      "لتصحيح البيانات المحفوظة في دليل الاتصالات أو المواعيد أو حذفها، تواصل مع المهني المعني. وللاستفسار عن المعالجة التقنية لدى دليل تونس أو تحديد الجهة المناسبة، راسل contact@dalil-tounes.com. تظل الحقوق المنطبقة على بياناتك قائمة."
    ]
  },
  "en": {
    "title": "7. Contacts and appointments",
    "paragraphs": [
      "These optional modules are limited to authorized professionals. The professional determines the purposes of their address book and appointments; Dalil Tounes provides the tools necessary for operation and security. Access is limited to the intended professional, their authorized users and necessary technical providers. For these modules, Vercel hosts the interface and Supabase hosts the database.",
      "Contacts: the professional may save names, businesses, phone numbers, email addresses, notes and follow-up dates. Voluntary QR sharing allows the intended professional to respond to the person's request with their agreement, without marketing registration. Cloudflare Turnstile helps prevent abuse. Pending requests expire after 30 days. Saved contacts are managed by the professional, who must delete them when no longer necessary. QR scanning or selection from device contacts, if supported by the browser, prepares an entry for review before saving.",
      "Appointments: the private invitation journey is being prepared and is not open to real appointments yet. Once enabled, the name, phone number, reason, requested time and urgency will be used solely to manage, confirm, reschedule or cancel the appointment. These details are required to request an appointment. Do not enter sensitive information. No client account, payment or marketing subscription is required. An invitation is valid for seven days for one request; keep the link private. The intended professional may view the details and contact the client.",
      "Requests support the steps requested by the client and the professional relationship; technical checks support security and abuse prevention. The planned rule for the live service is to replace the name, phone number and reason in the agenda 90 days after the appointment ends, subject to the retention mechanism being operational. This does not automatically erase data held separately by the professional for a legitimate purpose.",
      "Professional appointment alerts require separate optional activation on each compatible device. Subscription identifiers, Web Push delivery data and proof of authorization are used to deliver and manage alerts. Permission can be withdrawn in browser or device settings. Delivery data is retained as necessary for operation and incident handling. Alerts do not constitute marketing consent.",
      "To correct or erase contact or appointment details, contact the intended professional. For Dalil Tounes technical processing or help identifying the appropriate contact, email contact@dalil-tounes.com. Applicable data rights remain unchanged."
    ]
  },
  "it": {
    "title": "7. Contatti e appuntamenti",
    "paragraphs": [
      "Questi moduli facoltativi sono riservati ai professionisti autorizzati. Il professionista determina le finalità della propria rubrica e dei propri appuntamenti; Dalil Tounes fornisce gli strumenti tecnici necessari al funzionamento e alla sicurezza. Accedono ai dati il professionista destinatario, gli utenti da lui autorizzati e i fornitori tecnici necessari. Per questi moduli Vercel ospita l’interfaccia e Supabase la banca dati.",
      "Contatti: il professionista può registrare nome, azienda, telefono, e-mail, note e date di ricontatto. La condivisione volontaria tramite codice QR permette di essere ricontattati per la propria richiesta, con il proprio accordo, senza iscrizione pubblicitaria. Cloudflare Turnstile contribuisce a prevenire gli abusi. Le richieste non trattate scadono dopo 30 giorni. I contatti salvati sono gestiti dal professionista, che deve eliminarli quando non sono più necessari. La scansione del QR o la selezione di un contatto del dispositivo, se supportata, prepara una voce da verificare prima del salvataggio.",
      "Agenda: il percorso su invito privato è in preparazione e non è ancora aperto agli appuntamenti reali. Una volta attivato, nome, telefono, motivo, orario e urgenza serviranno soltanto per gestire, confermare, rinviare o annullare la richiesta. Questi dati sono necessari per chiedere un appuntamento. Non inserire dati sensibili. Non sono richiesti un account cliente, pagamenti o iscrizioni di marketing. L’invito vale sette giorni per una richiesta; il link deve rimanere privato. Il professionista destinatario può consultare i dati e ricontattare il cliente.",
      "Le richieste servono alle attività sollecitate dal cliente e alla gestione della relazione professionale; i controlli tecnici servono alla sicurezza e alla prevenzione degli abusi. La regola prevista per il servizio reale è sostituire nome, telefono e motivo nell’agenda 90 giorni dopo la fine dell’appuntamento, a condizione che il meccanismo di conservazione sia operativo. Ciò non elimina automaticamente dati conservati separatamente dal professionista per una finalità legittima.",
      "Le notifiche professionali richiedono un’attivazione facoltativa distinta per ogni dispositivo compatibile. Identificativi di iscrizione, dati tecnici di consegna Web Push e prova dell’autorizzazione servono a inviare e gestire gli avvisi. È possibile revocare il permesso nelle impostazioni del browser o del dispositivo. I dati di consegna sono conservati per il tempo necessario al servizio e alla gestione degli incidenti. Gli avvisi non costituiscono consenso al marketing.",
      "Per rettificare o cancellare i dati della rubrica o degli appuntamenti, contattare il professionista destinatario. Per i trattamenti tecnici di Dalil Tounes o per individuare il referente corretto, scrivere a contact@dalil-tounes.com. Restano applicabili i diritti sui dati."
    ]
  },
  "ru": {
    "title": "7. Контакты и запись на приём",
    "paragraphs": [
      "Эти дополнительные модули доступны только уполномоченным специалистам. Специалист определяет цели использования своей адресной книги и записей на приём; Dalil Tounes предоставляет технические средства для работы и безопасности. Доступ предоставляется специалисту-получателю, его уполномоченным пользователям и необходимым техническим поставщикам. Интерфейс этих модулей размещён на Vercel, база данных — на Supabase.",
      "Контакты: специалист может сохранять имя, компанию, телефон, электронную почту, заметки и даты последующего обращения. Добровольная передача данных через QR-код позволяет специалисту ответить на запрос с согласия пользователя, без подписки на рекламу. Cloudflare Turnstile используется для предотвращения злоупотреблений. Необработанные запросы истекают через 30 дней. Сохранёнными контактами управляет специалист, который должен удалять их, когда они больше не нужны. Сканирование QR-кода или выбор контакта устройства, если это поддерживается браузером, создаёт запись для проверки перед сохранением.",
      "Запись на приём: частные приглашения для клиентов готовятся и пока не открыты для реальных записей. После активации имя, телефон, причина обращения, время и срочность будут использоваться только для организации, подтверждения, переноса или отмены записи. Эти сведения необходимы для подачи запроса. Не вводите чувствительные данные. Не требуется клиентская учётная запись, оплата или рекламная подписка. Приглашение действует семь дней для одного запроса; не раскрывайте ссылку. Специалист-получатель сможет просмотреть сведения и связаться с клиентом.",
      "Запросы служат действиям, инициированным клиентом, и управлению отношениями со специалистом; технические проверки обеспечивают безопасность и предотвращают злоупотребления. Для реального сервиса предусмотрена замена имени, телефона и причины обращения через 90 дней после окончания приёма при условии работы механизма хранения. Это не удаляет автоматически данные, отдельно хранимые специалистом для законной цели.",
      "Профессиональные уведомления требуют отдельного добровольного включения на каждом совместимом устройстве. Идентификаторы подписки, технические данные доставки Web Push и подтверждение разрешения используются для отправки и управления уведомлениями. Разрешение можно отозвать в настройках браузера или устройства. Данные доставки хранятся столько, сколько необходимо для работы сервиса и устранения сбоев. Уведомления не означают согласия на рекламу.",
      "Для исправления или удаления данных адресной книги или записи обратитесь к специалисту-получателю. По вопросам технической обработки Dalil Tounes или поиска надлежащего адресата пишите на contact@dalil-tounes.com. Применимые права на данные сохраняются."
    ]
  }
};

const PrivacyPolicy: React.FC = () => {
  const { language } = useLanguage();
  const lang = (['fr', 'ar', 'en', 'it', 'ru'].includes(language) ? language : 'fr') as PublicLanguage;
  const copy = COPY[lang];
  const isRTL = lang === 'ar';

  return (
    <div className="public-surface min-h-screen bg-white" dir={isRTL ? 'rtl' : 'ltr'}>
      <SEOHead title={copy.seoTitle} description={copy.seoDescription} />

      <div className="pt-16 pb-10 px-4 border-b border-gray-100">
        <div className="max-w-3xl mx-auto text-center">
          <span className="inline-block text-xs uppercase tracking-[0.25em] text-[#D4AF37] font-medium mb-6">{copy.eyebrow}</span>
          <h1 className="public-title text-3xl md:text-4xl font-light text-gray-900 leading-tight" style={{ fontFamily: "'Playfair Display', serif" }}>{copy.title}</h1>
          <p className="mt-4 text-xs text-gray-400">{copy.updated}</p>
          <div className="w-12 h-px bg-[#D4AF37] mx-auto mt-8" />
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-12 space-y-10 text-gray-700 text-sm leading-relaxed">
        {[...copy.sections, PROFESSIONAL_PRIVACY[lang]].map((section, sectionIndex) => (
          <section key={section.title}>
            <h2 className="public-heading text-base font-semibold text-gray-900 uppercase tracking-wide mb-4">{section.title}</h2>

            {sectionIndex === 5 ? (
              <p>
                {copy.consentPrefix}{' '}
                <a href="mailto:contact@dalil-tounes.com" className="text-[#D4AF37] hover:underline">contact@dalil-tounes.com</a>
                {copy.consentSuffix}
              </p>
            ) : (
              <>
                {section.paragraphs?.[0] && <p>{section.paragraphs[0]}</p>}
                {section.bullets && (
                  <ul className={`mt-3 space-y-2 ${isRTL ? 'pr-4 border-r-2' : 'pl-4 border-l-2'} border-[#D4AF37]`}>
                    {section.bullets.map((item, index) => (
                      <li key={index}>
                        {item.lead && <span className="font-medium">{item.lead} </span>}
                        {item.text}
                      </li>
                    ))}
                  </ul>
                )}
                {section.paragraphs?.slice(1).map((paragraph, index) => <p key={index} className="mt-3">{paragraph}</p>)}
                {sectionIndex === 3 && (
                  <p className="mt-4">
                    {copy.contactPrefix}{' '}
                    <a href="mailto:contact@dalil-tounes.com" className="text-[#D4AF37] hover:underline">contact@dalil-tounes.com</a>.{' '}
                    {copy.contactSuffix}
                  </p>
                )}
              </>
            )}
          </section>
        ))}

        <p className="text-xs text-gray-400 pt-6 border-t border-gray-100">{copy.updated}</p>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
