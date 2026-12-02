import { isCertifiedBusiness, CERTIFIED_LABEL } from '../lib/businessCertification';
import { useState } from 'react';
import { Clock, Phone, ChevronDown } from 'lucide-react';
import { isCurrentlyOpen, translateOpenStatus, translateClosedStatus } from '../lib/horaireUtils';
import { cleanArabicField } from '../lib/textNormalization';
import GoogleRatingSummary from './GoogleRatingSummary';

interface GratuitCardProps {
  name: string;
  logoUrl?: string | null;
  imageUrl?: string | null;
  category?: string | null;
  ville?: string | null;
  gouvernorat?: string | null;
  adresse?: string | null;
  publicDirectory?: boolean;
  horaires_ok?: string | null;
  telephone?: string | null;
  language: string;
  allKeywords?: string[];
  statut_carte?: string | null;
  cv_business_status?: string | null;
  description_ar?: string | null;
  showGoogleRating?: boolean;
  showDetailsLink?: boolean;
  googleRating?: string | number | null;
  googleReviewCount?: string | number | null;
}

const CARD_COPY: Record<string, { certified: string; nonCertified: string; details: string; showPhone: string; hidePhone: string }> = {
  fr: { certified: 'Certifiée Dalil Tounes', nonCertified: 'NON CERTIFIÉ', details: 'Voir les détails', showPhone: 'Afficher le numéro', hidePhone: 'Masquer le numéro' },
  ar: { certified: 'معتمد', nonCertified: 'غير معتمد', details: 'عرض التفاصيل', showPhone: 'عرض الرقم', hidePhone: 'إخفاء الرقم' },
  en: { certified: 'CERTIFIED', nonCertified: 'NON-CERTIFIED', details: 'View details', showPhone: 'Show phone number', hidePhone: 'Hide phone number' },
  it: { certified: 'CERTIFICATO', nonCertified: 'NON CERTIFICATO', details: 'Vedi i dettagli', showPhone: 'Mostra il numero', hidePhone: 'Nascondi il numero' },
  ru: { certified: 'СЕРТИФИЦИРОВАНО', nonCertified: 'НЕ СЕРТИФИЦИРОВАНО', details: 'Подробнее', showPhone: 'Показать номер', hidePhone: 'Скрыть номер' },
};

function renderStatutCarteBadge(statut_carte: string | null | undefined, language: string, localize: boolean) {
  // Receives only the label derived from current CV publication.
  const normalized = String(statut_carte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  const isCertified = /CERTIFIEE? DALIL TOUNES/.test(normalized) && !normalized.includes('NON CERTIFIE');
  const isNonCertified = normalized.includes('NON CERTIFIE');
  if (!isCertified && !isNonCertified) return null;
  const copy = CARD_COPY[language] || CARD_COPY.fr;
  const label = localize
    ? `${isCertified ? '⭐ ' : '⚠️ '}${isCertified ? copy.certified : copy.nonCertified}`
    : isCertified ? 'Certifiée Dalil Tounes' : '⚠️ NON CERTIFIÉ';
  return (
    <span style={{
      display: 'inline-block',
      fontSize: '9px',
      fontFamily: 'sans-serif',
      fontWeight: '600',
      letterSpacing: '0.03em',
      color: isNonCertified ? '#c2410c' : '#15803d',
      backgroundColor: isNonCertified ? 'rgba(234,88,12,0.08)' : 'rgba(22,163,74,0.08)',
      border: `1px solid ${isNonCertified ? 'rgba(234,88,12,0.3)' : 'rgba(22,163,74,0.3)'}`,
      borderRadius: '20px',
      padding: '1px 7px',
    }}>
      {label}
    </span>
  );
}


/** Format existing public-service schedules without inferring any opening times. */
function CompactPublicHours({ value }: { value: string }) {
  const rows = value.split(/\r?\n/).flatMap(line => line.split(/(?:[,;]\s*|\.\s+)(?=(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|été|hiver|ramadan|juillet|août|permanence|les horaires|certains bureaux|horaires particuliers|accueil du public)\b)/iu)).map(line => line.trim()).filter(Boolean);
  return (
    <div className="mt-1.5 w-full max-w-full rounded-lg border border-[#D4AF37]/55 bg-[#FCFAF5] px-2 py-1.5 text-start text-[11px] leading-snug text-[#292725]" style={{maxHeight: 160, overflowY: 'auto', overflowWrap: 'anywhere'}} onClick={event => event.stopPropagation()} tabIndex={0}>
      {rows.map((row, index) => {
        const heading = row.match(/^([^:]{1,110}):\s+(.+)$/u);
        const label = heading?.[1].trim() || '';
        const body = heading?.[2].trim() || row;
        const timeRow = body.match(/^(.+?)\s+(\d{1,2}[:h]\d{2}\s*[–—-]\s*\d{1,2}[:h]\d{2}(?:\s+et\s+\d{1,2}[:h]\d{2}\s*[–—-]\s*\d{1,2}[:h]\d{2})?)[.]?$/iu);
        return (
          <div key={index} className={index ? 'mt-1.5 border-t border-[#E7D9B4]/70 pt-1.5' : ''}>
            {label && <p className="m-0 mb-0.5 text-[10px] font-semibold text-[#806329]">{label}</p>}
            {timeRow ? <div className="flex flex-wrap items-baseline justify-between gap-x-2"><span>{timeRow[1]}</span><span className="font-semibold tabular-nums">{timeRow[2]}</span></div> : <p className="m-0 whitespace-pre-line break-words">{body}</p>}
          </div>
        );
      })}
    </div>
  );
}

export default function GratuitCard({
  name,
  logoUrl,
  imageUrl,
  category,
  ville,
  gouvernorat,
  adresse,
  publicDirectory = false,
  horaires_ok,
  telephone,
  language,
  allKeywords = [],
  cv_business_status,
  description_ar,
  showGoogleRating = true,
  showDetailsLink = false,
  googleRating,
  googleReviewCount,
}: GratuitCardProps) {
  // Only installed Dalil Tounes applications use the compact two-button layout.
  const installedApp = typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true);
  const compactActions = installedApp || publicDirectory;
  const [showPhone, setShowPhone] = useState(false);
  const [showHours, setShowHours] = useState(false);
  const locationLabel = ville || gouvernorat || '';
  const isOpen = isCurrentlyOpen(horaires_ok ?? null);
  const cardCopy = CARD_COPY[language] || CARD_COPY.fr;
  const missingCopy: Record<string, { phone: string; hours: string }> = {
    fr: { phone: 'Téléphone : non renseigné', hours: 'Horaires : non renseignés' },
    ar: { phone: 'الهاتف: غير متوفر', hours: 'ساعات العمل: غير متوفرة' },
    en: { phone: 'Phone: not provided', hours: 'Hours: not provided' },
    it: { phone: 'Telefono: non indicato', hours: 'Orari: non indicati' },
    ru: { phone: 'Телефон: не указан', hours: 'Часы работы: не указаны' },
  };
  const missing = missingCopy[language] || missingCopy.fr;


  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        border: '2px solid #D4AF37',
        borderRadius: '16px',
        boxShadow: '0 0 10px rgba(212,175,55,0.18), 0 2px 8px rgba(0,0,0,0.06)',
        padding: '8px 10px',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', textAlign: 'center', flex: 1 }}>

        {/* Nom */}
        <p style={{ fontSize: '14px', fontWeight: '700', color: '#1A1A1A', lineHeight: '1.3', margin: 0, letterSpacing: '-0.01em', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', direction: /[\u0600-\u06FF]/.test(name) ? 'rtl' : 'ltr' }}>
          {name}
        </p>
        {category && <p style={{ fontSize: '12px', color: '#475569', margin: 0 }}>{category}</p>}
        {locationLabel && <p style={{ fontSize: '12px', color: '#475569', margin: 0 }}>{locationLabel}</p>}
        {adresse?.trim() && adresse.trim() !== locationLabel && <p style={{ fontSize: '12px', color: '#475569', lineHeight: '1.4', margin: 0, overflowWrap: 'anywhere' }}>{adresse.trim()}</p>}
        {renderStatutCarteBadge(isCertifiedBusiness({ cv_business_status }) ? CERTIFIED_LABEL : null, language, showGoogleRating)}
        {showGoogleRating && (
          <GoogleRatingSummary
            rating={googleRating}
            reviewCount={googleReviewCount}
            language={language}
            className="text-[#4A1D43]"
          />
        )}
        {description_ar && (
          <p style={{ fontSize: '11px', color: '#6B7280', lineHeight: '1.4', margin: 0, direction: 'rtl', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {cleanArabicField(description_ar)}
          </p>
        )}

        {allKeywords.length > 0 && <span className="sr-only">{allKeywords.join(' ')}</span>}

        {/* Les horaires ne s'affichent qu'au clic pour garder une carte compacte. */}
        {!compactActions && horaires_ok && (
          <div style={{ width: '100%', marginTop: '10px' }}>
            <button
              type="button"
              aria-expanded={showHours}
              onClick={(e) => { e.stopPropagation(); setShowHours((previous) => !previous); if (publicDirectory || adresse) setShowPhone(false); }}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '10px 14px', background: '#FAF8F3', border: '1px solid #E7D9B4', borderRadius: '10px', color: '#4A1D43', cursor: 'pointer', fontWeight: 700, fontSize: '12px' }}
            >
              <Clock size={15} aria-hidden="true" />
              {language === 'ar' ? (showHours ? 'إخفاء ساعات العمل' : 'عرض ساعات العمل') : language === 'en' ? (showHours ? 'Hide hours' : 'View opening hours') : language === 'it' ? (showHours ? 'Nascondi orari' : 'Vedi orari') : language === 'ru' ? (showHours ? 'Скрыть часы работы' : 'Часы работы') : (showHours ? 'Masquer les horaires' : 'Voir les horaires')}
              <ChevronDown size={15} aria-hidden="true" style={{ transform: showHours ? 'rotate(180deg)' : undefined, transition: 'transform 0.2s' }} />
            </button>
            {showHours && ((publicDirectory || adresse) ? <CompactPublicHours value={horaires_ok} /> : (
              <div style={{ marginTop: '8px', padding: '12px', background: '#FFFFFF', border: '1px solid #E7D9B4', borderRadius: '10px', textAlign: 'left' }} onClick={(e) => e.stopPropagation()}>
                <p style={{ fontSize: '12px', lineHeight: '1.7', color: '#334155', whiteSpace: 'pre-line', margin: 0 }}>{horaires_ok}</p>
              </div>
            ))}
          </div>
        )}
        {!compactActions && !horaires_ok?.trim() && (
          <p style={{ fontSize: '11px', color: '#6B7280', marginTop: '8px' }}>
            <Clock size={13} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />{missing.hours}
          </p>
        )}
      </div>

      {compactActions && (
        <div className="mt-2 border-t border-[#C9A65D]/35 pt-2" onClick={(event) => event.stopPropagation()}>
          <div className="grid grid-cols-2 gap-2">
            {horaires_ok?.trim() ? (
              <button type="button" aria-expanded={showHours} onClick={() => { setShowHours(previous => !previous); if (publicDirectory || adresse) setShowPhone(false); }} className="flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-lg border border-[#C9A65D] bg-[#FFF9EC] px-2 py-1.5 text-[11px] font-semibold text-[#292725]">
                <Clock size={14} aria-hidden="true" />{language === 'ar' ? 'الأوقات' : language === 'en' ? 'Hours' : language === 'it' ? 'Orari' : language === 'ru' ? 'Часы' : 'Horaires'}<ChevronDown size={12} aria-hidden="true" style={{ transform: showHours ? 'rotate(180deg)' : undefined }} />
              </button>
            ) : <span className="flex min-h-11 items-center justify-center text-center text-[10px] text-gray-500">{missing.hours}</span>}
            {telephone?.trim() ? (
              <button type="button" aria-expanded={showPhone} onClick={() => { setShowPhone(previous => !previous); if (publicDirectory || adresse) setShowHours(false); }} className="flex min-h-11 min-w-0 items-center justify-center gap-1 rounded-lg border border-[#B62226] bg-[#B62226] px-2 py-1.5 text-[11px] font-semibold text-white">
                <Phone size={14} aria-hidden="true" />{language === 'ar' ? 'الهاتف' : language === 'en' ? 'Phone' : language === 'it' ? 'Telefono' : language === 'ru' ? 'Телефон' : 'Téléphone'}
              </button>
            ) : <span className="flex min-h-11 items-center justify-center text-center text-[10px] text-gray-500">{missing.phone}</span>}
          </div>
          {showHours && horaires_ok && ((publicDirectory || adresse) ? <CompactPublicHours value={horaires_ok} /> : (
            <div className="mt-2 rounded-lg border border-[#C9A65D]/60 bg-[#FCFAF5] p-2 text-left text-xs text-[#292725]" onClick={(e) => e.stopPropagation()}><p className="whitespace-pre-line">{horaires_ok}</p></div>
          ))}
          {showPhone && telephone && <a href={`tel:${telephone.replace(/[^+\\d]/g, '')}`} className="mt-2 block rounded-lg bg-[#FCFAF5] p-2 text-center text-sm font-semibold text-[#292725] underline">{telephone}</a>}
        </div>
      )}
      {/* Téléphone sous les horaires : une action claire et accessible. */}
      {!compactActions && <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(212,175,55,0.25)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {telephone && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setShowPhone((previous) => !previous); if (publicDirectory || adresse) setShowHours(false); }}
              aria-expanded={showPhone}
              style={{ width: '100%', maxWidth: '200px', minHeight: '44px', alignSelf: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '10px 16px', background: '#B62226', border: '1px solid #B62226', borderRadius: '10px', color: '#FFFFFF', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
            >
              <Phone size={15} aria-hidden="true" />
              {showPhone ? cardCopy.hidePhone : cardCopy.showPhone}
            </button>
            {showPhone && (
              <a href={`tel:${telephone.replace(/[^+\\d]/g, '')}`} onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center', padding: '8px', fontSize: '14px', fontWeight: 700, color: '#B62226', textDecoration: 'underline', borderRadius: '8px', background: '#FAF8F3' }}>
                {telephone}
              </a>
            )}
          </div>
        )}
        {!telephone?.trim() && (
          <span style={{ fontSize: '12px', color: '#6B7280', textAlign: 'center' }}>
            <Phone size={13} aria-hidden="true" style={{ display: 'inline', verticalAlign: 'middle', marginRight: '5px' }} />
            {missing.phone}
          </span>
        )}
        {showDetailsLink && (
          <span style={{ fontSize: '12px', fontWeight: 700, color: '#AD8B22', letterSpacing: '0.01em', textAlign: 'center' }}>
            {cardCopy.details} →
          </span>
        )}
      </div>}
    </div>
  );
}
