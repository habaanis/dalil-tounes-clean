import { Buffer } from 'node:buffer';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

// Shared OTP primitive for email consent and business-follow purposes.
// Purpose-specific records, consent decisions and withdrawal credentials stay independent.
export const EMAIL_OTP_POLICY = Object.freeze({ digits: 6, expiresMinutes: 15, maxAttempts: 5, singleUse: true });
const PURPOSES = new Set(['communications-consent', 'business-follow']);
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const HEX = /^[a-f0-9]{64}$/;

export function createEmailOtpCode() {
  return String(randomInt(0, 10 ** EMAIL_OTP_POLICY.digits)).padStart(EMAIL_OTP_POLICY.digits, '0');
}

export function digestEmailOtp({ secret, purpose, brand, scope, channel = 'email', destinationKey = null, challengeRef, code }) {
  if (!Buffer.isBuffer(secret) || secret.length !== 32 || !PURPOSES.has(purpose) ||
      !['Dalil Tounes', 'Lienora France'].includes(brand) || typeof scope !== 'string' ||
      !scope.length || scope.length > 100 || !/^[a-zA-Z0-9_-]+$/.test(scope) || channel !== 'email' ||
      destinationKey !== null && !HEX.test(destinationKey) || typeof challengeRef !== 'string' ||
      !UUID.test(challengeRef) || typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new Error('invalid-email-otp-context');
  return createHmac('sha256', secret).update(JSON.stringify([
    'email-otp-v1', purpose, brand, scope, channel, destinationKey, challengeRef, code
  ])).digest('hex');
}

export function sameEmailOtpDigest(a, b) {
  return typeof a === 'string' && typeof b === 'string' && HEX.test(a) && HEX.test(b) &&
    timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
