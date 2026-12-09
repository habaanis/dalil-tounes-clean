import type { Language } from './i18n';

const translations = {
  fr: {
    home: {
      visibilityQuestion: 'Pourquoi votre présence sur Internet est-elle importante ?',
      visibilityCta: 'Comprendre en 30 secondes ↓',
      purposeTitle: 'À quoi sert Dalil Tounes ?',
      purposeDescription: "Dalil Tounes est une plateforme numérique qui met en relation les citoyens et les entreprises tunisiennes. Les entreprises y présentent leur activité grâce à une fiche professionnelle complète, tandis que les citoyens peuvent rechercher, comparer et contacter plus facilement les professionnels qui répondent à leurs besoins.",
      purposeCta: '👉 Découvrir à quoi sert Dalil Tounes →',
      findTitle: 'Trouver une entreprise',
      findText: 'Trouvez rapidement un artisan, un commerçant ou un professionnel partout en Tunisie.',
      visibilityTitle: 'Développer sa visibilité',
      visibilityText: 'Présentez votre activité grâce à une fiche professionnelle complète.',
      connectTitle: 'Mettre en relation',
      connectText: "Dalil Tounes rapproche les citoyens et les entreprises tunisiennes afin qu'ils puissent se retrouver plus facilement.",
      discoverTitle: 'Découvrir la plateforme',
      discoverText: 'Découvrez comment fonctionne Dalil Tounes, ses fonctionnalités actuelles et les évolutions à venir.',
      learnMore: 'En savoir plus',
      requestQuestion: 'Une question, une inscription ou une demande professionnelle ?',
      requestButton: "Demande d’information / inscription",
    },
    jobs: {
      postDescription: "Publiez vos offres d'emploi et trouvez les talents dont votre entreprise a besoin.",
      findDescription: "Consultez les opportunités d'emploi et déposez votre candidature en ligne.",
    },
  },
  ar: {
    home: {
      visibilityQuestion: 'لماذا يُعد حضورك على الإنترنت مهماً؟',
      visibilityCta: 'افهم ذلك في 30 ثانية ↓',
      purposeTitle: 'ما فائدة دليل تونس؟',
      purposeDescription: 'دليل تونس منصة رقمية تربط المواطنين بالمؤسسات التونسية. تعرض المؤسسات نشاطها من خلال بطاقة مهنية متكاملة، بينما يستطيع المواطنون البحث والمقارنة والتواصل بسهولة أكبر مع المهنيين الذين يلبّون احتياجاتهم.',
      purposeCta: '👉 اكتشف فائدة دليل تونس →',
      findTitle: 'العثور على مؤسسة',
      findText: 'اعثر بسرعة على حرفي أو متجر أو مهني في مختلف أنحاء تونس.',
      visibilityTitle: 'تطوير الظهور',
      visibilityText: 'قدّم نشاطك من خلال بطاقة مهنية متكاملة.',
      connectTitle: 'تسهيل التواصل',
      connectText: 'يقرّب دليل تونس المواطنين من المؤسسات التونسية ليسهل عليهم العثور على بعضهم والتواصل.',
      discoverTitle: 'اكتشاف المنصة',
      discoverText: 'اكتشف كيف يعمل دليل تونس، وخصائصه الحالية والتطورات القادمة.',
      learnMore: 'معرفة المزيد',
      requestQuestion: 'لديك سؤال أو طلب تسجيل أو طلب مهني؟',
      requestButton: 'طلب معلومات / تسجيل',
    },
    jobs: {
      postDescription: 'انشر عروض العمل وابحث عن الكفاءات التي تحتاجها مؤسستك.',
      findDescription: 'اطّلع على فرص العمل وقدّم ترشحك عبر الإنترنت.',
    },
  },
  en: {
    home: {
      visibilityQuestion: 'Why is your online presence important?', visibilityCta: 'Understand in 30 seconds ↓', purposeTitle: 'What is Dalil Tounes for?', purposeDescription: 'Dalil Tounes is a digital platform connecting Tunisian citizens and businesses. Businesses present their activity through a complete professional profile, while citizens can more easily search, compare and contact professionals who meet their needs.', purposeCta: '👉 Discover what Dalil Tounes is for →', findTitle: 'Find a business', findText: 'Quickly find a craftsperson, shop or professional anywhere in Tunisia.', visibilityTitle: 'Grow your visibility', visibilityText: 'Present your activity through a complete professional profile.', connectTitle: 'Create connections', connectText: 'Dalil Tounes brings Tunisian citizens and businesses closer together so they can find each other more easily.', discoverTitle: 'Discover the platform', discoverText: 'Discover how Dalil Tounes works, its current features and upcoming developments.', learnMore: 'Learn more', requestQuestion: 'A question, registration or professional request?', requestButton: 'Information / registration request',
    },
    jobs: { postDescription: 'Publish your job offers and find the talent your business needs.', findDescription: 'Browse job opportunities and submit your application online.' },
  },
  it: {
    home: {
      visibilityQuestion: 'Perché la tua presenza online è importante?', visibilityCta: 'Scoprilo in 30 secondi ↓', purposeTitle: 'A cosa serve Dalil Tounes?', purposeDescription: 'Dalil Tounes è una piattaforma digitale che mette in contatto cittadini e imprese tunisine. Le imprese presentano la propria attività con una scheda professionale completa, mentre i cittadini possono cercare, confrontare e contattare più facilmente i professionisti adatti alle loro esigenze.', purposeCta: '👉 Scopri a cosa serve Dalil Tounes →', findTitle: 'Trova un’impresa', findText: 'Trova rapidamente un artigiano, un commerciante o un professionista in tutta la Tunisia.', visibilityTitle: 'Sviluppa la visibilità', visibilityText: 'Presenta la tua attività con una scheda professionale completa.', connectTitle: 'Creare connessioni', connectText: 'Dalil Tounes avvicina cittadini e imprese tunisine per aiutarli a trovarsi più facilmente.', discoverTitle: 'Scopri la piattaforma', discoverText: 'Scopri come funziona Dalil Tounes, le funzionalità attuali e i prossimi sviluppi.', learnMore: 'Scopri di più', requestQuestion: 'Hai una domanda, una registrazione o una richiesta professionale?', requestButton: 'Richiesta informazioni / registrazione',
    },
    jobs: { postDescription: 'Pubblica le tue offerte di lavoro e trova i talenti di cui la tua impresa ha bisogno.', findDescription: 'Consulta le opportunità di lavoro e invia la tua candidatura online.' },
  },
  ru: {
    home: {
      visibilityQuestion: 'Почему важно ваше присутствие в интернете?', visibilityCta: 'Понять за 30 секунд ↓', purposeTitle: 'Для чего нужен Dalil Tounes?', purposeDescription: 'Dalil Tounes — цифровая платформа, которая связывает жителей Туниса и компании. Компании представляют свою деятельность в полноценном профессиональном профиле, а пользователи могут проще искать, сравнивать и связываться с подходящими специалистами.', purposeCta: '👉 Узнать, для чего нужен Dalil Tounes →', findTitle: 'Найти компанию', findText: 'Быстро найдите мастера, магазин или специалиста в любой точке Туниса.', visibilityTitle: 'Повысить видимость', visibilityText: 'Представьте свою деятельность в полноценном профессиональном профиле.', connectTitle: 'Налаживать связи', connectText: 'Dalil Tounes сближает жителей и компании Туниса, чтобы им было проще находить друг друга.', discoverTitle: 'Открыть платформу', discoverText: 'Узнайте, как работает Dalil Tounes, какие функции доступны сейчас и что появится дальше.', learnMore: 'Подробнее', requestQuestion: 'Есть вопрос, регистрация или профессиональный запрос?', requestButton: 'Запрос информации / регистрация',
    },
    jobs: { postDescription: 'Публикуйте вакансии и находите специалистов, которые нужны вашей компании.', findDescription: 'Просматривайте вакансии и отправляйте отклик онлайн.' },
  },
} satisfies Record<Language, object>;

export function getHomeJobsResidualTranslations(language: Language) {
  return translations[language] || translations.fr;
}
