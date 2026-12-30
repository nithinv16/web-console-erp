/**
 * General ledger (20270106000000_general_ledger.sql): sync and reconcile a period, drill
 * into an account, explain exceptions, close / reopen a month, manual journals and
 * corrections. The ledger is derived from the documents; nothing here edits it directly.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';
import { newRequestId } from '@/lib/services/erp-rpc';
import { fetchAllRows } from '@/lib/utils/fetch-all';

const db = () => createClient() as any;
const num = (v: unknown) => Number(v) || 0;

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) {
    const e = commandError(error);
    e.message = e.message.replace(/^GL_[A-Z_]+:\s*/, '');
    throw e;
  }
  return data as T;
}

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';

export interface TbRow {
  account_id: string; code: string; name: string; type: AccountType; role: string | null;
  opening: number; debit: number; credit: number; closing: number;
}

export interface GlException {
  id: string; period: string; kind: string; ref_type: string; ref_id: string | null; ref_label: string | null;
  amount: number | null; message: string; blocking: boolean; explainable: boolean;
  status: 'open' | 'explained' | 'resolved'; explanation: string | null; assigned_to: string | null; explained_at: string | null;
}

export interface Reconciliation {
  from: string; to: string;
  trial_balance: TbRow[]; total_debit: number; total_credit: number;
  exceptions: GlException[]; blocking_open: number;
  periods: { period: string; status: 'open' | 'closed'; closed_at: string | null }[];
  mapping_reviewed_at: string | null;
  /** The month the books start from (earlier months were closed together), if set. */
  books_start: string | null;
  sync: Record<string, number>;
}

export const EXCEPTION_LABEL: Record<string, string> = {
  missing_posting: 'Not in the books',
  posting_repaired: 'Posting repaired',
  source_missing: 'Posting without a record',
  unbalanced_source: 'Document does not balance',
  unbalanced_journal: 'Journal does not balance',
  changed_after_close: 'Changed after close',
  missing_cost: 'Stock without cost',
  balance_drift: 'Bill balance drift',
  order_not_billed: 'Delivered, not billed',
  bank_difference: 'Bank difference',
  bank_unreconciled: 'Bank not reconciled',
  rep_shortage_open: 'Rep cash short',
  mapping_not_reviewed: 'Mapping not reviewed',
  receivables_mismatch: 'Receivables differ',
  payables_mismatch: 'Payables differ',
  posting_error: 'Could not post',
  inventory_value: 'Inventory value differs',
};

/** Where to look at the document behind a posting or exception. */
export function sourceLink(type: string, reference?: string | null): string | null {
  const q = reference ? `?search=${encodeURIComponent(reference)}` : '';
  switch (type) {
    case 'invoice': return `/erp/accounting/invoices${q}`;
    case 'payment': return '/erp/accounting/payments';
    case 'expense': case 'expense_payment': return '/erp/accounting/expenses';
    case 'stock': return '/erp/inventory/stock-movements';
    case 'claim_settlement': return '/erp/purchase/claims';
    case 'handover': case 'handover_event': case 'member': return '/erp/field/cash';
    case 'bank_statement': case 'bank_match': return '/erp/accounting/bank';
    case 'pos_cash': return '/pos';
    case 'payroll': return '/erp/hr/payroll';
    case 'product': return '/erp/inventory/products';
    default: return null;
  }
}

export const SOURCE_LABEL: Record<string, string> = {
  invoice: 'Bill', payment: 'Payment', expense: 'Expense', expense_payment: 'Expense paid', bank_match: 'Bank match', payroll: 'Salary', stock: 'Stock', claim_settlement: 'Claim', pos_cash: 'Counter cash',
  handover: 'Rep handover', handover_event: 'Rep shortage', reversal: 'Reversal', manual: 'Journal', correction: 'Correction',
};

/** The posting rules, for the accountant's review (mirrors the migration header). */
export const POSTING_MATRIX: { source: string; debit: string; credit: string }[] = [
  { source: 'Sales bill', debit: 'Trade receivables (customer): total', credit: 'Sales: taxable value; Output CGST / SGST / IGST / cess; Round off' },
  { source: 'Credit note', debit: 'Sales returns; Output GST', credit: 'Trade receivables (customer)' },
  { source: 'Purchase bill', debit: 'Goods received, not billed: taxable value; Input CGST / SGST / IGST / cess; Round off', credit: 'Trade payables (supplier)' },
  { source: 'Payment received', debit: 'Cash in hand (cash) or Bank and UPI (any other method)', credit: 'Trade receivables (customer)' },
  { source: 'Payment made', debit: 'Trade payables (supplier)', credit: 'Cash / Bank; a supplier credit note: Supplier claims and credits' },
  { source: 'Expense', debit: 'Expenses (without GST); Input GST on expenses', credit: 'Cash / Bank when paid that day, else Trade payables' },
  { source: 'Expense paid later', debit: 'Trade payables', credit: 'Cash / Bank, on the day it was paid' },
  { source: 'Cash matched to the bank', debit: 'Bank and UPI (cash deposited) / Cash in hand (cash withdrawn)', credit: 'Cash in hand / Bank and UPI' },
  { source: 'Stock received on a purchase order', debit: 'Inventory at the purchase rate', credit: 'Goods received, not billed' },
  { source: 'Stock sold (bill or app order)', debit: 'Cost of goods sold at the cost recorded on the movement', credit: 'Inventory' },
  { source: 'Stock returned by a customer or a cancelled bill', debit: 'Inventory at the cost it left at', credit: 'Cost of goods sold' },
  { source: 'Stock count up / down', debit: 'Inventory / Stock write-offs', credit: 'Stock gains / Inventory (at the average cost on hand)' },
  { source: 'Opening stock (stock in without a reference, and stock on hand when the books start)', debit: 'Inventory', credit: 'Opening balances' },
  { source: 'Supplier claim settled in money', debit: 'Cash / Bank (or Trade payables for credit on account)', credit: 'Supplier claims and credits' },
  { source: 'Counter refund / pay-in / payout', debit: 'Receivables / Cash / Owner\u2019s drawings', credit: 'Cash / Owner\u2019s capital / Cash' },
  { source: 'Rep cash short / over', debit: 'Rep cash shortages receivable / Cash', credit: 'Cash / Cash over' },
  { source: 'Rep shortage resolved', debit: 'Cash (paid), Salaries payable (deducted) or Cash shortages written off', credit: 'Rep cash shortages receivable' },
  { source: 'PF, ESI & TDS paid (expense category)', debit: 'Payroll deductions payable', credit: 'Cash / Bank' },
  { source: 'Batch received (from a supplier / without one)', debit: 'Inventory', credit: 'Goods received, not billed / Opening balances' },
  { source: 'Offline bill sold more than was on hand', debit: 'Inventory (the shortfall, at the average cost)', credit: 'Stock gains' },
  { source: 'Salary paid', debit: 'Salaries and wages: gross pay', credit: 'Cash / Bank: net pay; Payroll deductions payable: PF, ESI, professional tax, TDS; Salaries payable: other deductions' },
  { source: 'Debit note (goods returned to a supplier)', debit: 'Trade payables (supplier); Goods received, not billed: the stock going back', credit: 'Goods received, not billed: taxable value; Input GST; Inventory' },
];

function toRecon(r: any): Reconciliation {
  return {
    ...r,
    total_debit: num(r.total_debit), total_credit: num(r.total_credit), blocking_open: num(r.blocking_open),
    trial_balance: (r.trial_balance || []).map((a: any) => ({ ...a, opening: num(a.opening), debit: num(a.debit), credit: num(a.credit), closing: num(a.closing) })),
    exceptions: (r.exceptions || []).map((x: any) => ({ ...x, amount: x.amount == null ? null : num(x.amount) })),
    periods: r.periods || [], sync: r.sync || {},
  };
}

/**
 * Reconcile a period. The first time, a long history is brought into the books a batch
 * per call (the server answers `syncing` until it is done); this keeps calling, reporting
 * how many documents are left.
 */
export async function reconcile(sellerId: string, from: string, to: string,
                                onProgress?: (left: number) => void): Promise<Reconciliation> {
  for (let i = 0; i < 200; i++) {
    const r = await rpc<any>('erp_gl_reconcile', { p_seller_id: sellerId, p_from: from, p_to: to });
    if (!r?.syncing) return toRecon(r);
    onProgress?.(num(r.sync?.more));
  }
  throw new Error('The books are still being brought up to date. Try again in a minute.');
}

/** Close every month before `month` in one step (only before any month has been closed). */
export async function startBooks(sellerId: string, month: string, reason: string) {
  return rpc<{ books_start: string; months_closed: number; opening_stock: number }>('erp_gl_start_books', { p_seller_id: sellerId, p_month: month, p_reason: reason });
}

export interface LedgerLine {
  journal_id: string; date: string; source_type: string; source_id: string; version: number; status: string;
  reference: string | null; memo: string | null; debit: number; credit: number;
  party_type: string | null; party_id: string | null; party_name: string | null;
  reverses_journal_id: string | null; corrects_journal_id: string | null;
}

export async function accountLedger(sellerId: string, accountId: string, from: string, to: string, partyId: string | null = null) {
  const r = await rpc<any>('erp_gl_ledger', { p_seller_id: sellerId, p_account_id: accountId, p_from: from, p_to: to, p_party_id: partyId });
  return {
    opening: num(r.opening),
    lines: (r.lines || []).map((l: any) => ({ ...l, debit: num(l.debit), credit: num(l.credit) })) as LedgerLine[],
    parties: (r.parties || []).map((p: any) => ({ ...p, balance: num(p.balance) })) as { party_type: string; party_id: string; name: string | null; balance: number }[],
  };
}

export async function reviewMapping(sellerId: string, reviewedBy: string, note?: string) {
  return rpc('erp_gl_review_mapping', { p_seller_id: sellerId, p_reviewed_by: reviewedBy, p_note: note || null });
}

export async function explainException(sellerId: string, id: string, explanation: string | null, assignedTo?: string | null) {
  return rpc('erp_gl_explain_exception', { p_seller_id: sellerId, p_exception_id: id, p_explanation: explanation, p_assigned_to: assignedTo || null });
}

export async function closePeriod(sellerId: string, month: string, note?: string) {
  return rpc<{ period: string; status: string }>('erp_gl_close_period', { p_seller_id: sellerId, p_month: month, p_note: note || null });
}

export async function reopenPeriod(sellerId: string, month: string, reason: string) {
  return rpc<{ period: string; status: string }>('erp_gl_reopen_period', { p_seller_id: sellerId, p_month: month, p_reason: reason });
}

export interface JournalLineInput { account_id: string; debit?: number; credit?: number; memo?: string }

export async function postManualJournal(sellerId: string, date: string, memo: string, lines: JournalLineInput[], requestId = newRequestId('gl_manual')) {
  return rpc<{ journal_id: string }>('erp_gl_post_manual', { p_seller_id: sellerId, p_date: date, p_memo: memo, p_lines: lines, p_request_id: requestId });
}

export async function proposeCorrection(sellerId: string, journalId: string, reason: string, lines: JournalLineInput[]) {
  return rpc<{ correction_id: string }>('erp_gl_propose_correction', { p_seller_id: sellerId, p_journal_id: journalId, p_reason: reason, p_lines: lines });
}

export async function decideCorrection(sellerId: string, correctionId: string, approve: boolean, note?: string) {
  return rpc<{ status: string; journal_id: string | null }>('erp_gl_decide_correction', {
    p_seller_id: sellerId, p_correction_id: correctionId, p_approve: approve, p_note: note || null,
  });
}

export async function listAccounts(sellerId: string) {
  const { data, error } = await db().from('gl_accounts').select('id, code, name, type, role, is_active').eq('seller_id', sellerId).order('code');
  if (error) throw commandError(error);
  return (data || []) as { id: string; code: string; name: string; type: AccountType; role: string | null; is_active: boolean }[];
}

export async function saveAccount(sellerId: string, input: { id?: string | null; code: string; name: string; type: AccountType; active?: boolean }) {
  return rpc('erp_gl_save_account', { p_seller_id: sellerId, p_id: input.id ?? null, p_code: input.code, p_name: input.name, p_type: input.type, p_active: input.active ?? true });
}

export async function listCorrections(sellerId: string) {
  const { data, error } = await db().from('gl_corrections')
    .select('id, original_journal_id, status, reason, lines, journal_id, proposed_at, decided_at, original:gl_journals!gl_corrections_original_journal_id_fkey(reference, memo, journal_date)')
    .eq('seller_id', sellerId).order('proposed_at', { ascending: false }).limit(50);
  if (error) throw commandError(error);
  return data || [];
}

export async function periodHistory(sellerId: string) {
  const { data, error } = await db().from('gl_period_events').select('id, period, action, note, created_at').eq('seller_id', sellerId)
    .order('created_at', { ascending: false }).limit(30);
  if (error) throw commandError(error);
  return data || [];
}

/** Every ledger line in a range with its journal and source, for export. */
export async function exportLines(sellerId: string, from: string, to: string) {
  const journals = await fetchAllRows<any>(() => db().from('gl_journals')
    .select('id, journal_date, source_type, source_id, version, status, reference, memo, reverses_journal_id, corrects_journal_id, posted_at')
    .eq('seller_id', sellerId).gte('journal_date', from).lte('journal_date', to).order('journal_date'));
  const ids = journals.map((j) => j.id);
  const lines: any[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db().from('gl_lines').select('journal_id, debit, credit, party_type, party_id, account:gl_accounts(code, name)')
      .eq('seller_id', sellerId).in('journal_id', ids.slice(i, i + 200));
    if (error) throw commandError(error);
    lines.push(...(data || []));
  }
  const byId = new Map(journals.map((j) => [j.id, j]));
  return lines.map((l) => ({ ...byId.get(l.journal_id), ...l }));
}
