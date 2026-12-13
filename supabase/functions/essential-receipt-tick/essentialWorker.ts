import { advance, nextAction, type State, type Event } from './essentialPublicationFlow.ts';

// Trusted server-side contracts only. An authenticated HTTP handler must not
// accept any State, Event, lease token, or evidence flag from its browser.
export type Lease = { state: State; token: string };
export interface EssentialStore {
  // Atomic claim. Expired claims must enter review, never be silently reclaimed.
  claim(requestId: string): Promise<Lease | null>;
  // Compare exact lease + version, persist state and event in one transaction.
  // For notification_plan, this transaction must also persist the outbox payload.
  complete(lease: Lease, next: State, event: Event): Promise<boolean>;
}
export interface EssentialAdapters {
  // Re-read and compare source, approval, consent and provider evidence. The
  // adapter must reconcile exact markers before any create or send, and must
  // return an uncertain event on ambiguous provider responses.
  perform(action: string, lease: Lease): Promise<Event>;
}
export type WorkerResult = 'idle' | 'advanced' | 'review' | 'lease_lost';
export async function runEssentialStep(store: EssentialStore, adapters: EssentialAdapters, requestId: string): Promise<WorkerResult> {
  const lease = await store.claim(requestId);
  if (!lease) return 'idle';
  const state = lease.state;
  const action = nextAction(state);
  if (!action) throw Error('store_claimed_terminal_state');
  let event: Event;
  let next: State;
  try {
    event = await adapters.perform(action, lease);
    // Reject invalid or out-of-order provider evidence, including public proof.
    next = advance(state, state.version, event);
  } catch {
    // Never replay a possibly executed provider action automatically.
    event = { kind: 'uncertain', reason: 'adapter_failed_or_evidence_invalid' };
    next = advance(state, state.version, event);
  }
  // If this write fails, preserve the lease. Expiry is reconciled as uncertain.
  // Do NOT call the provider again in this invocation.
  const saved = await store.complete(lease, next, event);
  return !saved ? 'lease_lost' : next.phase === 'review' ? 'review' : 'advanced';
}
