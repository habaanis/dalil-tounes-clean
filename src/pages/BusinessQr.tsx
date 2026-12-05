import PlatformLegalLinks from '../components/PlatformLegalLinks';
import BusinessConnectPublicShare from '../components/business-connect/BusinessConnectPublicShare';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { supabase, supabaseUrl } from '../lib/supabaseClient';
import { buildEntrepriseUrl, buildShortSharePath, generateSlug } from '../lib/slugify';
import { getLogoUrl } from '../lib/logoUtils';
import { mapSubscriptionToTier } from '../lib/subscriptionTiers';
import { HERO_IMAGE_URL } from '../constants/images';
import { CvBusinessQrVisual } from '../components/CvBusinessProductVisuals';
import { getMultilingualField } from '../lib/databaseI18n';
import { getCvPaletteTheme } from '../lib/cvPalette';
import { cachedShowcaseRecord, rememberShowcaseRecord } from '../lib/showcaseRecordCache';
import ClientOpeningSplash, { ClientOpeningAuto, type ClientOpeningStyle } from '../components/ClientOpeningSplash';
import {
  buildClientAppUrl,
  buildClientCvUrl,
  getClientAppIdentifier,
  isDedicatedClientHostname,
} from '../lib/clientAppUrl';

interface BusinessQrRecord {
  id: string;
  nom: string;
  slug?: string | null;
  slug_court?: string | null;
  ville?: string | null;
  categorie?: string | null;
  name_ar?: string | null;
  name_en?: string | null;
  name_it?: string | null;
  name_ru?: string | null;
  categorie_ar?: string | null;
  image_url?: string | null;
  logo_url?: string | null;
  statut_abonnement?: string | null;
  cv_business_status?: string | null;
  modele_cv?: string | null;
  palette_cv?: string | null;
  palette_cv_user_selected?: boolean | null;
  statut_carte?: string | null;
  opening_style?: 'photo' | 'framed' | null;
}

// Keep the public QR data across QR -> CV -> QR transitions in this browser tab.
// A background request still refreshes the record each time the QR is opened.
const qrReturnCache = new Map<string, { record: BusinessQrRecord; expires: number }>();
const getCachedQr = (identifier: string): BusinessQrRecord | null => {
  if (isDedicatedClientHostname(window.location.hostname)) {
    const showcase = cachedShowcaseRecord(identifier) as BusinessQrRecord | null;
    if (showcase) return showcase;
  }
  const entry = qrReturnCache.get(identifier.toLowerCase());
  if (!entry || entry.expires < Date.now()) return null;
  return entry.record;
};
const rememberQr = (identifier: string, record: BusinessQrRecord) => {
  qrReturnCache.set(identifier.toLowerCase(), { record, expires: Date.now() + 30 * 60 * 1000 });
};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type InstallPromptWindow = Window & { __dalilInstallPrompt?: BeforeInstallPromptEvent };

const COPY = {
  fr: {
    product: 'CV Business',
    scan: 'Scannez ce QR pour ouvrir directement le CV Business.',
    share: 'Partager',
    shared: 'Lien copié',
    download: 'Enregistrer le QR',
    install: "Ajouter à l’écran d’accueil",
    openBrowser: 'Ouvrir dans Chrome / Safari',
    open: 'Ouvrir le CV Business',
    powered: 'Propulsé par Dalil Tounes',
    installIos: 'iPhone : ouvrez cette page dans Safari, puis Partager → Ajouter à l’écran d’accueil.',
    installAndroid: 'Android : dans Chrome, utilisez ⋮ → Ajouter à l’écran d’accueil. Si Chrome dit « déjà installée » pour un autre CV, c’est un problème connu de Chrome avec plusieurs mini-applications sur le même domaine. Ne supprimez pas vos applications. Ouvrez le CV directement ou essayez Microsoft Edge → Ajouter à l’écran d’accueil.',
    installInApp: 'Cette page est ouverte dans le navigateur intégré de WhatsApp. Ouvrez le menu ⋮ puis « Ouvrir dans Chrome » sur Android, ou ouvrez ce lien dans Safari sur iPhone.',
    loading: 'Chargement du QR Business…',
    unavailable: "Ce QR Business sera disponible lorsque le CV Business sera publié.",
    back: 'Retour au CV Business',
  },
  ar: {
    product: 'السيرة المهنية',
    scan: 'امسح رمز QR لفتح السيرة المهنية مباشرة.',
    share: 'مشاركة',
    shared: 'تم نسخ الرابط',
    download: 'حفظ رمز QR',
    install: 'إضافة إلى الشاشة الرئيسية',
    openBrowser: 'فتح في Chrome / Safari',
    open: 'فتح السيرة المهنية',
    powered: 'بدعم من دليل تونس',
    installIos: 'iPhone: افتح هذه الصفحة في Safari، ثم مشاركة ← إضافة إلى الشاشة الرئيسية.',
    installAndroid: 'Android: في Chrome افتح القائمة ⋮ ثم إضافة إلى الشاشة الرئيسية. إذا ظهر أن التطبيق مثبت مسبقاً، احتفظ بالتطبيقات الحالية وافتح السيرة مباشرة أو جرّب Microsoft Edge.',
    installInApp: 'هذه الصفحة مفتوحة داخل متصفح WhatsApp. افتح القائمة ⋮ ثم اختر الفتح في Chrome على Android، أو افتح الرابط في Safari على iPhone.',
    loading: 'جارٍ تحميل رمز QR…',
    unavailable: 'سيصبح QR Business متاحًا عند نشر CV Business.',
    back: 'العودة إلى السيرة المهنية',
  },
  en: {
    product: 'Business CV',
    scan: 'Scan this QR to open the Business CV directly.',
    share: 'Share',
    shared: 'Link copied',
    download: 'Save QR image',
    install: 'Add to home screen',
    openBrowser: 'Open in Chrome / Safari',
    open: 'Open Business CV',
    powered: 'Powered by Dalil Tounes',
    installIos: 'iPhone: open this page in Safari, then Share → Add to Home Screen.',
    installAndroid: 'Android: in Chrome, use ⋮ → Add to Home Screen. If Chrome says «already installed» for another CV, keep your existing apps: this is a known Chrome issue with multiple PWAs on one domain. Open the CV directly, or try Microsoft Edge → Add to Home Screen.',
    installInApp: 'This page is open inside WhatsApp. Use the ⋮ menu and choose Open in Chrome on Android, or open the link in Safari on iPhone.',
    loading: 'Loading Business QR…',
    unavailable: 'This Business QR will be available once the Business CV is published.',
    back: 'Back to Business CV',
  },
  it: {
    product: 'CV Business',
    scan: 'Scansiona questo QR per aprire direttamente il CV Business.',
    share: 'Condividi',
    shared: 'Link copiato',
    download: 'Salva il QR',
    install: 'Aggiungi alla schermata Home',
    openBrowser: 'Apri in Chrome / Safari',
    open: 'Apri il CV Business',
    powered: 'Powered by Dalil Tounes',
    installIos: 'iPhone: apri questa pagina in Safari, quindi Condividi → Aggiungi alla schermata Home.',
    installAndroid: 'Android: in Chrome usa ⋮ → Aggiungi alla schermata Home. Se Chrome dice già installata, non disinstallare altre app. Apri il CV direttamente o prova Microsoft Edge.',
    installInApp: 'Questa pagina è aperta nel browser interno di WhatsApp. Usa il menu ⋮ e scegli Apri in Chrome su Android, oppure apri il link in Safari su iPhone.',
    loading: 'Caricamento QR Business…',
    unavailable: 'Il QR Business sarà disponibile quando il CV Business sarà pubblicato.',
    back: 'Torna al CV Business',
  },
  ru: {
    product: 'Business CV',
    scan: 'Отсканируйте QR-код, чтобы сразу открыть Business CV.',
    share: 'Поделиться',
    shared: 'Ссылка скопирована',
    download: 'Сохранить QR',
    install: 'Добавить на главный экран',
    openBrowser: 'Открыть в Chrome / Safari',
    open: 'Открыть Business CV',
    powered: 'При поддержке Dalil Tounes',
    installIos: 'iPhone: откройте эту страницу в Safari, затем Поделиться → На экран «Домой».',
    installAndroid: 'Android: в Chrome откройте ⋮ → Добавить на главный экран. Если Chrome сообщает «уже установлено», не удаляйте другие приложения. Откройте CV напрямую или попробуйте Microsoft Edge.',
    installInApp: 'Страница открыта во встроенном браузере WhatsApp. В меню ⋮ выберите «Открыть в Chrome» на Android или откройте ссылку в Safari на iPhone.',
    loading: 'Загрузка Business QR…',
    unavailable: 'Business QR станет доступен после публикации Business CV.',
    back: 'Назад к Business CV',
  },
} as const;

type CvModel = 'business' | 'portfolio';

const MODEL_COPY = {
  fr: {
    business: { product: 'CV Business', scan: 'Scannez ce QR pour ouvrir directement le CV Business.', open: 'Ouvrir le CV Business' },
    portfolio: { product: 'CV Portfolio', scan: 'Scannez ce QR pour découvrir directement le CV Portfolio.', open: 'Ouvrir le CV Portfolio' },
  },
  ar: {
    business: { product: 'CV Business', scan: 'امسح رمز QR لفتح CV Business مباشرة.', open: 'فتح CV Business' },
    portfolio: { product: 'CV Portfolio', scan: 'امسح رمز QR لاكتشاف CV Portfolio مباشرة.', open: 'فتح CV Portfolio' },
  },
  en: {
    business: { product: 'CV Business', scan: 'Scan this QR to open the CV Business directly.', open: 'Open the CV Business' },
    portfolio: { product: 'CV Portfolio', scan: 'Scan this QR to discover the CV Portfolio directly.', open: 'Open the CV Portfolio' },
  },
  it: {
    business: { product: 'CV Business', scan: 'Scansiona questo QR per aprire direttamente il CV Business.', open: 'Apri il CV Business' },
    portfolio: { product: 'CV Portfolio', scan: 'Scansiona questo QR per scoprire direttamente il CV Portfolio.', open: 'Apri il CV Portfolio' },
  },
  ru: {
    business: { product: 'CV Business', scan: 'Отсканируйте QR-код, чтобы сразу открыть CV Business.', open: 'Открыть CV Business' },
    portfolio: { product: 'CV Portfolio', scan: 'Отсканируйте QR-код, чтобы сразу открыть CV Portfolio.', open: 'Открыть CV Portfolio' },
  },
} as const;

function getCoverUrl(value?: string | null): string {
  if (!value?.trim()) return HERO_IMAGE_URL;
  const first = value.split(',')[0]?.trim();
  if (!first) return HERO_IMAGE_URL;
  if (/^https?:\/\//i.test(first)) return first;
  return `${supabaseUrl}/storage/v1/object/public/entreprises/${first}`;
}

export default function BusinessQr() {
  const { id, slug } = useParams<{ id?: string; slug?: string }>();
  const identifier = id || slug || '';
  const isClientApp = isDedicatedClientHostname(window.location.hostname);
  const navigate = useNavigate();
  const { language } = useLanguage();
  const text = COPY[language as keyof typeof COPY] || COPY.fr;
  const [business, setBusiness] = useState<BusinessQrRecord | null>(() => getCachedQr(identifier));
  const [loading, setLoading] = useState(() => !getCachedQr(identifier));
  const [reloadKey, setReloadKey] = useState(0);
  const [loadingFailed, setLoadingFailed] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => (window as InstallPromptWindow).__dalilInstallPrompt || null,
  );
  const [shareConfirmed, setShareConfirmed] = useState(false);
  const [showBrandSplash, setShowBrandSplash] = useState(false);
  const [openingStyle, setOpeningStyle] = useState<ClientOpeningStyle>('photo');
  const [ownerAccountVisible, setOwnerAccountVisible] = useState(false);
  const launchPalette = new URLSearchParams(window.location.search).get('palette');
  // Use exactly the same effective palette as the CV: explicit previews first,
  // followed by a merchant-selected palette, then the legacy ivory treatment.
  // Installed PWA start URLs may retain an old palette. The published professional
  // palette wins for customers; explicit previews can still override it.
  const previewPalette = new URLSearchParams(window.location.search).get('opening-preview') === '1'
    ? launchPalette : null;
  const effectivePalette = previewPalette ||
    (business?.palette_cv_user_selected ? business.palette_cv :
      (business?.statut_carte === '⭐ CERTIFIÉ DALIL TOUNES' ? 'ivory' : business?.palette_cv));
  const paletteTheme = getCvPaletteTheme(effectivePalette);
  const cvModel: CvModel = String(business?.modele_cv || '').toLowerCase().includes('portfolio')
    ? 'portfolio'
    : 'business';
  const modelText = MODEL_COPY[language as keyof typeof MODEL_COPY]?.[cvModel] || MODEL_COPY.fr[cvModel];
  const userAgent = navigator.userAgent || '';
  const isIos = /iphone|ipad|ipod/i.test(userAgent);
  const isAndroid = /android/i.test(userAgent);
  const isInAppBrowser = /WhatsApp|FBAN|FBAV|Instagram|Line\/|;\s*wv\b/i.test(userAgent);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const cached = getCachedQr(identifier);
      setBusiness(cached);
      setLoading(!cached);
      if (!identifier) {
        setLoading(false);
        return;
      }
      const selectBusiness = () => supabase
        .from('entreprise')
        .select(isClientApp ? '*' : 'id, nom, slug, slug_court, ville, categorie, name_ar, name_en, name_it, name_ru, categorie_ar, image_url, logo_url, statut_abonnement, cv_business_status, modele_cv, palette_cv, palette_cv_user_selected, statut_carte, opening_style');
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(identifier);
      let data: BusinessQrRecord | null = null;

      if (isUuid) {
        const result = await selectBusiness().eq('id', identifier).maybeSingle();
        data = result.data as BusinessQrRecord | null;
      } else {
        const shortResult = await selectBusiness().eq('slug_court', identifier).maybeSingle();
        data = shortResult.data as BusinessQrRecord | null;
        if (!data) {
          const slugResult = await selectBusiness().eq('slug', identifier).maybeSingle();
          data = slugResult.data as BusinessQrRecord | null;
        }
      }
      if (!cancelled) {
        if (data) rememberQr(identifier, data);
        setBusiness(data);
        setLoadingFailed(!data);
        setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [identifier, isClientApp, reloadKey]);

  useEffect(() => {
    let active = true;
    setOwnerAccountVisible(false);
    if (!business?.id || !isDedicatedClientHostname(window.location.hostname)) return;
    void (async () => {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user?.id || !active) return;
      const { data, error } = await supabase.from('professional_profile_access')
        .select('entreprise_id').eq('user_id', authData.user.id)
        .eq('entreprise_id', business.id).maybeSingle();
      if (active && !error && data) setOwnerAccountVisible(true);
    })().catch(() => {});
    return () => { active = false; };
  }, [business?.id]);

  useEffect(() => {
    if (!identifier) return;
    if (window.location.hostname !== 'dalil-tounes.com' && window.location.hostname !== 'www.dalil-tounes.com') return;
    window.location.replace(buildClientAppUrl(identifier, language));
  }, [identifier, language]);

  useEffect(() => {
    if (!business || !isDedicatedClientHostname(window.location.hostname)) return;
    const personalizedUrl = new URL(buildClientAppUrl(business, language));
    if (window.location.pathname === personalizedUrl.pathname) return;
    navigate(`${personalizedUrl.pathname}${personalizedUrl.search}`, { replace: true });
  }, [business, language, navigate]);

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      (window as InstallPromptWindow).__dalilInstallPrompt = promptEvent;
      setInstallPrompt(promptEvent);
    };
    const handleInstalled = () => {
      (window as InstallPromptWindow).__dalilInstallPrompt = undefined;
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const cvPath = useMemo(
    () => business ? buildShortSharePath(business) || buildEntrepriseUrl(business) : '/entreprises',
    [business],
  );
  const displayName = business
    ? String(getMultilingualField(business, 'nom', language) || business.nom)
    : '';
  const displayCategory = business
    ? String(getMultilingualField(business, 'categorie', language) || business.categorie || '')
    : '';
  const clientIdentifier = business ? getClientAppIdentifier(business) : identifier;
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('opening-style');
    setOpeningStyle(requested === 'framed' || requested === 'photo' ? requested : business?.opening_style === 'framed' ? 'framed' : 'photo');
  }, [business?.id, business?.opening_style]);
  // QR, Open and Share must use the exact same permanent client URL.
  // Do not pin a palette or language in a forwarded link: these can change later.
  const scannableCvUrl = new URL('/' + encodeURIComponent(clientIdentifier) + '/cv?skip-opening=1', 'https://app.dalil-tounes.com').toString();
  const browserCvUrl = scannableCvUrl;
  // A professional can explicitly switch between Portfolio and Business.
  // The last CV actually viewed takes precedence over the default published model.
  const explicitReturnModel = new URLSearchParams(window.location.search).get('preview-model');
  let rememberedReturnModel:string|null=null;
  try { rememberedReturnModel=window.sessionStorage.getItem('dalil-return-cv:'+clientIdentifier.toLowerCase()); }
  catch { /* Storage may be disabled by the browser. */ }
  const accountReturnModel =
    explicitReturnModel==='portfolio'||explicitReturnModel==='business' ? explicitReturnModel :
    rememberedReturnModel==='portfolio'||rememberedReturnModel==='business' ? rememberedReturnModel :
    cvModel;
  // Preserve the selected published model when entering the professional account.
  const accountHref = (isClientApp
    ? '/' + encodeURIComponent(clientIdentifier) + '/compte'
    : buildClientAppUrl(business || identifier, language).split('?')[0] + '/compte')
    + '?cv=' + accountReturnModel;
  const logoUrl = business ? getLogoUrl(business.logo_url) : '';
  const coverUrl = getCoverUrl(business?.image_url);
  const tier = business ? mapSubscriptionToTier(business) : 'gratuit';
  const legacyPremiumAccess = tier === 'artisan' || tier === 'premium' || tier === 'elite' || tier === 'custom';
  const cvBusinessAccess = business?.cv_business_status === 'published';
  const qrAccess = cvBusinessAccess || legacyPremiumAccess;

  useEffect(() => {
    // Opening A/B is only replayed on an explicit preview request, not on QR/CV navigation.
    if (!business?.id || !qrAccess) return;
    if (new URLSearchParams(window.location.search).get('opening-preview') !== '1') return;
    setShowBrandSplash(true);
  }, [business?.id, qrAccess]);

  useEffect(() => {
    if (!business?.id || !qrAccess) return;

    const existing = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const link = existing || document.createElement('link');
    link.rel = 'manifest';
    link.href = `/api/business-manifest?id=${encodeURIComponent(clientIdentifier)}&app_slug=${encodeURIComponent(clientIdentifier)}&name=${encodeURIComponent(displayName)}&logo=${encodeURIComponent(logoUrl)}&lang=${language}&palette=${paletteTheme.id}&model=${cvModel}&v=client-11`;
    if (!existing) document.head.appendChild(link);
    document.title = `${displayName} — ${modelText.product}`;

    return () => {
      if (isDedicatedClientHostname(window.location.hostname)) return;
      link.href = '/manifest.json';
      document.title = 'Dalil Tounes — Plateforme des professionnels en Tunisie | CV Business';
    };
  }, [business?.id, clientIdentifier, cvModel, displayName, language, logoUrl, modelText.product, paletteTheme.id, qrAccess]);

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    if (isClientApp) {
      if (!business?.id || !qrAccess) return;
      document.documentElement.style.setProperty('--client-app-bg', paletteTheme.page);
      meta.content = paletteTheme.page;
      if (!previewPalette) {
        try {
          localStorage.setItem('dalil-client-palette:' + clientIdentifier.toLowerCase(), paletteTheme.id);
        } catch { /* Storage can be unavailable in private browsers. */ }
      }
      return;
    }
    const previous = meta.content;
    meta.content = paletteTheme.page;
    return () => { meta.content = previous; };
  }, [business?.id, clientIdentifier, isClientApp, paletteTheme.id, paletteTheme.page, previewPalette, qrAccess]);

  const downloadPng = () => {
    const svg = document.getElementById('dt-business-qr');
    if (!(svg instanceof SVGElement)) return;
    const serialized = new XMLSerializer().serializeToString(svg);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 1200;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const link = document.createElement('a');
      link.download = `qr-${cvModel}-${generateSlug(business?.nom || 'dalil-tounes')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;
  };

  const shareBusiness = async () => {
    if (!business) return;
    const shareData = {
      title: displayName,
      text: `${displayName} — ${modelText.product} Dalil Tounes`,
      url: scannableCvUrl,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(scannableCvUrl);
      setShareConfirmed(true);
      window.setTimeout(() => setShareConfirmed(false), 1800);
    } catch (error) {
      if ((error as DOMException)?.name !== 'AbortError') {
        try {
          await navigator.clipboard.writeText(scannableCvUrl);
          setShareConfirmed(true);
          window.setTimeout(() => setShareConfirmed(false), 1800);
        } catch {
          // Clipboard can be unavailable in some embedded browsers.
        }
      }
    }
  };

  const installApp = async () => {
    // Les navigateurs internes (WhatsApp, Facebook, Instagram) ne savent
    // généralement pas installer une PWA. Reprendre dans Chrome/Safari.
    if (isInAppBrowser) {
      window.alert(text.installInApp);
      if (isAndroid && business) {
        const externalUrl = new URL(buildClientAppUrl(business, language));
        window.location.href = `intent://${externalUrl.host}${externalUrl.pathname}${externalUrl.search}#Intent;scheme=https;package=com.android.chrome;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(externalUrl.toString())};end`;
      }
      return;
    }

    // Éviter d'utiliser un prompt conservé pour un autre CV du même onglet.
    // Chrome ne propose l'installation que lorsque la PWA courante est éligible.
    if (installPrompt) {
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          (window as InstallPromptWindow).__dalilInstallPrompt = undefined;
          setInstallPrompt(null);
        }
        return;
      } catch {
        setInstallPrompt(null);
        (window as InstallPromptWindow).__dalilInstallPrompt = undefined;
      }
    }

    window.alert(isIos ? text.installIos : text.installAndroid);
  };

  if (loading) {
    if (isClientApp) {
      return (
        <div className="fixed inset-0 z-[10000] flex items-start justify-center px-4 pt-12" style={{ backgroundColor: 'var(--client-app-bg, #FAF9F6)' }}>
          <div className="w-full max-w-[354px] rounded-3xl border border-[#D6AA43]/60 bg-[#FFF9EC] p-6 text-center text-[#17392F]" role="status">
            {text.loading}
          </div>
        </div>
      );
    }
    return <div className="fixed inset-0 z-[10000] flex items-start justify-center px-4 pt-12" style={{ backgroundColor: paletteTheme.page, color: paletteTheme.text }}><div className="w-full max-w-[354px] rounded-3xl border p-6 text-center" style={{ borderColor: paletteTheme.border, backgroundColor: paletteTheme.surface, color: paletteTheme.text }}>{text.loading}</div></div>;
  }

  if (!business || !qrAccess) {
    // A missing Supabase response is not proof that the CV is unpublished.
    // Keep every recovery action inside the professional mini-app.
    const recoveryCvUrl = new URL(buildClientCvUrl(business || identifier, language));
    recoveryCvUrl.searchParams.set('preview-model', 'business');
    recoveryCvUrl.searchParams.set('skip-opening', '1');
    return (
      <div className="fixed inset-0 z-[10000] grid place-items-center overflow-y-auto bg-[#F6F7F4] px-4 text-center">
        <div className="max-w-md rounded-3xl border border-[#D4AF37]/40 bg-white p-6 shadow-xl">
          <p className="text-gray-700">
            {!business || loadingFailed
              ? 'La mini-application n’a pas pu récupérer votre fiche pour le moment.'
              : text.unavailable}
          </p>
          <div className="mt-5 flex flex-col items-center gap-3">
            <a href={`/${encodeURIComponent(identifier)}/compte?cv=${accountReturnModel}`}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#0B4B3E] px-5 py-2.5 font-semibold text-white">
              Retour à mon compte professionnel
            </a>
            <a href={`${recoveryCvUrl.pathname}${recoveryCvUrl.search}`}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#0B4B3E] px-5 py-2.5 font-semibold text-white">
              Ouvrir mon CV Business
            </a>
            <button type="button" onClick={() => { setLoading(true); setLoadingFailed(false); setReloadKey(key => key+1); }}
              className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#D4AF37]/60 bg-white px-5 py-2 text-sm font-semibold text-[#0B4B3E]">
              Réessayer
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (showBrandSplash) {
    return <ClientOpeningSplash name={displayName} product={modelText.product} logo={logoUrl} cover={coverUrl} palette={paletteTheme} style={openingStyle} onSkip={() => setShowBrandSplash(false)} />;
  }

  return (
    <main className="fixed inset-0 z-[10000] overflow-y-auto overscroll-contain px-2.5 pt-2 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:py-4" style={{ backgroundColor: paletteTheme.page }} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {qrAccess && isDedicatedClientHostname(window.location.hostname) && new URLSearchParams(window.location.search).get('source') === 'pwa' && new URLSearchParams(window.location.search).get('opening-preview') !== '1' && !new URLSearchParams(window.location.search).has('skip-opening') && logoUrl && coverUrl &&
        <ClientOpeningAuto clientId={business!.id} name={displayName} product={modelText.product} logo={logoUrl} cover={coverUrl} palette={paletteTheme} style={openingStyle} />}
      {isInAppBrowser && (
        <div role="status" className="mx-auto mb-3 max-w-[354px] rounded-xl border border-amber-400/70 px-3 py-2 text-center text-xs leading-relaxed" style={{ color: paletteTheme.text, backgroundColor: paletteTheme.surface }}>
          {language === 'fr'
            ? 'Pour installer ce CV sur Android, ouvrez cette page dans Chrome via le menu ⋮ de WhatsApp. « Enregistrer le QR » télécharge seulement le code QR.'
            : language === 'en'
              ? 'To install this Business CV, use the WhatsApp ⋮ menu to open the page in Chrome. Saving the QR only downloads its image.'
              : language === 'ar'
                ? 'لتثبيت هذا الملف، افتح الصفحة في Chrome من قائمة واتساب ⋮. حفظ رمز QR ينزّل الصورة فقط.'
                : language === 'it'
                  ? 'Per installare il CV, apri questa pagina in Chrome dal menu ⋮ di WhatsApp. Salvare il QR scarica solo l’immagine.'
                  : 'Для установки откройте страницу в Chrome через меню ⋮ WhatsApp. Сохранение QR скачивает только изображение.'}
        </div>
      )}
      <CvBusinessQrVisual
        language={language}
        name={displayName}
        category={displayCategory || undefined}
        coverImage={coverUrl}
        logo={logoUrl}
        qrValue={business?.id === '36f84b99-2c37-47d1-91ba-4c35cda8c1af' ? buildClientAppUrl(business) : scannableCvUrl}
        shareLabel={shareConfirmed ? text.shared : text.share}
        downloadLabel={text.download}
        addLabel={isInAppBrowser ? text.openBrowser : text.install}
        contactAction={business && <BusinessConnectPublicShare key={business.id} brand="Dalil Tounes" scopeId={business.id} language={language} palette={paletteTheme.id} />}
        openLabel={modelText.open}
        scanText={modelText.scan}
        productLabel={modelText.product}
        poweredText={text.powered}
        openHref={browserCvUrl}
        accountHref={ownerAccountVisible ? accountHref : undefined}
        internalNavigation={isClientApp}
        onOpen={isClientApp ? () => {
          // Both CV routes can render immediately from the full record shown by the QR.
          rememberShowcaseRecord({ ...business });
        } : undefined}
        model={cvModel}
        onShare={shareBusiness}
        onDownload={downloadPng}
        onInstall={installApp}
        // Commercial usage explanations belong only to the platform presentation.
        showUsage={false}
        qrId="dt-business-qr"
        palette={paletteTheme.id}
        interactive
      />
      <PlatformLegalLinks language={language} color={paletteTheme.muted} />
    </main>
  );
}
