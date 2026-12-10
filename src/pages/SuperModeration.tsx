import { useLanguage } from '../context/LanguageContext';
import { useState, useEffect } from 'react';
import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';
import { Check, Trash2, RefreshCw, Star, Loader2 } from 'lucide-react';

interface Avis {
  id: string;
  entreprise_id: string | null;
  note: number;
  commentaire: string;
  status: string;
  created_at: string;
}

export default function SuperModeration() {
  const {language}=useLanguage();
  const ar=language==='ar';
  const translations:Record<string,string>={"Approuvé":"معتمد","Rejeté":"مرفوض","En attente":"قيد الانتظار","Super Modération des Avis":"إدارة مراجعة التقييمات","Actualiser":"تحديث","Erreur Supabase — JSON brut :":"خطأ في قاعدة البيانات — تفاصيل الخطأ:","Tous":"الكل","Approuvés":"المعتمدة","Rejetés":"المرفوضة","Chargement des avis depuis Supabase...":"جارٍ تحميل التقييمات...","Échec de la requête — voir l'erreur ci-dessus.":"فشل الطلب — راجع الخطأ أعلاه.","Vérifiez les politiques RLS et la connexion réseau.":"تحقّق من سياسات الوصول والاتصال بالشبكة.","Aucun avis pour le moment":"لا توجد تقييمات حاليًا","Aucun avis soumis pour le moment.":"لم تُرسل تقييمات بعد.","Statut":"الحالة","Note":"التقييم","Auteur":"صاحب التقييم","Commentaire":"التعليق","Entreprise":"المؤسسة","Date":"التاريخ","Actions":"الإجراءات","Utilisateur Dalil":"مستخدم دليل تونس","Pas de commentaire":"لا يوجد تعليق","Entreprise inconnue":"مؤسسة غير معروفة","SITE GENERAL":"الموقع العام","Approuver":"اعتماد","Rejeter":"رفض","Supprimer":"حذف","Supprimer définitivement cet avis ?":"هل تريد حذف هذا التقييم نهائيًا؟","Modification non confirmée. Actualisez les avis.":"لم يتم تأكيد التعديل. حدّث التقييمات.","Suppression non confirmée. Actualisez les avis.":"لم يتم تأكيد الحذف. حدّث التقييمات."};
  const tr=(fr:string)=>ar?(translations[fr]??fr):fr;

  const [avis, setAvis] = useState<Avis[]>([]);
  const [entrepriseNames, setEntrepriseNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PostgrestError | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  const load = async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('avis_entreprise')
      .select('id, entreprise_id, note, commentaire, status, created_at')
      .order('created_at', { ascending: false });

    if (err) {
      setError(err);
      setAvis([]);
      setLoading(false);
      return;
    }

    const rows = (data as Avis[]) || [];
    setAvis(rows);

    const ids = Array.from(new Set(rows.map(r => r.entreprise_id).filter((x): x is string => !!x)));
    if (ids.length > 0) {
      const { data: ents } = await supabase
        .from('entreprise')
        .select('id, nom')
        .in('id', ids);
      const map: Record<string, string> = {};
      (ents || []).forEach((e: { id: string | null; nom: string | null }) => { if (e?.id) map[e.id] = e.nom || ''; });
      setEntrepriseNames(map);
    } else {
      setEntrepriseNames({});
    }

    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const approve = async (id: string) => {
    setActionId(id);
    const { data, error: err } = await supabase
      .from('avis_entreprise')
      .update({ status: 'approved' })
      .eq('id', id)
      .select('id,status')
      .maybeSingle();
    if (err || !data || data.status !== 'approved') {
      alert(err?.message || tr("Modification non confirmée. Actualisez les avis."));
    } else {
      setAvis(prev => prev.map(a => a.id === id ? { ...a, status: 'approved' } : a));
    }
    setActionId(null);
  };

  const reject = async (id: string) => {
    setActionId(id);
    const { data, error: err } = await supabase
      .from('avis_entreprise')
      .update({ status: 'rejected' })
      .eq('id', id)
      .select('id,status')
      .maybeSingle();
    if (err || !data || data.status !== 'rejected') {
      alert(err?.message || tr("Modification non confirmée. Actualisez les avis."));
    } else {
      setAvis(prev => prev.map(a => a.id === id ? { ...a, status: 'rejected' } : a));
    }
    setActionId(null);
  };

  const remove = async (id: string) => {
    if (!window.confirm(tr("Supprimer définitivement cet avis ?"))) return;
    setActionId(id);
    const { data, error: err } = await supabase
      .from('avis_entreprise')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (err || !data) {
      alert(err?.message || tr("Suppression non confirmée. Actualisez les avis."));
    } else {
      setAvis(prev => prev.filter(a => a.id !== id));
    }
    setActionId(null);
  };

  const filtered = filter === 'all' ? avis : avis.filter(a => a.status === filter);
  const counts = {
    all: avis.length,
    pending: avis.filter(a => a.status === 'pending').length,
    approved: avis.filter(a => a.status === 'approved').length,
    rejected: avis.filter(a => a.status === 'rejected').length,
  };

  const statusBadge = (s: string) => {
    if (s === 'approved') return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">{tr("Approuvé")}</span>;
    if (s === 'rejected') return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">{tr("Rejeté")}</span>;
    return <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">{tr("En attente")}</span>;
  };

  return (
    <div dir={ar?'rtl':'ltr'} className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto">

        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-gray-900">{tr("Super Modération des Avis")}</h1>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            {tr("Actualiser")}
          </button>
        </div>

        {/* Erreur brute JSON */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl">
            <p className="text-sm font-bold text-red-700 mb-2">{tr("Erreur Supabase — JSON brut :")}</p>
            <pre className="text-xs text-red-600 overflow-auto whitespace-pre-wrap bg-red-100 rounded p-3">
              {JSON.stringify(error, null, 2)}
            </pre>
          </div>
        )}

        {/* Filtres */}
        <div className="flex gap-2 mb-6 flex-wrap">
          {(['all', 'pending', 'approved', 'rejected'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                filter === f
                  ? 'bg-gray-900 text-white border-gray-900'
                  : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
              }`}
            >
              {f === 'all' ? tr("Tous") : f === 'pending' ? tr("En attente") : f === 'approved' ? tr("Approuvés") : tr("Rejetés")}
              <span className="ml-1.5 text-xs opacity-70">({counts[f]})</span>
            </button>
          ))}
        </div>

        {/* Contenu */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-gray-400">
            <Loader2 size={32} className="animate-spin text-gray-500" />
            <p className="text-sm">{tr("Chargement des avis depuis Supabase...")}</p>
          </div>
        ) : error ? (
          <div className="text-center py-16">
            <p className="text-red-500 font-semibold">{tr("Échec de la requête — voir l'erreur ci-dessus.")}</p>
            <p className="text-sm text-gray-500 mt-1">{tr("Vérifiez les politiques RLS et la connexion réseau.")}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-2 text-gray-400">
            <p className="text-base font-medium">{tr("Aucun avis pour le moment")}</p>
            <p className="text-sm text-gray-400">
              {filter !== 'all'
                ? (ar?`لا توجد تقييمات بهذه الحالة. جرّب عرض الكل.`:`Aucun avis avec le statut "${filter}". Essayez le filtre "Tous".`)
                : tr("Aucun avis soumis pour le moment.")}
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-gray-50 text-gray-600 uppercase text-[11px] tracking-wider">
                  <tr>
                    <th className="text-start px-3 py-2 font-semibold">{tr("Statut")}</th>
                    <th className="text-start px-3 py-2 font-semibold">{tr("Note")}</th>
                    <th className="text-start px-3 py-2 font-semibold">{tr("Auteur")}</th>
                    <th className="text-start px-3 py-2 font-semibold w-[40%]">{tr("Commentaire")}</th>
                    <th className="text-start px-3 py-2 font-semibold">{tr("Entreprise")}</th>
                    <th className="text-start px-3 py-2 font-semibold">{tr("Date")}</th>
                    <th className="text-end px-3 py-2 font-semibold">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map(a => (
                    <tr key={a.id} className="align-top hover:bg-gray-50/60">
                      <td className="px-3 py-3">{statusBadge(a.status)}</td>
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-0.5 text-amber-500 font-medium whitespace-nowrap">
                          <Star size={13} fill="currentColor" />
                          {a.note}/5
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <p className="text-gray-900 font-medium whitespace-nowrap">{tr("Utilisateur Dalil")}</p>
                      </td>
                      <td className="px-3 py-3">
                        {a.commentaire ? (
                          <p className="text-gray-800 leading-snug whitespace-pre-wrap break-words">
                            {a.commentaire}
                          </p>
                        ) : (
                          <em className="text-gray-400">{tr("Pas de commentaire")}</em>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {a.entreprise_id ? (
                          <span className="text-xs text-gray-800 font-medium break-words">
                            {entrepriseNames[a.entreprise_id] || <em className="text-gray-400">{tr("Entreprise inconnue")}</em>}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 whitespace-nowrap">
                            {tr("SITE GENERAL")}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-xs text-gray-500">
                        {new Date(a.created_at).toLocaleDateString(ar?'ar-TN':'fr-FR', {
                          day: '2-digit', month: 'short', year: 'numeric',
                          hour: '2-digit', minute: '2-digit',
                        })}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {a.status !== 'approved' && (
                            <button
                              onClick={() => approve(a.id)}
                              disabled={actionId === a.id}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-green-50 text-green-700 hover:bg-green-100 text-xs font-medium transition-colors disabled:opacity-50"
                            >
                              {actionId === a.id ? <Loader2 size={11} className="animate-spin" /> : <Check size={12} />}
                              {tr("Approuver")}
                            </button>
                          )}
                          {a.status !== 'rejected' && (
                            <button
                              onClick={() => reject(a.id)}
                              disabled={actionId === a.id}
                              className="px-2.5 py-1 rounded-md bg-gray-100 text-gray-600 hover:bg-gray-200 text-xs font-medium transition-colors disabled:opacity-50"
                            >
                              {tr("Rejeter")}
                            </button>
                          )}
                          <button
                            onClick={() => remove(a.id)}
                            disabled={actionId === a.id}
                            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700 text-sm font-bold shadow-sm transition-colors disabled:opacity-50"
                          >
                            {actionId === a.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                            {tr("Supprimer")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
