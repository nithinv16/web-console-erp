/**
 * Visits waiting on the rep's phone (F10): a visit is saved here first with its own id,
 * then sent. Sending again after a network failure is safe: the server treats the same
 * id as a replay. A visit the server turned into a conflict (shop reassigned, no location
 * when required, ...) is kept with the message until the rep dismisses it.
 *
 * A business refusal (bad input) is not retried for ever: it is kept as 'failed' with the
 * reason, so the rep can fix or drop it.
 */
import type { VisitPayload, VisitResult } from '@/lib/repositories/field-team';
import { KeyValueStore, browserStore, readJson, writeJson } from '@/lib/services/pos-counter/local-store';

export type QueuedState = 'pending' | 'sent' | 'conflict' | 'failed';

export interface QueuedVisit {
  payload: VisitPayload;
  customerName: string;
  state: QueuedState;
  attempts: number;
  lastTriedAt: string | null;
  message: string | null;
  visitId: string | null;
  conflictId: string | null;
}

export const visitQueueKey = (sellerId: string, memberId: string) => `dukaaon-rep-visits:v1:${sellerId}:${memberId}`;

export function listQueued(sellerId: string, memberId: string, store: KeyValueStore | null = browserStore()): QueuedVisit[] {
  const rows = readJson<unknown[]>(visitQueueKey(sellerId, memberId), [], store);
  return (Array.isArray(rows) ? rows : []).filter((r: any) => r?.payload?.client_visit_id) as QueuedVisit[];
}

function save(sellerId: string, memberId: string, rows: QueuedVisit[], store: KeyValueStore | null) {
  // Sent visits are on the server; keep only the last day of them for display.
  const cutoff = Date.now() - 24 * 3600 * 1000;
  const kept = rows.filter((r) => r.state !== 'sent' || new Date(r.lastTriedAt ?? r.payload.check_in_at).getTime() >= cutoff);
  if (!writeJson(visitQueueKey(sellerId, memberId), kept, store)) {
    throw new Error('Could not save the visit on this phone (storage full or disabled)');
  }
}

/** Save a visit on the phone before sending. The same id twice is one visit. */
export function enqueueVisit(sellerId: string, memberId: string, payload: VisitPayload, customerName: string,
                             store: KeyValueStore | null = browserStore()): QueuedVisit {
  const rows = listQueued(sellerId, memberId, store);
  const existing = rows.find((r) => r.payload.client_visit_id === payload.client_visit_id);
  if (existing) {
    // A check-out or outcome added later goes with the next send.
    existing.payload = { ...existing.payload, ...payload };
    if (existing.state === 'failed') existing.state = 'pending';
    save(sellerId, memberId, rows, store);
    return existing;
  }
  const row: QueuedVisit = { payload, customerName, state: 'pending', attempts: 0, lastTriedAt: null, message: null, visitId: null, conflictId: null };
  save(sellerId, memberId, [...rows, row], store);
  return row;
}

export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const message = error instanceof Error ? error.message : String((error as any)?.message ?? error ?? '');
  return /failed to fetch|network|load failed|timeout|offline|err_internet|connection/i.test(message);
}

/** Deadlock, serialization failure or timeout: the same send can succeed a moment later. */
export function isRetryableDbError(error: unknown): boolean {
  return ['40P01', '40001', '57014'].includes(String((error as any)?.code ?? ''));
}

/**
 * Send every pending visit, oldest first. Stops at the first network failure (the rest
 * would fail too). Returns the rows after sending.
 */
export async function flushVisits(
  sellerId: string,
  memberId: string,
  send: (payload: VisitPayload) => Promise<VisitResult>,
  store: KeyValueStore | null = browserStore(),
  now: () => Date = () => new Date()
): Promise<QueuedVisit[]> {
  const rows = listQueued(sellerId, memberId, store);
  const pending = rows.filter((r) => r.state === 'pending').sort((a, b) => a.payload.check_in_at.localeCompare(b.payload.check_in_at));
  for (const row of pending) {
    row.attempts += 1;
    row.lastTriedAt = now().toISOString();
    try {
      const r = await send(row.payload);
      if (r.conflict) {
        row.state = 'conflict';
        row.conflictId = r.conflict_id ?? null;
        row.message = r.status === 'accepted' ? 'Accepted by the supervisor' : r.status === 'rejected' ? 'Rejected by the supervisor' : r.message ?? 'Waiting for the supervisor';
      } else {
        row.state = 'sent';
        row.visitId = r.visit_id ?? null;
        row.message = null;
      }
    } catch (error) {
      if (isNetworkError(error) || isRetryableDbError(error)) {
        row.message = isNetworkError(error) ? 'Not sent yet: no connection' : 'Not sent yet: the office was busy, will retry';
        save(sellerId, memberId, rows, store);
        break;
      }
      row.state = 'failed';
      row.message = error instanceof Error ? error.message : 'The office refused this visit';
    }
    save(sellerId, memberId, rows, store);
  }
  return listQueued(sellerId, memberId, store);
}

export function dismissQueued(sellerId: string, memberId: string, clientVisitId: string, store: KeyValueStore | null = browserStore()) {
  save(sellerId, memberId, listQueued(sellerId, memberId, store).filter((r) => r.payload.client_visit_id !== clientVisitId || r.state === 'pending'), store);
}

export function pendingCount(rows: QueuedVisit[]): number {
  return rows.filter((r) => r.state === 'pending').length;
}
