/**
 * Print jobs (F12.3): the sale is saved first, printing is queued after it.
 *
 * A print job is separate from the sale and the payment. It holds a copy of the saved
 * bill, so a reprint (printer out of paper, pop-up blocked, offline) prints the same
 * bill with the same number and never charges again. The browser cannot tell whether
 * paper came out, so a job stays "pending" until the cashier confirms it printed.
 * One job per bill: queueing the same bill again returns the existing job.
 */
import { KeyValueStore, browserStore, localId, readJson, writeJson } from './local-store';

export type PrintFormat = 'thermal' | 'a4';

export interface PrintJob<TInvoice = any, TCustomer = any> {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  total: number;
  format: PrintFormat;
  status: 'pending' | 'printed';
  attempts: number;
  createdAt: string;
  lastTriedAt: string | null;
  printedAt: string | null;
  /** Last failure seen by the counter (pop-up blocked), for the pending list. */
  lastError: string | null;
  invoice: TInvoice;
  customer: TCustomer | null;
}

const MAX_JOBS = 60;
const KEEP_PRINTED_MS = 2 * 24 * 60 * 60 * 1000;

export const printQueueKey = (sellerId: string, deviceId: string) => `dukaaon-pos-prints:v1:${sellerId}:${deviceId}`;

function load(sellerId: string, deviceId: string, store: KeyValueStore | null): PrintJob[] {
  const rows = readJson<unknown[]>(printQueueKey(sellerId, deviceId), [], store);
  return (Array.isArray(rows) ? rows : []).filter((r: any) => r && typeof r.id === 'string' && typeof r.invoiceId === 'string') as PrintJob[];
}

function save(sellerId: string, deviceId: string, jobs: PrintJob[], store: KeyValueStore | null, now: Date): void {
  const cutoff = now.getTime() - KEEP_PRINTED_MS;
  const kept = jobs.filter((j) => j.status === 'pending' || new Date(j.printedAt ?? j.createdAt).getTime() >= cutoff);
  // Over the cap: drop the oldest printed jobs first, pending ones only as a last resort.
  kept.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  while (kept.length > MAX_JOBS) {
    const oldestPrinted = kept.findIndex((j) => j.status === 'printed');
    kept.splice(oldestPrinted >= 0 ? oldestPrinted : 0, 1);
  }
  writeJson(printQueueKey(sellerId, deviceId), kept, store);
}

export function listPrintJobs(sellerId: string, deviceId: string, store: KeyValueStore | null = browserStore()): PrintJob[] {
  return load(sellerId, deviceId, store).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function pendingPrintJobs(sellerId: string, deviceId: string, store: KeyValueStore | null = browserStore()): PrintJob[] {
  return listPrintJobs(sellerId, deviceId, store).filter((j) => j.status === 'pending');
}

export function enqueuePrint<TInvoice extends { id: string; invoice_number: string; total_amount?: number }, TCustomer>(
  sellerId: string,
  deviceId: string,
  input: { invoice: TInvoice; customer: TCustomer | null; format: PrintFormat },
  store: KeyValueStore | null = browserStore(),
  now = new Date()
): PrintJob<TInvoice, TCustomer> {
  const jobs = load(sellerId, deviceId, store);
  const existing = jobs.find((j) => j.invoiceId === input.invoice.id);
  if (existing) return existing as PrintJob<TInvoice, TCustomer>;
  const job: PrintJob<TInvoice, TCustomer> = {
    id: localId('print'),
    invoiceId: input.invoice.id,
    invoiceNumber: input.invoice.invoice_number,
    total: Number(input.invoice.total_amount ?? 0),
    format: input.format,
    status: 'pending',
    attempts: 0,
    createdAt: now.toISOString(),
    lastTriedAt: null,
    printedAt: null,
    lastError: null,
    invoice: input.invoice,
    customer: input.customer,
  };
  save(sellerId, deviceId, [...jobs, job], store, now);
  return job;
}

function update(sellerId: string, deviceId: string, id: string, patch: (j: PrintJob) => PrintJob, store: KeyValueStore | null, now: Date): PrintJob | null {
  const jobs = load(sellerId, deviceId, store);
  let found: PrintJob | null = null;
  const next = jobs.map((j) => {
    if (j.id !== id) return j;
    found = patch(j);
    return found;
  });
  if (found) save(sellerId, deviceId, next, store, now);
  return found;
}

/** Record one attempt to print. `opened` is whether the print window opened at all. */
export function recordPrintAttempt(sellerId: string, deviceId: string, id: string, opened: boolean, format?: PrintFormat,
                                   store: KeyValueStore | null = browserStore(), now = new Date()): PrintJob | null {
  return update(sellerId, deviceId, id, (j) => ({
    ...j,
    format: format ?? j.format,
    attempts: j.attempts + 1,
    lastTriedAt: now.toISOString(),
    lastError: opened ? null : 'The print window did not open (pop-ups blocked?)',
  }), store, now);
}

export function markPrinted(sellerId: string, deviceId: string, id: string, store: KeyValueStore | null = browserStore(), now = new Date()): PrintJob | null {
  return update(sellerId, deviceId, id, (j) => ({ ...j, status: 'printed', printedAt: now.toISOString(), lastError: null }), store, now);
}

/** A printed bill needs printing again (a copy for the customer): back to pending. */
export function markPending(sellerId: string, deviceId: string, id: string, store: KeyValueStore | null = browserStore(), now = new Date()): PrintJob | null {
  return update(sellerId, deviceId, id, (j) => ({ ...j, status: 'pending', printedAt: null }), store, now);
}
