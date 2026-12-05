import { useCallback, useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { supabase, supabaseUrl, supabaseAnonKey } from '../../lib/supabaseClient';

type ProcessingStatus = 'received' | 'in_progress' | 'confirmed' | 'completed' | 'rejected' | 'cancelled';
type OrderAction = 'archive' | 'restore' | 'delete' | 'hide';
type Order = {
  id: string;
  kind: 'quote' | 'order';
  product_title: string;
  quantity: number;
  currency: 'TND';
  unit_price: number | null;
  amount_total: number | null;
  customer_name: string;
  customer_contact: string;
  customer_note: string | null;
  status: ProcessingStatus;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  can_archive: boolean;
  can_restore: boolean;
  can_delete: boolean;
  can_hide?: boolean;
};
type OrdersPage = { orders: Order[]; total: number; hasMore: boolean };
const arabic: Record<string,string> = {
  "Reçue": "مستلم",
  "En cours": "قيد المعالجة",
  "Confirmée": "مؤكد",
  "Terminée": "مكتمل",
  "Refusée": "مرفوض",
  "Annulée": "ملغى",
  "Sur devis": "حسب عرض السعر",
  "Votre session a expiré. Reconnectez-vous.": "انتهت صلاحية جلستك. سجّل الدخول من جديد.",
  "Réponse invalide": "استجابة غير صالحة",
  "Vous ne disposez pas des droits pour cet établissement.": "ليست لديك صلاحيات إدارة هذه المؤسسة.",
  "Le suivi des commandes est temporairement indisponible.": "متابعة الطلبات غير متاحة مؤقتًا.",
  "Une erreur est survenue.": "حدث خطأ.",
  "La liste des commandes n’a pas pu être confirmée.": "تعذّر تأكيد قائمة الطلبات.",
  "Lecture indisponible.": "تعذّر تحميل البيانات.",
  "Modification indisponible.": "التعديل غير متاح.",
  "Confirmation de modification absente.": "لم يتم تأكيد التعديل.",
  "Confirmation de modification absente. Actualisez la liste.": "لم يتم تأكيد التعديل. حدّث القائمة.",
  "Statut enregistré.": "تم حفظ الحالة.",
  "Commande archivée. Son historique est conservé.": "تمت أرشفة الطلب مع الاحتفاظ بسجله.",
  "Commande restaurée dans la liste principale.": "تمت استعادة الطلب إلى القائمة الرئيسية.",
  "Demande annulée et supprimée de vos listes.": "تم إلغاء الطلب وحذفه من قوائمك.",
  "Demande supprimée de vos listes.": "تم حذف الطلب من قوائمك.",
  "Attention : l’annulation dans Dalil Tounes ne rembourse aucun paiement convenu directement avec le client.\n\n": "تنبيه: الإلغاء في دليل تونس لا يؤدي إلى استرداد أي مبلغ تم الاتفاق عليه مباشرةً مع العميل.\n\n",
  "Changer le statut en « ": "تغيير الحالة إلى « ",
  "Supprimer définitivement cette demande ?\n\nElle sera annulée et retirée de vos listes en une seule action. Le client conservera sa référence avec le statut « Annulée ». ": "هل تريد حذف هذا الطلب نهائيًا؟\n\nسيتم إلغاؤه وإزالته من قوائمك في إجراء واحد. وسيحتفظ العميل بمرجع طلبه مع الحالة «ملغى». ",
  "Supprimer définitivement cette demande refusée ou annulée ?\n\nElle disparaîtra de vos listes. Le client conservera sa référence et son statut final. ": "هل تريد حذف هذا الطلب المرفوض أو الملغى نهائيًا؟\n\nسيختفي من قوائمك، وسيحتفظ العميل بمرجع الطلب وحالته النهائية. ",
  "Confirmez qu’il s’agit d’un test, d’un doublon ou d’une demande sans transaction ni paiement à conserver. Ses coordonnées seront effacées. Cette action ne rembourse aucun paiement.": "أكّد أنه طلب تجريبي أو مكرر أو لا توجد معاملة أو دفعة يجب الاحتفاظ بها. ستُحذف بيانات الاتصال الخاصة به. لا يؤدي هذا الإجراء إلى استرداد أي مبلغ.",
  "Devis": "عرض سعر",
  "Commande": "طلب",
  "Réf. ": "المرجع: ",
  "Client : ": "العميل: ",
  "Contact : ": "الاتصال: ",
  "Quantité : ": "الكمية: ",
  "Montant des articles : ": "قيمة المنتجات: ",
  "Précisions : ": "التفاصيل: ",
  "Règlement : ": "الدفع: ",
  "À convenir directement avec le client. Dalil Tounes n'encaisse pas.": "يُتفق عليه مباشرةً مع العميل. دليل تونس لا يتلقى المدفوعات.",
  "Prendre en charge": "بدء المعالجة",
  "Confirmer": "تأكيد",
  "Terminer": "إتمام",
  "Refuser": "رفض",
  "Annuler": "إلغاء",
  "Actions pour la demande ": "إجراءات الطلب ",
  "Actions…": "الإجراءات…",
  "Archiver": "أرشفة",
  "Restaurer": "استعادة",
  "Supprimer": "حذف",
  "Retirer des archives": "إزالة من الأرشيف",
  "Retirer cette demande des archives ? Son historique et ses informations de paiement resteront conservés.": "هل تريد إزالة هذا الطلب من الأرشيف؟ سيتم الاحتفاظ بسجله ومعلومات الدفع.",
  "Demande retirée des archives ; historique conservé.": "تمت إزالة الطلب من الأرشيف مع الاحتفاظ بسجله.",
  "Historique protégé : suppression indisponible.": "السجل محمي: الحذف غير متاح.",
  "Le statut confirme le traitement de la commande, pas la réception du paiement.": "تؤكد الحالة معالجة الطلب وليس استلام الدفع.",
  "Mes commandes et devis": "طلباتي وعروض الأسعار",
  "Demandes enregistrées sur Dalil Tounes, même sans WhatsApp. Le paiement se règle directement avec le client.": "تُسجّل الطلبات على دليل تونس حتى دون واتساب. يتم الدفع مباشرةً مع العميل.",
  "Actualiser": "تحديث",
  "Établissement": "المؤسسة",
  "Chargement des commandes…": "جارٍ تحميل الطلبات…",
  "Aucune demande dans la liste principale.": "لا توجد طلبات في القائمة الرئيسية.",
  "Voir les demandes précédentes": "عرض الطلبات السابقة",
  "Aucune commande archivée.": "لا توجد طلبات مؤرشفة.",
  "Voir les archives précédentes": "عرض الأرشيف السابق"
};
const processingLabels: Record<ProcessingStatus, string> = {
  received: 'Reçue', in_progress: 'En cours', confirmed: 'Confirmée',
  completed: 'Terminée', rejected: 'Refusée', cancelled: 'Annulée',
};
const amount = (value: number | null, currency: string, locale: string) =>
  value === null ? (locale === 'ar-TN' ? 'حسب عرض السعر' : 'Sur devis') : new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value);
const buttonClass = 'min-h-11 rounded-lg border border-[#c6ad79] bg-[#fbf3e6] px-3 text-xs font-semibold text-[#4e4436] disabled:opacity-50';
const emptyPage: OrdersPage = { orders: [], total: 0, hasMore: false };

export default function BoutiqueCustomerOrders({ entrepriseIds }: { entrepriseIds: string[] }) {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const tr = (fr:string) => ar ? (arabic[fr] ?? fr) : fr;
  const locale = ar ? 'ar-TN' : 'fr-TN';
  const [company, setCompany] = useState(entrepriseIds[0] || '');
  const [inbox, setInbox] = useState<OrdersPage>(emptyPage);
  const [archives, setArchives] = useState<OrdersPage>(emptyPage);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [refresh, setRefresh] = useState(0);
  const activeCompany = entrepriseIds.includes(company) ? company : entrepriseIds[0];
  const call = useCallback(async (payload: Record<string, unknown>) => {
    const { data: { session }, error: authError } = await supabase.auth.getSession();
    if (authError || !session?.access_token) throw new Error('Votre session a expiré. Reconnectez-vous.');
    const response = await fetch(supabaseUrl + '/functions/v1/dalil-boutique-merchant-orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'apikey': supabaseAnonKey,
        authorization:'Bearer '+session.access_token },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({ error: 'Réponse invalide' }));
    if (!response.ok || data.error) throw new Error(
      response.status === 403 ? 'Vous ne disposez pas des droits pour cet établissement.' :
      response.status === 503 ? 'Le suivi des commandes est temporairement indisponible.' :
      typeof data.error === 'string' ? data.error : 'Une erreur est survenue.'
    );
    return data;
  }, []);
  const readPage = useCallback(async (profileId: string, archived: boolean, offset = 0): Promise<OrdersPage> => {
    const data = await call({ action: 'list', profileId, archived, offset });
    if (!Array.isArray(data.orders) || data.profileId !== profileId || data.archived !== archived) {
      throw new Error('La liste des commandes n’a pas pu être confirmée.');
    }
    return { orders: data.orders, total: data.total, hasMore: data.hasMore === true };
  }, [call]);

  useEffect(() => {
    let live = true;
    setInbox(emptyPage); setArchives(emptyPage); setError('');
    if (!activeCompany) { setLoading(false); return; }
    setLoading(true);
    void Promise.all([readPage(activeCompany, false), readPage(activeCompany, true)])
      .then(([current, archived]) => { if (live) { setInbox(current); setArchives(archived); } })
      .catch(err => { if (live) setError(err instanceof Error ? err.message : 'Lecture indisponible.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [activeCompany, refresh, readPage]);

  // Keep the first page fresh. When older pages are open, preserve that reading
  // position and let the professional use Actualiser explicitly.
  useEffect(() => {
    if (!activeCompany || busy || loading || inbox.orders.length > 50 || archives.orders.length > 50) return;
    let live = true;
    let pending = false;
    const check = () => {
      if (document.visibilityState !== 'visible' || pending) return;
      pending = true;
      void Promise.all([readPage(activeCompany, false), readPage(activeCompany, true)])
        .then(([current, archived]) => { if (live) { setInbox(current); setArchives(archived); } })
        .catch(() => { /* Preserve the last confirmed list during a transient outage. */ })
        .finally(() => { pending = false; });
    };
    const timer = window.setInterval(check, 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { live = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [activeCompany, busy, loading, inbox.orders.length, archives.orders.length, readPage]);

  const loadMore = async (archived: boolean) => {
    if (busy || !activeCompany) return;
    const current = archived ? archives : inbox;
    setBusy(archived ? 'archives-page' : 'inbox-page'); setError('');
    try {
      const page = await readPage(activeCompany, archived, current.orders.length);
      const setter = archived ? setArchives : setInbox;
      setter(previous => ({ ...page, orders: [...previous.orders, ...page.orders.filter(order => !previous.orders.some(item => item.id === order.id))] }));
    } catch (err) { setError(err instanceof Error ? err.message : 'Lecture indisponible.'); }
    finally { setBusy(''); }
  };

  const update = async (order: Order, status: ProcessingStatus) => {
    if (busy || !activeCompany) return;
    const cancellationNotice = status === 'cancelled' && order.kind === 'order'
      ? tr('Attention : l’annulation dans Dalil Tounes ne rembourse aucun paiement convenu directement avec le client.\n\n') : '';
    if (!window.confirm(cancellationNotice + tr('Changer le statut en « ') + tr(processingLabels[status]) + ' » ?')) return;
    setBusy(order.id); setError(''); setNotice('');
    try {
      const data = await call({ action: 'update', profileId: activeCompany, id: order.id, status });
      if (data.order?.id !== order.id || data.order?.status !== status) throw new Error('Confirmation de modification absente.');
      setNotice('Statut enregistré.');
      setRefresh(n => n + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Modification indisponible.'); }
    finally { setBusy(''); }
  };

  const manage = async (order: Order, action: OrderAction) => {
    if (busy || !activeCompany) return;
    const deletesActive = action === 'delete' && ['received', 'in_progress'].includes(order.status);
    if (action === 'delete' && !window.confirm(
      (deletesActive
        ? tr('Supprimer définitivement cette demande ?\n\nElle sera annulée et retirée de vos listes en une seule action. Le client conservera sa référence avec le statut « Annulée ». ')
        : tr('Supprimer définitivement cette demande refusée ou annulée ?\n\nElle disparaîtra de vos listes. Le client conservera sa référence et son statut final. ')) +
      tr('Confirmez qu’il s’agit d’un test, d’un doublon ou d’une demande sans transaction ni paiement à conserver. Ses coordonnées seront effacées. Cette action ne rembourse aucun paiement.')
    )) return;
    if (action === 'hide' && (!order.can_hide || !window.confirm(tr('Retirer cette demande des archives ? Son historique et ses informations de paiement resteront conservés.')))) return;
    setBusy(order.id); setError(''); setNotice('');
    try {
      const data = await call({ action, profileId: activeCompany, id: order.id,
        expectedUpdatedAt: order.updated_at, confirmDelete: action === 'delete' || action === 'hide' });
      if (data.profileId !== activeCompany || data.order?.id !== order.id || data.order?.action !== action ||
        (action === 'archive' && !data.order.archived_at) ||
        (action === 'restore' && data.order.archived_at !== null) ||
        (action === 'hide' && (!data.order.merchant_removed_at || data.order.status !== order.status)) ||
        (action === 'delete' && (!data.order.deleted_at || data.order.status !== (deletesActive ? 'cancelled' : order.status)))) {
        throw new Error('Confirmation de modification absente. Actualisez la liste.');
      }
      setNotice(action === 'archive' ? 'Commande archivée. Son historique est conservé.' :
        action === 'restore' ? 'Commande restaurée dans la liste principale.' :
        action === 'hide' ? 'Demande retirée des archives ; historique conservé.' :
        deletesActive ? 'Demande annulée et supprimée de vos listes.' : 'Demande supprimée de vos listes.');
      setRefresh(n => n + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Modification indisponible.'); }
    finally { setBusy(''); }
  };

  const renderOrder = (order: Order) => {
    const closed = ['completed', 'rejected', 'cancelled'].includes(order.status);
    const canConfirm = ['received', 'in_progress'].includes(order.status);
    const canFinish = order.status === 'confirmed';
    const hasActions = order.can_archive || order.can_restore || order.can_delete || order.can_hide;
    return <article key={order.id} className="min-w-0 rounded-xl border border-[#dfcfaf] bg-white p-3 text-sm shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <strong className="block text-[#4e4436]">{order.kind === 'quote' ? tr('Devis') : tr('Commande')} · {order.product_title}</strong>
          <span className="text-xs text-gray-600">{tr("Réf. ")}{order.id.slice(0, 8).toUpperCase()} · {new Date(order.created_at).toLocaleDateString(locale)}</span>
        </div>
        <span className="rounded-full border border-[#dbc397] bg-[#fbf1df] px-2 py-1 text-xs font-semibold text-[#694932]">{tr(processingLabels[order.status] || order.status)}</span>
      </div>
      <dl className="mt-3 grid gap-1 text-xs text-[#4e4843]">
        <div><dt className="inline font-semibold">{tr("Client : ")}</dt><dd className="inline break-words">{order.customer_name}</dd></div>
        <div><dt className="inline font-semibold">{tr("Contact : ")}</dt><dd className="inline break-all">{order.customer_contact}</dd></div>
        <div><dt className="inline font-semibold">{tr("Quantité : ")}</dt><dd className="inline">{order.quantity}</dd></div>
        <div><dt className="inline font-semibold">{tr("Montant des articles : ")}</dt><dd className="inline font-semibold">{amount(order.amount_total, order.currency, locale)}</dd></div>
        {order.customer_note && <div><dt className="inline font-semibold">{tr("Précisions : ")}</dt><dd className="inline whitespace-pre-wrap break-words">{order.customer_note}</dd></div>}
        <div><dt className="inline font-semibold">{tr("Règlement : ")}</dt><dd className="inline">{tr("À convenir directement avec le client. Dalil Tounes n'encaisse pas.")}</dd></div>
      </dl>
      {(!closed || hasActions) && <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#ede1c9] pt-3">
        {order.status === 'received' && <button type="button" disabled={Boolean(busy)} onClick={() => void update(order, 'in_progress')} className={buttonClass}>{tr("Prendre en charge")}</button>}
        {canConfirm && <button type="button" disabled={Boolean(busy)} onClick={() => void update(order, 'confirmed')} className={buttonClass}>{tr("Confirmer")}</button>}
        {canFinish && <button type="button" disabled={Boolean(busy)} onClick={() => void update(order, 'completed')} className={buttonClass}>{tr("Terminer")}</button>}
        {['received', 'in_progress'].includes(order.status) && <button type="button" disabled={Boolean(busy)} onClick={() => void update(order, 'rejected')} className={buttonClass}>{tr("Refuser")}</button>}
        {order.status === 'confirmed' && <button type="button" disabled={Boolean(busy)} onClick={() => void update(order, 'cancelled')} className={buttonClass}>{tr("Annuler")}</button>}
        {hasActions && <select aria-label={tr('Actions pour la demande ') + order.id.slice(0, 8).toUpperCase()}
          value="" disabled={Boolean(busy)} className={buttonClass}
          onChange={event => { const action = event.target.value as OrderAction; if (action) void manage(order, action); }}>
          <option value="" disabled>{tr("Actions…")}</option>
          {order.can_archive && <option value="archive">{tr("Archiver")}</option>}
          {order.can_restore && <option value="restore">{tr("Restaurer")}</option>}
          {order.can_delete && <option value="delete">{tr("Supprimer")}</option>}
          {order.can_hide && <option value="hide">{tr("Retirer des archives")}</option>}
        </select>}
        {closed && !order.can_delete && <span className="max-w-xs text-xs text-[#725b3e]">{tr("Historique protégé : suppression indisponible.")}</span>}
      </div>}
      {order.kind === 'order' && !closed && <p className="mt-2 text-xs text-[#725b3e]">{tr("Le statut confirme le traitement de la commande, pas la réception du paiement.")}</p>}
    </article>;
  };

  return <section dir={ar ? 'rtl' : 'ltr'} aria-label={tr('Mes commandes et devis')} className="space-y-3">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="font-serif text-lg font-semibold text-[#4e4436]">{tr("Mes commandes et devis")}</h3>
        <p className="mt-1 text-xs leading-5 text-[#655b51]">{tr("Demandes enregistrées sur Dalil Tounes, même sans WhatsApp. Le paiement se règle directement avec le client.")}</p>
      </div>
      <button type="button" onClick={() => { setNotice(''); setRefresh(n => n + 1); }} disabled={loading || Boolean(busy)} className={buttonClass}>{tr("Actualiser")}</button>
    </div>
    {entrepriseIds.length > 1 && <label className="grid gap-1 text-xs text-[#594d43]">{tr("Établissement")}
      <select disabled={Boolean(busy)} className="min-h-11 rounded-lg border border-[#d9c39b] bg-white p-2 text-sm" value={activeCompany} onChange={event => { setCompany(event.target.value); setNotice(''); }}>
        {entrepriseIds.map(id => <option key={id} value={id}>{id}</option>)}
      </select>
    </label>}
    {error && <div role="alert" className="rounded-lg border border-[#e2c59e] bg-[#fff8eb] p-3 text-sm text-[#754024]">{tr(error)}</div>}
    {notice && <p role="status" className="text-sm text-[#37553e]">{tr(notice)}</p>}
    {loading ? <p role="status" className="text-sm text-gray-600">{tr("Chargement des commandes…")}</p> : <>
      <p className="text-xs text-[#655b51]">{ar ? `${inbox.total} طلب في القائمة الرئيسية · ${archives.total} طلب مؤرشف` : `${inbox.total} demande${inbox.total !== 1 ? 's' : ''} dans la liste principale · ${archives.total} archivée${archives.total !== 1 ? 's' : ''}`}</p>
      {inbox.orders.length === 0 && !error ? <p role="status" className="rounded-lg border border-[#e6d8bc] bg-[#fffcf8] p-3 text-sm text-[#62564a]">{tr("Aucune demande dans la liste principale.")}</p> :
        <div className="grid gap-3">{inbox.orders.map(renderOrder)}</div>}
      {inbox.hasMore && <button type="button" disabled={Boolean(busy)} onClick={() => void loadMore(false)} className={buttonClass}>{tr("Voir les demandes précédentes")}</button>}
      <details className="rounded-xl border border-[#dfcfaf] bg-[#fffcf8] p-3">
        <summary className="cursor-pointer text-sm font-semibold text-[#4e4436]">{ar ? 'الطلبات المؤرشفة' : 'Commandes archivées'} ({archives.total})</summary>
        <div className="mt-3 grid gap-3">
          {archives.orders.length ? archives.orders.map(renderOrder) : <p className="text-xs text-[#655b51]">{tr("Aucune commande archivée.")}</p>}
          {archives.hasMore && <button type="button" disabled={Boolean(busy)} onClick={() => void loadMore(true)} className={buttonClass}>{tr("Voir les archives précédentes")}</button>}
        </div>
      </details>
    </>}
  </section>;
}
