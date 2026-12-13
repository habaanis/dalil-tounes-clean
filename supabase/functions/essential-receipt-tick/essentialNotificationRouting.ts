import { composeEssentialMessage, type EssentialMessageContext, type EssentialEvidence, type EssentialMessage } from './essentialRegistrationMessages.ts';

// Server-side only. Evidence and coordinates must be read from trusted committed
// records. This planner does not grant authorization or send a notification.
export type ContactEvidence = {
  email: string | null;
  emailAuthorized: boolean;
  whatsapp: string | null;
  whatsappAuthorized: boolean;
};
export type NotificationPlan =
  | { kind: 'email'; recipient: string; message: EssentialMessage }
  | { kind: 'manual_whatsapp'; recipient: string; url: string; message: EssentialMessage }
  | { kind: 'none'; reason: 'not_eligible' | 'no_authorized_channel' };

function emailAddress(value: string | null): string | null {
  if (typeof value !== 'string' || /[\r\n\x00-\x1f\x7f]/.test(value)) return null;
  const email = value.trim().toLowerCase();
  return email.length <= 180 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ? email : null;
}
function tunisianWhatsapp(value: string | null): string | null {
  if (typeof value !== 'string' || !/^[+0-9 ().-]+$/.test(value)) return null;
  const cleaned = value.replace(/[ ().-]/g, '');
  if (/^[0-9]{8}$/.test(cleaned)) return `216${cleaned}`;
  if (/^\+216[0-9]{8}$/.test(cleaned)) return cleaned.slice(1);
  if (/^00216[0-9]{8}$/.test(cleaned)) return cleaned.slice(2);
  if (/^216[0-9]{8}$/.test(cleaned)) return cleaned;
  return null; // Non-Tunisian/ambiguous numbers require manual review.
}

export function planEssentialNotification(row: EssentialMessageContext, stage: 'receipt' | 'published', proof: EssentialEvidence, contact: ContactEvidence): NotificationPlan {
  // Administrative receipt already has its own durable channel. Never duplicate it.
  if (stage !== 'receipt' && stage !== 'published') return {kind:'none',reason:'not_eligible'};
  const message = composeEssentialMessage(row, stage, proof);
  if (!message) return {kind:'none',reason:'not_eligible'};
  const email = emailAddress(contact.email);
  if (email && contact.emailAuthorized === true) return {kind:'email',recipient:email,message};
  // No automatic WhatsApp dispatch, no implicit use of an ordinary phone number.
  if (stage === 'published' && contact.whatsappAuthorized === true) {
    const whatsapp = tunisianWhatsapp(contact.whatsapp);
    // Manual fallback is strictly transactional even if marketing is authorized elsewhere.
    const transactional = composeEssentialMessage(row, stage, {...proof,marketingAuthorized:false});
    if (whatsapp && transactional) return {kind:'manual_whatsapp',recipient:whatsapp,url:`https://wa.me/${whatsapp}?text=${encodeURIComponent(transactional.text)}`,message:transactional};
  }
  return {kind:'none',reason:'no_authorized_channel'};
}
