import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const qr = readFileSync('src/pages/BusinessQr.tsx', 'utf8');
const visual = readFileSync('src/components/CvBusinessQrVisual.tsx', 'utf8');
const account = readFileSync('src/pages/ClientAccount.tsx', 'utf8');

const check = (name, condition) => {
  assert.ok(condition, name);
  console.log('PASS', name);
};

check('Customer QR always opens the public CV route', qr.includes('qrValue={scannableCvUrl}') &&
  !qr.includes("business?.id === '36f84b99-2c37-47d1-91ba-4c35cda8c1af' ? buildClientAppUrl(business)"));
check('Owner shortcut is hidden until ownership is verified', qr.includes('accountHref={ownerAccountVisible ? accountHref : undefined}') &&
  !qr.includes("accountHref.replace('/compte?', '/connexion?')"));
check('Owner identity is checked against the exact business grant', qr.includes("supabase.auth.getUser()") &&
  qr.includes(".eq('user_id', authData.user.id)") && qr.includes(".eq('entreprise_id', business.id)"));
check('Private account route independently verifies the authenticated owner', account.includes("supabase.auth.getUser()") &&
  account.includes(".eq('user_id',user.id).eq('entreprise_id',businessId)") &&
  account.includes("state!=='allowed'"));
check('QR screen supports vertical touch scrolling on Android', qr.includes('overflow-y-auto overscroll-contain touch-pan-y') &&
  qr.includes("touchAction: 'pan-y'") && qr.includes("WebkitOverflowScrolling: 'touch'"));
check('QR presentation remains reusable without an owner shortcut', visual.includes('accountHref &&') &&
  visual.includes('Accéder à mon compte professionnel'));
console.log('PASS Dalil public QR / private owner boundary');
