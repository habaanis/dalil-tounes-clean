import { useEffect, useMemo, useState } from 'react';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase, supabaseUrl } from '../lib/supabaseClient';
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
function DemoTravelBookletAccount({ checkout = false }: { checkout?: boolean }) {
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


const LIVE = {
  "fr": [
    "Vérification de la disponibilité…",
    "Action impossible. Vérifiez la connexion et réessayez.",
    "Ventes non ouvertes. Consultez la présentation gratuite.",
    "Carnet acheté",
    "Commande annulée",
    "Remboursé",
    "Paiement contesté",
    "Mises à jour incluses jusqu’au",
    "Votre édition achetée reste acquise.",
    "Actualiser",
    "Recevoir un lien de connexion par e-mail",
    "Votre e-mail",
    "Vérifiez votre boîte e-mail et les indésirables.",
    "Utilisez votre compte Dalil Tounes, sans profil professionnel.",
    "Référence du virement",
    "Bénéficiaire",
    "Banque",
    "RIB",
    "Ne répétez pas le virement. Attendez la confirmation.",
    "Continuer",
    "Fermer la lecture",
    "Administration des virements",
    "Afficher les virements en attente",
    "Aucun virement en attente.",
    "Référence bancaire réelle du crédit reçu",
    "Je confirme avoir reçu 9,90 DT pour cette commande.",
    "Valider le virement",
    "Téléchargement préparé. Retrouvez le fichier dans vos téléchargements.",
    "Les préférences du lecteur intégré peuvent ne pas être enregistrées.",
    "Environnement de validation. Aucun paiement réel.",
    "Ce moyen de paiement est indisponible.",
    "Le retour de Stripe ne confirme pas à lui seul un achat. Actualisez vos achats."
  ],
  "ar": [
    "جار التحقق من التوفر…",
    "تعذر إتمام العملية. تحقق من الاتصال وأعد المحاولة.",
    "البيع غير مفتوح بعد. اطلع على التقديم المجاني.",
    "دفتر مشترى",
    "طلب ملغى",
    "تم رد المبلغ",
    "دفع محل نزاع",
    "التحديثات مشمولة إلى",
    "تحتفظ بالنسخة المشتراة.",
    "تحديث",
    "إرسال رابط الدخول بالبريد",
    "بريدك الإلكتروني",
    "تحقق من بريدك والرسائل غير المرغوب فيها.",
    "استعمل حساب دليل تونس دون ملف مهني.",
    "مرجع التحويل",
    "المستفيد",
    "البنك",
    "رقم الحساب",
    "لا تكرر التحويل. انتظر التأكيد.",
    "متابعة",
    "إغلاق القراءة",
    "إدارة التحويلات",
    "عرض التحويلات المنتظرة",
    "لا تحويلات منتظرة.",
    "المرجع البنكي الفعلي للتحويل المستلم",
    "أؤكد استلام 9,90 د.ت لهذا الطلب.",
    "تأكيد التحويل",
    "تم إعداد التحميل. ابحث عن الملف في التنزيلات.",
    "قد لا تحفظ القراءة المدمجة إعداداتك.",
    "بيئة تجريبية. لا دفع حقيقي.",
    "طريقة الدفع غير متاحة.",
    "العودة من Stripe لا تؤكد الشراء وحدها. حدّث مشترياتك."
  ],
  "en": [
    "Checking availability…",
    "Unable to complete the action. Check your connection and try again.",
    "Sales are not open. View the free presentation.",
    "Purchased notebook",
    "Order cancelled",
    "Refunded",
    "Payment disputed",
    "Updates included until",
    "You keep the purchased edition.",
    "Refresh",
    "Receive a sign-in link by email",
    "Your email",
    "Check your inbox and spam folder.",
    "Use your Dalil Tounes account, no business profile required.",
    "Transfer reference",
    "Beneficiary",
    "Bank",
    "Bank account",
    "Do not repeat the transfer. Wait for confirmation.",
    "Continue",
    "Close reader",
    "Bank transfer administration",
    "Show pending transfers",
    "No pending transfers.",
    "Actual bank reference for the received credit",
    "I confirm receiving 9.90 TND for this order.",
    "Confirm transfer",
    "Download prepared. Find the file in Downloads.",
    "The embedded reader may not save your preferences.",
    "Validation environment. No live payments.",
    "This payment method is unavailable.",
    "Returning from Stripe alone does not confirm purchase. Refresh purchases."
  ],
  "it": [
    "Verifica della disponibilità…",
    "Operazione non riuscita. Controlla la connessione e riprova.",
    "Vendite non aperte. Consulta la presentazione gratuita.",
    "Diario acquistato",
    "Ordine annullato",
    "Rimborsato",
    "Pagamento contestato",
    "Aggiornamenti inclusi fino al",
    "Conservi l’edizione acquistata.",
    "Aggiorna",
    "Ricevi il link di accesso per e-mail",
    "La tua e-mail",
    "Controlla la posta e lo spam.",
    "Usa l’account Dalil Tounes senza profilo aziendale.",
    "Riferimento bonifico",
    "Beneficiario",
    "Banca",
    "Coordinate bancarie",
    "Non ripetere il bonifico. Attendi la conferma.",
    "Continua",
    "Chiudi lettura",
    "Gestione bonifici",
    "Mostra bonifici in attesa",
    "Nessun bonifico in attesa.",
    "Riferimento bancario reale del credito ricevuto",
    "Confermo di aver ricevuto 9,90 TND per questo ordine.",
    "Conferma bonifico",
    "Download preparato. Cerca il file nei download.",
    "La lettura integrata potrebbe non salvare le preferenze.",
    "Ambiente di prova. Nessun pagamento reale.",
    "Metodo di pagamento non disponibile.",
    "Il ritorno da Stripe non conferma da solo l’acquisto. Aggiorna."
  ],
  "ru": [
    "Проверка доступности…",
    "Действие не выполнено. Проверьте соединение и повторите.",
    "Продажи не открыты. Доступно бесплатное описание.",
    "Путеводитель куплен",
    "Заказ отменён",
    "Возврат средств",
    "Платёж оспорен",
    "Обновления включены до",
    "Купленное издание сохраняется.",
    "Обновить",
    "Получить ссылку для входа по почте",
    "Электронная почта",
    "Проверьте почту и спам.",
    "Используйте аккаунт Dalil Tounes без профиля компании.",
    "Назначение перевода",
    "Получатель",
    "Банк",
    "Реквизиты",
    "Не повторяйте перевод. Дождитесь подтверждения.",
    "Продолжить",
    "Закрыть чтение",
    "Управление переводами",
    "Показать ожидаемые переводы",
    "Нет ожидаемых переводов.",
    "Фактический банковский номер поступившего перевода",
    "Подтверждаю получение 9,90 TND по этому заказу.",
    "Подтвердить перевод",
    "Загрузка подготовлена. Найдите файл в загрузках.",
    "Встроенное чтение может не сохранять настройки.",
    "Тестовая среда. Реальные платежи запрещены.",
    "Способ оплаты недоступен.",
    "Возврат из Stripe сам по себе не подтверждает покупку. Обновите список."
  ]
} as const;
function liveWords(language:string){
 return LIVE[Object.prototype.hasOwnProperty.call(LIVE,language)?language as Lang:'fr'];
}
type Readiness={backend:boolean,stripe:boolean,transfer:boolean,testMode?:boolean,authOrigin?:string};
type Receipt = { channel: 'biat' | 'd17'; submitted_at: string };
type Order={id:string,method:'stripe'|'transfer',slug:string,currency:string,amount:number,status:'pending'|'paid'|'cancelled'|'refunded'|'disputed',created_at:string,paid_at:string|null,updates_until:string|null;receipt?:Receipt|null};
type Bank={beneficiary:string,bank:string,rib:string;d17?:string};
const TRANSFER_COPY = {
 fr: { method:'Canal du transfert', proof:'Justificatif du paiement (PDF, JPEG ou PNG · 1,5 Mo max.)', send:'Envoyer le justificatif', sent:'Justificatif reçu. Le paiement sera vérifié par l’administration.', view:'Télécharger le justificatif', ready:'Votre carnet est disponible. Vous pouvez télécharger le PDF.', invalid:'Choisissez un PDF, une photo JPEG ou PNG de 1,5 Mo maximum.' },
 ar: { method:'طريقة التحويل', proof:'إثبات الدفع (PDF أو JPEG أو PNG، حتى 1.5 ميغابايت)', send:'إرسال إثبات الدفع', sent:'تم استلام إثبات الدفع. ستتحقق الإدارة من العملية.', view:'تنزيل إثبات الدفع', ready:'دليلك متاح الآن. يمكنك تنزيل ملف PDF.', invalid:'اختر ملف PDF أو صورة JPEG أو PNG لا تتجاوز 1.5 ميغابايت.' },
 en: { method:'Transfer method', proof:'Payment receipt (PDF, JPEG or PNG · max. 1.5 MB)', send:'Submit receipt', sent:'Receipt received. An administrator will verify your payment.', view:'Download receipt', ready:'Your guide is available. You can download the PDF.', invalid:'Choose a PDF, JPEG or PNG file up to 1.5 MB.' },
};

const ADMIN_EMAIL_COPY = {
 fr: ['Courriels de confirmation en attente', 'Relancer le courriel', 'Courriel accepté par le prestataire.', 'Paiement confirmé. Le courriel reste en attente.', 'Vérifier l’envoi auprès du prestataire.', 'Envoi par courriel désactivé.', 'Mot de passe du compte de test', 'Quitter le compte de test'],
 ar: ['رسائل التأكيد في الانتظار', 'أعد إرسال الرسالة', 'تم قبول الرسالة لدى مزوّد الإرسال.', 'تم تأكيد الدفع. البريد الإلكتروني قيد الانتظار.', 'تحقق من الإرسال لدى مزوّد الخدمة.', 'إرسال البريد الإلكتروني معطّل.', 'كلمة مرور حساب الاختبار', 'تسجيل الخروج من حساب الاختبار'],
 en: ['Pending confirmation emails', 'Retry email', 'Email accepted by the provider.', 'Payment confirmed. Email is pending.', 'Check delivery with the email provider.', 'Email delivery is disabled.', 'Test account password', 'Sign out of test account'],
 it: ['Email di conferma in attesa', 'Riprova l’invio', 'Email accettata dal fornitore.', 'Pagamento confermato. Email in attesa.', 'Verifica l’invio presso il fornitore.', 'Invio email disattivato.', 'Password dell’account di test', 'Esci dall’account di test'],
 ru: ['Письма с подтверждением в очереди', 'Повторить отправку', 'Письмо принято поставщиком.', 'Оплата подтверждена. Письмо в очереди.', 'Уточните статус у поставщика.', 'Отправка писем отключена.', 'Пароль тестовой учётной записи', 'Выйти из тестовой учётной записи'],
} as const;
type PendingEmail={id:string;paid_at:string;retryable:boolean};

const API='/api/travel-booklets';
const OFF:Readiness={backend:false,stripe:false,transfer:false};
async function callApi(name:string,token:string,body?:unknown,signal?:AbortSignal,extra=''){
 const r=await fetch(API+'?action='+encodeURIComponent(name)+extra,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal});
 if(!r.ok)throw new Error('request_failed');
 return r;
}
export default function TravelBookletAccount({checkout=false}:{checkout?:boolean}){
 const {language}=useLanguage();const t=bookletLabels(language),w=liveWords(language);
 const {user,session,loading}=useAuth();
 const [ready,setReady]=useState<Readiness|null>(null);
 useEffect(()=>{const c=new AbortController();let alive=true;
  fetch(API+'?action=config',{cache:'no-store',signal:c.signal}).then(async r=>{if(!r.ok)throw new Error('not_ready');const x=await r.json();return x&&typeof x.backend==='boolean'&&typeof x.stripe==='boolean'&&typeof x.transfer==='boolean'?x:OFF;}).then(x=>{if(alive)setReady(x)}).catch(()=>{if(alive)setReady(OFF)});
  return()=>{alive=false;c.abort()};
 },[]);
 const testClient=useMemo(()=>{
  const host=window.location.hostname;
  if((host!=='localhost'&&!host.endsWith('.vercel.app'))||ready?.testMode!==true
   ||!ready.authOrigin||ready.authOrigin===supabaseUrl||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(ready.authOrigin)||!ready.authKey)return null;
  return createClient(ready.authOrigin,ready.authKey,{auth:{storageKey:'dalil-carnets-test-session',detectSessionInUrl:false}});
 },[ready]);
 if(ready===null)return <div className="mx-auto max-w-xl p-4 text-sm" role="status">{w[0]}</div>;
 const host=window.location.hostname;
 const demoHost=(host==='localhost'||host.endsWith('.vercel.app'))&&!['dalil-tounes-pwa.vercel.app','dalil-tounes-clean.vercel.app','dalil-tounes-pwa-haba-anis-projects.vercel.app','dalil-tounes-clean-haba-anis-projects.vercel.app'].includes(host);
 if(ready.backend&&testClient)return <PreviewBookletAccount client={testClient} checkout={checkout} readiness={ready}/>;
 // The production session belongs only on the matching production backend.
 if(!ready.backend||ready.testMode!==false||ready.authOrigin!==supabaseUrl){
   if(demoHost)return <DemoTravelBookletAccount checkout={checkout}/>;
   return <div dir={language==='ar'?'rtl':'ltr'} className="bg-[#FAF6EB] px-3 py-5"><SEOHead title={t.mine+' | Dalil Tounes'} description={w[2]} currentPath={checkout?BOOKLET_CHECKOUT:MY_BOOKLETS} noindex={true}/><div className="mx-auto max-w-xl space-y-3"><h1 className="font-serif text-2xl">{checkout?t.buy:t.mine}</h1><p className={panel}>{w[2]}</p><Link to={DETAIL} className={secondary}>{t.read}</Link></div></div>;
 }
 if(loading)return <div className="mx-auto max-w-xl p-4 text-sm" role="status">{w[0]}</div>;
 if(!user||!session?.access_token)return <TravelBookletSignIn checkout={checkout} testMode={ready.testMode===true}/>;
 return <LiveTravelBooklets key={user.id} checkout={checkout} readiness={ready} token={session.access_token}/>;
}
function PreviewBookletAccount({client,checkout,readiness}:{client:SupabaseClient;checkout:boolean;readiness:Readiness}){
 const {language}=useLanguage();
 const t=bookletLabels(language),w=liveWords(language),mail=ADMIN_EMAIL_COPY[language];
 const [session,setSession]=useState<Session|null>(null),[checking,setChecking]=useState(true);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{
  const {data:{subscription}}=client.auth.onAuthStateChange((_event,current)=>{setSession(current);setChecking(false);});
  return ()=>subscription.unsubscribe();
 },[client]);
 async function signIn(event:React.FormEvent){
  event.preventDefault();
  setBusy(true);setError(false);
  try{
   const result=await client.auth.signInWithPassword({email:email.trim(),password});
   if(result.error)setError(true);
   else setPassword('');
  }catch{setError(true);}
  finally{setBusy(false);}
 }
 if(checking)return <p role="status">{w[0]}</p>;
 if(session)return <><div className="mx-auto max-w-xl p-3"><button onClick={()=>void client.auth.signOut()} className={secondary}>{mail[7]}</button></div><LiveTravelBooklets key={session.user.id} checkout={checkout} readiness={readiness} token={session.access_token}/></>;
 return <div dir={language==='ar'?'rtl':'ltr'} className="mx-auto max-w-xl p-3"><h1 className="font-serif text-2xl">{t.mine}</h1><p>{w[29]}</p>
  <form className={panel} onSubmit={signIn}>
   <label className="block text-sm">{w[11]}<input className="mt-1 block w-full rounded border p-2" required type="email" autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)}/></label>
   <label className="mt-3 block text-sm">{mail[6]}<input className="mt-1 block w-full rounded border p-2" required type="password" autoComplete="off" value={password} onChange={event=>setPassword(event.target.value)}/></label>
   <button className={action+' mt-3 w-full'} type="submit" disabled={busy}>{t.connect}</button>
   {error&&<p role="alert">{w[1]}</p>}
  </form></div>;
}
function TravelBookletSignIn({checkout,testMode}:{checkout:boolean,testMode:boolean}){
 const {language}=useLanguage();const t=bookletLabels(language),w=liveWords(language);
 const [email,setEmail]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const path=checkout?BOOKLET_CHECKOUT:MY_BOOKLETS;
 const send=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setMessage('');
 try{
  const {error}=await supabase.auth.signInWithOtp({email:email.trim(),options:{shouldCreateUser:true,emailRedirectTo:new URL(path,window.location.origin).toString(),data:{travel_booklet_user:true}}});
  if(error)throw error;setMessage(w[12]);
 }catch{setMessage(w[1])}finally{setBusy(false)}
 };
 return <div dir={language==='ar'?'rtl':'ltr'} className="bg-[#FAF6EB] px-3 py-5"><SEOHead title={t.mine+' | Dalil Tounes'} description={w[13]} currentPath={path} noindex={true}/><div className="mx-auto max-w-xl space-y-3"><Link to={CATALOG} className={secondary}>{t.back}</Link><h1 className="font-serif text-2xl">{t.mine}</h1>{testMode&&<p className="text-xs font-semibold">{w[29]}</p>}<section className={panel}><p className="text-sm">{w[13]}</p><Link to="/login" state={{from:path}} className={action+' mt-3 w-full'}>{t.connect}</Link></section><form onSubmit={send} className={panel}><label className="block text-sm">{w[11]}<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={180} className="mt-1 w-full rounded-lg border border-[#D9C9A4] bg-white p-3"/></label><button type="submit" disabled={busy} className={action+' mt-3 w-full disabled:opacity-50'}>{w[10]}</button>{message&&<p role="status" className="mt-2 text-xs">{message}</p>}</form></div></div>;
}
function LiveTravelBooklets({checkout,readiness,token}:{checkout:boolean,readiness:Readiness,token:string}){
 const {language}=useLanguage();const t=bookletLabels(language),w=liveWords(language);
 const transferCopy=language==='ar'?TRANSFER_COPY.ar:language==='fr'?TRANSFER_COPY.fr:TRANSFER_COPY.en;
 const mail=ADMIN_EMAIL_COPY[language];
 const [adminForToken,setAdminForToken]=useState('');
 const isAdmin=adminForToken===token;
 useEffect(()=>{
  const c=new AbortController();
  void callApi('admin-status',token,undefined,c.signal).then(r=>r.json()).then(data=>{
   if(!c.signal.aborted)setAdminForToken(data.admin===true?token:'');
  }).catch(()=>{if(!c.signal.aborted)setAdminForToken('');});
  return ()=>c.abort();
 },[token]);
 const [d17,setD17]=useState(false),[receiptChannel,setReceiptChannel]=useState<'biat'|'d17'>('biat');
 const [receiptFile,setReceiptFile]=useState<File|null>(null);

 const [orders,setOrders]=useState<Order[]>([]);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [method,setMethod]=useState<'stripe'|'transfer'>(readiness.stripe?'stripe':'transfer');
 const [bank,setBank]=useState<{details:Bank,reference:string}|null>(null),[reader,setReader]=useState<string|null>(null);
 const [adminOrders,setAdminOrders]=useState<Order[]|null>(null),[adminBusy,setAdminBusy]=useState(false);
 const [pendingEmails,setPendingEmails]=useState<PendingEmail[]>([]);
 const path=checkout?BOOKLET_CHECKOUT:MY_BOOKLETS;
 const paid=orders.find(o=>o.slug==='route-des-ksour'&&o.status==='paid');
 const pending=orders.find(o=>o.slug==='route-des-ksour'&&o.status==='pending');
 const pendingId=pending?.id;
 const statuses={pending:t.waiting,paid:w[3],cancelled:w[4],refunded:w[5],disputed:w[6]};
 const date=(v:string|null)=>v?new Date(v).toLocaleDateString(language==='ar'?'ar-TN':language==='fr'?'fr-FR':language):'—';
 async function load(signal?:AbortSignal){
  setLoading(true);setError('');
  try{const r=await callApi('list',token,undefined,signal);const d=await r.json();if(!Array.isArray(d.orders))throw new Error('invalid_orders');if(!signal?.aborted){setOrders(d.orders);setD17(d.d17===true);if(!d.orders.some((o:Order)=>o.status==='paid'))setReader(null);}}
  catch{if(!signal?.aborted){setOrders([]);setReader(null);setError(w[1])}}finally{if(!signal?.aborted)setLoading(false)}
 }
 useEffect(()=>{const c=new AbortController();setOrders([]);setReader(null);setBank(null);setAdminOrders(null);setPendingEmails([]);void load(c.signal);return()=>c.abort();},[token]);
 async function start(){
  if(!readiness[method]||busy)return;
  setBusy(true);setError('');setNotice('');
  try{const d=await (await callApi('checkout',token,{method})).json();
   if(d.url){const url=new URL(d.url);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('invalid_checkout_url');window.location.assign(url.href);return;}
   if(d.bank&&typeof d.reference==='string')setBank({details:d.bank,reference:d.reference});
   if(d.awaitingConfirmation)setNotice(w[31]);
   await load();
  }catch{setError(w[1])}finally{setBusy(false)}
 }
 useEffect(()=>{
  if(!pendingId)return;
  const controller=new AbortController();
  const interval=window.setInterval(async()=>{
   if(document.visibilityState!=='visible')return;
   try {
    const response=await callApi('list',token,undefined,controller.signal);
    const data=await response.json();
    if(controller.signal.aborted||!Array.isArray(data.orders))return;
    if(data.orders.some((order:Order)=>order.id===pendingId&&order.status==='paid'))setNotice(transferCopy.ready);
    setOrders(data.orders);
   }catch{/* The next refresh can retry. */}
  },15000);
  return()=>{window.clearInterval(interval);controller.abort();};
 },[pendingId,token,transferCopy.ready]);
 async function sendReceipt(orderId:string){
  if(!receiptFile||busy)return;
  const mime=receiptFile.type;
  if(receiptFile.size>1500000||!['application/pdf','image/jpeg','image/png'].includes(mime)){
   setError(transferCopy.invalid);return;
  }
  setBusy(true);setError('');setNotice('');
  try{
   const params=new URLSearchParams({action:'submit-receipt',order:orderId,channel:receiptChannel});
   const response=await fetch(API+'?'+params,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':mime},body:receiptFile,cache:'no-store'});
   if(!response.ok)throw new Error('receipt_failed');
   setReceiptFile(null);setNotice(transferCopy.sent);await load();
  }catch{setError(w[1]);}finally{setBusy(false);}
 }
 async function viewReceipt(orderId:string){
  setAdminBusy(true);setError('');
  try{
   const response=await callApi('admin-receipt',token,undefined,undefined,'&order='+encodeURIComponent(orderId));
   const attachment=await response.blob();
   const extension=attachment.type==='application/pdf'?'pdf':attachment.type==='image/png'?'png':'jpg';
   const url=URL.createObjectURL(attachment),link=document.createElement('a');
   link.href=url;link.download='justificatif-'+orderId+'.'+extension;
   document.body.appendChild(link);link.click();link.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch{setError(w[1]);}finally{setAdminBusy(false);}
 }
 async function getFile(format:'html'|'pdf',read=false){
  if(!paid||busy)return;
  setBusy(true);setError('');setNotice('');
  try{const r=await callApi('file',token,undefined,undefined,'&format='+format);
   if(read)setReader(await r.text());
   else{const bytes=await r.arrayBuffer(),blob=new Blob([bytes],{type:format==='pdf'?'application/pdf':'text/html;charset=utf-8'}),url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='Dalil-Tounes-route-des-ksour.'+format;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);setNotice(w[27]);}
  }catch{setError(w[1])}finally{setBusy(false)}
 }
 async function loadAdmin(){
  setAdminBusy(true);setError('');
  try{
   const [d,n]=await Promise.all(['admin-list','admin-notifications'].map(async name=>(await callApi(name,token)).json()));
   if(!Array.isArray(d.orders)||!Array.isArray(n.orders))throw new Error('invalid_orders');
   setAdminOrders(d.orders);setPendingEmails(n.orders);
  }
  catch{setError(w[1])}finally{setAdminBusy(false)}
 }
 function setEmailStatus(status:unknown){
  setNotice(status==='sent'?mail[2]:status==='review'?mail[4]:status==='disabled'?mail[5]:mail[3]);
 }
 async function retryEmail(orderId:string){
  if(!isAdmin||adminBusy)return;
  setAdminBusy(true);setError('');
  try{
   const result=await (await callApi('admin-retry-notification',token,{orderId})).json();
   setEmailStatus(result.notification);
   await loadAdmin();
  }catch{setError(w[1]);}finally{setAdminBusy(false);}
 }
 async function approve(orderId:string,bankReference:string,confirmedReceived:boolean){
  if(!isAdmin||!confirmedReceived||adminBusy)return;
  setAdminBusy(true);setError('');
  try{
   const result=await (await callApi('admin-confirm',token,{orderId,bankReference,confirmedReceived,amount:9900})).json();
   setEmailStatus(result.notification);
   await loadAdmin();await load();
  }
  catch{setError(w[1])}finally{setAdminBusy(false)}
 }
 return <div dir={language==='ar'?'rtl':'ltr'} className="bg-[#FAF6EB] px-3 py-4 pb-8 text-[#292725]"><SEOHead title={(checkout?t.buy:t.mine)+' | Dalil Tounes'} description={t.intro} currentPath={path} noindex={true}/>
 <div className="mx-auto max-w-xl space-y-3">
  <Link to={CATALOG} className="inline-flex min-h-11 items-center text-xs font-medium text-[#785920] underline">{t.back}</Link>
  <h1 className="font-serif text-2xl">{checkout?t.buy:t.mine}</h1>
  {readiness.testMode&&<p className="rounded-lg border border-[#D9C9A4] p-2 text-xs font-semibold text-[#785920]">{w[29]}</p>}
  {error&&<p role="alert" className="rounded-lg border border-red-200 bg-white p-3 text-sm text-red-800">{error}</p>}
  {notice&&<p role="status" className="rounded-lg border border-[#D9C9A4] p-3 text-sm">{notice}</p>}
  {checkout&&!paid&&<section className={panel}><h2 className="font-serif text-lg">La route des ksour</h2>
   <fieldset className="mt-3 space-y-2"><legend className="text-sm font-semibold">{t.choose}</legend>{([{id:'stripe',title:t.eur,amount:'4,90 €'},{id:'transfer',title:t.tnd,amount:'9,90 DT'}] as const).map(x=><label key={x.id} className={'flex min-h-14 items-center gap-2 rounded-xl border p-3 '+(method===x.id?'border-[#B68C3B] bg-[#FAF1DD]':'border-[#D9C9A4] bg-white')+(!readiness[x.id]?' opacity-60':'')}><input type="radio" name="live-method" disabled={!readiness[x.id]||busy} checked={method===x.id} onChange={()=>{setMethod(x.id);setBank(null)}}/><span className="flex-1 text-sm font-medium">{x.title}{!readiness[x.id]&&<small className="block text-xs">{w[30]}</small>}</span><strong className="text-sm">{x.amount}</strong></label>)}</fieldset>
   {!readiness.stripe&&!readiness.transfer?<p className="mt-3 text-sm">{w[2]}</p>:<button type="button" disabled={busy||!readiness[method]} onClick={start} className={action+' mt-3 w-full disabled:opacity-50'}>{w[19]}</button>}
   <p className="mt-2 text-xs text-gray-600">{w[31]}</p>
   {bank&&<div className="mt-3 rounded-xl border border-[#D9C9A4] bg-white p-3 text-sm"><p><b>{w[15]} :</b> {bank.details.beneficiary}</p><p><b>{w[16]} :</b> {bank.details.bank}</p><p className="break-all"><b>{w[17]} :</b> {bank.details.rib}</p>{bank.details.d17&&<p><b>D17 :</b> {bank.details.d17}</p>}<p className="break-all"><b>{w[14]} :</b> {bank.reference}</p><p className="mt-2 text-xs">{w[18]}</p></div>}
   <Link to={MY_BOOKLETS} className={secondary+' mt-2 w-full'}>{t.mine}</Link>
  </section>}
  <section className={panel}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-serif text-lg">{t.mine}</h2><button type="button" disabled={loading||busy} onClick={()=>void load()} className={secondary+' text-xs disabled:opacity-50'}>{w[9]}</button></div>
  {loading?<p role="status" className="mt-2 text-xs">{w[0]}</p>:orders.length===0?<p className="mt-3 text-sm">{t.emptyText}</p>:<div className="mt-2 space-y-2">{orders.map(o=><div key={o.id} className="rounded-lg border border-[#D9C9A4] bg-white p-3"><p className="text-sm font-semibold">La route des ksour</p><p className="text-xs text-[#785920]">{statuses[o.status]} · {o.currency==='tnd'?'9,90 DT':'4,90 €'}</p><p className="mt-1 text-xs text-gray-600">{date(o.paid_at||o.created_at)}</p>{o.status==='paid'&&<p className="mt-1 text-xs">{w[7]} {date(o.updates_until)}. {w[8]}</p>}{o.status==='pending'&&o.method==='transfer'&&<p className="mt-1 break-all text-xs">{w[14]} : {o.id}</p>}</div>)}</div>}
  {pending?.method==='transfer'&&(pending.receipt?<p role="status" className="mt-3 text-sm">{transferCopy.sent}</p>:
   <form className="mt-3 space-y-3 rounded-lg border border-[#D9C9A4] bg-white p-3" onSubmit={event=>{event.preventDefault();void sendReceipt(pending.id)}}>
    {d17&&<label className="block text-sm">{transferCopy.method}<select className="ms-2" value={receiptChannel} onChange={event=>setReceiptChannel(event.target.value==='d17'?'d17':'biat')}><option value="biat">BIAT</option><option value="d17">D17</option></select></label>}
    <label className="block text-sm">{transferCopy.proof}<input required className="mt-1 block w-full" type="file" accept="image/jpeg,image/png,application/pdf" onChange={event=>setReceiptFile(event.target.files?.[0]??null)}/></label>
    <button className={action+' w-full disabled:opacity-50'} type="submit" disabled={busy||!receiptFile}>{transferCopy.send}</button>
   </form>)}
  {paid?<div className="mt-3 grid gap-2"><p role="status" className="text-sm font-medium">{transferCopy.ready}</p><button type="button" disabled={busy} className={action+' w-full disabled:opacity-50'} onClick={()=>void getFile('html',true)}><BookOpen className="h-4 w-4"/>{t.app}</button><button type="button" disabled={busy} className={secondary+' w-full disabled:opacity-50'} onClick={()=>void getFile('html')}><Download className="h-4 w-4"/>{t.offline}</button><button type="button" disabled={busy} className={secondary+' w-full disabled:opacity-50'} onClick={()=>void getFile('pdf')}><FileText className="h-4 w-4"/>{t.pdf}</button></div>:<><p className="mt-2 flex items-center gap-2 text-xs text-gray-600"><Lock className="h-4 w-4"/>{pending?t.waitText:t.locked}</p>{!checkout&&<Link to={BOOKLET_CHECKOUT} className={action+' mt-3 w-full'}>{t.buy}</Link>}</>}
  </section>
  {reader&&paid&&<section className={panel}><button type="button" className={secondary+' mb-2 text-xs'} onClick={()=>setReader(null)}>{w[20]}</button><p className="mb-2 text-xs text-gray-600">{w[28]}</p><iframe title={t.app} srcDoc={reader} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" className="h-[75vh] w-full rounded-lg border border-[#D9C9A4] bg-white"/></section>}
  {isAdmin&&<section className={panel}><h2 className="font-serif text-lg">{w[21]}</h2><button type="button" disabled={adminBusy} className={secondary+' mt-2'} onClick={()=>void loadAdmin()}>{w[22]}</button>{adminOrders&&adminOrders.length===0&&<p className="mt-2 text-xs">{w[23]}</p>}{adminOrders?.map(o=><TransferReview key={o.id} order={o} busy={adminBusy} words={w} proofLabel={transferCopy.view} onView={viewReceipt} onApprove={approve}/>)}{pendingEmails.length>0&&<div className="mt-4"><h3 className="font-medium">{mail[0]}</h3>
   {pendingEmails.map(o=><div key={o.id} className="mt-2 text-sm"><p className="break-all">{date(o.paid_at)} · {o.id}</p>{o.retryable?
    <button className={secondary} disabled={adminBusy} onClick={()=>void retryEmail(o.id)}>{mail[1]}</button>:<p>{mail[4]}</p>}</div>)}
  </div>}</section>}
  <Link to={DETAIL} className={secondary+' w-full'}>{t.read}</Link>
 </div></div>;
}
function TransferReview({order,busy,words:w,proofLabel,onView,onApprove}:{order:Order,busy:boolean,words:ReturnType<typeof liveWords>,proofLabel:string,onView:(id:string)=>Promise<void>,onApprove:(id:string,reference:string,confirmed:boolean)=>Promise<void>}){
 const [reference,setReference]=useState(''),[confirmed,setConfirmed]=useState(false);
 return <form className="mt-3 rounded-lg border border-[#D9C9A4] bg-white p-3" onSubmit={e=>{e.preventDefault();void onApprove(order.id,reference,confirmed)}}><p className="break-all text-xs"><b>{w[14]}</b> : {order.id}</p><p className="mt-1 text-sm font-semibold">9,90 DT · {order.receipt?.channel.toUpperCase()}</p><button className={secondary+' mt-2'} type="button" disabled={busy} onClick={()=>void onView(order.id)}>{proofLabel}</button><label className="mt-2 block text-xs">{w[24]}<input className="mt-1 w-full rounded-lg border border-[#D9C9A4] p-2" value={reference} onChange={e=>setReference(e.target.value)} required minLength={6} maxLength={120}/></label><label className="mt-2 flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required/>{w[25]}</label><button type="submit" disabled={busy||!confirmed||reference.trim().length<6} className={action+' mt-2 w-full disabled:opacity-50'}>{w[26]}</button></form>
}
