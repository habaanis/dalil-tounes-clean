import { useLanguage } from '../context/LanguageContext';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import {
  Wallet,
  Receipt,
  Banknote,
  Copy,
  Upload,
  Loader2,
  CheckCircle2,
  XCircle,
  LogIn,
  Users,
} from 'lucide-react';

// Portail commercial — /admin/commercial
// Accessible :
//  - aux commerciaux (fiche dans `commerciaux`) : vue personnelle (portefeuille, encaissement, versements).
//  - aux admins (fiche dans `admins`) : vue globale de tous les commerciaux et leurs versements en attente.

const commercialArabic:Record<string,string>={"Vérification des droits d'accès...":"جارٍ التحقق من صلاحيات الدخول...","Espace Commercial":"الفضاء التجاري","Veuillez vous connecter pour accéder à votre portefeuille virtuel.":"سجّل الدخول للوصول إلى محفظتك الافتراضية.","Se connecter":"تسجيل الدخول","Accès commercial réservé":"الدخول مخصص للمندوبين التجاريين","Aucun accès commercial autorisé pour ce compte.":"هذا الحساب غير مخوّل بالدخول إلى الفضاء التجاري.","Réessayer":"إعادة المحاولة","Retour à l’accueil":"العودة إلى الرئيسية","Vue globale des commerciaux de Sfax et Sousse.":"نظرة عامة على مندوبي صفاقس وسوسة.","ADMIN":"الإدارة","Compte bancaire de référence (BIAT)":"الحساب البنكي المرجعي (BIAT)","RIB DE RÉCEPTION":"بيانات حساب الاستلام","Virement bancaire":"تحويل بنكي","Bénéficiaire":"المستفيد","Banque":"البنك","Transfert rapide D17 (La Poste)":"تحويل سريع عبر D17 (البريد)","Numéro D17":"رقم D17","Ce numéro est communiqué aux commerciaux pour les transferts D17.":"يُعطى هذا الرقم للمندوبين لإجراء تحويلات D17.","Portefeuille":"المحفظة","Historique des versements":"سجل التحويلات","Mes commerciaux":"المندوبون التجاريون","Ajouter un commercial":"إضافة مندوب تجاري","Aucun commercial enregistré. Cliquez « Ajouter un commercial » pour en créer un.":"لا يوجد مندوب مسجل. اضغط على «إضافة مندوب تجاري» لإنشاء حساب.","Nom":"الاسم","Zone":"المنطقة","Portefeuille Cash (DT)":"المحفظة النقدية (د.ت)","Total Encaissé (DT)":"إجمالي المبالغ المحصّلة (د.ت)","Versements":"التحويلات","Historique des versements (preuves)":"سجل التحويلات (الإثباتات)","Aucun versement signalé pour l'instant.":"لم يتم الإبلاغ عن أي تحويل حاليًا.","Virement":"تحويل بنكي","Voir reçu":"عرض الإيصال","Confirmer":"تأكيد","Portefeuille virtuel":"المحفظة الافتراضية","Total encaissé (historique)":"إجمالي التحصيل (السجل)","Versements effectués":"التحويلات المنجزة","Encaisser Cash":"تحصيل نقدي","Mes Versements":"تحويلاتي","Chargement…":"جارٍ التحميل…","Encaissements (en attente de versement)":"المبالغ المحصّلة (بانتظار التحويل)","Aucun encaissement en attente.":"لا توجد مبالغ محصّلة قيد الانتظار.","Reçu":"الإيصال","Tier":"الباقة","Date":"التاريخ","Montant":"المبلغ","Encaisser un artisan":"تحصيل مبلغ من مهني","Recherchez l'artisan, choisissez le tier, puis cliquez « Encaisser Cash ».":"ابحث عن المهني واختر الباقة ثم اضغط على «تحصيل نقدي».","Nom, ville ou téléphone…":"الاسم أو المدينة أو الهاتف…","Rechercher":"بحث","Recherche…":"جارٍ البحث…","Instructions de versement":"تعليمات التحويل","Versez l'argent du portefeuille puis envoyez la preuve ci-dessous.":"حوّل مبلغ المحفظة ثم أرسل إثبات التحويل أدناه.","Virement en agence (RIB Convertible)":"تحويل في الفرع (حساب قابل للتحويل)","Transfert rapide La Poste (D17)":"تحويل سريع عبر البريد (D17)","Effectuez le transfert depuis votre application D17 vers ce numéro.":"أجرِ التحويل من تطبيق D17 إلى هذا الرقم.","J'ai versé l'argent":"لقد حوّلت المبلغ","Téléversez la photo du reçu. L'administration recevra immédiatement la notification.":"حمّل صورة الإيصال. ستتلقى الإدارة إشعارًا فورًا.","Méthode":"الطريقة","D17 / La Poste":"D17 / البريد","Montant versé (TND)":"المبلغ المحوّل (د.ت)","Photo du reçu":"صورة الإيصال","J'ai versé l'argent (envoyer la preuve)":"لقد حوّلت المبلغ (إرسال الإثبات)","Aucun versement enregistré.":"لا توجد تحويلات مسجلة.","Fermer":"إغلاق","Nom *":"الاسم *","Ex: Sami Ben Ahmed":"مثال: سامي بن أحمد","Zone *":"المنطقة *","Sfax":"صفاقس","Sousse":"سوسة","Tunis":"تونس","Mahdia":"المهدية","Monastir":"المنستير","Nabeul":"نابل","Autre":"أخرى","Téléphone":"الهاتف","Email":"البريد الإلكتروني","Annuler":"إلغاء","Enregistrer":"حفظ","copié":"تم النسخ","Impossible de vérifier vos droits ou de charger les données. Réessayez.":"تعذّر التحقق من صلاحياتك أو تحميل البيانات. حاول مجددًا.","Confirmer ce versement après vérification de la preuve ?":"هل تؤكد هذا التحويل بعد التحقق من الإثبات؟","Versement non confirmé. Actualisez et vérifiez son état.":"لم يتم تأكيد التحويل. حدّث القائمة وتحقّق من حالته.","Versement confirmé.":"تم تأكيد التحويل.","Choisissez la photo du reçu.":"اختر صورة الإيصال.","Montant invalide.":"المبلغ غير صالح.","Nom et zone sont obligatoires.":"الاسم والمنطقة إلزاميان.","Versement enregistré. L'admin a été notifié avec la preuve.":"تم تسجيل التحويل وإشعار الإدارة بالإثبات.","confirme":"مؤكد","en_attente":"قيد الانتظار","refuse":"مرفوض","decouverte":"اكتشاف","Artisan":"حرفي","Premium":"بريميوم","Elite":"إيليت"};

const BANK_DETAILS = {
  beneficiaire: 'Mr HABA ANIS TAIEB',
  banque: 'BIAT - Agence Mahdia I (21)',
  rib: '08 501 000215099368049',
  iban: 'TN59 0850 1000 2150 9936 8049',
  swift: 'BIATTNTT',
};
const D17_PHONE = '+216 27 642 252';


const TIER_AMOUNTS: Record<string, number> = {
  artisan: 120,
  premium: 240,
  elite: 480,
};
const TIER_LABELS: Record<string, string> = {
  artisan: 'Artisan',
  premium: 'Premium',
  elite: 'Elite',
};

interface Encaissement {
  id: string;
  entreprise_id: string;
  tier: string;
  montant: number;
  recu_numero: string;
  verse: boolean;
  created_at: string;
}

interface Versement {
  id: string;
  montant: number;
  methode: string;
  preuve_url: string | null;
  statut: string;
  created_at: string;
}

interface Artisan {
  id: string;
  nom: string | null;
  ville: string | null;
  telephone: string | null;
  subscription_tier: string | null;
}

type Tab = 'wallet' | 'encaisser' | 'versements';
type AdminTab = 'portefeuille' | 'historique';

interface CommercialLite {
  id: string;
  nom: string;
  zone: string;
  actif: boolean;
  portefeuille: number;
  totalEncaisse: number;
  nbVersements: number;
}

interface VersementAdmin extends Versement {
  commercial_id: string;
  commercial_nom?: string;
}

export default function AdminCommercial() {
  const { user } = useAuth();
  return <AdminCommercialSession key={user?.id ?? 'anonymous'} />;
}

function AdminCommercialSession() {
  const {language}=useLanguage();
  const ar=language==='ar';
  const tr=(fr:string)=>ar?(commercialArabic[fr]??fr):fr;
  const { user, loading: authLoading } = useAuth();
  const location = useLocation();
  const initialTab: Tab = (() => {
    const q = new URLSearchParams(location.search).get('tab');
    return q === 'versements' || q === 'encaisser' || q === 'wallet' ? (q as Tab) : 'wallet';
  })();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [adminTab, setAdminTab] = useState<AdminTab>(
    initialTab === 'versements' ? 'historique' : 'portefeuille'
  );

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('tab');
    if (q === 'versements' || q === 'encaisser' || q === 'wallet') {
      setTab(q as Tab);
      setAdminTab(q === 'versements' ? 'historique' : 'portefeuille');
    }
  }, [location.search]);

  // Formulaire d'ajout rapide (admin)
  const [showAddForm, setShowAddForm] = useState(false);
  const [newComm, setNewComm] = useState({ nom: '', zone: 'Sfax', email: '', telephone: '' });
  const [addingComm, setAddingComm] = useState(false);

  const [profil, setProfil] = useState<{ nom: string; zone: string } | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [encaissements, setEncaissements] = useState<Encaissement[]>([]);
  const [versements, setVersements] = useState<Versement[]>([]);
  const [allCommerciaux, setAllCommerciaux] = useState<CommercialLite[]>([]);
  const [allVersements, setAllVersements] = useState<VersementAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [authzChecking, setAuthzChecking] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // onglet Encaisser
  const [search, setSearch] = useState('');
  const [artisans, setArtisans] = useState<Artisan[]>([]);
  const [searchingArt, setSearchingArt] = useState(false);
  const [encaissingId, setEncaissingId] = useState<string | null>(null);
  const [chosenTier, setChosenTier] = useState<'artisan' | 'premium' | 'elite'>('premium');

  // onglet Versements
  const [file, setFile] = useState<File | null>(null);
  const [methode, setMethode] = useState<'virement' | 'd17'>('virement');
  const [montantVersement, setMontantVersement] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    loadAll();
  }, [user]);

  const loadAll = async () => {
    if (!user) return;
    setLoading(true);
    setAuthzChecking(true);

    setAccessError(null);
    setIsAdmin(false);
    setProfil(null);
    setEncaissements([]);
    setVersements([]);
    setAllCommerciaux([]);
    setAllVersements([]);
    try {
      const { data: { user: current }, error: sessionError } = await supabase.auth.getUser();
      if (sessionError || current?.id !== user.id) throw new Error('Session non vérifiée');
      const [adminResult, commercialResult] = await Promise.all([
        supabase.rpc('dalil_registration_is_admin'),
        supabase.from('commerciaux').select('nom, zone, actif').eq('id', user.id).maybeSingle(),
      ]);
      if (adminResult.error || commercialResult.error) throw new Error('Droits non vérifiés');
      const admin = adminResult.data === true;
      const comm = commercialResult.data?.actif === true ? commercialResult.data : null;
      if (!admin && !comm) return;
      setIsAdmin(admin);
      setProfil(comm);

    const { data: enc, error: encError } = await supabase
      .from('encaissements_cash')
      .select('id, commercial_id, entreprise_id, tier, montant, recu_numero, verse, created_at')
      .eq('commercial_id', user.id)
      .order('created_at', { ascending: false });
    if (encError) throw encError;
    setEncaissements((enc || []) as Encaissement[]);

    const { data: vers, error: versError } = await supabase
      .from('versements_commerciaux')
      .select('id, montant, methode, preuve_url, statut, created_at')
      .eq('commercial_id', user.id)
      .order('created_at', { ascending: false });
    if (versError) throw versError;
    setVersements((vers || []) as Versement[]);

    if (admin) {
      const [{ data: allComm, error: commError }, { data: allEnc, error: cashError }, { data: allVers, error: paymentsError }] = await Promise.all([
        supabase.from('commerciaux').select('id, nom, zone, actif').order('nom'),
        supabase
          .from('encaissements_cash')
          .select('commercial_id, montant, verse'),
        supabase
          .from('versements_commerciaux')
          .select('id, commercial_id, montant, methode, preuve_url, statut, created_at')
          .order('created_at', { ascending: false }),
      ]);

      if (commError || cashError || paymentsError) throw new Error('Lecture financière impossible');
      const byCommId: Record<string, { portefeuille: number; total: number }> = {};
      (allEnc || []).forEach((e: Pick<Encaissement, 'montant' | 'verse'> & { commercial_id: string }) => {
        const b = (byCommId[e.commercial_id] ||= { portefeuille: 0, total: 0 });
        const m = Number(e.montant || 0);
        b.total += m;
        if (!e.verse) b.portefeuille += m;
      });
      const nbVersByComm: Record<string, number> = {};
      (allVers || []).forEach((v: VersementAdmin) => {
        nbVersByComm[v.commercial_id] = (nbVersByComm[v.commercial_id] || 0) + 1;
      });

      setAllCommerciaux(
        (allComm || []).map((c: Pick<CommercialLite, 'id' | 'nom' | 'zone' | 'actif'>) => ({
          id: c.id,
          nom: c.nom || '—',
          zone: c.zone || '—',
          actif: c.actif,
          portefeuille: byCommId[c.id]?.portefeuille || 0,
          totalEncaisse: byCommId[c.id]?.total || 0,
          nbVersements: nbVersByComm[c.id] || 0,
        }))
      );

      const nomById: Record<string, string> = Object.fromEntries(
        (allComm || []).map((c: Pick<CommercialLite, 'id' | 'nom' | 'zone' | 'actif'>) => [c.id, c.nom])
      );
      setAllVersements(
        (allVers || []).map((v: VersementAdmin) => ({
          ...v,
          commercial_nom: nomById[v.commercial_id] || v.commercial_id,
        })) as VersementAdmin[]
      );
    }

    } catch {
      setIsAdmin(false);
      setProfil(null);
      setAccessError('Impossible de vérifier vos droits ou de charger les données. Réessayez.');
    } finally {
      setAuthzChecking(false);
      setLoading(false);
    }
  };

  const confirmerVersement = async (vId: string) => {
    if (!isAdmin || !window.confirm(tr('Confirmer ce versement après vérification de la preuve ?'))) return;
    const { data, error } = await supabase
      .from('versements_commerciaux')
      .update({ statut: 'confirme' })
      .eq('id', vId)
      .eq('statut', 'en_attente')
      .select('id,statut')
      .maybeSingle();
    if (error || !data || data.statut !== 'confirme') {
      setFeedback({ ok: false, msg: 'Versement non confirmé. Actualisez et vérifiez son état.' });
    } else {
      setFeedback({ ok: true, msg: 'Versement confirmé.' });
      await loadAll();
    }
    setTimeout(() => setFeedback(null), 3000);
  };

  const portefeuille = useMemo(
    () => encaissements.filter((e) => !e.verse).reduce((s, e) => s + Number(e.montant || 0), 0),
    [encaissements]
  );
  const totalEncaisse = useMemo(
    () => encaissements.reduce((s, e) => s + Number(e.montant || 0), 0),
    [encaissements]
  );

  const copy = async (value: string, f: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(f);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      /* noop */
    }
  };

  const doSearchArtisan = async () => {
    const q = search.trim();
    if (!q) {
      setArtisans([]);
      return;
    }
    setSearchingArt(true);
    const { data } = await supabase
      .from('entreprise')
      .select('id, nom, ville, telephone, subscription_tier')
      .or(`nom.ilike.%${q}%,ville.ilike.%${q}%,telephone.ilike.%${q}%`)
      .limit(20);
    setArtisans((data || []) as Artisan[]);
    setSearchingArt(false);
  };

  const encaisserCash = async (a: Artisan) => {
    if (!user) return;
    setEncaissingId(a.id);
    setFeedback(null);

    const tier = chosenTier;
    const montant = TIER_AMOUNTS[tier];
    const recuNumero = `RC-${Date.now().toString().slice(-8)}`;

    // 1) Passe l'entreprise en premium
    const { error: upErr } = await supabase
      .from('entreprise')
      .update({
        is_premium: true,
        subscription_tier: tier,
        'statut abonnement': TIER_LABELS[tier],
      })
      .eq('id', a.id);

    if (upErr) {
      setFeedback({ ok: false, msg: `Erreur MAJ entreprise : ${upErr.message}` });
      setEncaissingId(null);
      return;
    }

    // 2) Crée l'encaissement (alimente le portefeuille virtuel)
    const { error: insErr } = await supabase.from('encaissements_cash').insert({
      commercial_id: user.id,
      entreprise_id: a.id,
      tier,
      montant,
      recu_numero: recuNumero,
      verse: false,
    });

    if (insErr) {
      console.error('[encaissements_cash.insert] échec Supabase', {
        error: insErr,
        payload: {
          commercial_id: user.id,
          entreprise_id: a.id,
          tier,
          montant,
          recu_numero: recuNumero,
          verse: false,
        },
      });
      setFeedback({ ok: false, msg: `Erreur création reçu : ${insErr.message}` });
    } else {
      setFeedback({
        ok: true,
        msg: `Reçu ${recuNumero} généré — ${a.nom} activé en ${TIER_LABELS[tier]} (${montant} TND).`,
      });
      await loadAll();
    }

    setEncaissingId(null);
    setTimeout(() => setFeedback(null), 4000);
  };

  const uploadVersement = async () => {
    if (!user) return;
    if (!file) {
      setFeedback({ ok: false, msg: 'Choisissez la photo du reçu.' });
      return;
    }
    const montant = Number(montantVersement);
    if (!montant || montant <= 0) {
      setFeedback({ ok: false, msg: 'Montant invalide.' });
      return;
    }

    setUploading(true);
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `${user.id}/${Date.now()}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from('versements-preuves')
      .upload(path, file, { upsert: false });

    if (upErr) {
      setFeedback({ ok: false, msg: `Upload échoué : ${upErr.message}` });
      setUploading(false);
      return;
    }

    const { data: pub } = supabase.storage.from('versements-preuves').getPublicUrl(path);

    const { data: created, error: insErr } = await supabase
      .from('versements_commerciaux')
      .insert({
        commercial_id: user.id,
        montant,
        methode,
        preuve_url: pub.publicUrl,
        statut: 'en_attente',
      })
      .select('id')
      .maybeSingle();

    if (insErr || !created) {
      console.error('[versements_commerciaux.insert] échec Supabase', {
        error: insErr,
        payload: {
          commercial_id: user.id,
          montant,
          methode,
          preuve_url: pub.publicUrl,
          statut: 'en_attente',
        },
      });
      setFeedback({ ok: false, msg: `Erreur création versement : ${insErr?.message}` });
      setUploading(false);
      return;
    }

    // Rattache les encaissements non versés (jusqu'au montant annoncé, FIFO)
    const nonVerses = encaissements.filter((e) => !e.verse);
    let restant = montant;
    const idsARattacher: string[] = [];
    for (const enc of nonVerses) {
      if (restant <= 0) break;
      idsARattacher.push(enc.id);
      restant -= Number(enc.montant || 0);
    }
    if (idsARattacher.length > 0) {
      const { error: updErr } = await supabase
        .from('encaissements_cash')
        .update({ verse: true, versement_id: created.id })
        .in('id', idsARattacher);
      if (updErr) {
        console.error('[encaissements_cash.update] rattachement versement échoué', {
          error: updErr,
          versement_id: created.id,
          ids: idsARattacher,
        });
      }
    }

    setFile(null);
    setMontantVersement('');
    setFeedback({
      ok: true,
      msg: `Versement enregistré. L'admin a été notifié avec la preuve.`,
    });
    setUploading(false);
    await loadAll();
    setTimeout(() => setFeedback(null), 4000);
  };

  const addCommercial = async () => {
    if (!isAdmin) return;
    if (!newComm.nom.trim() || !newComm.zone.trim()) {
      setFeedback({ ok: false, msg: 'Nom et zone sont obligatoires.' });
      return;
    }
    setAddingComm(true);
    const { error } = await supabase.from('commerciaux').insert({
      nom: newComm.nom.trim(),
      zone: newComm.zone.trim(),
      email: newComm.email.trim(),
      telephone: newComm.telephone.trim(),
      actif: true,
    });
    if (error) {
      console.error('[commerciaux.insert] echec', error);
      setFeedback({ ok: false, msg: `Ajout impossible : ${error.message}` });
    } else {
      setFeedback({ ok: true, msg: `Commercial "${newComm.nom}" ajouté.` });
      setNewComm({ nom: '', zone: 'Sfax', email: '', telephone: '' });
      setShowAddForm(false);
      await loadAll();
    }
    setAddingComm(false);
    setTimeout(() => setFeedback(null), 3500);
  };

  if (authLoading || (user && authzChecking)) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#4A1D43]" />
        <p className="text-sm text-gray-600">{tr("Vérification des droits d'accès...")}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div dir={ar?'rtl':'ltr'} className="py-16 px-4">
        <div className="max-w-md mx-auto bg-white border border-gray-200 rounded-2xl p-8 text-center">
          <LogIn className="w-10 h-10 text-[#4A1D43] mx-auto mb-4" />
          <h1 className="text-xl font-bold text-gray-900 mb-2">{tr("Espace Commercial")}</h1>
          <p className="text-sm text-gray-600 mb-5">
            {tr("Veuillez vous connecter pour accéder à votre portefeuille virtuel.")}
          </p>
          <Link
            to="/connexion"
            className="inline-block px-5 py-2.5 rounded-lg bg-[#4A1D43] text-white text-sm font-semibold hover:bg-[#5A2D53]"
          >
            {tr("Se connecter")}
          </Link>
        </div>
      </div>
    );
  }

  if (accessError || (!profil && !isAdmin)) return (
    <main dir={ar?'rtl':'ltr'} className="mx-auto max-w-lg px-5 py-12 text-center">
      <h1 className="text-xl font-semibold">{tr("Accès commercial réservé")}</h1>
      <p className="mt-3 text-sm" role="alert">{tr(accessError || 'Aucun accès commercial autorisé pour ce compte.')}</p>
      {accessError && <button type="button" onClick={() => void loadAll()} className="mt-4 underline">{tr("Réessayer")}</button>}
      <Link to="/" className="mt-4 block underline">{tr("Retour à l’accueil")}</Link>
    </main>
  );

  return (
    <div dir={ar?'rtl':'ltr'} className="py-8 px-4 bg-gray-50 min-h-screen">
      <div className="max-w-5xl mx-auto">
        <header className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">
            {profil
              ? `${tr('Espace Commercial')} — ${profil.nom || user.email}`
              : ar?'الإدارة الميدانية — المسؤول':'Gestion Terrain — Administrateur'}
          </h1>
          <p className="text-sm text-gray-600">
            {profil ? (
              <>{tr('Zone')} : <span className="font-semibold">{profil.zone || '—'}</span></>
            ) : (
              <>{tr("Vue globale des commerciaux de Sfax et Sousse.")}</>
            )}
            {isAdmin && <span className="ms-2 inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-[#D4AF37] text-[#4A1D43]">{tr("ADMIN")}</span>}
          </p>
        </header>

        {isAdmin && (
          <>
            {/* RIB BIAT toujours visible pour l'admin */}
            <section className="mb-6 bg-gradient-to-br from-[#FFF8E7] via-white to-white border border-[#D4AF37] rounded-xl p-5">
              <div className="flex items-center gap-2 mb-3">
                <Banknote className="w-5 h-5 text-[#4A1D43]" />
                <h2 className="font-bold text-gray-900">{tr("Compte bancaire de référence (BIAT)")}</h2>
                <span className="ms-auto inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-[#D4AF37] text-[#4A1D43]">
                  {tr("RIB DE RÉCEPTION")}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-gray-200 rounded-lg p-4 bg-white">
                  <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                    {tr("Virement bancaire")}
                  </h3>
                  <dl className="space-y-2 text-sm">
                    <Row k={tr("Bénéficiaire")} v={BANK_DETAILS.beneficiaire} />
                    <Row k={tr("Banque")} v={BANK_DETAILS.banque} />
                    <CopyRow k="RIB" v={BANK_DETAILS.rib} onCopy={() => copy(BANK_DETAILS.rib, 'rib-admin')} copied={copiedField === 'rib-admin'} />
                    <CopyRow k="IBAN" v={BANK_DETAILS.iban} onCopy={() => copy(BANK_DETAILS.iban, 'iban-admin')} copied={copiedField === 'iban-admin'} />
                    <Row k="SWIFT" v={BANK_DETAILS.swift} />
                  </dl>
                </div>
                <div className="border border-gray-200 rounded-lg p-4 bg-white">
                  <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                    {tr("Transfert rapide D17 (La Poste)")}
                  </h3>
                  <CopyRow
                    k={tr("Numéro D17")}
                    v={D17_PHONE}
                    onCopy={() => copy(D17_PHONE, 'd17-admin')}
                    copied={copiedField === 'd17-admin'}
                  />
                  <p className="text-xs text-gray-500 mt-3">
                    {tr("Ce numéro est communiqué aux commerciaux pour les transferts D17.")}
                  </p>
                </div>
              </div>
            </section>

            {/* Onglets admin */}
            <nav className="flex gap-2 mb-5 border-b border-gray-200">
              <TabButton
                active={adminTab === 'portefeuille'}
                onClick={() => setAdminTab('portefeuille')}
                label={tr("Portefeuille")}
              />
              <TabButton
                active={adminTab === 'historique'}
                onClick={() => setAdminTab('historique')}
                label={tr("Historique des versements")}
              />
            </nav>

            {feedback && (
              <div
                className={`mb-4 px-4 py-3 rounded-lg text-sm flex items-center gap-2 ${
                  feedback.ok
                    ? 'bg-green-50 text-green-700 border border-green-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                }`}
              >
                {feedback.ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                {tr(feedback.msg)}
              </div>
            )}

            {adminTab === 'portefeuille' && (
              <section className="mb-6 bg-white border border-gray-200 rounded-xl p-5">
                <h2 className="font-bold text-gray-900 mb-3">{tr("Mes commerciaux")}</h2>

                <div className="mb-4 flex justify-start">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4A1D43] text-white text-sm font-bold hover:bg-[#5A2D53] shadow-sm"
                  >
                    <Users className="w-4 h-4" />
                    {tr("Ajouter un commercial")}
                  </button>
                </div>

                {allCommerciaux.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    {tr("Aucun commercial enregistré. Cliquez « Ajouter un commercial » pour en créer un.")}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="text-xs uppercase text-gray-500 bg-gray-50">
                        <tr>
                          <th className="text-start px-3 py-2">{tr("Nom")}</th>
                          <th className="text-start px-3 py-2">{tr("Zone")}</th>
                          <th className="text-end px-3 py-2">{tr("Portefeuille Cash (DT)")}</th>
                          <th className="text-end px-3 py-2">{tr("Total Encaissé (DT)")}</th>
                          <th className="text-end px-3 py-2">{tr("Versements")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {allCommerciaux.map((c) => (
                          <tr key={c.id}>
                            <td className="px-3 py-2 font-semibold text-gray-900">{c.nom}</td>
                            <td className="px-3 py-2 text-gray-700">{c.zone}</td>
                            <td className="px-3 py-2 text-end font-bold text-[#4A1D43]">
                              {Number(c.portefeuille || 0).toFixed(3)}
                            </td>
                            <td className="px-3 py-2 text-end text-gray-900">
                              {Number(c.totalEncaisse || 0).toFixed(3)}
                            </td>
                            <td className="px-3 py-2 text-end text-gray-700">{c.nbVersements || 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {adminTab === 'historique' && (
              <section className="mb-6 bg-white border border-gray-200 rounded-xl p-5">
                <h2 className="font-bold text-gray-900 mb-3">{tr("Historique des versements (preuves)")}</h2>
                {allVersements.length === 0 ? (
                  <p className="text-sm text-gray-500">{tr("Aucun versement signalé pour l'instant.")}</p>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {allVersements.map((v) => (
                      <li key={v.id} className="py-3 flex flex-wrap justify-between items-center gap-2 text-sm">
                        <div>
                          <div className="font-semibold text-gray-900">
                            {v.commercial_nom || '—'} · {Number(v.montant || 0).toFixed(3)} TND ·{' '}
                            {v.methode === 'd17' ? 'D17' : tr('Virement')}
                          </div>
                          <div className="text-xs text-gray-500">
                            {new Date(v.created_at).toLocaleString(ar?'ar-TN':'fr-FR')} · {tr('statut') === 'statut' ? (ar?'الحالة:':'statut :') : tr('statut')}{' '}
                            <span className={`font-semibold ${v.statut === 'confirme' ? 'text-green-600' : 'text-amber-600'}`}>
                              {v.statut}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {v.preuve_url && (
                            <a
                              href={v.preuve_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-[#4A1D43] font-semibold hover:underline"
                            >
                              {tr("Voir reçu")}
                            </a>
                          )}
                          {v.statut !== 'confirme' && (
                            <button
                              onClick={() => confirmerVersement(v.id)}
                              className="px-3 py-1 rounded-md bg-[#059669] text-white text-xs font-bold hover:bg-[#047857]"
                            >
                              {tr("Confirmer")}
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}

        {profil && (<>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <StatCard
            icon={<Wallet className="w-5 h-5" />}
            label={tr("Portefeuille virtuel")}
            value={`${portefeuille.toFixed(3)} TND`}
            accent
          />
          <StatCard
            icon={<Receipt className="w-5 h-5" />}
            label={tr("Total encaissé (historique)")}
            value={`${totalEncaisse.toFixed(3)} TND`}
          />
          <StatCard
            icon={<Banknote className="w-5 h-5" />}
            label={tr("Versements effectués")}
            value={`${versements.length}`}
          />
        </div>

        <nav className="flex gap-2 mb-5 border-b border-gray-200">
          <TabButton active={tab === 'wallet'} onClick={() => setTab('wallet')} label={tr("Portefeuille")} />
          <TabButton active={tab === 'encaisser'} onClick={() => setTab('encaisser')} label={tr("Encaisser Cash")} />
          <TabButton active={tab === 'versements'} onClick={() => setTab('versements')} label={tr("Mes Versements")} />
        </nav>

        {feedback && (
          <div
            className={`mb-4 px-4 py-3 rounded-lg text-sm flex items-center gap-2 ${
              feedback.ok
                ? 'bg-green-50 text-green-700 border border-green-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {feedback.ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
            {tr(feedback.msg)}
          </div>
        )}

        {loading && (
          <div className="py-10 text-center text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin inline-block mr-2" />
            {tr("Chargement…")}
          </div>
        )}

        {!loading && tab === 'wallet' && (
          <section className="bg-white border border-gray-200 rounded-xl p-5">
            <h2 className="font-bold text-gray-900 mb-4">{tr("Encaissements (en attente de versement)")}</h2>
            {encaissements.filter((e) => !e.verse).length === 0 ? (
              <p className="text-sm text-gray-500">{tr("Aucun encaissement en attente.")}</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-xs uppercase text-gray-500">
                  <tr>
                    <th className="text-start py-2">{tr("Reçu")}</th>
                    <th className="text-start py-2">{tr("Tier")}</th>
                    <th className="text-start py-2">{tr("Date")}</th>
                    <th className="text-end py-2">{tr("Montant")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {encaissements
                    .filter((e) => !e.verse)
                    .map((e) => (
                      <tr key={e.id}>
                        <td className="py-2 font-mono text-xs">{e.recu_numero}</td>
                        <td className="py-2">{tr(TIER_LABELS[e.tier] || e.tier)}</td>
                        <td className="py-2 text-gray-600 text-xs">
                          {new Date(e.created_at).toLocaleString(ar?'ar-TN':'fr-FR')}
                        </td>
                        <td className="py-2 text-end font-semibold">
                          {Number(e.montant).toFixed(3)} TND
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {!loading && tab === 'encaisser' && (
          <section className="bg-white border border-gray-200 rounded-xl p-5">
            <h2 className="font-bold text-gray-900 mb-1">{tr("Encaisser un artisan")}</h2>
            <p className="text-xs text-gray-500 mb-4">
              {tr("Recherchez l'artisan, choisissez le tier, puis cliquez « Encaisser Cash ».")}
            </p>

            <div className="flex flex-wrap gap-2 mb-4">
              {(['artisan', 'premium', 'elite'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setChosenTier(t)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border ${
                    chosenTier === t
                      ? 'bg-[#4A1D43] text-white border-[#4A1D43]'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {tr(TIER_LABELS[t])} — {TIER_AMOUNTS[t]} TND
                </button>
              ))}
            </div>

            <div className="flex gap-2 mb-4">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && doSearchArtisan()}
                placeholder={tr("Nom, ville ou téléphone…")}
                className="flex-1 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
              />
              <button
                onClick={doSearchArtisan}
                className="px-4 py-2 rounded-lg bg-[#4A1D43] text-white text-sm font-semibold hover:bg-[#5A2D53]"
              >
                {tr("Rechercher")}
              </button>
            </div>

            {searchingArt && (
              <div className="text-sm text-gray-500">
                <Loader2 className="w-4 h-4 inline animate-spin mr-1" />
                {tr("Recherche…")}
              </div>
            )}

            <div className="space-y-2">
              {artisans.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50"
                >
                  <div>
                    <div className="font-semibold text-gray-900">{a.nom}</div>
                    <div className="text-xs text-gray-500">
                      {a.ville || '—'} · {a.telephone || '—'} · {ar?'الباقة الحالية:':'Tier actuel :'}{' '}
                      <span className="font-semibold">{tr(a.subscription_tier || 'decouverte')}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => encaisserCash(a)}
                    disabled={encaissingId === a.id}
                    className="px-4 py-2 rounded-lg bg-[#059669] text-white text-xs font-bold hover:bg-[#047857] disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {encaissingId === a.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Banknote className="w-4 h-4" />
                    )}
                    {tr('Encaisser Cash')} ({TIER_AMOUNTS[chosenTier]} TND)
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {!loading && tab === 'versements' && (
          <section className="space-y-5">
            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <h2 className="font-bold text-gray-900 mb-1">{tr("Instructions de versement")}</h2>
              <p className="text-xs text-gray-500 mb-4">
                {tr("Versez l'argent du portefeuille puis envoyez la preuve ci-dessous.")}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                  <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                    {tr("Virement en agence (RIB Convertible)")}
                  </h3>
                  <dl className="space-y-2 text-sm">
                    <Row k={tr("Bénéficiaire")} v={BANK_DETAILS.beneficiaire} />
                    <Row k={tr("Banque")} v={BANK_DETAILS.banque} />
                    <CopyRow k="RIB" v={BANK_DETAILS.rib} onCopy={() => copy(BANK_DETAILS.rib, 'rib')} copied={copiedField === 'rib'} />
                    <CopyRow k="IBAN" v={BANK_DETAILS.iban} onCopy={() => copy(BANK_DETAILS.iban, 'iban')} copied={copiedField === 'iban'} />
                    <Row k="SWIFT" v={BANK_DETAILS.swift} />
                  </dl>
                </div>

                <div className="border border-gray-200 rounded-lg p-4 bg-gradient-to-br from-[#FFF8E7] to-white">
                  <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                    {tr("Transfert rapide La Poste (D17)")}
                  </h3>
                  <CopyRow
                    k={tr("Numéro D17")}
                    v={D17_PHONE}
                    onCopy={() => copy(D17_PHONE, 'd17')}
                    copied={copiedField === 'd17'}
                  />
                  <p className="text-xs text-gray-500 mt-3">
                    {tr("Effectuez le transfert depuis votre application D17 vers ce numéro.")}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <h2 className="font-bold text-gray-900 mb-1">{tr("J'ai versé l'argent")}</h2>
              <p className="text-xs text-gray-500 mb-4">
                {tr("Téléversez la photo du reçu. L'administration recevra immédiatement la notification.")}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">{tr("Méthode")}</label>
                  <select
                    value={methode}
                    onChange={(e) => setMethode(e.target.value as 'virement' | 'd17')}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                  >
                    <option value="virement">{tr("Virement bancaire")}</option>
                    <option value="d17">{tr("D17 / La Poste")}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">{tr("Montant versé (TND)")}</label>
                  <input
                    type="number"
                    step="0.001"
                    value={montantVersement}
                    onChange={(e) => setMontantVersement(e.target.value)}
                    placeholder={portefeuille.toFixed(3)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                  />
                </div>
              </div>

              <label className="block text-xs font-semibold text-gray-600 mb-1">{tr("Photo du reçu")}</label>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full text-sm mb-4 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:bg-[#4A1D43] file:text-white hover:file:bg-[#5A2D53]"
              />

              <button
                onClick={uploadVersement}
                disabled={uploading}
                className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-[#25D366] text-white text-sm font-bold hover:bg-[#1EBE5D] disabled:opacity-60"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {tr("J'ai versé l'argent (envoyer la preuve)")}
              </button>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-5">
              <h2 className="font-bold text-gray-900 mb-3">{tr("Historique des versements")}</h2>
              {versements.length === 0 ? (
                <p className="text-sm text-gray-500">{tr("Aucun versement enregistré.")}</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {versements.map((v) => (
                    <li key={v.id} className="py-2 flex justify-between items-center text-sm">
                      <div>
                        <div className="font-semibold">
                          {Number(v.montant).toFixed(3)} TND · {v.methode === 'd17' ? 'D17' : tr('Virement')}
                        </div>
                        <div className="text-xs text-gray-500">
                          {new Date(v.created_at).toLocaleString(ar?'ar-TN':'fr-FR')} · {tr('statut') === 'statut' ? (ar?'الحالة:':'statut :') : tr('statut')}{' '}
                          <span className="font-semibold">{tr(v.statut)}</span>
                        </div>
                      </div>
                      {v.preuve_url && (
                        <a
                          href={v.preuve_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[#4A1D43] font-semibold hover:underline"
                        >
                          {tr("Voir reçu")}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
        </>)}
      </div>

      {showAddForm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          onClick={() => !addingComm && setShowAddForm(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">{tr("Ajouter un commercial")}</h3>
              <button
                type="button"
                onClick={() => !addingComm && setShowAddForm(false)}
                className="text-gray-400 hover:text-gray-700"
                aria-label={tr("Fermer")}
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-600 mb-1">{tr("Nom *")}</label>
                <input
                  type="text"
                  value={newComm.nom}
                  onChange={(e) => setNewComm({ ...newComm, nom: e.target.value })}
                  placeholder={tr("Ex: Sami Ben Ahmed")}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">{tr("Zone *")}</label>
                <select
                  value={newComm.zone}
                  onChange={(e) => setNewComm({ ...newComm, zone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                >
                  <option value="Sfax">{tr("Sfax")}</option>
                  <option value="Sousse">{tr("Sousse")}</option>
                  <option value="Tunis">{tr("Tunis")}</option>
                  <option value="Mahdia">{tr("Mahdia")}</option>
                  <option value="Monastir">{tr("Monastir")}</option>
                  <option value="Nabeul">{tr("Nabeul")}</option>
                  <option value="Autre">{tr("Autre")}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">{tr("Téléphone")}</label>
                <input
                  type="tel"
                  value={newComm.telephone}
                  onChange={(e) => setNewComm({ ...newComm, telephone: e.target.value })}
                  placeholder="+216 ..."
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-gray-600 mb-1">{tr("Email")}</label>
                <input
                  type="email"
                  value={newComm.email}
                  onChange={(e) => setNewComm({ ...newComm, email: e.target.value })}
                  placeholder="nom@exemple.com"
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2 mt-5">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                disabled={addingComm}
                className="flex-1 px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-sm font-semibold hover:bg-gray-50 disabled:opacity-50"
              >
                {tr("Annuler")}
              </button>
              <button
                type="button"
                onClick={addCommercial}
                disabled={addingComm}
                className="flex-1 px-4 py-2 rounded-lg bg-[#059669] text-white text-sm font-bold hover:bg-[#047857] disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                {addingComm ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {tr("Enregistrer")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent?: boolean }) {
  return (
    <div
      className={`rounded-xl p-4 border ${
        accent ? 'bg-[#4A1D43] text-white border-[#4A1D43]' : 'bg-white text-gray-900 border-gray-200'
      }`}
    >
      <div className={`flex items-center gap-2 text-xs uppercase tracking-wider ${accent ? 'text-[#D4AF37]' : 'text-gray-500'}`}>
        {icon}
        {label}
      </div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </div>
  );
}

function TabButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${
        active ? 'border-[#4A1D43] text-[#4A1D43]' : 'border-transparent text-gray-500 hover:text-gray-800'
      }`}
    >
      {label}
    </button>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between items-center gap-3">
      <dt className="text-gray-600">{k}</dt>
      <dd className="font-semibold text-gray-900 text-end">{v}</dd>
    </div>
  );
}

function CopyRow({ k, v, onCopy, copied }: { k: string; v: string; onCopy: () => void; copied: boolean }) {
  const {language}=useLanguage();
  const tr=(fr:string)=>language==='ar'?(commercialArabic[fr]??fr):fr;
  return (
    <div className="flex justify-between items-center gap-3">
      <dt className="text-gray-600">{k}</dt>
      <dd className="flex items-center gap-2">
        <span className="font-mono font-semibold text-gray-900 text-xs">{v}</span>
        <button onClick={onCopy} className="text-[#4A1D43] hover:text-[#D4AF37]" aria-label={`${language==='ar'?'نسخ':'Copier'} ${k}`}>
          <Copy className="w-4 h-4" />
        </button>
        {copied && <span className="text-[10px] text-green-600 font-semibold">{tr("copié")}</span>}
      </dd>
    </div>
  );
}
