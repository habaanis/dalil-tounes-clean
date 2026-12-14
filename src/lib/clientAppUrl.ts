const CLIENT_APP_ORIGIN = 'https://app.dalil-tounes.com';

export type ClientAppBusinessIdentity = {
  id: string;
  slug?: string | null;
  slug_court?: string | null;
};

export function getClientAppIdentifier(business: string | ClientAppBusinessIdentity): string {
  if (typeof business === 'string') return business.trim();
  // The client host serves only ASCII slugs. Keep the stable ID when a
  // published business has a legacy slug with punctuation or accented letters.
  return [business.slug_court, business.slug, business.id]
    .map(value => value?.trim())
    .find(value => value && /^[a-z0-9-]+$/i.test(value)) || '';
}

export function isDedicatedClientHostname(hostname: string): boolean {
  // Isolated Vercel preview for the professional-space redesign. Production remains
  // restricted to app.dalil-tounes.com; private ownership is verified independently.
  return hostname === 'app.dalil-tounes.com'
    || hostname === 'dalil-tounes-clean-git-ui-dalil-profe-c65416-haba-anis-projects.vercel.app';
}

export function buildClientAppUrl(
  business: string | ClientAppBusinessIdentity,
  language?: string,
): string {
  const identifier = getClientAppIdentifier(business);
  const url = new URL(`/${encodeURIComponent(identifier)}`, CLIENT_APP_ORIGIN);
  if (language) url.searchParams.set('lang', language);
  return url.toString();
}

export function buildClientCvUrl(
  business: string | ClientAppBusinessIdentity,
  language?: string,
  palette?: string,
): string {
  const identifier = getClientAppIdentifier(business);
  const url = new URL(`/${encodeURIComponent(identifier)}/cv`, CLIENT_APP_ORIGIN);
  url.searchParams.set('source', 'pwa');
  if (language) url.searchParams.set('lang', language);
  if (palette) url.searchParams.set('palette', palette);
  return url.toString();
}
