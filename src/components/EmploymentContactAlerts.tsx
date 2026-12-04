import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabaseClient';

const labels = {
  fr: ['Activer les notifications privées Emploi sur cet appareil', 'Désactiver les notifications privées Emploi', 'Autorisez les notifications dans les réglages de cet appareil.', 'Impossible de confirmer la modification. Réessayez.'],
  ar: ['تفعيل إشعارات التوظيف الخاصة على هذا الجهاز', 'إيقاف إشعارات التوظيف الخاصة', 'اسمح بالإشعارات في إعدادات الجهاز.', 'تعذّر تأكيد التغيير. حاول مجدداً.'],
  en: ['Enable private job notifications on this device', 'Disable private job notifications', 'Allow notifications in your device settings.', 'Could not confirm the change. Try again.'],
  it: ['Attiva le notifiche private di lavoro su questo dispositivo', 'Disattiva le notifiche private di lavoro', 'Consenti le notifiche nelle impostazioni.', 'Modifica non confermata. Riprova.'],
  ru: ['Включить личные уведомления о работе на устройстве', 'Отключить личные уведомления о работе', 'Разрешите уведомления в настройках устройства.', 'Изменение не подтверждено. Повторите попытку.'],
};

async function device(op: string, sub?: PushSubscription) {
  const { data, error } = await supabase.functions.invoke('dalil-emploi-alerts', {
    body: { action: 'privateDevice', op, subscription: sub?.toJSON(), consent: op === 'subscribe' },
  });
  if (error || !data || data.error) throw new Error('device');
  return data;
}

export default function EmploymentContactAlerts() {
  const { language } = useLanguage();
  const t = labels[language] || labels.fr;
  const [user, setUser] = useState('');
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user.id || ''));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let current = true;
    setSubscribed(null);
    setMessage('');
    if (user && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
      void (async () => {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        const enabled = sub ? (await device('status', sub)).subscribed : false;
        if (current) setSubscribed(enabled);
      })().catch(() => {});
    }
    return () => { current = false; };
  }, [user]);
  async function toggle() {
    setBusy(true);
    setMessage('');
    try {
      if (!subscribed && await Notification.requestPermission() !== 'granted') { setMessage(t[2]); return; }
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg?.active) throw new Error('worker');
      let sub = await reg.pushManager.getSubscription();
      if (!sub && !subscribed) {
        const { publicKey } = await device('config');
        const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
      const result = sub && await device(subscribed ? 'unsubscribe' : 'subscribe', sub);
      setSubscribed(result?.subscribed === true);
    } catch { setMessage(t[3]); } finally { setBusy(false); }
  }
  if (!user || subscribed === null) return null;
  return <div className="my-3 text-sm"><button type="button" disabled={busy} onClick={toggle} className="rounded-lg border border-[#D4AF37] bg-white px-3 py-2">{t[subscribed ? 1 : 0]}</button>{message && <p role="status">{message}</p>}</div>;
}
