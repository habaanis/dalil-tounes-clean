import { useLanguage } from '../context/LanguageContext';
import BusinessNeedsPilotAdmin from '../components/BusinessNeedsPilotAdmin';
import { useState, useEffect, useCallback } from 'react';
import { Check, X, Clock, Eye, RefreshCw, AlertTriangle, FileText } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useAdminArchive, ArchiveControls, ArchiveButton } from '../components/AdminArchive';

interface BusinessNeed {
  id: string;
  created_at: string;
  type: string;
  title: string;
  description: string;
  company_name: string;
  company_id: string | null;
  company_slug: string | null;
  company_city: string | null;
  city: string;
  governorate: string;
  urgency: string;
  status: string;
  moderation_status: string;
  category: string | null;
  budget_min: number | null;
  budget_max: number | null;
  deadline: string | null;
  zone_intervention: string | null;
  published_at: string | null;
}

type FilterStatus = 'all' | 'pending_review' | 'published' | 'rejected' | 'closed';

interface AdminBusinessNeedsListResponse {
  data?: BusinessNeed[];
  count?: number;
  error?: string;
  details?: unknown;
}

interface AdminBusinessNeedsMutationResponse {
  data?: BusinessNeed;
  error?: string;
  details?: unknown;
}

const STATUS_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  draft:          { label: 'Brouillon',  color: '#6B7280', bg: '#F3F4F6' },
  pending_review: { label: 'En attente', color: '#92400E', bg: '#FEF3C7' },
  published:      { label: 'Publie',     color: '#065F46', bg: '#D1FAE5' },
  closed:         { label: 'Ferme',      color: '#1E40AF', bg: '#DBEAFE' },
  expired:        { label: 'Expire',     color: '#6B7280', bg: '#F3F4F6' },
  rejected:       { label: 'Refuse',     color: '#991B1B', bg: '#FEE2E2' },
};

const TYPE_LABELS: Record<string, string> = {
  supplier_search: 'Recherche fournisseur',
  service_provider_search: 'Recherche prestataire',
  equipment_purchase: 'Achat materiel',
  equipment_sale: 'Vente materiel',
  liquidation: 'Liquidation',
  partnership: 'Partenariat',
  business_opportunity: "Opportunite d'affaires",
  other: 'Autre',
};

const FILTER_TABS: { value: FilterStatus; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'pending_review', label: 'En attente' },
  { value: 'published', label: 'Publies' },
  { value: 'rejected', label: 'Refuses' },
  { value: 'closed', label: 'Fermes' },
];

export default function AdminBusinessNeeds() {
  const pilotPreview = import.meta.env.MODE === 'business-needs-pilot' || import.meta.env.VITE_BUSINESS_NEEDS_PILOT_PREVIEW === 'true';
  // In this explicit test mode, do not mount the real admin data-fetching component.
  return pilotPreview ? <BusinessNeedsPilotAdmin /> : <ExistingAdminBusinessNeeds />;
}

function ExistingAdminBusinessNeeds() {
  const {language}=useLanguage();
  const ar=language==='ar';
  const translations:Record<string,string>={"Besoins professionnels":"الاحتياجات المهنية","Actualiser":"تحديث","Erreur Supabase complète":"تفاصيل خطأ قاعدة البيانات","Chargement...":"جارٍ التحميل...","Aucun besoin enregistre. Soumettez un formulaire pour commencer.":"لا توجد طلبات مسجلة. أرسل نموذجًا للبدء.","Aucun besoin dans cette categorie.":"لا توجد طلبات في هذه الفئة.","Date":"التاريخ","Entreprise":"المؤسسة","Entreprise liée":"المؤسسة المرتبطة","Entreprise liee":"المؤسسة المرتبطة","Titre":"العنوان","Type":"النوع","Ville":"المدينة","Gouvernorat":"الولاية","Statut":"الحالة","Actions":"الإجراءات","✅ Oui":"✅ نعم","❌ Non":"❌ لا","Nom :":"الاسم:","Slug :":"معرّف الرابط:","ID :":"المعرّف:","Voir le detail":"عرض التفاصيل","Valider":"اعتماد","Refuser":"رفض","Action disponible uniquement pour les besoins en attente":"الإجراء متاح للطلبات قيد الانتظار فقط","Detail du besoin":"تفاصيل الطلب","Description":"الوصف","Localisation":"الموقع","Zone":"المنطقة","Details":"التفاصيل","Budget min":"الميزانية الدنيا","Budget max":"الميزانية القصوى","Delai":"المهلة","Categorie":"الفئة","Date d'envoi":"تاريخ الإرسال","Refuser le besoin":"رفض الطلب","Indiquez une raison (optionnel) :":"اذكر السبب (اختياري):","Raison du refus...":"سبب الرفض...","Annuler":"إلغاء","Confirmer le refus":"تأكيد الرفض","Brouillon":"مسودة","En attente":"قيد الانتظار","Publie":"منشور","Ferme":"مغلق","Expire":"منتهي الصلاحية","Refuse":"مرفوض","Recherche fournisseur":"البحث عن مورّد","Recherche prestataire":"البحث عن مقدّم خدمات","Achat materiel":"شراء معدات","Vente materiel":"بيع معدات","Liquidation":"تصفية","Partenariat":"شراكة","Opportunite d'affaires":"فرصة أعمال","Autre":"أخرى","Tous":"الكل","Publies":"المنشورة","Refuses":"المرفوضة","Fermes":"المغلقة","Le besoin professionnel a ete valide.":"تم اعتماد الطلب المهني.","Le besoin professionnel a ete refuse.":"تم رفض الطلب المهني.","Oui":"نعم","Non":"لا"};
  const tr=(fr:string)=>ar?(translations[fr]??fr):fr;

  const archive = useAdminArchive('business_needs');
  const [needs, setNeeds] = useState<BusinessNeed[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [lastFetchCount, setLastFetchCount] = useState<number | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detailItem, setDetailItem] = useState<BusinessNeed | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLastFetchCount(null);

    const { data, error: fetchErr } = await supabase.functions.invoke<AdminBusinessNeedsListResponse>(
      'admin-business-needs',
      {
        body: { action: 'list' },
      }
    );

    if (fetchErr || data?.error) {
      console.error('[AdminBusinessNeeds] Edge Function read error:', { fetchErr, data });
      setError(formatAdminFunctionError(fetchErr, data));
      setLoading(false);
      return;
    }

    const rows = data?.data || [];
    console.log('[AdminBusinessNeeds] Edge Function read result:', {
      function: 'admin-business-needs',
      rowsReceived: rows.length,
      exactCount: data?.count ?? rows.length,
    });
    setLastFetchCount(data?.count ?? rows.length);
    setNeeds(rows);

    const c: Record<string, number> = { all: rows.length };
    rows.forEach(r => { c[r.status] = (c[r.status] || 0) + 1; });
    setCounts(c);
    setLoading(false);
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const approve = async (id: string) => {
    setActionLoading(id);
    const { data, error: err } = await supabase.functions.invoke<AdminBusinessNeedsMutationResponse>(
      'admin-business-needs',
      {
        body: { action: 'approve', id },
      }
    );

    if (err || data?.error) {
      console.error('[AdminBusinessNeeds] approve error:', { err, data });
      showToast(`Erreur : ${getAdminFunctionErrorMessage(err, data)}`, false);
    } else {
      showToast(tr("Le besoin professionnel a ete valide."));
      await fetchAll();
    }
    setActionLoading(null);
  };

  const reject = async () => {
    if (!rejectId) return;
    setActionLoading(rejectId);
    const { data, error: err } = await supabase.functions.invoke<AdminBusinessNeedsMutationResponse>(
      'admin-business-needs',
      {
        body: {
          action: 'reject',
          id: rejectId,
          moderation_reason: rejectReason.trim() || null,
        },
      }
    );

    if (err || data?.error) {
      console.error('[AdminBusinessNeeds] reject error:', { err, data });
      showToast(`Erreur : ${getAdminFunctionErrorMessage(err, data)}`, false);
    } else {
      showToast(tr("Le besoin professionnel a ete refuse."));
      await fetchAll();
    }
    setActionLoading(null);
    setRejectId(null);
    setRejectReason('');
  };

  const visibleNeeds = needs.filter(n => archive.matches(n.id));
  const filtered = filter === 'all' ? visibleNeeds : visibleNeeds.filter(n => n.status === filter);

  const formatDate = (d: string) => new Date(d).toLocaleDateString(ar?'ar-TN':'fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

  return (
    <div dir={ar?'rtl':'ltr'} className="min-h-screen bg-gray-50 p-4 md:p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-[#4A1D43] flex items-center gap-2">
              <FileText className="w-6 h-6" />
              {tr("Besoins professionnels")}
            </h1>
            <p className="text-sm text-gray-600 mt-1">{needs.length} {ar?'طلب إجمالًا':'besoin(s) au total'}</p>
          </div>
          <button
            onClick={fetchAll}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm hover:bg-gray-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            {tr("Actualiser")}
          </button>
        </div>

        <ArchiveControls archive={archive} onSwitch={() => { setFilter('all'); setDetailItem(null); }} />
        {/* Filters */}
        <div className="flex flex-wrap gap-2 mb-5">
          {FILTER_TABS.map(tab => (
            <button
              key={tab.value}
              onClick={() => setFilter(tab.value)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === tab.value
                  ? 'bg-[#4A1D43] text-white'
                  : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {tr(tab.label)} ({tab.value === 'all' ? visibleNeeds.length : visibleNeeds.filter(n => n.status === tab.value).length})
            </button>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-800">{tr("Erreur Supabase complète")}</p>
              <pre className="mt-2 whitespace-pre-wrap break-words text-xs text-red-700">{error}</pre>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading ? (
          <div className="text-center py-16">
            <div className="inline-block w-8 h-8 border-2 border-[#D4AF37] border-t-transparent rounded-full animate-spin"></div>
            <p className="mt-3 text-sm text-gray-600">{tr("Chargement...")}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-gray-100">
            <Clock className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-600">
              {needs.length === 0
                ? tr("Aucun besoin enregistre. Soumettez un formulaire pour commencer.")
                : tr("Aucun besoin dans cette categorie.")}
            </p>
            <p className="text-xs text-gray-400 mt-2">
              Source: Edge Function admin-business-needs - Lignes recues: {needs.length} - Count serveur: {lastFetchCount ?? 'non disponible'}
            </p>
            {needs.length === 0 && lastFetchCount === 0 && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg max-w-xl mx-auto mt-4 px-4 py-3">
                La fonction admin a repondu sans ligne. Verifiez que l'utilisateur est bien admin et que la fonction est deployee avec les bons secrets Supabase.
              </p>
            )}
          </div>
        ) : (
          /* Table */
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="text-start px-4 py-3 font-medium text-gray-600">{tr("Date")}</th>
                    <th className="text-start px-4 py-3 font-medium text-gray-600">{tr("Entreprise")}</th>
                    <th className="text-start px-4 py-3 font-medium text-gray-600">{tr("Entreprise liée")}</th>
                    <th className="text-start px-4 py-3 font-medium text-gray-600">{tr("Titre")}</th>
                    <th className="text-start px-4 py-3 font-medium text-gray-600">{tr("Type")}</th>
                    <th className="text-start px-4 py-3 font-medium text-gray-600">{tr("Ville")}</th>
                    <th className="text-start px-4 py-3 font-medium text-gray-600">{tr("Gouvernorat")}</th>
                    <th className="text-start px-4 py-3 font-medium text-gray-600">{tr("Statut")}</th>
                    <th className="text-start px-4 py-3 font-medium text-gray-600">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(need => {
                    const st = STATUS_LABELS[need.status] || STATUS_LABELS.draft;
                    const isPending = need.status === 'pending_review';
                    const hasLinkedCompany = Boolean(need.company_id);
                    return (
                      <tr key={need.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDate(need.created_at)}</td>
                        <td className="px-4 py-3 font-medium text-gray-900 max-w-[140px] truncate">{need.company_name}</td>
                        <td className="px-4 py-3 text-gray-700 min-w-[190px]">
                          {hasLinkedCompany ? (
                            <div className="space-y-1">
                              <span className="text-xs font-semibold text-emerald-700">{tr("✅ Oui")}</span>
                              <div className="text-[11px] leading-relaxed text-gray-600">
                                <div><span className="font-medium">{tr("Nom :")}</span> {need.company_name}</div>
                                <div><span className="font-medium">{tr("Slug :")}</span> {need.company_slug || '-'}</div>
                                <div className="break-all"><span className="font-medium">{tr("ID :")}</span> {need.company_id}</div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold text-red-700">{tr("❌ Non")}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-900 max-w-[180px] truncate">{need.title}</td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{tr(TYPE_LABELS[need.type] || need.type)}</td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{need.city || '-'}</td>
                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{need.governorate || '-'}</td>
                        <td className="px-4 py-3">
                          <span
                            className="text-xs font-semibold px-2 py-0.5 rounded-full"
                            style={{ color: st.color, backgroundColor: st.bg }}
                          >
                            {tr(st.label)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            <ArchiveButton archive={archive} id={need.id} disabled={actionLoading !== null} />
                            <button
                              onClick={() => setDetailItem(need)}
                              className="p-1.5 rounded hover:bg-blue-50 text-blue-600 transition-colors"
                              title={tr("Voir le detail")}
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => approve(need.id)}
                              disabled={!isPending || actionLoading === need.id}
                              className="p-1.5 rounded hover:bg-green-50 text-green-600 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title={isPending ? tr("Valider") : tr("Action disponible uniquement pour les besoins en attente")}
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setRejectId(need.id)}
                              disabled={!isPending || actionLoading === need.id}
                              className="p-1.5 rounded hover:bg-red-50 text-red-600 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                              title={isPending ? tr("Refuser") : tr("Action disponible uniquement pour les besoins en attente")}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {detailItem && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4" onClick={() => setDetailItem(null)}>
          <div className="absolute inset-0 bg-black/50"></div>
          <div
            className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[85vh] overflow-y-auto relative z-[100000] p-6"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex justify-between items-start mb-4">
              <h3 className="text-lg font-bold text-[#4A1D43]">{tr("Detail du besoin")}</h3>
              <button onClick={() => setDetailItem(null)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <Row label={tr("Titre")} value={detailItem.title} />
              <Row label={tr("Type")} value={tr(TYPE_LABELS[detailItem.type] || detailItem.type)} />
              <Row label={tr("Description")} value={detailItem.description} multiline />
              <div className="border-t pt-3 mt-3">
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">{tr("Entreprise")}</p>
                <Row label={tr("Entreprise")} value={detailItem.company_name} />
                <Row label={tr("Entreprise liee")} value={detailItem.company_id ? tr("Oui") : tr("Non")} />
                {detailItem.company_slug && <Row label="Slug" value={detailItem.company_slug} />}
                {detailItem.company_id && <Row label="ID" value={detailItem.company_id} />}
              </div>
              <div className="border-t pt-3 mt-3">
                <p className="text-xs font-semibold text-gray-500 uppercase mb-2">{tr("Localisation")}</p>
                <Row label={tr("Ville")} value={detailItem.city} />
                <Row label={tr("Gouvernorat")} value={detailItem.governorate} />
                {detailItem.zone_intervention && <Row label={tr("Zone")} value={detailItem.zone_intervention} />}
              </div>
              {(detailItem.budget_min || detailItem.budget_max || detailItem.deadline) && (
                <div className="border-t pt-3 mt-3">
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-2">{tr("Details")}</p>
                  {detailItem.budget_min && <Row label={tr("Budget min")} value={`${detailItem.budget_min} TND`} />}
                  {detailItem.budget_max && <Row label={tr("Budget max")} value={`${detailItem.budget_max} TND`} />}
                  {detailItem.deadline && <Row label={tr("Delai")} value={detailItem.deadline} />}
                  {detailItem.category && <Row label={tr("Categorie")} value={detailItem.category} />}
                </div>
              )}
              <div className="border-t pt-3 mt-3">
                <Row label={tr("Date d'envoi")} value={formatDate(detailItem.created_at)} />
                <Row label={tr("Statut")} value={tr(STATUS_LABELS[detailItem.status]?.label || detailItem.status)} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectId && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4" onClick={() => { setRejectId(null); setRejectReason(''); }}>
          <div className="absolute inset-0 bg-black/50"></div>
          <div
            className="bg-white rounded-xl shadow-2xl max-w-md w-full relative z-[100000] p-6"
            onClick={e => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-[#4A1D43] mb-3">{tr("Refuser le besoin")}</h3>
            <p className="text-sm text-gray-600 mb-4">{tr("Indiquez une raison (optionnel) :")}</p>
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              rows={3}
              placeholder={tr("Raison du refus...")}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-[#D4AF37] focus:border-[#D4AF37] outline-none resize-y mb-4"
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() => { setRejectId(null); setRejectReason(''); }}
                className="px-4 py-2 text-sm text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                {tr("Annuler")}
              </button>
              <button
                onClick={reject}
                disabled={actionLoading === rejectId}
                className="px-4 py-2 text-sm text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {tr("Confirmer le refus")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-[100001] px-5 py-3 rounded-lg shadow-lg text-sm font-medium text-white ${toast.ok ? 'bg-green-600' : 'bg-red-600'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

function Row({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div className="flex gap-2">
      <span className="text-gray-500 font-medium min-w-[100px] flex-shrink-0">{label} :</span>
      <span className={`text-gray-900 ${multiline ? 'whitespace-pre-wrap' : ''}`}>{value}</span>
    </div>
  );
}

function formatAdminFunctionError(
  error: unknown,
  data?: AdminBusinessNeedsListResponse | AdminBusinessNeedsMutationResponse | null
) {
  if (data?.error) {
    return JSON.stringify({ error: data.error, details: data.details ?? null }, null, 2);
  }

  if (error instanceof Error) {
    return JSON.stringify({ name: error.name, message: error.message }, null, 2);
  }

  try {
    return JSON.stringify(error, null, 2);
  } catch {
    return String(error);
  }
}

function getAdminFunctionErrorMessage(
  error: unknown,
  data?: AdminBusinessNeedsMutationResponse | null
) {
  if (data?.error) return data.error;
  if (error instanceof Error) return error.message;
  return 'Erreur serveur';
}
