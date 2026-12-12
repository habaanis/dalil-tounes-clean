import 'jsr:@supabase/functions-js@2.4.4/edge-runtime.d.ts';

// Only the durable Airtable channel is replayed. Never replay a notification.
const DELAYS = [5, 5, 15, 30, 60];
const MAX_ATTEMPTS = 5;
const BATCH = 3;
const MINUTE = 60_000;
const LEASE = 2 * MINUTE;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RECORD = /^rec[a-zA-Z0-9]{14}$/;
const TABLE = 'dalil_registration_integration_jobs';
type Job = { suggestion_id: string; status: string; attempts: number; updated_at: string; first_attempt_at: string | null; lease_expires_at: string | null; last_error?: string | null };
const ALERT_PREFIX = 'retry_alert_';
type Outcome = { status: 'ok' | 'failed'; providerId: string | null; error: string | null };
const iso = (ms: number) => new Date(ms).toISOString();
const validTime = (value: string | null, max: number) => value !== null && Number.isFinite(Date.parse(value)) && Date.parse(value) <= max;

export function eligible(job: Job, now: number): boolean {
  const n = job.attempts;
  if (!UUID.test(job.suggestion_id) || !Number.isInteger(n) || n < 0 || n >= MAX_ATTEMPTS) return false;
  if (job.status === 'pending' ? n !== 0 : n === 0 || !['failed', 'running'].includes(job.status)) return false;
  if (!validTime(job.updated_at, now - DELAYS[n] * MINUTE)) return false;
  return job.status !== 'running' || validTime(job.lease_expires_at, now);
}

export function dueFilter(now: number): string {
  const cutoff = (n: number) => iso(now - DELAYS[n] * MINUTE);
  const clauses = [`and(status.eq.pending,attempts.eq.0,updated_at.lte.${cutoff(0)})`];
  for (let n = 1; n < MAX_ATTEMPTS; n++) {
    clauses.push(`and(status.eq.failed,attempts.eq.${n},updated_at.lte.${cutoff(n)})`);
    clauses.push(`and(status.eq.running,attempts.eq.${n},updated_at.lte.${cutoff(n)},lease_expires_at.lte.${iso(now)})`);
  }
  return `(${clauses.join(',')})`;
}

export async function sameSecret(expected: string, provided: string): Promise<boolean> {
  if (expected.length < 32 || provided.length > 256 || !provided) return false;
  const digest = (v: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(v));
  const [a, b] = await Promise.all([digest(expected), digest(provided)]);
  const aa = new Uint8Array(a), bb = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i];
  return diff === 0;
}

export function makeHandler(env: (name: string) => string | undefined, fetcher: typeof fetch = fetch, clock: () => number = Date.now) {
  const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') return json({ success: false }, 405);
    if (request.headers.has('origin')) return json({ success: false }, 403);
    const secret = env('DALIL_REGISTRATION_AIRTABLE_RETRY_SECRET') || '';
    if (!await sameSecret(secret, request.headers.get('x-dalil-registration-retry-secret') || '')) return json({ success: false }, 401);
    if (env('DALIL_REGISTRATION_AIRTABLE_RETRY_ENABLED') !== 'true') return json({ success: true, enabled: false });
    const url = env('SUPABASE_URL')?.replace(/\/$/, '');
    const key = env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) return json({ success: false }, 503);
    const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
    const rest = async (path: string, params: Record<string, string>, method = 'GET', body?: object): Promise<unknown> => {
      const response = await fetcher(`${url}/rest/v1/${path}?${new URLSearchParams(params)}`, {
        method, headers: { ...headers, ...(method === 'PATCH' ? { Prefer: 'return=representation' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('registration_retry_database_error');
      return await response.json();
    };
    const rpc = (name: string, args: object) => rest(`rpc/${name}`, {}, 'POST', args);
    const refresh = (id: string) => rpc('dalil_registration_refresh_delivery_status', { p_id: id });
    const send = async (id: string, token: string): Promise<Outcome> => {
      try {
        const response = await fetcher(`${url}/functions/v1/sync-suggestion-to-airtable`, {
          method: 'POST', headers, body: JSON.stringify({ id, background_retry: true, delivery_token: token }), signal: AbortSignal.timeout(45000),
        });
        const body = await response.json() as { success?: boolean; airtable_record_id?: unknown };
        if (response.ok && body.success === true && typeof body.airtable_record_id === 'string' && RECORD.test(body.airtable_record_id)) {
          return { status: 'ok', providerId: body.airtable_record_id, error: null };
        }
        return { status: 'failed', providerId: null, error: `airtable_rejected_${response.status}` };
      } catch {
        return { status: 'failed', providerId: null, error: 'airtable_delivery_unconfirmed' };
      }
    };
    const now = clock();
    const totals = { selected: 0, recovered: 0, failed: 0, skipped: 0, unconfirmed: 0, exhausted: 0, alertsSent: 0, alertsUnconfirmed: 0 };
    try {
      const jobs = await rest(TABLE, { select: 'suggestion_id,status,attempts,updated_at,first_attempt_at,lease_expires_at', channel: 'eq.airtable', or: dueFilter(now), order: 'updated_at.asc,suggestion_id.asc', limit: String(BATCH) });
      if (!Array.isArray(jobs) || jobs.length > BATCH) throw new Error('invalid_jobs');
      totals.selected = jobs.length;
      await Promise.all(jobs.map(async (job: Job) => {
        if (!eligible(job, now)) { totals.skipped++; return; }
        const token = crypto.randomUUID();
        const claimedAt = clock();
        try {
          // Compare-and-swap on the exact observed state. Competing manual/automatic
          // attempts cannot acquire the same job; stale selections never claim again.
          const claimed = await rest(TABLE, {
            suggestion_id: `eq.${job.suggestion_id}`, channel: 'eq.airtable', status: `eq.${job.status}`,
            attempts: `eq.${job.attempts}`, updated_at: `eq.${job.updated_at}`,
            ...(job.status === 'running' ? { lease_expires_at: `lte.${iso(now)}` } : { lease_token: 'is.null' }),
            select: 'suggestion_id,attempts,lease_token',
          }, 'PATCH', { status: 'running', attempts: job.attempts + 1, first_attempt_at: job.first_attempt_at || iso(claimedAt), lease_token: token, lease_expires_at: iso(claimedAt + LEASE), last_error: null, updated_at: iso(claimedAt) });
          if (!Array.isArray(claimed) || claimed.length > 1) throw new Error('invalid_claim');
          if (claimed.length === 0) { totals.skipped++; return; }
          if (claimed[0].suggestion_id !== job.suggestion_id || claimed[0].lease_token !== token || claimed[0].attempts !== job.attempts + 1) throw new Error('invalid_claim');
          await refresh(job.suggestion_id);
          const outcome = await send(job.suggestion_id, token);
          const finalAttempt = job.attempts + 1 >= MAX_ATTEMPTS && outcome.status === 'failed';
          const finalError = finalAttempt ? `retry_exhausted:${outcome.error}` : outcome.error;
          const saved = await rpc('dalil_registration_finish_delivery', { p_id: job.suggestion_id, p_channel: 'airtable', p_token: token, p_status: outcome.status, p_provider_id: outcome.providerId, p_error: finalError }) as { airtable?: { status?: string; attempts?: number; last_error?: string | null } } | null;
          if (saved?.airtable?.status !== outcome.status || saved.airtable.attempts !== job.attempts + 1 || saved.airtable.last_error !== finalError) throw new Error('finish_unconfirmed');
          if (outcome.status === 'ok') totals.recovered++;
          else {
            totals.failed++;
            if (finalAttempt) { totals.exhausted++; console.error('[registration-airtable-retry] manual attention required', job.suggestion_id, finalError); }
          }
        } catch { totals.unconfirmed++; console.error('[registration-airtable-retry] state unconfirmed', job.suggestion_id); }
      }));
      // A worker can stop during its final attempt. Expire that lease using the
      // existing recovery RPC, without issuing another Airtable or email request.
      const stale = await rest(TABLE, { select: 'suggestion_id', channel: 'eq.airtable', status: 'eq.running', attempts: `gte.${MAX_ATTEMPTS}`, lease_expires_at: `lte.${iso(now)}`, limit: String(BATCH) });
      if (!Array.isArray(stale) || stale.length > BATCH) throw new Error('invalid_stale_jobs');
      for (const job of stale) {
        if (!UUID.test(job.suggestion_id)) continue;
        const saved = await refresh(job.suggestion_id) as { airtable?: { status?: string; attempts?: number } } | null;
        if (saved?.airtable?.status === 'failed' && (saved.airtable.attempts ?? 0) >= MAX_ATTEMPTS) { totals.exhausted++; console.error('[registration-airtable-retry] final lease expired', job.suggestion_id); }
      }
      if (env('DALIL_REGISTRATION_AIRTABLE_RETRY_ALERTS_ENABLED') === 'true') {
        const resendKey = env('RESEND_API_KEY');
        if (!resendKey) throw new Error('registration_retry_alert_not_configured');
        const alerts = await rest(TABLE, {
          select: 'suggestion_id,attempts,updated_at,last_error', channel: 'eq.airtable', status: 'eq.failed',
          attempts: `gte.${MAX_ATTEMPTS}`, or: `(last_error.is.null,last_error.not.like.${ALERT_PREFIX}*)`,
          order: 'updated_at.asc,suggestion_id.asc', limit: String(BATCH),
        });
        if (!Array.isArray(alerts) || alerts.length > BATCH) throw new Error('invalid_alert_jobs');
        await Promise.all(alerts.map(async (job: Job) => {
          const original = job.last_error ?? null;
          if (!UUID.test(job.suggestion_id) || !Number.isInteger(job.attempts) || job.attempts < MAX_ATTEMPTS ||
            !validTime(job.updated_at, clock()) || (original !== null && (!/^[a-z0-9_:]{1,120}$/.test(original) || original.startsWith(ALERT_PREFIX)))) return;
          const cause = original || 'unspecified';
          const claimedMarker = `${ALERT_PREFIX}claimed:${cause}`;
          const claimedAt = iso(clock());
          try {
            // Durable claim before contacting the email provider. Uncertain alerts
            // are never replayed automatically (including a worker crash).
            const claim = await rest(TABLE, {
              suggestion_id: `eq.${job.suggestion_id}`, channel: 'eq.airtable', status: 'eq.failed',
              attempts: `eq.${job.attempts}`, updated_at: `eq.${job.updated_at}`, lease_token: 'is.null',
              last_error: original === null ? 'is.null' : `eq.${original}`, select: 'suggestion_id,last_error',
            }, 'PATCH', { last_error: claimedMarker, updated_at: claimedAt });
            if (!Array.isArray(claim) || claim.length > 1) throw new Error('invalid_alert_claim');
            if (!claim.length) return;
            if (claim[0].suggestion_id !== job.suggestion_id || claim[0].last_error !== claimedMarker) throw new Error('invalid_alert_claim');
            await refresh(job.suggestion_id);
            let marker = `${ALERT_PREFIX}unknown:${cause}`;
            try {
              const response = await fetcher('https://api.resend.com/emails', {
                method: 'POST', headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `dalil-registration-airtable/${job.suggestion_id}/${job.attempts}/alert-v1` },
                body: JSON.stringify({
                  from: 'Dalil Tounes <notifications@dalil-tounes.com>', to: ['zenanis75@hotmail.com', 'contact@dalil-tounes.com'],
                  subject: 'Dalil Tounes : inscription Airtable a verifier',
                  text: `Le dossier ${job.suggestion_id} a atteint la limite de relances automatiques Airtable. Les donnees restent conservees dans Supabase. Verifiez son etat actuel dans l'administration avant toute action. Code : ${cause}. Aucun message client n'a ete envoye par cette relance.`,
                }), signal: AbortSignal.timeout(8000),
              });
              if (response.ok) {
                const body = await response.json() as { id?: unknown };
                if (typeof body.id === 'string' && body.id.length > 0) marker = `${ALERT_PREFIX}sent:${cause}`;
              } else if (response.status >= 400 && response.status < 500 && ![408, 409].includes(response.status)) {
                marker = `${ALERT_PREFIX}rejected:${cause}`;
              }
            } catch { /* an unconfirmed provider result must not be retried blindly */ }
            const saved = await rest(TABLE, {
              suggestion_id: `eq.${job.suggestion_id}`, channel: 'eq.airtable', status: 'eq.failed', attempts: `eq.${job.attempts}`,
              last_error: `eq.${claimedMarker}`, updated_at: `eq.${claimedAt}`, select: 'suggestion_id,last_error',
            }, 'PATCH', { last_error: marker, updated_at: iso(clock()) });
            if (!Array.isArray(saved) || saved.length !== 1 || saved[0].last_error !== marker) throw new Error('alert_result_unconfirmed');
            await refresh(job.suggestion_id);
            if (marker.startsWith(`${ALERT_PREFIX}sent:`)) totals.alertsSent++;
            else { totals.alertsUnconfirmed++; console.error('[registration-airtable-retry] admin alert not confirmed', job.suggestion_id); }
          } catch { totals.alertsUnconfirmed++; console.error('[registration-airtable-retry] admin alert state unconfirmed', job.suggestion_id); }
        }));
      }
      const ok = totals.unconfirmed === 0 && totals.alertsUnconfirmed === 0;
      return json({ success: ok, ...totals }, ok ? 200 : 503);
    } catch { console.error('[registration-airtable-retry] batch unavailable'); return json({ success: false, ...totals }, 503); }
  };
}

Deno.serve(makeHandler((name) => Deno.env.get(name)));
