import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { SEOHead } from './SEOHead';
import { BookOpen, Download, FileText, Lock, CreditCard, Landmark } from 'lucide-react';

type Lang = 'fr' | 'ar' | 'en' | 'it' | 'ru';
const COPY = {
  "fr": {
    "mine": "Mes carnets de voyage",
    "buy": "Choisir mon paiement",
    "demo": "Démonstration — aucun paiement ni achat réel",
    "intro": "Retrouvez vos carnets sur le site et dans l’application avec votre compte Dalil Tounes.",
    "connect": "Se connecter à mon compte",
    "connected": "Compte connecté",
    "checking": "Vérification de la connexion…",
    "guest": "Vous pouvez tester cet aperçu sans vous connecter.",
    "notActive": "La vente et la consultation des achats réels ne sont pas encore ouvertes.",
    "choose": "Moyen de paiement",
    "eur": "Carte bancaire · Stripe",
    "tnd": "Virement bancaire tunisien",
    "eurText": "Le paiement sera confirmé automatiquement par Stripe avant l’ouverture du carnet.",
    "tndText": "Les coordonnées bancaires seront communiquées lorsque les ventes seront ouvertes. L’administrateur vérifiera la réception du virement avant l’ouverture.",
    "noPay": "Aucun débit ni virement ne sera demandé dans cette preview.",
    "test": "Tester le parcours",
    "testStates": "État fictif à tester",
    "empty": "Aucun achat",
    "waiting": "Paiement en attente",
    "paid": "Achat confirmé (simulation)",
    "emptyText": "Vos carnets apparaîtront ici après votre premier achat confirmé.",
    "waitText": "Le carnet reste verrouillé jusqu’à la confirmation du paiement.",
    "paidText": "Voici les possibilités qui seront proposées après achat. La démonstration ne donne accès qu’à un extrait gratuit.",
    "formats": "Trois façons de lire",
    "app": "Lire dans Dalil Tounes",
    "appText": "Retrouvez le carnet dans votre espace personnel.",
    "offline": "Télécharger la version interactive",
    "offlineText": "Fichier HTML autonome à ouvrir dans un navigateur compatible, même hors connexion. Sur certains téléphones, l’ouverture locale doit être testée.",
    "pdf": "Télécharger le PDF",
    "pdfText": "Une version à conserver et à imprimer, sans connexion.",
    "sample": "Télécharger l’extrait gratuit (HTML, français)",
    "sampleHelp": "Un vrai petit fichier de test avec rubriques repliables et budget. Ce n’est pas le carnet complet. Dans Téléchargements/Fichiers, ouvrez-le avec un navigateur compatible.",
    "locked": "Fichiers complets disponibles après ouverture des ventes et confirmation du paiement.",
    "permanent": "Votre édition achetée restera accessible. Les mises à jour publiées pendant les 12 mois suivant l’achat seront incluses.",
    "back": "Retour à la collection",
    "read": "Voir la présentation gratuite",
    "testBank": "Simuler un virement en attente",
    "testCard": "Simuler une confirmation Stripe",
    "review": "Simuler la validation du virement",
    "reset": "Recommencer",
    "price": "Prix prévu",
    "payment": "Paiement à venir",
    "pdfSample": "Le PDF complet sera ajouté à l’ouverture des ventes."
  },
  "ar": {
    "mine": "دفاتر سفري",
    "buy": "اختر طريقة الدفع",
    "demo": "عرض تجريبي — لا دفع ولا شراء حقيقي",
    "intro": "ستجد دفاتر سفرك في الموقع والتطبيق بنفس حساب دليل تونس.",
    "connect": "تسجيل الدخول إلى حسابي",
    "connected": "الحساب متصل",
    "checking": "جار التحقق من الاتصال…",
    "guest": "يمكنك تجربة هذا العرض دون تسجيل الدخول.",
    "notActive": "البيع وعرض المشتريات الحقيقية غير متاحين بعد.",
    "choose": "طريقة الدفع",
    "eur": "بطاقة بنكية · Stripe",
    "tnd": "تحويل بنكي تونسي",
    "eurText": "سيؤكد Stripe الدفع آلياً قبل فتح الدفتر.",
    "tndText": "ستُعرض البيانات البنكية عند فتح البيع. يتحقق المسؤول من وصول التحويل قبل فتح الدفتر.",
    "noPay": "لن يُطلب أي دفع أو تحويل في هذا العرض.",
    "test": "جرّب المسار",
    "testStates": "حالة تجريبية",
    "empty": "لا مشتريات",
    "waiting": "الدفع قيد التحقق",
    "paid": "شراء مؤكد (محاكاة)",
    "emptyText": "ستظهر دفاترك هنا بعد تأكيد أول عملية شراء.",
    "waitText": "يبقى الدفتر مغلقاً إلى حين تأكيد الدفع.",
    "paidText": "هذه الخيارات ستتاح بعد الشراء. العرض التجريبي يتيح مقتطفاً مجانياً فقط.",
    "formats": "ثلاث طرق للقراءة",
    "app": "القراءة في دليل تونس",
    "appText": "اعثر على الدفتر في فضائك الشخصي.",
    "offline": "تحميل النسخة التفاعلية",
    "offlineText": "ملف HTML مستقل يعمل دون اتصال في متصفح متوافق؛ يجب اختبار فتحه محلياً على الهاتف.",
    "pdf": "تحميل PDF",
    "pdfText": "نسخة للحفظ والطباعة دون إنترنت.",
    "sample": "تحميل مقتطف مجاني (HTML بالفرنسية)",
    "sampleHelp": "ملف تجريبي حقيقي بأقسام قابلة للطي وميزانية. ليس الدفتر الكامل. افتحه من ملفات التنزيل في متصفح متوافق.",
    "locked": "الملفات الكاملة متاحة بعد فتح البيع وتأكيد الدفع.",
    "permanent": "تحتفظ بالنسخة المشتراة وتستفيد من التحديثات المنشورة خلال 12 شهراً بعد الشراء.",
    "back": "العودة إلى المجموعة",
    "read": "عرض التقديم المجاني",
    "testBank": "محاكاة تحويل قيد التحقق",
    "testCard": "محاكاة تأكيد Stripe",
    "review": "محاكاة التحقق من التحويل",
    "reset": "إعادة التجربة",
    "price": "السعر المقترح",
    "payment": "الدفع قريباً",
    "pdfSample": "سيضاف ملف PDF الكامل عند فتح البيع."
  },
  "en": {
    "mine": "My travel notebooks",
    "buy": "Choose my payment",
    "demo": "Demo — no real payment or purchase",
    "intro": "Find your notebooks on the website and app with your Dalil Tounes account.",
    "connect": "Sign in to my account",
    "connected": "Signed in",
    "checking": "Checking sign-in…",
    "guest": "You can try this preview without signing in.",
    "notActive": "Real sales and purchase history are not open yet.",
    "choose": "Payment method",
    "eur": "Card payment · Stripe",
    "tnd": "Tunisian bank transfer",
    "eurText": "Stripe will automatically confirm payment before unlocking the notebook.",
    "tndText": "Bank details will be provided when sales open. The administrator will verify receipt before unlocking the notebook.",
    "noPay": "No charge or transfer will be requested in this preview.",
    "test": "Try the journey",
    "testStates": "Simulated status",
    "empty": "No purchases",
    "waiting": "Payment pending",
    "paid": "Purchase confirmed (simulation)",
    "emptyText": "Your notebooks will appear here after your first confirmed purchase.",
    "waitText": "The notebook stays locked until payment is confirmed.",
    "paidText": "These options will be available after purchase. The demo only provides a free excerpt.",
    "formats": "Three ways to read",
    "app": "Read in Dalil Tounes",
    "appText": "Find the notebook in your personal account.",
    "offline": "Download interactive version",
    "offlineText": "A standalone HTML file for a compatible browser, even offline. Local opening needs testing on some phones.",
    "pdf": "Download PDF",
    "pdfText": "Save and print a copy without an internet connection.",
    "sample": "Download free excerpt (HTML, French)",
    "sampleHelp": "A real test file with expandable sections and a budget. Not the full notebook. Open it from Downloads/Files in a compatible browser.",
    "locked": "Full files become available after sales open and payment is confirmed.",
    "permanent": "Keep the edition you bought. Updates published within 12 months of purchase are included.",
    "back": "Back to collection",
    "read": "View free presentation",
    "testBank": "Simulate pending bank transfer",
    "testCard": "Simulate Stripe confirmation",
    "review": "Simulate transfer verification",
    "reset": "Start again",
    "price": "Proposed price",
    "payment": "Payment coming soon",
    "pdfSample": "The full PDF will be added when sales open."
  },
  "it": {
    "mine": "I miei diari di viaggio",
    "buy": "Scegli il pagamento",
    "demo": "Dimostrazione — nessun pagamento o acquisto reale",
    "intro": "Ritrova i tuoi diari sul sito e nell'app con il tuo account Dalil Tounes.",
    "connect": "Accedi al mio account",
    "connected": "Accesso effettuato",
    "checking": "Verifica dell’accesso…",
    "guest": "Puoi provare l’anteprima senza accedere.",
    "notActive": "Le vendite e gli acquisti reali non sono ancora disponibili.",
    "choose": "Metodo di pagamento",
    "eur": "Carta bancaria · Stripe",
    "tnd": "Bonifico bancario tunisino",
    "eurText": "Stripe confermerà il pagamento prima di sbloccare il diario.",
    "tndText": "Le coordinate bancarie saranno fornite all'apertura delle vendite. L'amministratore verificherà la ricezione del bonifico.",
    "noPay": "Nessun addebito o bonifico in questa anteprima.",
    "test": "Prova il percorso",
    "testStates": "Stato simulato",
    "empty": "Nessun acquisto",
    "waiting": "Pagamento in attesa",
    "paid": "Acquisto confermato (simulazione)",
    "emptyText": "I tuoi diari appariranno qui dopo il primo acquisto confermato.",
    "waitText": "Il diario resta bloccato fino alla conferma del pagamento.",
    "paidText": "Queste opzioni saranno disponibili dopo l'acquisto. La demo offre solo un estratto gratuito.",
    "formats": "Tre modi di leggere",
    "app": "Leggi in Dalil Tounes",
    "appText": "Ritrova il diario nel tuo spazio personale.",
    "offline": "Scarica la versione interattiva",
    "offlineText": "File HTML autonomo in un browser compatibile anche offline. Verificare l'apertura locale sul telefono.",
    "pdf": "Scarica PDF",
    "pdfText": "Salva e stampa una copia offline.",
    "sample": "Scarica l'estratto gratuito (HTML, francese)",
    "sampleHelp": "Vero file di prova con sezioni espandibili e budget. Non è il diario completo. Aprilo dai download in un browser compatibile.",
    "locked": "File completi disponibili dopo apertura delle vendite e conferma del pagamento.",
    "permanent": "Conservi l'edizione acquistata. Aggiornamenti pubblicati nei 12 mesi successivi inclusi.",
    "back": "Torna alla collezione",
    "read": "Visualizza la presentazione gratuita",
    "testBank": "Simula un bonifico in attesa",
    "testCard": "Simula la conferma Stripe",
    "review": "Simula la verifica del bonifico",
    "reset": "Ricomincia",
    "price": "Prezzo previsto",
    "payment": "Pagamento in arrivo",
    "pdfSample": "Il PDF completo sarà aggiunto all'apertura delle vendite."
  },
  "ru": {
    "mine": "Мои путевые блокноты",
    "buy": "Выбрать способ оплаты",
    "demo": "Демонстрация — без реальной оплаты и покупки",
    "intro": "Ваши путеводители будут доступны на сайте и в приложении через аккаунт Dalil Tounes.",
    "connect": "Войти в аккаунт",
    "connected": "Вход выполнен",
    "checking": "Проверка входа…",
    "guest": "Можно попробовать без входа.",
    "notActive": "Реальные продажи и история покупок ещё недоступны.",
    "choose": "Способ оплаты",
    "eur": "Банковская карта · Stripe",
    "tnd": "Тунисский банковский перевод",
    "eurText": "Stripe подтвердит оплату до открытия путеводителя.",
    "tndText": "Реквизиты появятся после начала продаж. Администратор проверит поступление перевода.",
    "noPay": "В этой демоверсии оплата и перевод не запрашиваются.",
    "test": "Попробовать",
    "testStates": "Тестовый статус",
    "empty": "Нет покупок",
    "waiting": "Ожидание оплаты",
    "paid": "Покупка подтверждена (симуляция)",
    "emptyText": "Путеводители появятся здесь после первой подтверждённой покупки.",
    "waitText": "Путеводитель закрыт до подтверждения оплаты.",
    "paidText": "Эти возможности будут доступны после покупки. В демоверсии доступен только бесплатный фрагмент.",
    "formats": "Три способа чтения",
    "app": "Читать в Dalil Tounes",
    "appText": "Путеводитель в личном кабинете.",
    "offline": "Скачать интерактивную версию",
    "offlineText": "Автономный HTML-файл в совместимом браузере, в том числе без интернета. Проверьте открытие на телефоне.",
    "pdf": "Скачать PDF",
    "pdfText": "Сохранить и распечатать копию без интернета.",
    "sample": "Скачать бесплатный фрагмент (HTML, французский)",
    "sampleHelp": "Настоящий тестовый файл с раскрывающимися разделами и бюджетом. Не полный путеводитель. Откройте из папки загрузок в совместимом браузере.",
    "locked": "Полные файлы доступны после начала продаж и подтверждения оплаты.",
    "permanent": "Купленное издание сохраняется. Обновления, опубликованные в течение 12 месяцев после покупки, включены.",
    "back": "Назад к коллекции",
    "read": "Смотреть бесплатное описание",
    "testBank": "Имитировать ожидание перевода",
    "testCard": "Имитировать подтверждение Stripe",
    "review": "Имитировать проверку перевода",
    "reset": "Начать заново",
    "price": "Планируемая цена",
    "payment": "Оплата скоро",
    "pdfSample": "Полный PDF будет добавлен после начала продаж."
  }
} as const;
const CATALOG = '/carnets-de-voyage';
const DETAIL = CATALOG + '/route-des-ksour';
export const MY_BOOKLETS = CATALOG + '/mes-carnets';
export const BOOKLET_CHECKOUT = CATALOG + '/achat';
export function bookletLabels(language: string) { return COPY[Object.prototype.hasOwnProperty.call(COPY,language) ? language as Lang : 'fr']; }
const panel = 'rounded-xl border border-[#D9C9A4] bg-[#FFFCF7] p-3 sm:p-4 shadow-sm';
const action = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#B68C3B] bg-[#D6B86D] px-3 py-2 text-sm font-semibold text-[#292725] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#967132]';
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#D9C9A4] bg-white px-3 py-2 text-sm font-medium text-[#785920] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#967132]';
type SimState = 'empty' | 'waiting' | 'paid';
export default function TravelBookletAccount({ checkout = false }: { checkout?: boolean }) {
  const { language } = useLanguage();
  const t = bookletLabels(language);
  const { user, loading } = useAuth();
  const [method, setMethod] = useState<'stripe' | 'transfer'>('stripe');
  const [simulation, setSimulation] = useState<SimState>('empty');
  const path = checkout ? BOOKLET_CHECKOUT : MY_BOOKLETS;
  const statuses: Record<SimState,string> = {empty:t.empty,waiting:t.waiting,paid:t.paid};
  return <div dir={language === 'ar' ? 'rtl' : 'ltr'} className="bg-[#FAF6EB] px-3 py-4 pb-8 text-[#292725]">
    <SEOHead title={(checkout ? t.buy : t.mine) + ' | Dalil Tounes'} description={t.demo} currentPath={path} canonical={'https://dalil-tounes.com' + path} noindex={true}/>
    <div className="mx-auto max-w-xl space-y-3">
      <Link to={CATALOG} className="inline-flex min-h-11 items-center text-xs font-medium text-[#785920] underline">{t.back}</Link>
      <header className="flex items-center gap-3">
        <img src="/icons/dalil-logo-emblem-2026.png" alt="Dalil Tounes" className="h-10 w-10 object-contain"/>
        <div><p className="text-[10px] font-semibold tracking-widest text-[#967132]">DALIL TOUNES</p><h1 className="font-serif text-2xl leading-tight">{checkout ? t.buy : t.mine}</h1></div>
      </header>
      <p role="status" className="rounded-lg border border-[#D9C9A4] bg-white px-3 py-2 text-xs font-semibold text-[#785920]">{t.demo}</p>
      <section className={panel}>
        <p className="text-sm leading-6">{t.intro}</p>
        <p className="mt-1 text-xs text-gray-600" aria-live="polite">{loading ? t.checking : user ? t.connected : t.guest}</p>
        {!loading && !user && <Link to="/login" state={{from:path}} className={secondary + ' mt-2'}>{t.connect}</Link>}
        <p className="mt-2 text-xs text-gray-600">{t.notActive}</p>
      </section>
      {checkout ? <section className={panel}>
        <h2 className="font-serif text-lg">La route des ksour</h2>
        <fieldset className="mt-3 space-y-2">
          <legend className="mb-1 text-sm font-semibold">{t.choose}</legend>
          {([{id:'stripe',title:t.eur,amount:'4,90 €',Icon:CreditCard},{id:'transfer',title:t.tnd,amount:'9,90 DT',Icon:Landmark}] as const).map(({id,title,amount,Icon})=><label key={id} className={'flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border p-3 ' + (method===id?'border-[#B68C3B] bg-[#FAF1DD]':'border-[#D9C9A4] bg-white')}>
            <input type="radio" name="booklet-method" checked={method===id} onChange={()=>{setMethod(id);setSimulation('empty')}} className="h-4 w-4 shrink-0 accent-[#967132]"/>
            <Icon className="h-5 w-5 shrink-0 text-[#967132]" aria-hidden="true"/>
            <span className="min-w-0 flex-1 text-sm font-medium">{title}</span><strong className="shrink-0 text-sm text-[#785920]">{amount}</strong>
          </label>)}
        </fieldset>
        <p className="mt-3 text-xs leading-5 text-gray-600">{method === 'stripe' ? t.eurText : t.tndText}</p>
        <p className="mt-2 text-xs font-medium text-[#785920]">{t.noPay}</p>
        <button type="button" className={action + ' mt-3 w-full'} onClick={()=>setSimulation(method==='stripe'?'paid':'waiting')}>{method==='stripe'?t.testCard:t.testBank}</button>
        <Link to={MY_BOOKLETS} className={secondary + ' mt-2 w-full'}>{t.mine}</Link>
      </section> : <section className={panel}>
        <h2 className="text-sm font-semibold">{t.testStates}</h2>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t.testStates}>
          {(['empty','waiting','paid'] as const).map(state=><button type="button" key={state} aria-pressed={simulation===state} onClick={()=>setSimulation(state)} className={(simulation===state?action:secondary)+' text-xs'}>{statuses[state]}</button>)}
        </div>
      </section>}
      <section className={panel} aria-live="polite">
        <div className="flex items-center gap-3"><BookOpen className="h-6 w-6 shrink-0 text-[#967132]" aria-hidden="true"/><div><h2 className="font-serif text-lg">La route des ksour</h2><p className="text-xs font-semibold text-[#785920]">{statuses[simulation]}</p></div></div>
        <p className="mt-2 text-sm leading-6">{simulation==='empty'?t.emptyText:simulation==='waiting'?t.waitText:t.paidText}</p>
        {simulation==='waiting' && <button type="button" className={secondary+' mt-2'} onClick={()=>setSimulation('paid')}>{t.review}</button>}
        {simulation!=='empty' && <button type="button" className={secondary+' mt-2 ms-2'} onClick={()=>setSimulation('empty')}>{t.reset}</button>}
        {!checkout && <Link to={BOOKLET_CHECKOUT} className={action+' mt-3 w-full'}>{t.buy}</Link>}
      </section>
      <section className={panel}>
        <h2 className="font-serif text-lg">{t.formats}</h2>
        <div className="mt-2 divide-y divide-[#E8DCC2]">
          {[{Icon:BookOpen,title:t.app,text:t.appText},{Icon:Download,title:t.offline,text:t.offlineText},{Icon:FileText,title:t.pdf,text:t.pdfText}].map(({Icon,title,text})=><div key={title} className="flex gap-2.5 py-3"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#967132]" aria-hidden="true"/><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs leading-5 text-gray-600">{text}</p></div><Lock className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden="true"/></div>)}
        </div>
        <p className="text-xs leading-5 text-gray-600">{t.locked}</p>
        <a className={action+' mt-3 w-full'} href="/preview/carnet-ksour-extrait.html" download="Dalil-Tounes-extrait-ksour.html"><Download className="h-4 w-4 shrink-0" aria-hidden="true"/>{t.sample}</a>
        <p className="mt-2 text-xs leading-5 text-gray-600">{t.sampleHelp}</p>
        <p className="mt-2 text-xs leading-5 text-gray-600">{t.pdfSample}</p>
      </section>
      <p className="text-xs leading-5 text-gray-700">{t.permanent}</p>
      <Link to={DETAIL} className={secondary+' w-full'}>{t.read}</Link>
    </div>
  </div>;
}
