import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronDown } from 'lucide-react';
import { SEOHead } from './SEOHead';
import { useLanguage } from '../context/LanguageContext';
import { bookletLabels, MY_BOOKLETS, BOOKLET_CHECKOUT } from './TravelBookletAccount';

type Lang = 'fr' | 'ar' | 'en' | 'it' | 'ru';
const COPY = {
  "fr": {
    "collection": "Les carnets de voyage",
    "home": "La Tunisie autrement",
    "homeText": "Préparez vos découvertes hors des sentiers battus : guides interactifs, bonnes adresses et conseils pratiques.",
    "catalogText": "Des guides pour découvrir les régions tunisiennes à votre rythme, avec ou sans voiture.",
    "tag": "Collection 01 · Sud tunisien",
    "book": "La route des ksour",
    "summary": "Deux jours de patrimoine, de rencontres et de découvertes autour de Ksar Hadada et Tataouine.",
    "cta": "Découvrir les carnets",
    "detail": "Découvrir le carnet",
    "price": "Tarifs prévus",
    "includes": "Carnet interactif + PDF · 12 mois de mises à jour",
    "pending": "Collection en préparation — aucune vente activée",
    "back": "Retour aux carnets",
    "homeBack": "Accueil",
    "tourism": "Tourisme & Expat",
    "duration": "2 jours · 1 nuit",
    "edition": "Première édition en français",
    "what": "Ce que contient le carnet",
    "features": [
      "Programme des deux journées et patrimoine des ksour",
      "Hébergements, restaurants, artisanat et contacts",
      "Transports avec et sans voiture",
      "Budget personnalisable et préparatifs à cocher",
      "Lecture adaptée au téléphone, rubriques +/− et taille du texte réglable",
      "PDF et copie interactive hors connexion"
    ],
    "sample": "Aperçu gratuit",
    "sample1": "Comprendre les ksour",
    "sample1text": "Les greniers collectifs du Sud tunisien sont composés de cellules appelées ghorfas. Ils témoignent des savoir-faire et de l'organisation communautaire de la région.",
    "sample2": "Préparer le séjour",
    "sample2text": "Choisissez vos dates, vérifiez l'hébergement, les horaires de transport et les conditions d'accès. Consultez les conseils officiels avant tout déplacement.",
    "safety": "Le programme est conditionnel aux recommandations de sécurité applicables. Reportez les étapes déconseillées.",
    "official": "Consulter les conseils officiels",
    "payment": "Achat unique prévu. Les moyens de paiement et l'accès sécurisé seront ouverts après validation.",
    "caption": "Photographie : Ciriltoul (2007), domaine public.",
    "preview": "Aperçu de validation"
  },
  "ar": {
    "collection": "دفاتر السفر",
    "home": "اكتشف تونس بطريقة مختلفة",
    "homeText": "حضّر رحلاتك خارج المسارات المعتادة: أدلة تفاعلية وعناوين مفيدة ونصائح عملية.",
    "catalogText": "أدلة لاكتشاف جهات تونس حسب نسقك، بسيارة أو بدونها.",
    "tag": "المجموعة 01 · الجنوب التونسي",
    "book": "طريق القصور",
    "summary": "يومان لاكتشاف التراث واللقاءات المحلية في قصر حدادة وتطاوين.",
    "cta": "اكتشف دفاتر السفر",
    "detail": "اكتشف الدفتر",
    "price": "الأسعار المقترحة",
    "includes": "دفتر تفاعلي وملف PDF · تحديثات لمدة 12 شهراً",
    "pending": "المجموعة قيد الإعداد — البيع غير مفعّل",
    "back": "العودة إلى دفاتر السفر",
    "homeBack": "الرئيسية",
    "tourism": "السياحة والاغتراب",
    "duration": "يومان · ليلة واحدة",
    "edition": "النسخة الأولى باللغة الفرنسية",
    "what": "محتوى الدفتر",
    "features": [
      "برنامج اليومين وتراث القصور",
      "إقامات ومطاعم وحرف وعناوين مفيدة",
      "التنقل بسيارة أو بدونها",
      "ميزانية قابلة للتعديل وقائمة تحضيرات",
      "قراءة مريحة على الهاتف وأقسام قابلة للطي وحجم خط قابل للتعديل",
      "ملف PDF ونسخة تفاعلية دون اتصال"
    ],
    "sample": "معاينة مجانية",
    "sample1": "تعرّف على القصور",
    "sample1text": "تتكوّن المخازن الجماعية في الجنوب التونسي من غرف تقليدية، وتشهد على مهارات السكان وتنظيمهم الجماعي.",
    "sample2": "حضّر رحلتك",
    "sample2text": "اختر التواريخ وتثبت من الإقامة ومواعيد النقل وإمكانية الوصول. اطلع على التوصيات الرسمية قبل التنقل.",
    "safety": "البرنامج مشروط بتوصيات السلامة المعمول بها. أجّل المراحل التي تنصح السلطات بتجنبها.",
    "official": "التوصيات الرسمية",
    "payment": "شراء مرة واحدة. سيتم فتح الدفع والنفاذ الآمن بعد المصادقة.",
    "caption": "الصورة: Ciriltoul (2007)، ملكية عامة.",
    "preview": "معاينة للمصادقة"
  },
  "en": {
    "collection": "Travel notebooks",
    "home": "Discover a different Tunisia",
    "homeText": "Plan your off-the-beaten-track discoveries with interactive guides, local addresses and practical tips.",
    "catalogText": "Guides to explore Tunisia at your own pace, with or without a car.",
    "tag": "Collection 01 · Southern Tunisia",
    "book": "The ksour route",
    "summary": "Two days of heritage, local encounters and discoveries around Ksar Hadada and Tataouine.",
    "cta": "Explore travel notebooks",
    "detail": "Discover the notebook",
    "price": "Proposed prices",
    "includes": "Interactive guide + PDF · 12 months of updates",
    "pending": "Collection in preparation — sales not enabled",
    "back": "Back to travel notebooks",
    "homeBack": "Home",
    "tourism": "Tourism & Expat",
    "duration": "2 days · 1 night",
    "edition": "First edition in French",
    "what": "What's inside",
    "features": [
      "Two-day itinerary and ksour heritage",
      "Accommodation, dining, crafts and contacts",
      "Transport with or without a car",
      "Customisable budget and preparation checklist",
      "Mobile reading, expandable sections and adjustable text size",
      "PDF and offline interactive copy"
    ],
    "sample": "Free preview",
    "sample1": "Understanding the ksour",
    "sample1text": "The communal granaries of southern Tunisia are made up of cells called ghorfas, reflecting local skills and community organisation.",
    "sample2": "Preparing your stay",
    "sample2text": "Choose your dates, verify accommodation, transport schedules and access conditions. Check official travel advice before travelling.",
    "safety": "The itinerary is conditional on applicable travel advice. Postpone any advised-against stages.",
    "official": "Check official travel advice",
    "payment": "One-time purchase planned. Payment and secure access will be enabled after validation.",
    "caption": "Photo: Ciriltoul (2007), public domain.",
    "preview": "Review preview"
  },
  "it": {
    "collection": "Diari di viaggio",
    "home": "Scopri una Tunisia diversa",
    "homeText": "Prepara le tue scoperte fuori dai percorsi abituali con guide interattive, indirizzi e consigli pratici.",
    "catalogText": "Guide per esplorare la Tunisia al tuo ritmo, con o senza auto.",
    "tag": "Collezione 01 · Tunisia meridionale",
    "book": "La via degli ksour",
    "summary": "Due giorni di patrimonio, incontri e scoperte intorno a Ksar Hadada e Tataouine.",
    "cta": "Scopri i diari di viaggio",
    "detail": "Scopri il diario",
    "price": "Prezzi previsti",
    "includes": "Guida interattiva + PDF · 12 mesi di aggiornamenti",
    "pending": "Collezione in preparazione — vendita non attiva",
    "back": "Torna ai diari di viaggio",
    "homeBack": "Home",
    "tourism": "Turismo ed espatrio",
    "duration": "2 giorni · 1 notte",
    "edition": "Prima edizione in francese",
    "what": "Contenuto del diario",
    "features": [
      "Itinerario di due giorni e patrimonio degli ksour",
      "Alloggi, ristoranti, artigianato e contatti",
      "Trasporti con o senza auto",
      "Budget personalizzabile e lista dei preparativi",
      "Lettura mobile, sezioni espandibili e testo regolabile",
      "PDF e copia interattiva offline"
    ],
    "sample": "Anteprima gratuita",
    "sample1": "Conoscere gli ksour",
    "sample1text": "I granai collettivi della Tunisia meridionale sono composti da celle chiamate ghorfas e testimoniano le competenze e l'organizzazione delle comunità locali.",
    "sample2": "Preparare il soggiorno",
    "sample2text": "Scegli le date e verifica alloggi, orari dei trasporti e accessibilità. Consulta gli avvisi ufficiali prima del viaggio.",
    "safety": "L'itinerario dipende dagli avvisi di sicurezza applicabili. Rinvia le tappe sconsigliate.",
    "official": "Consulta gli avvisi ufficiali",
    "payment": "Acquisto singolo previsto. Pagamento e accesso sicuro saranno attivati dopo la convalida.",
    "caption": "Foto: Ciriltoul (2007), pubblico dominio.",
    "preview": "Anteprima per convalida"
  },
  "ru": {
    "collection": "Путевые блокноты",
    "home": "Откройте другой Тунис",
    "homeText": "Интерактивные путеводители, местные адреса и практические советы для необычных маршрутов.",
    "catalogText": "Путеводители по Тунису в вашем темпе, с автомобилем или без него.",
    "tag": "Коллекция 01 · Южный Тунис",
    "book": "Маршрут ксуров",
    "summary": "Два дня знакомства с наследием и местными традициями Ксар-Хадада и Татауина.",
    "cta": "Смотреть путеводители",
    "detail": "Открыть путеводитель",
    "price": "Планируемые цены",
    "includes": "Интерактивный путеводитель + PDF · 12 месяцев обновлений",
    "pending": "Коллекция готовится — продажи не открыты",
    "back": "Назад к путеводителям",
    "homeBack": "Главная",
    "tourism": "Туризм и переезд",
    "duration": "2 дня · 1 ночь",
    "edition": "Первое издание на французском языке",
    "what": "Что входит",
    "features": [
      "Маршрут на два дня и наследие ксуров",
      "Жильё, рестораны, ремёсла и контакты",
      "Транспорт с автомобилем или без него",
      "Настраиваемый бюджет и список подготовки",
      "Чтение на телефоне, раскрывающиеся разделы и размер текста",
      "PDF и интерактивная копия без интернета"
    ],
    "sample": "Бесплатный фрагмент",
    "sample1": "Что такое ксуры",
    "sample1text": "Общественные зернохранилища юга Туниса состоят из ячеек, называемых горфами, и отражают местные ремёсла и традиции коллективной жизни.",
    "sample2": "Подготовка к поездке",
    "sample2text": "Выберите даты, проверьте жильё, расписание транспорта и доступность. Перед поездкой ознакомьтесь с официальными рекомендациями.",
    "safety": "Маршрут зависит от действующих рекомендаций по безопасности. Отложите поездки в районы, посещение которых не рекомендуется.",
    "official": "Официальные рекомендации",
    "payment": "Планируется разовая покупка. Оплата и защищённый доступ будут доступны после проверки.",
    "caption": "Фото: Ciriltoul (2007), общественное достояние.",
    "preview": "Предпросмотр для проверки"
  }
} as const;
const CATALOG = '/carnets-de-voyage';
const DETAIL = CATALOG + '/route-des-ksour';
const COVER = "data:image/webp;base64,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";
const photoSource = 'https://commons.wikimedia.org/wiki/File:Ksar_Hadada_3.jpg';
const securityUrl = 'https://www.diplomatie.gouv.fr/fr/conseils-aux-voyageurs/conseils-par-pays-destination/tunisie/';
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#B68C3B] bg-[#D6B86D] px-4 py-2 text-sm font-semibold text-[#292725] transition hover:bg-[#E4CB91] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#967132]';
const card = 'rounded-2xl border border-[#D9C9A4] bg-[#FFFCF7] p-4 text-[#292725] shadow-sm';
function getLang(language: string): Lang { return Object.prototype.hasOwnProperty.call(COPY,language) ? language as Lang : 'fr'; }

function Cover({ className }: { className: string }) {
  return <img src={COVER} alt="Ksar Hadada, Tunisie" className={className} loading="lazy" decoding="async" />;
}

export function TravelBookletPromo({ lang, placement = 'home' }: { lang: Lang; placement?: 'home' | 'tourism' }) {
  const t = COPY[lang];
  if (placement === 'home') {
    return <section className="mx-auto mt-3 max-w-3xl rounded-xl border border-[#D9C9A4] bg-[#FFFCF7] p-2.5 text-start text-[#292725] shadow-sm sm:p-3" aria-label={t.collection}>
      <div className="flex items-start gap-2.5 sm:gap-3">
        <Cover className="h-[68px] w-[68px] shrink-0 rounded-lg object-cover sm:h-[76px] sm:w-24" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#785920]">{t.collection}</p>
          <h2 className="mt-0.5 font-serif text-base leading-tight sm:text-lg">{t.home}</h2>
          <p className="mt-1 text-xs leading-4 text-gray-700">{t.homeText}</p>
          <Link to={CATALOG} className="inline-flex min-h-11 max-w-full items-center gap-1.5 text-start text-xs font-semibold text-[#785920] underline decoration-[#B68C3B] underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#967132]">{t.cta}<ArrowRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" /></Link>
        </div>
      </div>
      <p className="text-[10px] leading-4 text-gray-600">{t.pending}</p>
    </section>;
  }
  return <section className={card + ' mt-4 text-start'} aria-label={t.collection}>
    <div className="flex items-start gap-3 sm:gap-4">
      <Cover className="h-28 w-24 shrink-0 rounded-xl object-cover sm:h-32 sm:w-40" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#967132]"><BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />{t.collection}</p>
        <h2 className="mt-1 font-serif text-lg leading-tight sm:text-xl">{t.book}</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-gray-700 sm:text-sm">{t.summary}</p>
        <p className="mt-2 text-xs font-medium text-[#785920]">{t.includes}</p>
      </div>
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p className="text-[11px] text-gray-600">{t.pending}</p>
      <Link to={DETAIL} className={action}>{t.detail}<ArrowRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" /></Link>
    </div>
  </section>;
}

export default function TravelBooklets({ detail = false }: { detail?: boolean }) {
  const { language } = useLanguage();
  const lang = getLang(language);
  const t = COPY[lang];
  const pathname = detail ? DETAIL : CATALOG;
  return <main dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen bg-[#FAF6EB] px-4 py-5 text-[#292725] sm:py-8">
    <SEOHead title={detail ? 'La route des ksour en 2 jours | Carnet de voyage Dalil Tounes' : 'Carnets de voyage en Tunisie | Dalil Tounes'} description={detail ? 'Découvrez le carnet interactif de la route des ksour : Ksar Hadada, Tataouine, patrimoine, transports, hébergements, budget et conseils de préparation.' : 'Découvrez la Tunisie autrement grâce aux carnets de voyage interactifs de Dalil Tounes : itinéraires, découvertes locales et conseils pratiques.'} currentPath={pathname} canonical={'https://dalil-tounes.com' + pathname} noindex={true} />
    <div className={detail ? "mx-auto max-w-3xl space-y-4" : "mx-auto max-w-3xl space-y-2.5"}>
      <nav className="flex flex-wrap gap-3 text-xs font-medium text-[#785920]" aria-label={t.collection}>
        <Link to="/">{t.homeBack}</Link><span aria-hidden="true">/</span><Link to="/citizens/tourism">{t.tourism}</Link>
        {detail && <><span aria-hidden="true">/</span><Link to={CATALOG}>{t.collection}</Link></>}
        <Link to={MY_BOOKLETS} className="font-semibold underline underline-offset-4">{bookletLabels(language).mine}</Link>
      </nav>
      <div className={detail ? "flex items-center gap-3 border-b border-[#D9C9A4] pb-3" : "flex items-center gap-2 border-b border-[#D9C9A4] pb-2"}>
        <img src="/icons/dalil-logo-emblem-2026.png" alt="Dalil Tounes" className={detail ? "h-11 w-11 object-contain" : "h-8 w-8 object-contain"} />
        <div><p className="text-xs font-semibold tracking-widest text-[#967132]">DALIL TOUNES</p><p className="text-sm">{t.collection}</p></div>
      </div>
      <p role="status" className="rounded-xl border border-[#D9C9A4] bg-white/70 px-3 py-2 text-xs text-gray-600">{t.preview} · {t.pending}</p>
      {!detail ? <>
        <header><h1 className="font-serif text-2xl leading-tight sm:text-3xl">{t.home}</h1><p className="mt-1 text-xs leading-5 text-gray-700 sm:text-sm">{t.catalogText}</p></header>
        <div className="grid gap-3 sm:grid-cols-2">
          <article className="min-w-0 rounded-xl border border-[#D9C9A4] bg-[#FFFCF7] p-3 text-[#292725] shadow-sm">
            <div className="flex items-start gap-3">
              <Cover className="h-24 w-20 shrink-0 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#785920]">{t.tag}</p>
                <h2 className="mt-0.5 font-serif text-lg leading-tight">{t.book}</h2>
                <p className="mt-1 text-xs leading-4 text-gray-700">{t.summary}</p>
                <p className="mt-1 text-[11px] leading-4 text-gray-600">{t.duration} · {t.edition}</p>
              </div>
            </div>
            <p className="mt-2 text-xs leading-5 text-gray-700">{t.includes}</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8DCC2] pt-2">
              <div className="text-[#785920]"><p className="text-[10px]">{t.price}</p><p className="text-sm font-semibold">9,90 DT / 4,90 €</p></div>
              <Link className={action + ' !rounded-lg !px-3 !text-xs'} to={DETAIL}>{t.detail}<ArrowRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" /></Link>
            </div>
          </article>
        </div>
      </> : <>
        <header className={card}>
          <Cover className="aspect-[16/9] w-full rounded-xl object-cover" />
          <a href={photoSource} className="mt-1 block text-[10px] text-gray-600 underline" target="_blank" rel="noopener noreferrer">{t.caption}</a>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[#967132]">{t.tag}</p>
          <h1 className="mt-1 font-serif text-3xl leading-tight sm:text-4xl">{t.book}</h1>
          <p className="mt-2 text-sm leading-6 text-gray-700">{t.summary}</p>
          <p className="mt-3 text-xs font-semibold text-[#785920]">{t.duration} · {t.edition}</p>
        </header>
        <section className={card}>
          <h2 className="font-serif text-xl">{t.what}</h2>
          <ul className="mt-3 space-y-2 text-sm text-gray-700">{t.features.map(text=><li key={text} className="flex gap-2"><span className="font-semibold text-[#967132]" aria-hidden="true">✓</span><span>{text}</span></li>)}</ul>
        </section>
        <section className={card}>
          <h2 className="font-serif text-xl">{t.sample}</h2>
          {[{title:t.sample1,text:t.sample1text},{title:t.sample2,text:t.sample2text}].map(s=><details key={s.title} className="mt-3 rounded-xl border border-[#D9C9A4] bg-white p-3"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">{s.title}<ChevronDown className="h-4 w-4 text-[#967132]" aria-hidden="true" /></summary><p className="mt-2 text-sm leading-6 text-gray-700">{s.text}</p></details>)}
          <p className="mt-4 border-s-2 border-[#967132] ps-3 text-xs leading-5 text-gray-700">{t.safety} <a className="underline" href={securityUrl} target="_blank" rel="noopener noreferrer">{t.official}</a></p>
        </section>
        <section className={card}>
          <p className="text-xs font-medium uppercase tracking-wide text-[#967132]">{t.price}</p>
          <p className="mt-1 font-serif text-3xl">9,90 DT <span className="text-sm text-gray-500">/</span> 4,90 €</p>
          <p className="mt-2 text-sm font-medium">{t.includes}</p>
          <p className="mt-3 text-sm leading-relaxed text-gray-600">{t.payment}</p>
          <Link to={BOOKLET_CHECKOUT} className={action + " mt-3 w-full"}>{bookletLabels(language).buy}</Link>
          <p className="mt-2 rounded-lg border border-[#D9C9A4] px-3 py-2 text-center text-xs text-gray-600">{t.pending}</p>
        </section>
        <Link to={CATALOG} className="inline-flex min-h-11 items-center text-sm font-medium text-[#785920] underline">{t.back}</Link>
      </>}
    </div>
  </main>;
}
