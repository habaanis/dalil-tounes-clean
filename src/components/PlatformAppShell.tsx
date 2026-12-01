import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, Compass, Facebook, Home, Instagram, Menu, MessageCircle, Search, Share2, Copy, Users, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useVerifiedAdmin } from '../lib/useVerifiedAdmin';
import LanguageSelector from './LanguageSelector';
import PlatformAppSectionHub, { getPlatformHub } from './PlatformAppSectionHub';

const APP_SHARE_URL = 'https://appli.dalil-tounes.com/';
type AppLang = 'fr' | 'ar' | 'en' | 'it' | 'ru';
const APP_COPY: Record<AppLang, {
  home: string; search: string; citizens: string; discover: string; pros: string;
  more: string; menu: string; close: string; back: string; jobs: string; events: string;
  partners: string; blog: string; contact: string; faq: string; share: string; shareHelp: string; copyLink: string; shareLink: string; copied: string;
}> = {
  fr: { home: 'Accueil', search: 'Chercher', citizens: 'Citoyens', discover: 'Tourisme & Expat', pros: 'Pros',
    more: 'Plus de rubriques', menu: 'Ouvrir le menu', close: 'Fermer le menu', back: 'Retour', jobs: 'Emploi',
    events: 'Événements', partners: 'Partenaires', blog: 'Guides & articles', contact: 'Contact', faq: 'Mes questions', share: 'Partager l’application', shareHelp: 'Scannez ce QR Code pour ouvrir Dalil Tounes et l’installer sur votre téléphone.', copyLink: 'Copier le lien', shareLink: 'Envoyer le lien', copied: 'Lien copié' },
  ar: { home: 'الرئيسية', search: 'بحث', citizens: 'مواطنون', discover: 'سياحة ومقيمون', pros: 'مهنيون',
    more: 'أقسام أخرى', menu: 'فتح القائمة', close: 'إغلاق القائمة', back: 'رجوع', jobs: 'الشغل',
    events: 'الفعاليات', partners: 'الشركاء', blog: 'مقالات وأدلة', contact: 'اتصل بنا', faq: 'أسئلتكم', share: 'شارك التطبيق', shareHelp: 'امسح رمز QR لفتح دليل تونس وتثبيته على هاتفك.', copyLink: 'نسخ الرابط', shareLink: 'إرسال الرابط', copied: 'تم نسخ الرابط' },
  en: { home: 'Home', search: 'Search', citizens: 'Citizens', discover: 'Tourism & Expat', pros: 'Business',
    more: 'More sections', menu: 'Open menu', close: 'Close menu', back: 'Back', jobs: 'Jobs',
    events: 'Events', partners: 'Partners', blog: 'Guides & articles', contact: 'Contact', faq: 'Your questions', share: 'Share the app', shareHelp: 'Scan this QR code to open Dalil Tounes and install it on your phone.', copyLink: 'Copy link', shareLink: 'Send link', copied: 'Link copied' },
  it: { home: 'Home', search: 'Cerca', citizens: 'Cittadini', discover: 'Turismo & Expat', pros: 'Imprese',
    more: 'Altre sezioni', menu: 'Apri menu', close: 'Chiudi menu', back: 'Indietro', jobs: 'Lavoro',
    events: 'Eventi', partners: 'Partner', blog: 'Guide e articoli', contact: 'Contatti', faq: 'Le vostre domande', share: 'Condividi l’app', shareHelp: 'Scansiona il codice QR per aprire Dalil Tounes e installarlo sul telefono.', copyLink: 'Copia link', shareLink: 'Invia link', copied: 'Link copiato' },
  ru: { home: 'Главная', search: 'Поиск', citizens: 'Граждане', discover: 'Туризм & экспат', pros: 'Бизнес',
    more: 'Другие разделы', menu: 'Открыть меню', close: 'Закрыть меню', back: 'Назад', jobs: 'Работа',
    events: 'События', partners: 'Партнёры', blog: 'Статьи и гиды', contact: 'Контакты', faq: 'Ваши вопросы', share: 'Поделиться приложением', shareHelp: 'Сканируйте QR-код, чтобы открыть Dalil Tounes и установить на телефон.', copyLink: 'Скопировать ссылку', shareLink: 'Отправить ссылку', copied: 'Ссылка скопирована' },
};

export default function PlatformAppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { language } = useLanguage();
  const lang = (['fr', 'ar', 'en', 'it', 'ru'].includes(language) ? language : 'fr') as AppLang;
  const copy = APP_COPY[lang];
  const {user,loading} = useAuth();
  const isAdmin = useVerifiedAdmin();
  const rtl = lang === 'ar';
  // Visual experiment limited to the actual PWA homepage, not other app pages.
  const homeColorTest = location.pathname === '/';
  const hub = getPlatformHub(location.pathname);
  const useCompactHub = hub !== null && new URLSearchParams(location.search).get('app-full') !== '1';
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => setMenuOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (useCompactHub) window.scrollTo({ top: 0, left: 0 });
  }, [useCompactHub, location.pathname]);

  const tabs = [
    { label: copy.home, to: '/', icon: Home, active: location.pathname === '/' },
    { label: copy.search, to: '/entreprises', icon: Search, active: /^\/(entreprises|businesses|recherche)(?:\/|$)/.test(location.pathname) },
    { label: copy.citizens, to: '/citizens', icon: Users, active: /^\/citizens(?:\/|$)/.test(location.pathname) && !/^\/citizens\/tourism(?:\/|$)/.test(location.pathname) },
    { label: copy.discover, to: '/citizens/tourism', icon: Compass, active: /^\/(?:citizens\/tourism|carnets-de-voyage)(?:\/|$)/.test(location.pathname) },
    { label: copy.pros, to: '/subscription', icon: Building2, active: /^\/(subscription|cv-business|inscription-entreprise|abonnement)(?:\/|$)/.test(location.pathname) },
  ];

  const extra = [
    ...(!loading&&!user ? [{label:{fr:'Connexion',ar:'تسجيل الدخول',en:'Sign in',it:'Accedi',ru:'Войти'}[lang],to:'/login'}] : []),
    ...(isAdmin ? [{label:{fr:'Espace administrateur',ar:'فضاء الإدارة',en:'Administrator area',it:'Area amministratore',ru:'Раздел администратора'}[lang],to:'/admin'}] : []),
    { label: copy.jobs, to: '/emplois' },
    { label: copy.events, to: '/citizens/leisure' },
    { label: copy.partners, to: '/devenir-partenaire' },
    { label: copy.blog, to: '/blog' },
    { label: ({fr:'Mes carnets',ar:'دفاتر سفري',en:'My travel notebooks',it:'I miei diari',ru:'Мои путеводители'})[lang], to: '/carnets-de-voyage/mes-carnets' },
    { label: copy.contact, to: '/contact' },
    { label: copy.faq, to: '/#faq' },
    { label: language === 'ar' ? 'اقتراحاتكم' : 'Vos suggestions', to: '/#suggestions' },
  ];

  return (
    <div data-platform-app-shell className={homeColorTest ? "min-h-screen bg-[#FAF9F6] text-[#292929]" : "min-h-screen bg-[#FFFCF7] text-[#292725]"} dir={rtl ? 'rtl' : 'ltr'}>
      <header className={homeColorTest ? "sticky top-0 z-50 border-b border-[#EBE3D7] bg-white/95 backdrop-blur" : "sticky top-0 z-50 border-b border-[#D4AF37]/40 bg-[#FFFCF7]/95 backdrop-blur"}>
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between gap-2 px-3">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B99143]" aria-label="Dalil Tounes">
            <img src="/icons/dalil-logo-emblem-2026.png?v=2" alt="" aria-hidden="true" className="h-10 w-10 shrink-0 object-contain" width="40" height="40" decoding="async" />
            <span className={homeColorTest ? "font-serif text-base font-semibold tracking-wide text-[#262626]" : "font-serif text-base font-semibold tracking-wide text-[#292725]"}>Dalil Tounes</span>
          </Link>
          <div className="flex items-center gap-1">
            <LanguageSelector />
            <button type="button" onClick={() => setMenuOpen(v => !v)} aria-expanded={menuOpen}
              aria-controls="dalil-platform-app-more" aria-label={menuOpen ? copy.close : copy.menu}
              className={homeColorTest ? "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#EAE1D6] bg-white text-[#333] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B62226]" : "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#C9A65D] bg-white text-[#292725] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B99143]"}>
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menuOpen && <nav id="dalil-platform-app-more" aria-label={copy.more} className="mx-auto max-w-xl border-t border-[#E4D6B8] bg-white px-3 py-2">
          <div className="grid grid-cols-2 gap-2">
            {extra.map(item => <Link key={item.to} to={item.to} onClick={() => { setMenuOpen(false); if (item.to === '/#faq' || item.to === '/#suggestions') {
                const id=item.to.slice(2);
                window.requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({behavior:'smooth',block:'start'}));
              } }}
              className="flex min-h-11 items-center rounded-xl border border-[#C9A65D] px-3 text-sm font-medium text-[#292725]">{item.label}</Link>)}
          </div>
          <button type="button" onClick={() => { setMenuOpen(false); setCopied(false); setShareOpen(true); }}
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#B99143] bg-[#FFF7E9] px-3 text-sm font-semibold text-[#292725]">
            <Share2 className="h-4 w-4" aria-hidden="true" />{copy.share}
          </button>
        </nav>}
      </header>

      {shareOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" onClick={() => setShareOpen(false)}>
        <section role="dialog" aria-modal="true" aria-label={copy.share} onClick={event => event.stopPropagation()}
          className="w-full max-w-sm rounded-2xl border-2 border-[#C9A65D] bg-[#FFFCF7] p-4 text-center shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#292725]">{copy.share}</h2>
            <button type="button" onClick={() => setShareOpen(false)} aria-label={copy.close}
              className="flex h-11 w-11 items-center justify-center rounded-lg"><X className="h-5 w-5" /></button>
          </div>
          <p className="mb-3 text-xs leading-5 text-[#605B54]">{copy.shareHelp}</p>
          <div className="mx-auto w-fit rounded-xl border border-[#C9A65D] bg-white p-3">
            <QRCodeSVG value={APP_SHARE_URL} size={192} level="H" includeMargin={false} fgColor="#222222" bgColor="#FFFFFF" />
          </div>
          <p dir="ltr" className="my-3 break-all text-xs text-[#605B54]">{APP_SHARE_URL}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(APP_SHARE_URL); setCopied(true); } catch { window.prompt(copy.copyLink, APP_SHARE_URL); } }}
              className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-[#C9A65D] bg-white px-2 text-xs font-semibold">
              <Copy className="h-4 w-4" />{copied ? copy.copied : copy.copyLink}
            </button>
            <button type="button" onClick={async () => {
              if (navigator.share) {
                try { await navigator.share({ title: 'Dalil Tounes', url: APP_SHARE_URL }); } catch { /* Share dismissed */ }
              } else { window.open('https://wa.me/?text=' + encodeURIComponent(APP_SHARE_URL), '_blank', 'noopener,noreferrer'); }
            }} className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-[#1C5948] px-2 text-xs font-semibold text-white">
              <Share2 className="h-4 w-4" />{copy.shareLink}
            </button>
          </div>
        </section>
      </div>}

      {location.pathname === '/' && <div aria-label="Réseaux sociaux Dalil Tounes" className="mx-auto flex max-w-xl items-center justify-end gap-2 px-3 pt-2">
        <a href="https://www.facebook.com/daliltounes/" target="_blank" rel="noopener noreferrer"
          aria-label="Facebook Dalil Tounes (nouvel onglet)"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E0C79E] bg-[#FFF7EB] text-[#A8242D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B62226]">
          <Facebook aria-hidden="true" className="h-4 w-4" />
        </a>
        <a href="https://www.instagram.com/dalil.tounes/" target="_blank" rel="noopener noreferrer"
          aria-label="Instagram Dalil Tounes (nouvel onglet)"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E0C79E] bg-[#FFF7EB] text-[#A8242D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B62226]">
          <Instagram aria-hidden="true" className="h-4 w-4" />
        </a>
        <a href="https://www.tiktok.com/@daliltounes" target="_blank" rel="noopener noreferrer"
          aria-label="TikTok Dalil Tounes (nouvel onglet)"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E0C79E] bg-[#FFF7EB] text-[#A8242D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B62226]">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M16.9 2h-3.1v12.2a3.3 3.3 0 1 1-3.3-3.3c.3 0 .5 0 .8.1V7.8a6.6 6.6 0 1 0 5.6 6.5V8.1a8 8 0 0 0 4.5 1.3V6.3a5 5 0 0 1-4.5-4.3z" />
          </svg>
        </a>
        <a href="https://wa.me/21627642252" target="_blank" rel="noopener noreferrer"
          aria-label="WhatsApp Dalil Tounes (nouvel onglet)"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E0C79E] bg-[#FFF7EB] text-[#A8242D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B62226]">
          <MessageCircle aria-hidden="true" className="h-4 w-4" />
        </a>
      </div>}

      <main id="platform-app-content" className="mx-auto min-h-[calc(100vh-9rem)] max-w-xl overflow-x-clip pb-[calc(5.8rem+env(safe-area-inset-bottom))]">
        {location.pathname !== '/' && !/^\/admin(?:\/|$)/.test(location.pathname) && <div className="px-3 pt-2">
          <button type="button" onClick={() => {
            const source = (location.state as { from?: string } | null)?.from;
            const params = new URLSearchParams(location.search);
            if (source === '/subscription' || (location.pathname === '/subscription' && (params.get('app-full') === '1' || params.get('app-models') === '1'))) {
              navigate('/subscription', { replace: true });
              return;
            }
            const index = (window.history.state as { idx?: number } | null)?.idx;
            if (typeof index === 'number' && index > 0) {
              navigate(-1);
            } else {
              // A directly opened preview has no in-app history.
              // Return to the logical parent rather than the homepage.
              const path = location.pathname;
              // Directly loaded URLs have no previous entry: use the nearest parent.
              // Tourist guides and the full expatriation guide belong to Tourism, not Citizens.
              const fallback = path === '/citizens' ? '/'
                : path === '/citizens/tourism' || path === '/citizens/tourisme'
                  ? new URLSearchParams(location.search).get('app-full') === '1' ? '/citizens/tourism' : '/'
                : path.startsWith('/citizens/tourism/') ? '/citizens/tourism'
                : path.startsWith('/citizens/') ? '/citizens'
                : path === '/education' ? '/citizens'
                : path === '/recherche' && new URLSearchParams(location.search).get('categorie')?.startsWith('shop:')
                  ? '/citizens/shops'
                : '/';
              navigate(fallback, { replace: true });
            }
          }} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-[#292725] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A17D36]" aria-label={copy.back}>
            <ArrowLeft className={`h-4 w-4 ${rtl ? 'rotate-180' : ''}`} aria-hidden="true" />
            {copy.back}
          </button>
        </div>}
        {useCompactHub && hub ? <PlatformAppSectionHub kind={hub} /> : children}
      </main>

      <nav data-platform-app-tabs aria-label={copy.more} className={homeColorTest ? "fixed inset-x-0 bottom-0 z-50 border-t border-[#E9E4DD] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(30,25,20,0.045)] backdrop-blur" : "fixed inset-x-0 bottom-0 z-50 border-t border-[#D4AF37]/40 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-5px_22px_rgba(30,25,20,0.06)] backdrop-blur"}>
        <div className="mx-auto grid max-w-xl grid-cols-5 items-stretch px-1">
          {tabs.map(({ label, to, icon: Icon, active }) => (
            <Link key={to} to={to} aria-current={active ? 'page' : undefined}
              className={`flex min-h-[70px] flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-[#B99143] ${homeColorTest ? (active ? 'font-semibold text-[#B62226]' : 'font-medium text-[#79736F]') : (active ? 'font-semibold text-[#B28A44]' : 'font-medium text-[#69635B]')}`}>
              <Icon className={`h-5 w-5 ${active ? (homeColorTest ? 'text-[#B62226]' : 'text-[#A17D36]') : ''}`} strokeWidth={active ? 2 : 1.6} aria-hidden="true" />
              <span className="max-w-full break-words px-0.5 text-[9px] leading-[1.15] sm:text-[10px]">{label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
