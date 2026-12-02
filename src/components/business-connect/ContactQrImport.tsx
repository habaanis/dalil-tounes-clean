import { useId, useRef, useState } from 'react';
import { readContactQr } from './readContactQr';

const copy = {
  fr: ['Scanner un QR', 'Photographier le QR', 'Choisir une image', 'Lecture du QR…', 'QR illisible ou non reconnu. Cadrez le code entier et réessayez.', 'Vérifiez les coordonnées puis enregistrez la fiche. Pour un lien seul, complétez le nom et un moyen de contact.'],
  en: ['Scan a QR code', 'Photograph the QR code', 'Choose an image', 'Reading QR code…', 'Unrecognized QR code. Include the whole code and try again.', 'Review and save the contact. For a link, add a name and a contact method.'],
  ar: ['مسح رمز QR', 'تصوير الرمز', 'اختيار صورة', 'جارٍ قراءة الرمز…', 'تعذرت قراءة الرمز. صوّر الرمز بالكامل وأعد المحاولة.', 'راجع البيانات واحفظها. إذا كان الرمز رابطًا فقط، أضف الاسم ووسيلة اتصال.'],
};

export default function ContactQrImport({language, onRead}: {language: string; onRead: (contact: NonNullable<ReturnType<typeof readContactQr>>) => void}) {
  const t = copy[language === 'ar' || language === 'en' ? language : 'fr'];
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [reading, setReading] = useState(false);
  const latest = useRef(0);
  const id = useId();
  async function read(file?: File) {
    if (!file) return;
    const run = ++latest.current;
    setReading(true);
    setMessage(t[3]);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw Error();
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const {default: decode} = await import('jsqr');
      const qr = decode(pixels.data, pixels.width, pixels.height);
      const contact = qr && readContactQr(qr.data);
      if (!contact) throw Error();
      if (run === latest.current) { onRead(contact); setMessage(t[5]); setOpen(false); }
    } catch { if (run === latest.current) setMessage(t[4]); }
    finally { URL.revokeObjectURL(url); if (run === latest.current) setReading(false); }
  }
  return <div><button type="button" aria-controls={id} aria-expanded={open} onClick={() => { latest.current++; setOpen(!open); setReading(false); setMessage(''); }}>{t[0]}</button>
    <div id={id} hidden={!open}>{[true,false].map(camera => <label key={String(camera)}>{t[camera ? 1 : 2]}<input type="file" accept="image/*" capture={camera ? 'environment' : undefined} disabled={reading} onChange={event => {const file = event.target.files?.[0]; event.target.value = ''; void read(file);}} /></label>)}</div>
    {message && <p role="status">{message}</p>}
  </div>;
}
