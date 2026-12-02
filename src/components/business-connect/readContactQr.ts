export function readContactQr(raw: string) {
  const data = raw.trim();
  const contact = {name: '', company: '', phone: '', email: '', note: ''};
  if (/^https?:\/\//i.test(data)) {
    try { contact.note = new URL(data).href; return contact; } catch { return null; }
  }
  if (!/^BEGIN:VCARD\r?\n/i.test(data) || !/\nEND:VCARD$/i.test(data)) return null;
  const decode = (value: string) => value.replace(/\\([nN,;\\])/g, (_, c: string) => c.toLowerCase() === 'n' ? ' ' : c).trim();
  let structuredName = '';
  for (const line of data.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon < 1) continue;
    const field = line.slice(0, colon).split(';')[0].split('.').pop()?.toUpperCase();
    const value = line.slice(colon + 1);
    if (field === 'FN' && !contact.name) contact.name = decode(value);
    if (field === 'N') structuredName = value.split(';').slice(0, 2).reverse().map(decode).filter(Boolean).join(' ');
    if (field === 'ORG' && !contact.company) contact.company = decode(value.replace(/(?<!\\);/g, ' '));
    if (field === 'TEL' && !contact.phone) contact.phone = decode(value.replace(/^tel:/i, ''));
    if (field === 'EMAIL' && !contact.email) contact.email = decode(value.replace(/^mailto:/i, ''));
  }
  contact.name ||= structuredName;
  return Object.values(contact).some(Boolean) ? contact : null;
}
