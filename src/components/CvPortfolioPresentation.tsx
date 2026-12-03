import {serviceButtonLabel,type ServiceLabels} from '../lib/businessServiceLabels';
import GoogleRatingSummary from './GoogleRatingSummary';
import { createPortal } from 'react-dom';
import { cloneElement, isValidElement, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import {
  CalendarDays,
  ChevronRight,
  Clock3,
  Contact,
  FileText,
  Home,
  Share2,
  Images,
  Info,
  MapPin,
  Search,
  Star,
  Store,
  type LucideIcon,
} from 'lucide-react';
import type { CvBusinessProfile } from '../lib/cvBusinessDalilAdapter';
import type { ResolvedCvPresentation } from '../lib/cvPresentationEngine';
import './cvPortfolioPresentation.css';
import './cvPortfolioSizing.css';

type PortfolioTab = 'home' | 'about' | 'services' | 'gallery' | 'reviews' | 'hours' | 'practical';
type PortfolioPalette = 'prestige' | 'ivory' | 'night';

const PORTFOLIO_PALETTE_THEMES: Record<PortfolioPalette, CSSProperties> = {
  prestige: {
    '--cvp-page': '#031d18', '--cvp-text': '#f7f4ec', '--cvp-shell-start': '#073226',
    '--cvp-shell-mid': '#031d18', '--cvp-shell-end': '#021e18', '--cvp-identity-start': '#073226',
    '--cvp-identity-end': '#021e18', '--cvp-panel': '#031d18', '--cvp-action': 'rgba(7,50,38,.55)',
    '--cvp-badge': '#087051', '--cvp-overlay': 'rgba(0,45,39,.95)', '--cvp-accent': '#e7b943',
    '--boutique-surface': '#031d18', '--boutique-ink': '#f7f4ec', '--boutique-card': '#073226', '--boutique-field': '#ffffff', '--boutique-field-ink': '#12372e', '--boutique-accent': '#d6aa43',
    '--boutique-button': '#031d18', '--boutique-button-ink': '#f7f4ec', '--boutique-muted': '#d0ddd5',
  } as CSSProperties,
  ivory: {
    '--cvp-page': '#FFFFF0', '--cvp-text': '#3B3126', '--cvp-shell-start': '#FFFFF8',
    '--cvp-shell-mid': '#FFFFF0', '--cvp-shell-end': '#F4E4B7', '--cvp-identity-start': '#FFFFF8',
    '--cvp-identity-end': '#F4E4B7', '--cvp-panel': '#F0D999', '--cvp-action': 'rgba(255,255,240,.82)',
    '--cvp-badge': '#D4AF37', '--cvp-overlay': 'rgba(59,49,38,.62)', '--cvp-accent': '#D4AF37',
    '--boutique-surface': '#FFFFF0', '--boutique-ink': '#3B3126', '--boutique-card': '#f6edd3', '--boutique-field': '#ffffff', '--boutique-field-ink': '#3B3126', '--boutique-accent': '#D4AF37',
    '--boutique-button': '#F0D999', '--boutique-button-ink': '#3B3126', '--boutique-muted': '#64513d',
  } as CSSProperties,
  night: {
    '--cvp-page': '#06101d', '--cvp-text': '#f8f1e4', '--cvp-shell-start': '#1d3a5a',
    '--cvp-shell-mid': '#10243a', '--cvp-shell-end': '#06101d', '--cvp-identity-start': '#1d3a5a',
    '--cvp-identity-end': '#172f4b', '--cvp-panel': '#172f4b', '--cvp-action': 'rgba(29,58,90,.72)',
    '--cvp-badge': '#1d3a5a', '--cvp-overlay': 'rgba(16,36,58,.95)', '--cvp-accent': '#e5c486',
    '--boutique-surface': '#10243a', '--boutique-ink': '#f8f1e4', '--boutique-card': '#172f4b', '--boutique-field': '#ffffff', '--boutique-field-ink': '#14283d', '--boutique-accent': '#e5c486',
    '--boutique-button': '#172f4b', '--boutique-button-ink': '#f8f1e4', '--boutique-muted': '#d1d9e2',
  } as CSSProperties,
};

type PortfolioAction = {
  label: string;
  href: string;
  icon: LucideIcon;
  external?: boolean;
};

type GalleryItem = {
  thumbnail: string;
  full: string;
};

type Copy = {
  home: string;
  about: string;
  services: string;
  photos: string;
  reviews: string;
  aboutUs: string;
  learnMore: string;
  ourServices: string;
  viewAll: string;
  ourWork: string;
  noPhotos: string;
  openingHours: string;
  practical: string;
  book: string;
  quote: string;
  requestInfo: string;
  myQr: string;
  share: string;
  socialNetworks: string;
  addContact: string;
  viewReviews: string;
  giveReview: string;
  moreActions: string;
  moreActionsSummary: string;
  certified: string;
  poweredBy: string;
};

const COPY: Record<string, Copy> = {
  fr: {
    home: 'Accueil', about: 'À propos', services: 'Services', photos: 'Photos', reviews: 'Avis',
    aboutUs: 'À propos de nous', learnMore: 'En savoir plus', ourServices: 'Nos services',
    viewAll: 'Voir tout', ourWork: 'Nos réalisations', noPhotos: 'Aucune photo disponible.',
    openingHours: 'Horaires', practical: 'Informations pratiques', book: 'Réserver',
    quote: 'Demander un devis', requestInfo: 'Demander une information', myQr: 'Mon QR Business', share: 'Partager', socialNetworks: 'Réseaux', addContact: 'Ajouter aux contacts', certified: 'Certifiée Dalil Tounes',
    viewReviews: 'Voir les avis', giveReview: 'Donner un avis',
    moreActions: 'Plus d’actions', moreActionsSummary: 'Installer · WhatsApp · E-mail',
    poweredBy: 'Propulsé par Dalil Tounes',
  },
  ar: {
    home: 'الرئيسية', about: 'من نحن', services: 'الخدمات', photos: 'الصور', reviews: 'الآراء',
    aboutUs: 'من نحن', learnMore: 'اكتشف المزيد', ourServices: 'خدماتنا', viewAll: 'عرض الكل',
    ourWork: 'أعمالنا', noPhotos: 'لا توجد صور متاحة.', openingHours: 'أوقات العمل',
    practical: 'معلومات عملية', book: 'احجز', quote: 'طلب عرض سعر', requestInfo: 'طلب معلومات', myQr: 'رمز QR الخاص بي', share: 'مشاركة', socialNetworks: 'شبكات التواصل', addContact: 'إضافة إلى جهات الاتصال',
    viewReviews: 'عرض الآراء', giveReview: 'إضافة رأي',
    moreActions: 'المزيد من الإجراءات', moreActionsSummary: 'تثبيت · واتساب · البريد',
    certified: 'معتمد من دليل تونس', poweredBy: 'بدعم من دليل تونس',
  },
  en: {
    home: 'Home', about: 'About', services: 'Services', photos: 'Photos', reviews: 'Reviews',
    aboutUs: 'About us', learnMore: 'Learn more', ourServices: 'Our services', viewAll: 'View all',
    ourWork: 'Our work', noPhotos: 'No photos available.', openingHours: 'Opening hours',
    practical: 'Practical information', book: 'Book', quote: 'Request a quote', requestInfo: 'Request information', myQr: 'My Business QR', share: 'Share', socialNetworks: 'Social networks',
    addContact: 'Add to contacts', certified: 'Certified by Dalil Tounes', poweredBy: 'Powered by Dalil Tounes',
    viewReviews: 'View reviews', giveReview: 'Leave a review',
    moreActions: 'More actions', moreActionsSummary: 'Install · WhatsApp · E-mail',
  },
  it: {
    home: 'Home', about: 'Chi siamo', services: 'Servizi', photos: 'Foto', reviews: 'Recensioni',
    aboutUs: 'Chi siamo', learnMore: 'Scopri di più', ourServices: 'I nostri servizi', viewAll: 'Vedi tutto',
    ourWork: 'I nostri lavori', noPhotos: 'Nessuna foto disponibile.', openingHours: 'Orari',
    practical: 'Informazioni pratiche', book: 'Prenota', quote: 'Richiedi un preventivo', requestInfo: 'Richiedi informazioni', myQr: 'Il mio QR Business', share: 'Condividi', socialNetworks: 'Social network',
    addContact: 'Aggiungi ai contatti', certified: 'Certificato da Dalil Tounes', poweredBy: 'Offerto da Dalil Tounes',
    viewReviews: 'Vedi le recensioni', giveReview: 'Lascia una recensione',
    moreActions: 'Altre azioni', moreActionsSummary: 'Installa · WhatsApp · E-mail',
  },
  ru: {
    home: 'Главная', about: 'О нас', services: 'Услуги', photos: 'Фото', reviews: 'Отзывы',
    aboutUs: 'О нас', learnMore: 'Узнать больше', ourServices: 'Наши услуги', viewAll: 'Показать все',
    ourWork: 'Наши работы', noPhotos: 'Фотографии отсутствуют.', openingHours: 'Часы работы',
    practical: 'Практическая информация', book: 'Забронировать', quote: 'Запросить смету', requestInfo: 'Запросить информацию', myQr: 'Мой Business QR', share: 'Поделиться', socialNetworks: 'Соцсети',
    addContact: 'Добавить в контакты', certified: 'Сертифицировано Dalil Tounes', poweredBy: 'Работает на Dalil Tounes',
    viewReviews: 'Посмотреть отзывы', giveReview: 'Оставить отзыв',
    moreActions: 'Другие действия', moreActionsSummary: 'Установить · WhatsApp · E-mail',
  },
};

export interface CvPortfolioPresentationProps {
  language: string;
  profile: CvBusinessProfile;
  presentation: ResolvedCvPresentation;
  coverImage: string;
  logoImage: string;
  productLabel: string;
  certification?: string;
  actions: PortfolioAction[];
  gallery: GalleryItem[];
  onBack: () => void;
  bookingContent?: ReactNode;
  reviewsContent?: ReactNode;
  hoursContent?: ReactNode;
  hoursBadge?: string;
  practicalContent?: ReactNode;
  boutiqueContent?: ReactNode;
  servicesContent?: ReactNode;
  serviceLabels?: ServiceLabels;
  contactShareContent?: ReactNode;
  onShare: () => void;
  socialActions?: PortfolioAction[];
  onDownloadContact: () => void;
  onSelectImage: (url: string) => void;
  notice: string;
  hideBack?: boolean;
  showClientQrBack?: boolean;
  embeddedPreview?: boolean;
  palette?: PortfolioPalette | null;
}

export function CvPortfolioPresentation({
  language,
  profile,
  presentation,
  coverImage,
  logoImage,
  productLabel,
  certification,
  actions,
  gallery,
  onBack,
  bookingContent,
  reviewsContent,
  hoursContent,
  hoursBadge,
  practicalContent,
  boutiqueContent,
  servicesContent,
  serviceLabels,
  contactShareContent,
  onShare,
  socialActions = [],
  onDownloadContact,
  onSelectImage,
  notice,
  hideBack = false,
  showClientQrBack = false,
  embeddedPreview = false,
  palette = 'prestige',
}: CvPortfolioPresentationProps) {
  const copy = COPY[language] || COPY.fr;
  const localizedProductLabel = language === 'ar'
    ? (presentation.style === 'portfolio' ? 'الملف المهني المصوّر' : 'الملف المهني للأعمال')
    : productLabel;
  const actionsAriaLabel = language === 'ar' ? 'الإجراءات' : 'Actions';
  const navigationAriaLabel = language === 'ar' ? 'التنقل في الملف المهني المصوّر' : 'Navigation du CV Portfolio';
  const [activeTab, setActiveTab] = useState<PortfolioTab>('home');
  const [expandedAbout, setExpandedAbout] = useState(false);
  const [writeReviewOpen, setWriteReviewOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const isRTL = language === 'ar';
  const hasSection = (section: ResolvedCvPresentation['visibleSections'][number]) =>
    presentation.visibleSections.includes(section);
  const description = profile.presentation.about || profile.presentation.description;
  const reviewRating = profile.reviews.rating || 0;
  const reviewCount = profile.reviews.count || 0;
  const extraDescription = profile.presentation.about && profile.presentation.description !== profile.presentation.about
    ? profile.presentation.description
    : '';
  const serviceImages = gallery.length > 0 ? gallery : [{ thumbnail: coverImage, full: coverImage }];
  const hasPrimaryContact = presentation.visibleActions.includes('add_contact');
  const callAction = actions.find(action => action.href.startsWith('tel:'));
  const directionsAction = actions.find(action =>
    action.href.includes('maps') || action.href.includes('google.com/maps'),
  );
  // Keep the existing website and social links together in the same compact group.
  const websiteAction = actions.find(action => profile.contact.website && action.href === profile.contact.website);
  const extraActions = actions.filter(action =>
    action !== callAction
      && action !== directionsAction
      && action !== websiteAction,
  );

  const tabs = [
    { id: 'home' as const, label: copy.home, icon: Home, visible: true },
    { id: 'about' as const, label: copy.about, icon: Info, visible: hasSection('about') },
    { id: 'boutique' as const, label: language === 'ar' ? 'المتجر' : language === 'en' ? 'Shop' : 'Boutique', icon: Store, visible: Boolean(boutiqueContent) },
    { id: 'services' as const, label: copy.services, icon: Store, visible: hasSection('services') && !boutiqueContent },
    { id: 'hours' as const, label: copy.openingHours, icon: Clock3, visible: Boolean(hoursContent) },
    { id: 'practical' as const, label: copy.practical, icon: Info, visible: Boolean(practicalContent) },
    { id: 'reviews' as const, label: copy.reviews, icon: Star, visible: hasSection('reviews') },
  ].filter(tab => tab.visible);

  const goTo = (tab: PortfolioTab) => {
    // A second tap closes any opened section and restores the visual homepage.
    const nextTab = activeTab === tab && tab !== 'home' ? 'home' : tab;
    setActiveTab(nextTab);
    if (embeddedPreview) return;
    window.requestAnimationFrame(() => {
      document.getElementById('cv-portfolio-content')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const aboutBlock = (
    <section className="cvp-section cvp-about">
      <div className="cvp-section-heading"><h2>{copy.aboutUs}</h2></div>
      <div className="cvp-about-grid">
        <div>
          <p>{description}</p>
          {expandedAbout && extraDescription && <p className="cvp-about-extra">{extraDescription}</p>}
        </div>
        {gallery[0] && (
          <button type="button" className="cvp-about-image" onClick={() => onSelectImage(gallery[0].full)}>
            <img src={gallery[0].thumbnail} alt={profile.identity.name} loading="lazy" decoding="async" />
          </button>
        )}
      </div>
      {(extraDescription || description.length > 220) && (
        <button type="button" className="cvp-wide-link" onClick={() => setExpandedAbout(value => !value)}>
          {copy.learnMore}<ChevronRight aria-hidden="true" />
        </button>
      )}
    </section>
  );

  const servicesBlock = (
    <section className="cvp-section">
      <div className="cvp-section-heading">
        <h2>{copy.ourServices}</h2>
        <button type="button" onClick={() => goTo('home')} aria-label={language === 'ar' ? 'إغلاق الخدمات' : 'Fermer les services'}>{language === 'ar' ? 'غلق' : language === 'en' ? 'Close' : 'Fermer'}<ChevronRight /></button>
      </div>
      <div className="cvp-service-strip">
        {profile.services.map((service, index) => (
          <article className="cvp-service-card" key={`${service}-${index}`}>
            <img src={serviceImages[index % serviceImages.length].thumbnail} alt="" loading="lazy" decoding="async" />
            <span>{service}</span>
          </article>
        ))}
      </div>
    </section>
  );

  const galleryBlock = (
    <section className="cvp-section cvp-portfolio-visible-photos"
      aria-label={language === 'ar' ? 'صور وأعمال' : language === 'en' ? 'Photos and work' : 'Photos et réalisations'}>
      <div className="cvp-photo-strip">
        {gallery.map((item, index) => (
          <button type="button" key={`${item.thumbnail}-${index}`}
            aria-label={`${language === 'ar' ? 'تكبير الصورة' : 'Agrandir la photo'} ${index + 1}`}
            onClick={() => onSelectImage(item.full)}>
            <img src={item.thumbnail} alt={`${profile.identity.name} — ${index + 1}`}
              loading="lazy" decoding="async" />
          </button>
        ))}
      </div>
    </section>
  );

  const qrBackTarget = showClientQrBack && typeof document !== 'undefined'
    ? document.getElementById('dalil-client-cv-back-slot') : null;
  const qrBackButton = (!hideBack || showClientQrBack)
    ? <button type="button" className="cvp-back cvp-back-to-qr" onClick={onBack}>‹ <span>{showClientQrBack ? (language === 'ar' ? 'العودة إلى QR' : language === 'en' ? 'Back to QR' : 'Retour au QR code') : copy.home}</span></button>
    : null;

  return (
    <div
      className={`cvp-page cvp-page--lienora cvp-palette-${palette || 'prestige'}${embeddedPreview || hideBack ? ' cvp-page--embedded' : ''}`}
      dir={isRTL ? 'rtl' : 'ltr'}
      style={PORTFOLIO_PALETTE_THEMES[palette || 'prestige']}
    >
      <div className="cvp-lienora-shell">
        {qrBackTarget ? createPortal(qrBackButton, qrBackTarget) : qrBackButton && !showClientQrBack ? qrBackButton : null}
        <article className="cvp-lienora-card">
          <div className="cvp-lienora-cover"><img src={coverImage} alt="" loading="eager" decoding="async" /></div>
          <img className="cvp-lienora-logo" src={logoImage} alt={`Logo ${profile.identity.name}`} />

          <div className="cvp-lienora-main">
            <section className="cvp-lienora-identity">
              <small>{localizedProductLabel}</small>
              <h1>{profile.identity.name}</h1>
              {certification && <span className="cvp-lienora-activity">{copy.certified}</span>}
              {(reviewRating > 0 || reviewCount > 0) && (
                <div className="cvp-lienora-rating">
                  <Star fill="currentColor" />
                  {reviewRating > 0 && <b>{reviewRating.toFixed(1)}</b>}
                  {reviewCount > 0 && <span>{reviewCount} {copy.reviews.toLowerCase()}</span>}
                </div>
              )}
              {(profile.location.city || profile.location.governorate) && (
                <p><MapPin />{[profile.location.city, profile.location.governorate].filter(Boolean).join(language === 'ar' ? '، ' : ', ')}</p>
              )}
            </section>

            <section className="cvp-lienora-actions" aria-label={actionsAriaLabel}>
              {callAction && (() => {
                const Icon = callAction.icon;
                return <a href={callAction.href}><Icon /><span>{callAction.label}</span></a>;
              })()}
              {hasPrimaryContact && <button type="button" onClick={onDownloadContact}><Contact /><span>{copy.addContact}</span></button>}
              {directionsAction && (() => {
                const Icon = directionsAction.icon;
                return <a href={directionsAction.href} target="_blank" rel="noopener noreferrer"><Icon /><span>{directionsAction.label}</span></a>;
              })()}
            </section>

            <button className="cvp-lienora-more" type="button" onClick={() => setMoreOpen(open => !open)} aria-expanded={moreOpen}>
              <b>{copy.moreActions}</b><small>{copy.moreActionsSummary}</small>
            </button>
            {moreOpen && (
              <div className="cvp-lienora-extra-actions">
                {extraActions.map(({ label, href, icon: Icon, external }) => (
                  <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined} key={label}>
                    <Icon />{label}
                  </a>
                ))}
                {presentation.visibleActions.includes('reservation') && bookingContent && (
                  <button type="button" onClick={() => setBookingOpen(value => !value)}><CalendarDays />{copy.book}</button>
                )}
                <button type="button" onClick={onShare}><Share2 />{copy.share}</button>
                {socialActions.length > 0 && (
                  <button type="button" onClick={() => setSocialOpen(open => !open)} aria-expanded={socialOpen}>
                    <Share2 />{copy.socialNetworks}
                  </button>
                )}
                {socialOpen && socialActions.map(({ label, href, icon: Icon }) => (
                  <a href={href} target="_blank" rel="noopener noreferrer" key={label}><Icon />{label}</a>
                ))}
                {websiteAction && (() => {
                  const Icon = websiteAction.icon;
                  return (
                    <a href={websiteAction.href} target="_blank" rel="noopener noreferrer">
                      <Icon />{websiteAction.label}
                    </a>
                  );
                })()}
              </div>
            )}
            {bookingOpen && bookingContent && <section className="cvp-booking">{bookingContent}</section>}

            <nav className="cvp-lienora-tabs" aria-label={navigationAriaLabel}>
              {tabs.map(({ id, label, icon: Icon }) =>
                id === 'boutique'
                  ? isValidElement(boutiqueContent)
                    ? cloneElement(boutiqueContent as ReactElement<{ triggerClassName?: string; triggerIcon?: ReactNode; triggerLabel?: string }>, {
                        key: 'boutique-tab',
                        triggerClassName: 'cvp-boutique-nav-trigger',
                        triggerIcon: <Store aria-hidden="true" />,
                        triggerLabel: label,
                      })
                    : <div key="boutique-tab" className="cvp-boutique-nav-wrapper">{boutiqueContent}</div>
                  : <button type="button" className={activeTab === id ? 'active' : ''} onClick={() => goTo(id)} key={id}>
                      <Icon /><span>{label}</span>
                    </button>
              )}
              {servicesContent && (isValidElement(servicesContent)
                ? cloneElement(servicesContent as ReactElement<{triggerClassName?:string;triggerIcon?:ReactNode;triggerLabel?:string}>,{
                    key:'business-services-tab',triggerClassName:'cvp-boutique-nav-trigger',triggerIcon:<Store aria-hidden="true"/>,triggerLabel:serviceButtonLabel(serviceLabels,language),
                  })
                : <div className="cvp-boutique-nav-wrapper">{servicesContent}</div>)}
            </nav>

            <div className="cvp-lienora-content">
              {activeTab === 'home' && (
                <section className="cvp-portfolio-home-visual">
                  <div className="cvp-portfolio-discover-wrap">
                    {boutiqueContent && isValidElement(boutiqueContent)
                      ? cloneElement(boutiqueContent as ReactElement<{ triggerClassName?: string; triggerIcon?: ReactNode; triggerLabel?: string }>, {
                          triggerClassName: 'cvp-portfolio-discover-cta',
                          triggerIcon: <></>,
                          triggerLabel: language === 'ar' ? 'اكتشف واطلب' : language === 'en' ? 'Discover and order' : language === 'it' ? 'Scopri e ordina' : language === 'ru' ? 'Смотреть и заказать' : 'Découvrir et commander',
                        })
                      : <button type="button" className="cvp-portfolio-discover-cta" onClick={() => document.querySelector('.cvp-portfolio-visible-photos')?.scrollIntoView({behavior:'smooth',block:'start'})}>
                          {language === 'ar' ? 'اكتشف أعمالنا' : language === 'en' ? 'Discover our work' : language === 'it' ? 'Scopri i nostri lavori' : language === 'ru' ? 'Наши работы' : 'Découvrir nos réalisations'}
                        </button>}
                  </div>
                  {gallery.length > 0 && (
                    <button type="button" className="cvp-portfolio-featured-photo"
                      aria-label={language === 'ar' ? 'تكبير صورة المنتوج' : 'Agrandir la photo du Portfolio'}
                      onClick={() => onSelectImage((gallery[1] || gallery[0]).full)}>
                      <img src={(gallery[1] || gallery[0]).thumbnail} alt={profile.identity.name} loading="lazy" decoding="async" />
                      <Search aria-hidden="true" />
                    </button>
                  )}
                  {hasSection('gallery') && gallery.length > 0 && galleryBlock}
                </section>
              )}
              {activeTab === 'about' && <>{aboutBlock}{boutiqueContent && hasSection('services') && servicesBlock}</>}
              {activeTab === 'services' && servicesBlock}
              {activeTab === 'hours' && hoursContent && (
                <section className="cvp-portfolio-tab-panel">
                  <h2>{copy.openingHours} {hoursBadge && <small>{hoursBadge}</small>}</h2>
                  <div className="cvp-lienora-information-content">{hoursContent}</div>
                </section>
              )}
              {activeTab === 'practical' && practicalContent && (
                <section className="cvp-portfolio-tab-panel">
                  <h2>{copy.practical}</h2>
                  <div className="cvp-lienora-information-content">{practicalContent}</div>
                </section>
              )}
              {activeTab === 'reviews' && hasSection('reviews') && (
                <section className="cvp-portfolio-tab-panel cvp-compact-reviews">
                  <h2>{copy.reviews} {reviewRating > 0 && <small>{reviewRating.toFixed(1)} ★ · {reviewCount} {copy.reviews.toLowerCase()}</small>}</h2>
                  {profile.reviews.url && <a className="cvp-compact-review-link" href={profile.reviews.url} target="_blank" rel="noopener noreferrer">
                    <Star aria-hidden="true" />{copy.viewReviews}
                  </a>}
                  {reviewsContent && (
                    <>
                      <button className="cvp-compact-review-link" type="button" onClick={() => setWriteReviewOpen(open => !open)}
                        aria-expanded={writeReviewOpen} aria-controls="cvp-write-review">
                        <FileText aria-hidden="true" />{copy.giveReview}
                        <ChevronRight className={writeReviewOpen ? 'cvp-compact-chevron open' : 'cvp-compact-chevron'} aria-hidden="true" />
                      </button>
                      {writeReviewOpen && <div id="cvp-write-review">{reviewsContent}</div>}
                    </>
                  )}
                </section>
              )}
              {activeTab === 'gallery' && galleryBlock}
              {contactShareContent}
              {notice && <p className="cvp-notice" role="status">{notice}</p>}
            </div>
          </div>
          <p className="cvp-lienora-credit">{copy.poweredBy}</p>
        </article>
      </div>
    </div>
  );
}
