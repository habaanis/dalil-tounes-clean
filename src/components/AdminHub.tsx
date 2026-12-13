import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { Link, Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAdminAccess, useVerifiedAdmin } from '../lib/useVerifiedAdmin';
import { supabase } from '../lib/supabaseClient';

const adminArabic: Record<string, string> = {
  "Gestion Emploi": "إدارة الوظائف",
  "Offres et suivi emploi": "عروض العمل ومتابعتها",
  "Notifications Emploi": "إشعارات الوظائف",
  "Gérer et tester les alertes sur cet appareil": "إدارة التنبيهات واختبارها على هذا الجهاز",
  "Gestion commerciale et financière": "الإدارة التجارية والمالية",
  "Commerciaux, commissions et versements": "المندوبون التجاريون والعمولات والتحويلات",
  "Professionnels et abonnements": "المهنيون والاشتراكات",
  "Inscriptions Essentielles": "طلبات التسجيل المجاني",
  "Consulter les demandes gratuites": "عرض طلبات التسجيل المجاني",
  "Gestion des offres professionnelles": "إدارة الباقات المهنية",
  "Mini-applis clients": "التطبيقات المصغّرة للعملاء",
  "Ouvrir les mini-applis publiées": "فتح التطبيقات المصغّرة المنشورة",
  "Avis et modération": "التقييمات والإشراف",
  "Consulter, approuver ou refuser les avis": "عرض التقييمات والموافقة عليها أو رفضها",
  "Inscriptions loisirs": "التسجيل في الأنشطة الترفيهية",
  "Suivi des demandes reçues": "متابعة الطلبات الواردة",
  "Demandes de partenaires": "طلبات الشراكة",
  "Demandes reçues": "الطلبات الواردة",
  "Besoins professionnels": "الاحتياجات المهنية",
  "Demandes des entreprises": "طلبات المؤسسات",
  "Sourcing": "البحث عن المؤسسات",
  "Suivi des établissements": "متابعة المؤسسات"
};

const adminLinks = [
  ['Gestion Emploi', '/admin/emploi', 'Offres et suivi emploi'],
  ['Notifications Emploi', '/admin/emploi?vue=notifications', 'Gérer et tester les alertes sur cet appareil'],
  ['Gestion commerciale et financière', '/admin/commercial?tab=wallet', 'Commerciaux, commissions et versements'],
  ['Professionnels et abonnements', '/admin/abonnements', 'Gestion des offres professionnelles'],
  ['Inscriptions Essentielles', '/admin/abonnements?vue=essentiel', 'Consulter les demandes gratuites'],
  ['Mini-applis clients', '/admin/abonnements?vue=mini-apps', 'Ouvrir les mini-applis publiées'],
  ['Avis et modération', '/admin/super-moderation', 'Consulter, approuver ou refuser les avis'],
  ['Inscriptions loisirs', '/admin/inscriptions-loisirs', 'Suivi des demandes reçues'],
  ['Demandes de partenaires', '/admin/partner-requests', 'Demandes reçues'],
  ['Besoins professionnels', '/admin/business-needs', 'Demandes des entreprises'],
  ['Sourcing', '/admin/sourcing', 'Suivi des établissements'],
] as const;

export function AdminNavigation() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const tr = (fr: string, arabic: string) => ar ? arabic : fr;
  const verified = useVerifiedAdmin();
  const location = useLocation();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!verified || !/^\/admin(?:\/|$)/.test(location.pathname)) return null;
  const logout = async () => {
    setBusy(true); setError(false);
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
      if (signOutError) throw signOutError;
      navigate('/login', { replace: true });
    } catch { setError(true); }
    finally { setBusy(false); }
  };
  return <div dir={ar ? 'rtl' : 'ltr'} className="mx-auto max-w-6xl px-4 py-3 text-[#292725]">
    <nav aria-label={tr("Navigation administrateur", "التنقل في لوحة الإدارة")} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D4AF37] bg-[#FFFCF7] p-3 text-sm">
      {location.pathname !== '/admin' && <Link className="font-semibold underline" to="/admin">{tr("← Retour à l’administration", "العودة إلى لوحة الإدارة →")}</Link>}
      <Link to="/" className="ms-auto rounded-lg border px-3 py-2">{tr("Retour au site public", "العودة إلى الموقع العام")}</Link>
      <button type="button" disabled={busy} onClick={() => void logout()} className="rounded-lg bg-[#292725] px-3 py-2 text-white">{busy ? tr("Déconnexion…", "جارٍ تسجيل الخروج…") : tr("Déconnexion", "تسجيل الخروج")}</button>
    </nav>
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{tr("Déconnexion impossible. Réessayez.", "تعذّر تسجيل الخروج. حاول مجددًا.")}</p>}
  </div>;
}

export function AdminRouteGuard() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const tr = (fr: string, arabic: string) => ar ? arabic : fr;
  const { user } = useAuth();
  const access = useAdminAccess();
  const location = useLocation();
  if (access === 'allowed') return <Outlet key={user?.id} context={true} />;
  if (access === 'checking') return <main dir={ar ? 'rtl' : 'ltr'} className="mx-auto max-w-lg p-6" role="status">{tr("Vérification des droits…", "جارٍ التحقق من الصلاحيات…")}</main>;
  if (access === 'denied' && user && location.pathname === '/admin/commercial') {
    return <Navigate to={'/commercial' + location.search} replace />;
  }
  return <main dir={ar ? 'rtl' : 'ltr'} className="mx-auto max-w-lg px-5 py-12">
    <h1 className="text-xl font-semibold">{tr("Accès administrateur réservé", "الدخول مخصّص للإدارة")}</h1>
    <p className="mt-3 text-sm" role="alert">{access === 'error' ? tr("Impossible de vérifier vos droits. Réessayez en actualisant la page.", "تعذّر التحقق من صلاحياتك. أعد تحميل الصفحة وحاول مجددًا.") : tr("Connectez-vous avec un compte administrateur autorisé.", "سجّل الدخول بحساب إداري مخوّل.")}</p>
    {!user && <Link to="/login" state={{from:location.pathname + location.search}} className="mt-4 inline-block underline">{tr("Se connecter", "تسجيل الدخول")}</Link>}
    <Link to="/" className="mt-4 block underline">{tr("Retour à l’accueil", "العودة إلى الصفحة الرئيسية")}</Link>
  </main>;
}

export default function AdminHub() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const tr = (fr: string, arabic: string) => ar ? arabic : fr;
  const verified = useOutletContext<boolean>() === true;
  return <main dir={ar ? 'rtl' : 'ltr'} className="min-h-screen bg-[#FFFCF7] p-4 text-[#292725]">
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-semibold">{tr("Administration · Dalil Tounes", "لوحة إدارة دليل تونس")}</h1>
      {!verified ? <p role="alert">{tr("Accès réservé aux administrateurs autorisés.", "الدخول مخصّص للمسؤولين المخوّلين.")}</p> :
      <div className="grid gap-3 md:grid-cols-2">{adminLinks.map(([label, path, detail]) => <Link key={path} to={path} className="rounded-xl border border-[#D4AF37] bg-white p-4 hover:bg-[#FFF8EA]"><h2 className="font-semibold">{ar ? adminArabic[label] : label} {ar ? '←' : '→'}</h2><p className="mt-1 text-sm text-gray-600">{ar ? adminArabic[detail] : detail}</p></Link>)}</div>}
    </div>
  </main>;
}
