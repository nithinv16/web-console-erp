/**
 * Statements, ageing, promises / disputes and payment reminders
 * (20261227000000_statements_and_reminders.sql). Writes go through the commands; the
 * WhatsApp send is done by the payment-reminders edge function.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';
import { fetchAllRows } from '@/lib/utils/fetch-all';

const db = () => createClient() as any;

export interface StatementLine {
  date: string;
  kind: 'bill' | 'credit_note' | 'payment';
  reference: string;
  document_id: string;
  debit: number;
  credit: number;
  balance: number;
}
export interface Statement {
  customer: { id: string; name: string; phone: string | null; gstin: string | null; address: any };
  from: string;
  to: string;
  opening_balance: number;
  total_billed: number;
  total_received: number;
  total_credited: number;
  closing_balance: number;
  lines: StatementLine[];
}

export async function fetchStatement(sellerId: string, customerId: string, from: string, to: string): Promise<Statement> {
  const { data, error } = await db().rpc('erp_customer_statement', {
    p_seller_id: sellerId, p_customer_id: customerId, p_from: from, p_to: to,
  });
  if (error) throw commandError(error);
  const s = data as any;
  const num = (v: unknown) => Number(v) || 0;
  return {
    ...s,
    opening_balance: num(s.opening_balance), total_billed: num(s.total_billed), total_received: num(s.total_received),
    total_credited: num(s.total_credited), closing_balance: num(s.closing_balance),
    lines: (s.lines || []).map((l: any) => ({ ...l, debit: num(l.debit), credit: num(l.credit), balance: num(l.balance) })),
  };
}

export interface AgeingRow {
  customer_id: string;
  customer_name: string;
  phone: string | null;
  bills: number;
  total: number;
  not_due: number;
  d1_30: number;
  d31_60: number;
  d61_90: number;
  d90_plus: number;
  oldest_days: number;
  promise_date: string | null;
  promise_broken: boolean;
  disputed: boolean;
  opted_out: boolean;
  last_reminder_at: string | null;
  last_reminder_status: string | null;
}

export async function fetchAgeing(sellerId: string): Promise<AgeingRow[]> {
  const rows = await fetchAllRows<any>(() => db().rpc('erp_receivables_ageing', { p_seller_id: sellerId })
    .order('customer_name').order('customer_id'));
  return rows.map((r: any) => ({
    ...r,
    total: Number(r.total) || 0, not_due: Number(r.not_due) || 0, d1_30: Number(r.d1_30) || 0,
    d31_60: Number(r.d31_60) || 0, d61_90: Number(r.d61_90) || 0, d90_plus: Number(r.d90_plus) || 0,
    oldest_days: Number(r.oldest_days) || 0,
  }));
}

export async function saveCollectionNote(sellerId: string, customerId: string, input: {
  kind: 'promise' | 'dispute' | 'note'; note?: string | null; amount?: number | null; promiseDate?: string | null;
}) {
  const { data, error } = await db().rpc('erp_save_collection_note', {
    p_seller_id: sellerId, p_customer_id: customerId, p_kind: input.kind, p_note: input.note ?? null,
    p_amount: input.amount ?? null, p_promise_date: input.promiseDate ?? null, p_invoice_id: null,
  });
  if (error) throw commandError(error);
  return data;
}

export async function closeCollectionNote(sellerId: string, noteId: string, status: 'kept' | 'broken' | 'resolved') {
  const { error } = await db().rpc('erp_close_collection_note', { p_seller_id: sellerId, p_note_id: noteId, p_status: status });
  if (error) throw commandError(error);
}

export interface CollectionNote {
  id: string; kind: 'promise' | 'dispute' | 'note'; amount: number | null; promise_date: string | null;
  note: string | null; status: string; created_at: string;
}
export async function listCollectionNotes(sellerId: string, customerId: string): Promise<CollectionNote[]> {
  const { data, error } = await db().from('customer_collection_notes')
    .select('id, kind, amount, promise_date, note, status, created_at')
    .eq('seller_id', sellerId).eq('customer_id', customerId)
    .order('created_at', { ascending: false }).limit(50);
  if (error) throw commandError(error);
  return data || [];
}

export interface ReminderSettings { enabled: boolean; after_due_days: number[]; before_due_days: number | null; min_amount: number }
export async function getReminderSettings(sellerId: string): Promise<ReminderSettings> {
  const { data, error } = await db().from('seller_reminder_settings').select('*').eq('seller_id', sellerId).maybeSingle();
  if (error) throw commandError(error);
  return data
    ? { enabled: !!data.enabled, after_due_days: data.after_due_days || [], before_due_days: data.before_due_days, min_amount: Number(data.min_amount) || 1 }
    : { enabled: false, after_due_days: [1, 7, 15, 30], before_due_days: null, min_amount: 1 };
}
export async function saveReminderSettings(sellerId: string, s: ReminderSettings) {
  const { error } = await db().rpc('erp_save_reminder_settings', {
    p_seller_id: sellerId, p_enabled: s.enabled, p_after_due_days: s.after_due_days,
    p_before_due_days: s.before_due_days, p_min_amount: s.min_amount,
  });
  if (error) throw commandError(error);
}

export async function setReminderOptOut(sellerId: string, customerId: string, optOut: boolean) {
  const { error } = await db().rpc('erp_set_reminder_opt_out', { p_seller_id: sellerId, p_customer_id: customerId, p_opt_out: optOut });
  if (error) throw commandError(error);
}

/**
 * Queue a WhatsApp reminder and ask the sender to send this seller's queue now.
 * Returns what happened; the reminder may wait (quiet hours, template not approved).
 */
export async function sendReminderNow(sellerId: string, customerId: string): Promise<{ queued: boolean; message: string }> {
  const { error } = await db().rpc('erp_queue_payment_reminder', { p_seller_id: sellerId, p_customer_id: customerId });
  if (error) throw commandError({ message: String(error.message || '').replace(/^.*REMINDER_BLOCKED:\s*/, '') });
  try {
    const { data, error: fnError } = await db().functions.invoke('payment-reminders', { body: { limit: 20 } });
    if (fnError) return { queued: true, message: 'Reminder queued. It will be sent by the next scheduled run.' };
    if (data?.waiting) return { queued: true, message: `Reminder queued. ${data.waiting}` };
    if (Number(data?.sent) > 0) return { queued: true, message: 'Reminder sent on WhatsApp.' };
    if (Number(data?.failed) > 0) return { queued: true, message: 'WhatsApp did not accept the message. See Reminders for the reason.' };
    if (Number(data?.unknown) > 0) return { queued: true, message: 'No answer from WhatsApp; check the reminder status before sending again.' };
    return { queued: true, message: 'Reminder checked: see Reminders for its status.' };
  } catch {
    return { queued: true, message: 'Reminder queued. It will be sent by the next scheduled run.' };
  }
}

export interface ReminderRow {
  id: string; customer_id: string; customer_name: string; trigger: string; status: string; reason: string | null;
  amount_due: number | null; queued_at: string; sent_at: string | null;
}
export async function listReminders(sellerId: string, limit = 100): Promise<ReminderRow[]> {
  const { data, error } = await db().from('payment_reminders')
    .select('id, customer_id, trigger, status, reason, amount_due, queued_at, sent_at, customer:customers(business_name)')
    .eq('seller_id', sellerId).order('queued_at', { ascending: false }).limit(limit);
  if (error) throw commandError(error);
  return (data || []).map((r: any) => ({ ...r, customer_name: r.customer?.business_name || '—', amount_due: r.amount_due == null ? null : Number(r.amount_due) }));
}

/** The seller's own WhatsApp (wa.me) with the balance message prefilled. */
export function whatsappShareLink(phone: string | null, text: string): string {
  const d = String(phone || '').replace(/\D/g, '');
  const to = d.length === 10 ? `91${d}` : d.length === 12 && d.startsWith('91') ? d : '';
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
