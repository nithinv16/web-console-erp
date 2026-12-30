/**
 * Data access for the ERP modules added in 20261204000000_erp_modules.sql:
 * quotations, purchase orders (save + goods receipt), RFQs, expenses, employees,
 * payroll, company settings, and the stock-adjustment history.
 *
 * Money documents (quotations, purchase orders) go through the SECURITY DEFINER
 * commands so header, lines and totals change together; plain records (RFQ, expense,
 * employee, payroll, settings) are written directly under RLS. Every query is
 * explicitly seller-scoped as well, rather than relying on RLS alone.
 */
import { createClient } from '@/lib/supabase';
import { newRequestId } from '@/lib/services/erp-rpc';

const db = () => createClient() as any;

/** Postgres raises carry a CONTEXT block; keep the human part. Batch errors (LOT_*) drop their code. */
export function commandError(error: any): Error {
  const msg = String(error?.message || error || 'The operation could not be completed');
  return new Error(msg.split('\nCONTEXT:')[0].replace(/^ERROR:\s*/, '').replace(/^LOT_[A-Z_]+:\s*/, ''));
}

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) throw commandError(error);
  return data as T;
}

export async function nextModuleNumber(sellerId: string, kind: 'rfq' | 'expense' | 'employee'): Promise<string> {
  const n = await rpc<string>('erp_next_module_number', { p_seller_id: sellerId, p_kind: kind });
  if (!n) throw new Error('Could not allocate a number');
  return n;
}

/* ---------------------------------------------------------------- lines */

export interface DocLineInput {
  product_id?: string | null;
  description?: string | null;
  unit?: string | null;
  quantity: number;
  unit_price?: number | null;
  discount_percentage?: number | null;
  tax_rate?: number | null;
  /** Quotations: TRUE when unit_price already contains GST. Purchase orders ignore it (prices before GST). */
  tax_inclusive?: boolean | null;
}

/* ---------------------------------------------------------------- quotations */

export const QUOTATION_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted'] as const;
export type QuotationStatus = (typeof QUOTATION_STATUSES)[number];

export async function listQuotations(sellerId: string) {
  const { data, error } = await db()
    .from('quotations')
    .select('id, quotation_number, quotation_date, valid_until, status, total_amount, sales_order_id, customer:customers(id, business_name, phone_number)')
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false });
  if (error) throw commandError(error);
  return (data || []) as any[];
}

export async function getQuotation(sellerId: string, id: string) {
  const { data, error } = await db()
    .from('quotations')
    .select('*, customer:customers(id, business_name, phone_number, gst_number), items:quotation_items(*)')
    .eq('seller_id', sellerId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw commandError(error);
  if (data?.items) data.items.sort((a: any, b: any) => a.sort_order - b.sort_order);
  return data;
}

export async function saveQuotation(input: {
  sellerId: string;
  quotationId?: string | null;
  customerId?: string | null;
  quotationDate?: string | null;
  validUntil?: string | null;
  notes?: string | null;
  terms?: string | null;
  lines: DocLineInput[];
  requestId: string;
}): Promise<{ quotation_id: string; quotation_number: string; total_amount: number }> {
  return rpc('erp_save_quotation', {
    p_seller_id: input.sellerId,
    p_quotation_id: input.quotationId ?? null,
    p_customer_id: input.customerId ?? null,
    p_quotation_date: input.quotationDate || null,
    p_valid_until: input.validUntil || null,
    p_notes: input.notes || null,
    p_terms: input.terms || null,
    p_lines: input.lines,
    p_created_by: input.sellerId,
    p_request_id: input.requestId,
  });
}

export async function setQuotationStatus(sellerId: string, id: string, status: QuotationStatus) {
  const { error } = await db().from('quotations').update({ status }).eq('id', id).eq('seller_id', sellerId);
  if (error) throw commandError(error);
}

export async function deleteQuotation(sellerId: string, id: string) {
  const { error } = await db().from('quotations').delete().eq('id', id).eq('seller_id', sellerId);
  if (error) throw commandError(error);
}

export async function convertQuotationToSalesOrder(sellerId: string, id: string) {
  return rpc<{ sales_order_id: string; so_number?: string }>('erp_convert_quotation_to_sales_order', {
    p_seller_id: sellerId,
    p_quotation_id: id,
    p_created_by: sellerId,
    p_request_id: `quotation:${id}`,
  });
}

/* ---------------------------------------------------------------- purchase orders */

export async function getPurchaseOrder(sellerId: string, id: string) {
  const { data, error } = await db()
    .from('purchase_orders')
    .select('*, supplier:suppliers(id, name, phone, gst_number), warehouse:warehouses(id, name), items:purchase_order_items(*)')
    .eq('seller_id', sellerId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw commandError(error);
  if (data?.items) data.items.sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  return data;
}

export async function savePurchaseOrder(input: {
  sellerId: string;
  poId?: string | null;
  supplierId: string;
  warehouseId?: string | null;
  orderDate?: string | null;
  expectedDate?: string | null;
  notes?: string | null;
  rfqId?: string | null;
  lines: DocLineInput[];
  requestId: string;
}): Promise<{ purchase_order_id: string; po_number: string; total_amount: number }> {
  return rpc('erp_save_purchase_order', {
    p_seller_id: input.sellerId,
    p_po_id: input.poId ?? null,
    p_supplier_id: input.supplierId,
    p_warehouse_id: input.warehouseId || null,
    p_order_date: input.orderDate || null,
    p_expected_date: input.expectedDate || null,
    p_notes: input.notes || null,
    p_rfq_id: input.rfqId || null,
    p_lines: input.lines,
    p_created_by: input.sellerId,
    p_request_id: input.requestId,
  });
}

export async function setPurchaseOrderStatus(sellerId: string, id: string, status: 'draft' | 'sent' | 'cancelled') {
  const { error } = await db()
    .from('purchase_orders')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('seller_id', sellerId);
  if (error) throw commandError(error);
}

export async function receivePurchaseOrder(
  sellerId: string,
  id: string,
  /** batch_number / expiry_date / mfg_date / mrp: the supplier's batch, for products that track batches. */
  lines: { item_id: string; quantity: number; batch_number?: string; expiry_date?: string; mfg_date?: string; mrp?: number }[],
  requestId: string
) {
  return rpc<{ status: string }>('erp_receive_purchase_order', {
    p_seller_id: sellerId,
    p_po_id: id,
    p_lines: lines,
    p_created_by: sellerId,
    p_request_id: requestId,
  });
}

/* ---------------------------------------------------------------- RFQ */

export async function listRfqs(sellerId: string) {
  const { data, error } = await db()
    .from('rfqs')
    .select('id, rfq_number, title, required_by, status, purchase_order_id, created_at, items:rfq_items(count), quotes:rfq_quotes(count)')
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false });
  if (error) throw commandError(error);
  return (data || []) as any[];
}

export async function getRfq(sellerId: string, id: string) {
  const { data, error } = await db()
    .from('rfqs')
    .select('*, items:rfq_items(*), quotes:rfq_quotes(*, supplier:suppliers(id, name, phone))')
    .eq('seller_id', sellerId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw commandError(error);
  if (data?.items) data.items.sort((a: any, b: any) => a.sort_order - b.sort_order);
  return data;
}

export async function createRfq(input: {
  sellerId: string;
  title: string;
  requiredBy?: string | null;
  notes?: string | null;
  lines: { product_id?: string | null; description: string; unit?: string | null; quantity: number }[];
}): Promise<string> {
  const number = await nextModuleNumber(input.sellerId, 'rfq');
  const { data, error } = await db()
    .from('rfqs')
    .insert({
      seller_id: input.sellerId,
      rfq_number: number,
      title: input.title,
      required_by: input.requiredBy || null,
      notes: input.notes || null,
      created_by: input.sellerId,
    })
    .select('id')
    .single();
  if (error) throw commandError(error);
  const { error: itemsError } = await db()
    .from('rfq_items')
    .insert(input.lines.map((l, i) => ({ rfq_id: data.id, product_id: l.product_id || null, description: l.description, unit: l.unit || null, quantity: l.quantity, sort_order: i + 1 })));
  if (itemsError) {
    // No transaction across two PostgREST calls: remove the empty header.
    await db().from('rfqs').delete().eq('id', data.id).eq('seller_id', input.sellerId);
    throw commandError(itemsError);
  }
  return data.id;
}

export async function setRfqStatus(sellerId: string, id: string, status: 'draft' | 'sent' | 'closed' | 'cancelled') {
  const { error } = await db().from('rfqs').update({ status }).eq('id', id).eq('seller_id', sellerId);
  if (error) throw commandError(error);
}

export async function saveRfqQuote(input: {
  rfqId: string;
  supplierId: string;
  linePrices: Record<string, number>;
  totalAmount: number;
  deliveryDays?: number | null;
  validUntil?: string | null;
  notes?: string | null;
}) {
  const { error } = await db()
    .from('rfq_quotes')
    .upsert(
      {
        rfq_id: input.rfqId,
        supplier_id: input.supplierId,
        line_prices: input.linePrices,
        total_amount: input.totalAmount,
        delivery_days: input.deliveryDays ?? null,
        valid_until: input.validUntil || null,
        notes: input.notes || null,
        status: 'submitted',
      },
      { onConflict: 'rfq_id,supplier_id' }
    );
  if (error) throw commandError(error);
}

/** Award a supplier's quote: creates a draft PO at the quoted prices and links it. */
export async function awardRfq(sellerId: string, rfq: any, quote: any): Promise<string> {
  const lines: DocLineInput[] = (rfq.items || []).map((item: any) => ({
    product_id: item.product_id,
    description: item.description,
    unit: item.unit,
    quantity: Number(item.quantity),
    unit_price: Number(quote.line_prices?.[item.id] ?? 0),
  }));
  const po = await savePurchaseOrder({
    sellerId,
    supplierId: quote.supplier_id,
    rfqId: rfq.id,
    notes: `Awarded from ${rfq.rfq_number}`,
    lines,
    requestId: `rfq-award:${rfq.id}`,
  });
  const client = db();
  const { error: e1 } = await client
    .from('rfqs')
    .update({ status: 'awarded', awarded_quote_id: quote.id, purchase_order_id: po.purchase_order_id })
    .eq('id', rfq.id)
    .eq('seller_id', sellerId);
  if (e1) throw commandError(e1);
  await client.from('rfq_quotes').update({ status: 'rejected' }).eq('rfq_id', rfq.id).neq('id', quote.id);
  await client.from('rfq_quotes').update({ status: 'accepted' }).eq('id', quote.id);
  return po.purchase_order_id;
}

/* ---------------------------------------------------------------- expenses */

export const EXPENSE_CATEGORIES = [
  'Rent', 'Electricity & water', 'Transport & fuel', 'Salaries & wages', 'Packaging',
  'Repairs & maintenance', 'Telephone & internet', 'Office supplies', 'Marketing',
  'Bank charges', 'Professional fees', 'Taxes & licences',
  // Paid to the government out of what payroll deducted: clears Payroll deductions payable in the ledger.
  'PF, ESI & TDS paid', 'Other',
];

export async function listExpenses(sellerId: string) {
  const { data, error } = await db()
    .from('expenses')
    .select('*, supplier:suppliers(id, name)')
    .eq('seller_id', sellerId)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw commandError(error);
  return (data || []) as any[];
}

export async function saveExpense(sellerId: string, id: string | null, values: Record<string, any>) {
  if (id) {
    const { error } = await db().from('expenses').update(values).eq('id', id).eq('seller_id', sellerId);
    if (error) throw commandError(error);
    return;
  }
  const expense_number = await nextModuleNumber(sellerId, 'expense');
  const { error } = await db().from('expenses').insert({ ...values, seller_id: sellerId, expense_number, created_by: sellerId });
  if (error) throw commandError(error);
}

export async function deleteExpense(sellerId: string, id: string) {
  const { error } = await db().from('expenses').delete().eq('id', id).eq('seller_id', sellerId);
  if (error) throw commandError(error);
}

/* ---------------------------------------------------------------- employees + payroll */

export async function listEmployees(sellerId: string) {
  const { data, error } = await db()
    .from('employees')
    .select('*')
    .eq('seller_id', sellerId)
    .order('full_name', { ascending: true });
  if (error) throw commandError(error);
  return (data || []) as any[];
}

export async function saveEmployee(sellerId: string, id: string | null, values: Record<string, any>) {
  if (id) {
    const { error } = await db().from('employees').update(values).eq('id', id).eq('seller_id', sellerId);
    if (error) throw commandError(error);
    return;
  }
  // Employee codes do not reset per financial year, so the sequence period is 'all';
  // keep it out of the visible code (EMP-0001, not EMP-all-0001).
  const employee_code =
    values.employee_code || (await nextModuleNumber(sellerId, 'employee')).replace('-all-', '-');
  const { error } = await db().from('employees').insert({ ...values, employee_code, seller_id: sellerId });
  if (error) throw commandError(error);
}

/** Only for employees with no payroll history (payroll_records references them RESTRICT). */
export async function deleteEmployee(sellerId: string, id: string) {
  const { error } = await db().from('employees').delete().eq('id', id).eq('seller_id', sellerId);
  if (error) {
    if (String(error.code) === '23503') throw new Error('This employee has payslips. Mark them as left instead of deleting.');
    throw commandError(error);
  }
}

export async function listPayroll(sellerId: string, periodMonth: string) {
  const { data, error } = await db()
    .from('payroll_records')
    .select('*, employee:employees(id, employee_code, full_name, designation)')
    .eq('seller_id', sellerId)
    .eq('period_month', periodMonth)
    .order('created_at', { ascending: true });
  if (error) throw commandError(error);
  return (data || []) as any[];
}

/** Employee PF (12% of basic, wage ceiling ₹15,000) and ESI (0.75% when gross ≤ ₹21,000). */
export function statutoryDeductions(basic: number, gross: number): { pf: number; esi: number } {
  return {
    pf: Math.round(Math.min(Math.max(basic, 0), 15000) * 0.12),
    esi: gross > 0 && gross <= 21000 ? Math.ceil(gross * 0.0075) : 0,
  };
}

/**
 * Draft payroll for every active employee without a record for the month. Basic and
 * allowances come from the employee master; PF is 12% of basic (capped at ₹15,000
 * wages) and ESI 0.75% of gross when gross ≤ ₹21,000, the statutory employee shares.
 * Both stay editable on the draft.
 */
export async function generatePayroll(sellerId: string, periodMonth: string): Promise<number> {
  const [employees, existing] = await Promise.all([listEmployees(sellerId), listPayroll(sellerId, periodMonth)]);
  const have = new Set(existing.map((r: any) => r.employee_id));
  const rows = employees
    .filter((e: any) => e.status === 'active' && !have.has(e.id))
    .map((e: any) => {
      const basic = Number(e.monthly_salary) || 0;
      const allowances = Number(e.allowances) || 0;
      const gross = basic + allowances;
      return {
        seller_id: sellerId,
        employee_id: e.id,
        period_month: periodMonth,
        working_days: 26,
        paid_days: 26,
        basic,
        allowances,
        ...statutoryDeductions(basic, gross),
      };
    });
  if (rows.length === 0) return 0;
  const { error } = await db().from('payroll_records').insert(rows);
  if (error) throw commandError(error);
  return rows.length;
}

export async function updatePayroll(sellerId: string, id: string, values: Record<string, any>) {
  const { error } = await db().from('payroll_records').update(values).eq('id', id).eq('seller_id', sellerId);
  if (error) throw commandError(error);
}

export async function deletePayroll(sellerId: string, id: string) {
  const { error } = await db().from('payroll_records').delete().eq('id', id).eq('seller_id', sellerId);
  if (error) throw commandError(error);
}

/* ---------------------------------------------------------------- settings */

export async function getCompanySettings(sellerId: string) {
  const { data, error } = await db().from('company_settings').select('*').eq('seller_id', sellerId).maybeSingle();
  if (error) throw commandError(error);
  return data;
}

/**
 * The seller's default for "prices include GST" (company_settings.prices_include_gst).
 * TRUE when there is no settings row, the value is unset, or it cannot be read (offline,
 * or before the column exists): GST-inclusive is the catalogue convention.
 */
export async function getPricesIncludeGstDefault(sellerId: string): Promise<boolean> {
  if (!sellerId) return true;
  try {
    const { data, error } = await db()
      .from('company_settings')
      .select('prices_include_gst')
      .eq('seller_id', sellerId)
      .maybeSingle();
    if (error || !data || typeof (data as any).prices_include_gst !== 'boolean') return true;
    return (data as any).prices_include_gst;
  } catch {
    return true;
  }
}

export async function saveCompanySettings(sellerId: string, values: Record<string, any>) {
  const { error } = await db()
    .from('company_settings')
    .upsert({ ...values, seller_id: sellerId, updated_at: new Date().toISOString() }, { onConflict: 'seller_id' });
  if (error) throw commandError(error);
}

/* ---------------------------------------------------------------- stock adjustments */

/** Adjustments are ledger rows posted by the adjustment form (reference_type stock_adjustment). */
export async function listStockAdjustments(sellerId: string) {
  const { data, error } = await db()
    .from('inventory_transactions')
    .select('id, transaction_type, quantity, notes, created_at, product:products(id, name, unit, barcode), warehouse:warehouses(name)')
    .eq('seller_id', sellerId)
    .eq('reference_type', 'stock_adjustment')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw commandError(error);
  return (data || []) as any[];
}

export { newRequestId };
