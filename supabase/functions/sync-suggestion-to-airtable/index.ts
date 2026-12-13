import 'jsr:@supabase/functions-js@2.4.4/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import {
  buildAirtableFields,
  type SuggestionRow,
} from '../_shared/airtableSuggestion.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RECORD = /^rec[a-zA-Z0-9]{14}$/;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return json({ success: false, error: 'Method not allowed' }, 405);
  }

  try {
    const airtableToken = Deno.env.get('AIRTABLE_TOKEN');
    const airtableBaseId = Deno.env.get('AIRTABLE_BASE_ID');
    const airtableTableName = Deno.env.get('AIRTABLE_TABLE_NAME') || "Demande d'inscription";
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!airtableToken || !airtableBaseId || !supabaseUrl || !serviceRoleKey) {
      console.error('[sync-suggestion-to-airtable] Missing environment variables');
      return json({ success: false, error: 'Server configuration error' }, 500);
    }

    const body = await request.json() as { id?: unknown; record?: { id?: unknown }; background_retry?: unknown; delivery_token?: unknown };
    const background = body.background_retry === true;
    if (background && (request.headers.get('authorization') !== `Bearer ${serviceRoleKey}` || typeof body.delivery_token !== 'string' || !UUID.test(body.delivery_token))) {
      return json({ success: false, error: 'Background retry forbidden' }, 403);
    }
    const suggestionId = String(body.id ?? body.record?.id ?? '').trim();
    if (!UUID.test(suggestionId)) {
      return json({ success: false, error: 'Missing or invalid suggestion id' }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Durable jobs use the same lease for initial delivery, manual retry and
    // scheduled retry. Legacy non-registration callers keep their original path.
    const job = await supabase.from('dalil_registration_integration_jobs')
      .select('status,lease_token,lease_expires_at')
      .eq('suggestion_id', suggestionId).eq('channel', 'airtable').maybeSingle();
    if (job.error) return json({ success: false, error: 'Delivery state unavailable' }, 503);
    if (job.data || background) {
      if (request.headers.get('authorization') !== `Bearer ${serviceRoleKey}` ||
          typeof body.delivery_token !== 'string' || !UUID.test(body.delivery_token)) {
        return json({ success: false, error: 'Delivery lease required' }, 403);
      }
      const remaining = Date.parse(job.data?.lease_expires_at || '') - Date.now();
      if (!job.data || job.data.status !== 'running' || job.data.lease_token !== body.delivery_token ||
          !Number.isFinite(remaining) || remaining < (background ? 50_000 : 15_000)) {
        return json({ success: false, error: 'Delivery lease unavailable' }, 409);
      }
    }

    const fetched = await supabase
      .from('suggestions_entreprises')
      .select('*')
      .eq('id', suggestionId)
      .single();

    if (fetched.error || !fetched.data) {
      console.error('[sync-suggestion-to-airtable] Suggestion lookup failed', fetched.error);
      return json({ success: false, error: 'Suggestion not found' }, 404);
    }

    const record = fetched.data as SuggestionRow;
    if (record.synced_to_airtable && record.airtable_record_id && RECORD.test(record.airtable_record_id)) {
      return json({ success: true, skipped: true, airtable_record_id: record.airtable_record_id }, 200);
    }

    const airtableUrl = `https://api.airtable.com/v0/${airtableBaseId}/${encodeURIComponent(airtableTableName)}`;
    const existing = await findExistingAirtableRecord(airtableUrl, airtableToken, record.id, background ? 20_000 : job.data ? 4_000 : 10_000);
    if (!existing.ok) {
      console.error('[sync-suggestion-to-airtable] Idempotency lookup failed', existing.error);
      return json({ success: false, error: 'Airtable lookup failed' }, 502);
    }

    if (existing.id) {
      const updateError = await markSynced(supabase, record.id, existing.id);
      if (updateError) {
        console.error('[sync-suggestion-to-airtable] Existing Airtable record found but sync flag update failed', updateError);
        return json({ success: false, error: 'Supabase status update failed' }, 500);
      }
      return json({ success: true, skipped: true, airtable_record_id: existing.id }, 200);
    }

    // Do not create a replacement if a previous Airtable link is present.
    if (record.airtable_record_id) {
      return json({ success: false, error: 'Existing Airtable link needs review' }, 409);
    }

    const airtablePayload = {
      records: [{ fields: buildAirtableFields(record) }],
      typecast: true,
    };

    const { response: airtableResponse, result: airtableResult } = await fetchWithTimeout(airtableUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${airtableToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(airtablePayload),
    }, background ? 15_000 : job.data ? 5_000 : 15_000);
    if (!airtableResponse.ok) {
      console.error('[sync-suggestion-to-airtable] Airtable create failed', airtableResponse.status);
      return json({ success: false, error: 'Airtable sync failed' }, 502);
    }

    const created = (airtableResult as { records?: Array<{ id?: unknown }> } | null)?.records;
    const airtableRecordId = Array.isArray(created) && created.length === 1 ? created[0]?.id : null;
    if (typeof airtableRecordId !== 'string' || !RECORD.test(airtableRecordId)) {
      console.error('[sync-suggestion-to-airtable] Airtable response has no record id');
      return json({ success: false, error: 'Invalid Airtable response' }, 502);
    }

    const updateError = await markSynced(supabase, record.id, airtableRecordId);
    if (updateError) {
      console.error('[sync-suggestion-to-airtable] Supabase sync flag update failed', updateError);
      return json(
        {
          success: false,
          error: 'Airtable record created but Supabase status update failed',
          airtable_record_id: airtableRecordId,
        },
        500,
      );
    }

    return json({ success: true, airtable_record_id: airtableRecordId }, 200);
  } catch (error) {
    console.error('[sync-suggestion-to-airtable] Unexpected error', error);
    return json({ success: false, error: 'Unexpected sync error' }, 500);
  }
});

type AirtableLookupResult =
  | { ok: true; id: string | null }
  | { ok: false; error: string };

async function findExistingAirtableRecord(
  tableUrl: string,
  token: string,
  suggestionId: string,
  timeoutMs: number,
): Promise<AirtableLookupResult> {
  // Retain the original marker even when an administrator appends notes.
  const formula = `FIND("ID Supabase: ${suggestionId}", {Notes internes})`;
  const lookupUrl = `${tableUrl}?maxRecords=2&filterByFormula=${encodeURIComponent(formula)}`;

  try {
    const { response, result } = await fetchWithTimeout(lookupUrl, {
      headers: { Authorization: `Bearer ${token}` },
    }, timeoutMs);
    if (!response.ok) return { ok: false, error: `airtable_lookup_http_${response.status}` };
    const body = result as { records?: Array<{ id?: unknown }>; offset?: unknown } | null;
    if (!body || !Array.isArray(body.records) || body.offset || body.records.length > 1) {
      return { ok: false, error: 'airtable_lookup_ambiguous_or_invalid' };
    }
    if (!body.records.length) return { ok: true, id: null };
    const id = body.records[0]?.id;
    if (typeof id !== 'string' || !RECORD.test(id)) return { ok: false, error: 'airtable_lookup_invalid_record' };
    return { ok: true, id };
  } catch {
    return { ok: false, error: 'airtable_lookup_unconfirmed' };
  }
}

async function markSynced(
  supabase: ReturnType<typeof createClient>,
  suggestionId: string,
  airtableRecordId: string,
): Promise<unknown | null> {
  const result = await supabase
    .from('suggestions_entreprises')
    .update({
      synced_to_airtable: true,
      synced_at: new Date().toISOString(),
      airtable_record_id: airtableRecordId,
    })
    .eq('id', suggestionId)
    .or(`airtable_record_id.is.null,airtable_record_id.eq.${airtableRecordId}`)
    .select('id').maybeSingle();
  return result.error || (result.data ? null : 'airtable_link_conflict');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<{ response: Response; result: unknown }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const result = await safeJson(response);
    return { response, result };
  } finally {
    clearTimeout(timeout);
  }
}

async function safeJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text.slice(0, 1000) };
  }
}

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
