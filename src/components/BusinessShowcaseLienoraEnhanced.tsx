import { cachedShowcaseRecord, rememberShowcaseRecord } from '../lib/showcaseRecordCache';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { useLanguage } from '../context/LanguageContext';
import { getPublicComponentTranslations } from '../lib/publicComponentTranslations';
import { BoutiqueInteractive, type BoutiqueProduct } from './boutique/BoutiqueInteractive';
import { readBusinessServicesPilotCatalogue, type PilotCatalogue } from '../lib/businessServicesPublic';
import BusinessShowcaseLienoraDetail from './BusinessShowcaseLienoraDetail';
import './businessShowcasePreviewEnhancements.css';

type BusinessRecord = {
  id?: string | null;
  slug?: string | null;
  slug_court?: string | null;
  nom?: string | null;
  ville?: string | null;
  google_url?: string | null;
  BTN_Maps?: string | null;
  [key: string]: unknown;
};

const normalizeUrl = (value: unknown): string => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
};

const strictHttpUrl = (value: unknown): string => {
  const raw = String(value || '').trim();
  return /^https?:\/\//i.test(raw) ? raw : '';
};

const getGoogleReviewsUrl = (business: BusinessRecord | null): string => {
  if (!business) return '';

  const dedicatedCandidates = [
    business['Voir les avis'],
    business['Lien avis Google'],
    business['Lien Avis Google'],
    business['Google Reviews'],
    business['google_reviews_url'],
  ];

  for (const candidate of dedicatedCandidates) {
    const url = normalizeUrl(candidate);
    if (url) return url;
  }

  const listingCandidates = [business.google_url, business.BTN_Maps];
  for (const candidate of listingCandidates) {
    const url = strictHttpUrl(candidate);
    if (url) return url;
  }

  const query = [business.nom, business.ville, 'avis Google'].filter(Boolean).join(' ');
  return query ? `https://www.google.com/search?q=${encodeURIComponent(query)}` : 'https://www.google.com/';
};

const isReviewsLabel = (label: string): boolean => {
  const normalized = label.toLowerCase();
  return (
    normalized.includes('avis client') ||
    normalized.includes('customer review') ||
    normalized.includes('recension') ||
    normalized.includes('отзыв') ||
    normalized.includes('آراء')
  );
};

export default function BusinessShowcaseLienoraEnhanced({
  embeddedPreview = false,
  previewSlug,
  previewVilleSlug,
  previewPalette,
  previewPresentationModel,
}: {
  embeddedPreview?: boolean;
  previewSlug?: string;
  previewVilleSlug?: string;
  previewPalette?: 'prestige' | 'ivory' | 'night';
  previewPresentationModel?: 'business' | 'portfolio';
} = {}) {
  const route = useParams<{ id?: string; slug?: string }>();
  const { id } = route;
  const slug = embeddedPreview ? previewSlug : route.slug;
  const { language } = useLanguage();
  const text = getPublicComponentTranslations(language);
  const [business, setBusiness] = useState<BusinessRecord | null>(null);
  const [approvedBoutiqueProducts, setApprovedBoutiqueProducts] = useState<BoutiqueProduct[]>([]);
  const [pilotCatalogue,setPilotCatalogue]=useState<(PilotCatalogue & {scopeId:string})|null>(null);

  const reviewsUrl = useMemo(() => getGoogleReviewsUrl(business), [business]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      let record: BusinessRecord | null = cachedShowcaseRecord(id || slug) as BusinessRecord | null;

      if (!record && id) {
        const { data } = await supabase.from('entreprise').select('*').eq('id', id).maybeSingle();
        record = data as BusinessRecord | null;
      }

      if (!record && slug) {
        const { data } = await supabase
          .from('entreprise')
          .select('*')
          .eq('slug_court', slug.trim().toLowerCase())
          .maybeSingle();
        record = data as BusinessRecord | null;
      }

      if (!record && slug) {
        const { data } = await supabase
          .from('entreprise')
          .select('*')
          .eq('slug', slug.trim().toLowerCase())
          .limit(1)
          .maybeSingle();
        record = data as BusinessRecord | null;
      }

      if (!cancelled) { if (record) rememberShowcaseRecord(record); setBusiness(record); }
    };

    // The detail component renders the CV immediately; its Google reviews
    // enhancement is secondary and must not compete for the initial network.
    const timer = window.setTimeout(() => { void load(); }, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [id, slug]);

  useEffect(() => {
    let active = true;
    let fetching = false;
    setApprovedBoutiqueProducts([]);
    setPilotCatalogue(null);
    const enterpriseId = business?.id;
    if (!enterpriseId) return () => { active = false; };
    const loadApprovedProducts = async () => {
      if (!active || fetching || document.visibilityState === 'hidden') return;
      fetching = true;
      try {
        const typed=await readBusinessServicesPilotCatalogue(supabase,enterpriseId);
        if(!active){fetching=false;return;}
        if(typed){setPilotCatalogue({...typed,scopeId:enterpriseId});fetching=false;return;}
      } catch {
        if(active)setPilotCatalogue(previous=>({scopeId:enterpriseId,products:previous?.scopeId===enterpriseId?previous.products:[],services:[]}));
        fetching=false;return;
      }
      const { data, error } = await supabase
        .from('dalil_boutique_products')
        .select('id,title,description,category,image_url,mode,currency,price,approved_at,updated_at')
        .eq('entreprise_id', enterpriseId)
        .eq('status', 'approved')
        .lte('approved_at', new Date().toISOString())
        .order('position', { ascending: true })
        .limit(100);
      fetching = false;
      if (!active || error) return;
      const products = (data ?? []).flatMap(item => {
        if (!item || typeof item.id !== 'string' || typeof item.title !== 'string'
          || typeof item.image_url !== 'string' || !item.image_url.startsWith('https://')
          || (item.mode !== 'order' && item.mode !== 'quote') || item.currency !== 'TND') return [];
        const price = typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0 ? item.price : undefined;
        if (item.mode === 'order' && price === undefined) return [];
        return [{
          id: item.id, title: item.title, description: String(item.description || ''), category: typeof item.category === 'string' ? item.category.trim() : '',
          imageUrl: item.image_url, mode: item.mode as 'order' | 'quote', currency: 'TND' as const, price,
          approvedAt: String(item.approved_at || ''), updatedAt: String(item.updated_at || ''),
        }];
      });
      setApprovedBoutiqueProducts(products);
    };
    void loadApprovedProducts();
    const onFocus = () => { void loadApprovedProducts(); };
    const timer = window.setInterval(() => { void loadApprovedProducts(); }, 60_000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [business?.id]);

  useEffect(() => {
    const enhance = () => {
      if (!reviewsUrl) return;

      document.querySelectorAll<HTMLButtonElement>('.dt-accordion-trigger').forEach(button => {
        if (!isReviewsLabel(button.textContent || '')) return;

        button.dataset.googleReviewsUrl = reviewsUrl;
        if (button.dataset.googleReviewsLinked === 'true') return;

        button.dataset.googleReviewsLinked = 'true';
        button.title = text.googleReviews;
        button.addEventListener(
          'click',
          event => {
            event.preventDefault();
            event.stopImmediatePropagation();
            const target = button.dataset.googleReviewsUrl;
            if (target) window.open(target, '_blank', 'noopener,noreferrer');
          },
          true,
        );
      });
    };

    enhance();
    const observer = new MutationObserver(enhance);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [reviewsUrl, text.googleReviews]);

  const rawProducts = business?.['boutique_products'];
  const products: BoutiqueProduct[] = Array.isArray(rawProducts) ? rawProducts.filter((item): item is BoutiqueProduct => Boolean(item && typeof item === 'object' && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.imageUrl === 'string' && (item.mode === 'order' || item.mode === 'quote') && item.currency === 'TND')) : [];
  const boutiqueDemo = (embeddedPreview || new URLSearchParams(window.location.search).get('boutique-demo') === '1')
    && (String(business?.nom || '').trim().toLowerCase() === "aux saveurs d'anis")
    && String(business?.ville || '').toLowerCase() === 'sousse';
  const images = (String(business?.['image_url'] || '').match(/https:\/\/[^\s,]+/g) || []).map(url => url.trim());
  const pilotProducts: BoutiqueProduct[] = boutiqueDemo
    ? ([
      { id: 'mariage', title: 'Buffet de mariage', imageUrl: images[1], currency: 'TND', mode: 'quote', description: 'Prestation traiteur sur mesure — devis personnalisé.' },
      { id: 'plateaux', title: 'Plateaux traiteur', imageUrl: images[3], currency: 'TND', mode: 'quote', description: 'Pour vos événements et repas professionnels.' },
      { id: 'dessert', title: 'Desserts à l’assiette', imageUrl: images[0], currency: 'TND', mode: 'quote', description: 'Créations et desserts selon votre événement.' },
      { id: 'bouchees', title: 'Amuse-bouches', imageUrl: images[4], currency: 'TND', mode: 'quote', description: 'Pièces cocktail et propositions sur mesure.' },
    ] satisfies BoutiqueProduct[]).filter(product => Boolean(product.imageUrl))
    : [];
  const typedCatalogue=pilotCatalogue?.scopeId===business?.id?pilotCatalogue:null;
  const visibleProducts = boutiqueDemo ? pilotProducts : typedCatalogue ? typedCatalogue.products : approvedBoutiqueProducts.length ? approvedBoutiqueProducts : products;
  const visibleServices=!boutiqueDemo?typedCatalogue?.services??[]:[];
  const servicesContent=visibleServices.length>0?<BoutiqueInteractive config={{merchantName:String(business?.nom||''),profileId:String(business?.id||''),whatsapp:String(business?.['whatsapp']||''),products:visibleServices,catalogueKind:'service',paymentsVerified:false}}/>:undefined;
  const boutiqueContent = visibleProducts.length > 0
    ? <BoutiqueInteractive config={{
        merchantName: String(business?.nom || ''),
        profileId: String(business?.id || ''),
        whatsapp: String(business?.['whatsapp'] || ''),
        products: visibleProducts,
        paymentsVerified: !boutiqueDemo && business?.['boutique_payments_verified'] === true,
        demoMode: boutiqueDemo,
      }} />
    : undefined;
  return <BusinessShowcaseLienoraDetail
    embeddedPreview={embeddedPreview}
    previewSlug={previewSlug}
    previewVilleSlug={previewVilleSlug}
    previewPalette={previewPalette}
    previewPresentationModel={previewPresentationModel}
    boutiqueContent={boutiqueContent}
    servicesContent={servicesContent} serviceLabels={typedCatalogue?.labels}
  />;
}
