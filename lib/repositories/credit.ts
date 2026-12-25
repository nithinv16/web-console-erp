/**
 * Customer credit terms, exposure, exceptions and receipts
 * (20261226000000_credit_limits_and_receipts.sql). Every write goes through a
 * SECURITY DEFINER command; reads are seller-scoped.
 */
import { createClient } from '@/lib/supabase';
import { newRequestId } from '@/lib/services/erp-rpc';
import { commandError } from '@/lib/repositories/erp-modules';
import { fetchAllRows } from '@/lib/utils/fetch-all';

const db = () => createClient() as any;

export interface CustomerExposure {
  customer_id: string;
  credit_limit: number | null;
  credit_days: number | null;
  credit_hold: boolean;
  overdue_block_days: number | null;
  invoiced_outstanding: number;
  committed_orders: number;
  exposure: number;
  approved_extra: number;
  available: number | null;
  overdue_amount: number;
  oldest_overdue_days: number;
  blocked_reason: 'hold' | 'overdue' | 'limit' | null;
}

const toExposure = (e: any): CustomerExposure => ({
  ...e,
  credit_limit: e.credit_limit == null ? null : Number(e.credit_limit),
  invoiced_outstanding: Number(e.invoiced_outstanding) || 0,
  committed_orders: Number(e.committed_orders) || 0,
  exposure: Number(e.exposure) || 0,
  approved_extra: Number(e.approved_extra) || 0,
  available: e.available == null ? null : Number(e.available),
  overdue_amount: Number(e.overdue_amount) || 0,
  oldest_overdue_days: Number(e.oldest_overdue_days) || 0,
});

export async function getCustomerExposure(sellerId: string, customerId: string): Promise<CustomerExposure> {
  const { data, error } = await db().rpc('erp_customer_exposure', { p_seller_id: sellerId, p_customer_id: customerId });
  if (error) throw commandError(error);
  return toExposure(data);
}

export async function setCustomerCredit(sellerId: string, customerId: string, terms: {
  creditLimit: number | null; creditDays: number | null; creditHold: boolean; overdueBlockDays: number | null;
}): Promise<CustomerExposure> {
  const { data, error } = await db().rpc('erp_set_customer_credit', {
    p_seller_id: sellerId, p_customer_id: customerId, p_credit_limit: terms.creditLimit,
    p_credit_days: terms.creditDays, p_credit_hold: terms.creditHold, p_overdue_block_days: terms.overdueBlockDays,
  });
  if (error) throw commandError(error);
  return toExposure(data);
}

export async function approveCustomerCredit(sellerId: string, customerId: string, extraAmount: number, reason: string) {
  const { data, error } = await db().rpc('erp_approve_customer_credit', {
    p_seller_id: sellerId, p_customer_id: customerId, p_extra_amount: extraAmount, p_reason: reason,
  });
  if (error) throw commandError(error);
  return data;
}

export interface OpenInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  total_amount: number;
  balance: number;
}

/** The customer's sales bills with something still due, oldest due first. */
export async function listOpenInvoices(sellerId: string, customerId: string): Promise<OpenInvoice[]> {
  const rows = await fetchAllRows<any>(() => db()
    .from('invoices')
    .select('id, invoice_number, invoice_date, due_date, total_amount, paid_amount, credited_amount, status')
    .eq('seller_id', sellerId).eq('customer_id', customerId).eq('invoice_type', 'sales')
    .is('reverses_invoice_id', null).not('status', 'in', '(draft,cancelled)')
    .order('invoice_date').order('id'));
  return rows
    .map((r: any) => ({
      id: r.id, invoice_number: r.invoice_number, invoice_date: r.invoice_date, due_date: r.due_date,
      total_amount: Number(r.total_amount) || 0,
      balance: Math.round(((Number(r.total_amount) || 0) - (Number(r.paid_amount) || 0) - (Number(r.credited_amount) || 0)) * 100) / 100,
    }))
    .filter((r) => r.balance > 0.004)
    .sort((a, b) => (a.due_date || a.invoice_date).localeCompare(b.due_date || b.invoice_date)
      || a.invoice_date.localeCompare(b.invoice_date) || a.invoice_number.localeCompare(b.invoice_number));
}

/** Same rule as erp_record_receipt: oldest due first. */
export function allocateOldestFirst(invoices: OpenInvoice[], amount: number): Map<string, number> {
  const out = new Map<string, number>();
  let left = Math.round(amount * 100) / 100;
  for (const inv of invoices) {
    if (left <= 0) break;
    const take = Math.min(left, inv.balance);
    out.set(inv.id, Math.round(take * 100) / 100);
    left = Math.round((left - take) * 100) / 100;
  }
  return out;
}

export interface ReceiptResult {
  receipt_id: string;
  receipt_number: string;
  amount: number;
  payment_date: string;
  allocations: { invoice_id: string; invoice_number: string; amount: number; balance_after: number }[];
}

export async function recordReceipt(input: {
  sellerId: string; customerId: string; amount: number; method: string; date: string;
  reference?: string | null; notes?: string | null;
  allocations?: { invoice_id: string; amount: number }[] | null;
  requestId?: string;
}): Promise<ReceiptResult> {
  const { data, error } = await db().rpc('erp_record_receipt', {
    p_seller_id: input.sellerId, p_customer_id: input.customerId, p_amount: input.amount,
    p_payment_method: input.method, p_payment_date: input.date, p_reference: input.reference || null,
    p_notes: input.notes || null, p_allocations: input.allocations && input.allocations.length ? input.allocations : null,
    p_created_by: input.sellerId, p_request_id: input.requestId ?? newRequestId('record_receipt'),
  });
  if (error) throw commandError(error);
  return data as ReceiptResult;
}

export async function reverseReceipt(sellerId: string, receiptId: string, reason: string) {
  const { data, error } = await db().rpc('erp_reverse_receipt', { p_seller_id: sellerId, p_receipt_id: receiptId, p_reason: reason });
  if (error) throw commandError(error);
  return data;
}

export interface ReceiptRow {
  id: string;
  receipt_number: string;
  customer_id: string;
  customer_name: string;
  amount: number;
  payment_method: string | null;
  payment_date: string;
  reference_number: string | null;
  status: 'completed' | 'reversed';
  reversal_reason: string | null;
  parts: { invoice_number: string; amount: number; status: string }[];
}

export async function listReceipts(sellerId: string): Promise<ReceiptRow[]> {
  const rows = await fetchAllRows<any>(() => db()
    .from('customer_receipts')
    .select('id, receipt_number, customer_id, amount, payment_method, payment_date, reference_number, status, reversal_reason, customer:customers(business_name), parts:payments(amount, status, invoice:invoices(invoice_number))')
    .eq('seller_id', sellerId)
    .order('payment_date', { ascending: false }).order('id'));
  return rows.map((r: any) => ({
    id: r.id, receipt_number: r.receipt_number, customer_id: r.customer_id,
    customer_name: r.customer?.business_name || '—', amount: Number(r.amount) || 0,
    payment_method: r.payment_method, payment_date: r.payment_date, reference_number: r.reference_number,
    status: r.status, reversal_reason: r.reversal_reason,
    parts: (r.parts || []).map((p: any) => ({ invoice_number: p.invoice?.invoice_number || '—', amount: Number(p.amount) || 0, status: p.status })),
  }));
}

/** The server's credit refusals, for a clear message and the right next step. */
export function parseCreditError(message: string): { kind: 'limit' | 'hold' | 'overdue'; text: string; overBy: number | null } | null {
  const m = /CREDIT_(LIMIT|HOLD|OVERDUE):\s*([\s\S]*)$/.exec(message || '');
  if (!m) return null;
  const kind = m[1] === 'LIMIT' ? 'limit' : m[1] === 'HOLD' ? 'hold' : 'overdue';
  const text = m[2].split('\nCONTEXT:')[0].trim();
  const over = /\(Rs ([\d.]+) over\)/.exec(text);
  return { kind, text, overBy: over ? Number(over[1]) : null };
}
