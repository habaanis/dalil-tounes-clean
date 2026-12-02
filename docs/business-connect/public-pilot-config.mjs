// Server-only production configuration. The browser never receives the secret.
// No dummy widget, preview hostname, foreign project or additional pilot may be enabled.
export const pilotScope='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
export const allowedOrigins=['https://app.dalil-tounes.com','https://dalil-tounes.com','https://appli.dalil-tounes.com'];
export const expectedProject='https://kmvjegbtroksjqaqliyv.supabase.co';
export function pilotConfig(get){
 const url=get('SUPABASE_URL')||'',serviceKey=get('SUPABASE_SERVICE_ROLE_KEY')||'';
 const sitekey=(get('BUSINESS_CONNECT_TURNSTILE_SITE_KEY')||'').trim();
 const challengeSecret=(get('BUSINESS_CONNECT_TURNSTILE_SECRET')||'').trim();
 const realKey=key=>/^[A-Za-z0-9_-]{16,128}$/.test(key)&&!(/^[123]x0{12,}/.test(key));
 const enabled=get('BUSINESS_CONNECT_PUBLIC_ENABLED')==='true'&&url.replace(/\/$/,'')===expectedProject&&Boolean(serviceKey)&&realKey(sitekey)&&realKey(challengeSecret);
 return {url,serviceKey,sitekey,challengeSecret,enabled};
}
