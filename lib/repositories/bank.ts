/**
 * Bank reconciliation (20261229000000_bank_reconciliation.sql). Reads go to the tables
 * (seller-only RLS plus an explicit seller filter); every change is a command.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';
import { newRequestId } from '@/lib/services/erp-rpc';
import { fetchAllRows } from '@/lib/utils/fetch-all';
import type { ParsedRow } from '@/lib/services/bank/statement-parser';

const db = () => createClient() as any;
const num = (v: unknown) => Number(v) || 0;

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) {
    const e = commandError(error);
    e.message = e.message.replace(/^BANK_[A-Z_]+:\s*/, '');
    throw e;
  }
  return data as T;
}

export interface BankAccount {
  id: string;
  name: string;
  bank_name: string | null;
  account_last4: string | null;
  ifsc: string | null;
  is_active: boolean;
}

export interface BankStatement {
  id: string;
  bank_account_id: string;
  file_name: string | null;
  period_from: string | null;
  period_to: string | null;
  opening_balance: number;
  closing_balance: number;
  status: 'open' | 'closed';
  rows_imported: number;
  rows_skipped: number;
  closed_at: string | null;
  close_note: string | null;
  created_at: string;
}

export interface StatementSummary {
  opening: number;
  money_in: number;
  money_out: number;
  expected_closing: number;
  closing: number;
  difference: number;
  lines: number;
  matched: number;
  part_matched: number;
  unmatched: number;
  unmatched_amount: number;
  outstanding: number;
  excluded: number;
  possible_duplicates: number;
  fees: number;
  status: 'open' | 'closed';
}

export interface BankLine {
  id: string;
  line_no: number;
  txn_date: string;
  description: string;
  reference: string | null;
  amount: number;
  balance: number | null;
  possible_duplicate: boolean;
  review: 'none' | 'outstanding' | 'excluded';
  review_reason: string | null;
  next_review_date: string | null;
  added_manually: boolean;
  /** Signed, like amount. */
  matched: number;
  remaining: number;
}

export type BookType = 'receipt' | 'payment' | 'expense' | 'claim_cash';
export interface BookEntry {
  book_type: BookType;
  book_id: string;
  entry_date: string;
  amount: number;
  remaining: number;
  number: string | null;
  reference: string | null;
  party: string | null;
  method: string | null;
}

export interface Suggestion {
  line_id: string;
  book_type: BookType;
  book_id: string;
  kind: 'reference' | 'amount_date';
  days_apart: number;
  sure: boolean;
}

export interface MatchGroup {
  id: string;
  status: 'active' | 'unmatched';
  fee_amount: number;
  note: string | null;
  created_at: string;
  unmatched_at: string | null;
  unmatch_reason: string | null;
  items: { line_id: string | null; book_type: BookType | null; book_id: string | null; amount: number }[];
}

export const BOOK_LABEL: Record<BookType, string> = {
  receipt: 'Receipt', payment: 'Payment', expense: 'Expense', claim_cash: 'Supplier claim',
};

export const keyOf = (e: { book_type: string; book_id: string }) => `${e.book_type}:${e.book_id}`;

export async function listAccounts(sellerId: string): Promise<BankAccount[]> {
  const { data, error } = await db().from('bank_accounts').select('id, name, bank_name, account_last4, ifsc, is_active')
    .eq('seller_id', sellerId).order('name');
  if (error) throw commandError(error);
  return data || [];
}

export function saveAccount(sellerId: string, a: Partial<BankAccount> & { name: string }) {
  return rpc<{ bank_account_id: string }>('erp_save_bank_account', {
    p_seller_id: sellerId, p_id: a.id ?? null, p_name: a.name, p_bank_name: a.bank_name ?? null,
    p_account_last4: a.account_last4 ?? null, p_ifsc: a.ifsc ?? null, p_is_active: a.is_active ?? true,
  });
}

const mapStatement = (s: any): BankStatement => ({
  ...s, opening_balance: num(s.opening_balance), closing_balance: num(s.closing_balance),
  rows_imported: num(s.rows_imported), rows_skipped: num(s.rows_skipped),
});

export async function listStatements(sellerId: string, accountId: string): Promise<BankStatement[]> {
  const { data, error } = await db().from('bank_statements').select('*')
    .eq('seller_id', sellerId).eq('bank_account_id', accountId).order('period_from', { ascending: false });
  if (error) throw commandError(error);
  return (data || []).map(mapStatement);
}

export async function getStatement(sellerId: string, id: string): Promise<(BankStatement & { account: BankAccount | null }) | null> {
  const { data, error } = await db().from('bank_statements')
    .select('*, account:bank_accounts(id, name, bank_name, account_last4, ifsc, is_active)')
    .eq('seller_id', sellerId).eq('id', id).maybeSingle();
  if (error) throw commandError(error);
  return data ? { ...mapStatement(data), account: data.account ?? null } : null;
}

export async function statementSummary(sellerId: string, id: string): Promise<StatementSummary> {
  const s = await rpc<any>('erp_bank_statement_summary', { p_seller_id: sellerId, p_statement_id: id });
  const out: any = {};
  for (const [k, v] of Object.entries(s || {})) out[k] = k === 'status' ? v : num(v);
  return out as StatementSummary;
}

export async function listGroups(sellerId: string, statementId: string): Promise<MatchGroup[]> {
  const { data, error } = await db().from('bank_match_groups')
    .select('id, status, fee_amount, note, created_at, unmatched_at, unmatch_reason, items:bank_match_items(line_id, book_type, book_id, amount)')
    .eq('seller_id', sellerId).eq('statement_id', statementId).order('created_at', { ascending: false });
  if (error) throw commandError(error);
  return (data || []).map((g: any) => ({
    ...g, fee_amount: num(g.fee_amount), items: (g.items || []).map((i: any) => ({ ...i, amount: num(i.amount) })),
  }));
}

/** Lines of a statement with what is matched (from the active match groups). */
export async function listLines(sellerId: string, statementId: string, groups: MatchGroup[]): Promise<BankLine[]> {
  const rows = await fetchAllRows<any>(() => db().from('bank_statement_lines')
    .select('id, line_no, txn_date, description, reference, amount, balance, possible_duplicate, review, review_reason, next_review_date, added_manually')
    .eq('seller_id', sellerId).eq('statement_id', statementId).order('line_no').order('id'));
  const matched = new Map<string, number>();
  for (const g of groups) {
    if (g.status !== 'active') continue;
    for (const i of g.items) if (i.line_id) matched.set(i.line_id, round2((matched.get(i.line_id) || 0) + i.amount));
  }
  return rows.map((l) => {
    const amount = num(l.amount);
    const m = matched.get(l.id) || 0;
    return { ...l, amount, balance: l.balance == null ? null : num(l.balance), matched: m, remaining: round2(amount - m) };
  });
}

export async function openBookEntries(sellerId: string, from: string | null, to: string | null): Promise<BookEntry[]> {
  const rows = await rpc<any[]>('erp_bank_open_book_entries', { p_seller_id: sellerId, p_from: from, p_to: to });
  return (rows || []).map((r) => ({ ...r, amount: num(r.amount), remaining: num(r.remaining) }));
}

/** Book entries by key, including matched ones (for showing what a match contains). */
export async function bookEntriesByKey(sellerId: string, keys: string[]): Promise<Record<string, { number: string | null; party: string | null }>> {
  const by: Record<string, string[]> = {};
  for (const k of keys) { const [t, id] = k.split(':'); (by[t] ||= []).push(id); }
  const out: Record<string, { number: string | null; party: string | null }> = {};
  const q = async (type: string, table: string, cols: string, numberOf: (r: any) => string | null, partyOf: (r: any) => string | null) => {
    if (!by[type]?.length) return;
    const { data } = await db().from(table).select(cols).eq('seller_id', sellerId).in('id', by[type]);
    for (const r of data || []) out[`${type}:${r.id}`] = { number: numberOf(r), party: partyOf(r) };
  };
  await Promise.all([
    q('receipt', 'customer_receipts', 'id, receipt_number, customer:customers(business_name)', (r) => r.receipt_number, (r) => r.customer?.business_name ?? null),
    q('payment', 'payments', 'id, payment_number, customer:customers(business_name), supplier:suppliers(name)', (r) => r.payment_number, (r) => r.customer?.business_name ?? r.supplier?.name ?? null),
    q('expense', 'expenses', 'id, expense_number, category, vendor_name', (r) => r.expense_number, (r) => r.vendor_name ?? r.category),
    q('claim_cash', 'supplier_claim_settlements', 'id, reference, claim:supplier_claims(claim_number)', (r) => r.claim?.claim_number ?? null, (r) => r.reference),
  ]);
  return out;
}

export async function suggestions(sellerId: string, statementId: string): Promise<Suggestion[]> {
  const rows = await rpc<any[]>('erp_bank_suggestions', { p_seller_id: sellerId, p_statement_id: statementId });
  return (rows || []).map((r) => ({ ...r, days_apart: num(r.days_apart) }));
}

export function importStatement(sellerId: string, accountId: string, meta: { file_name: string; file_hash: string; opening_balance: number | null; closing_balance: number | null },
  rows: ParsedRow[], requestId: string) {
  return rpc<{ statement_id: string; imported: number; skipped_duplicates: number; possible_duplicates: number }>('erp_import_bank_statement', {
    p_seller_id: sellerId, p_bank_account_id: accountId, p_meta: meta, p_rows: rows, p_request_id: requestId,
  });
}

export function deleteStatement(sellerId: string, id: string) {
  return rpc('erp_delete_bank_statement', { p_seller_id: sellerId, p_statement_id: id });
}

export function correctBalances(sellerId: string, id: string, opening: number | null, closing: number | null, reason: string) {
  return rpc('erp_update_bank_statement', { p_seller_id: sellerId, p_statement_id: id, p_opening: opening, p_closing: closing, p_reason: reason });
}

export function addLine(sellerId: string, id: string, line: { date: string; description: string; reference: string | null; amount: number }, reason: string) {
  return rpc('erp_add_bank_line', {
    p_seller_id: sellerId, p_statement_id: id, p_date: line.date, p_description: line.description, p_reference: line.reference,
    p_amount: line.amount, p_reason: reason,
  });
}

export function reviewLine(sellerId: string, lineId: string, review: 'none' | 'outstanding' | 'excluded', reason: string | null, nextReview: string | null) {
  return rpc('erp_review_bank_line', { p_seller_id: sellerId, p_line_id: lineId, p_review: review, p_reason: reason, p_next_review: nextReview });
}

export function matchLines(sellerId: string, lines: { line_id: string; amount?: number }[],
  entries: { type: BookType; id: string; amount?: number }[], fee: number, note: string | null, requestId: string) {
  return rpc<{ group_id: string; fee_expense_id: string | null }>('erp_match_bank_lines', {
    p_seller_id: sellerId, p_lines: lines, p_entries: entries, p_fee: fee, p_note: note, p_request_id: requestId,
  });
}

export function unmatchGroup(sellerId: string, groupId: string, reason: string) {
  return rpc('erp_unmatch_bank_group', { p_seller_id: sellerId, p_group_id: groupId, p_reason: reason });
}

export function closeStatement(sellerId: string, id: string, note: string | null) {
  return rpc('erp_close_bank_statement', { p_seller_id: sellerId, p_statement_id: id, p_note: note });
}

export function reopenStatement(sellerId: string, id: string, reason: string) {
  return rpc('erp_reopen_bank_statement', { p_seller_id: sellerId, p_statement_id: id, p_reason: reason });
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * What a match of the selected lines and entries needs: bank = books - fee. Returns the
 * fee that would balance it (>= 0) or null when the books are short of the bank (a
 * difference that is not a charge).
 */
export function balanceOf(bank: number, books: number): { difference: number; feeToBalance: number | null } {
  const difference = round2(bank - books);
  // Bank received less than the books (or paid out more): the gap can be a bank charge.
  return { difference, feeToBalance: difference < 0 ? round2(-difference) : difference === 0 ? 0 : null };
}

export { newRequestId };
