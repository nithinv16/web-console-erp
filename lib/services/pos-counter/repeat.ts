/**
 * Repeat a bill, or resume a held one, as a reviewed draft (F12.2).
 *
 * The earlier basket (products and quantities only: no bill number, payment, credit or
 * offer lines are copied) is compared with the catalogue today, priced the way the cart
 * would price it now:
 *
 *   same           same product, same rate: included unless the cashier leaves it out
 *   price_changed  the rate today differs: the cashier must accept the new rate or leave it out
 *   unavailable    deleted, deactivated, no GST rate, unconfirmed price or a typed line:
 *                  the cashier leaves it out or picks a replacement themselves
 *
 * Nothing is substituted silently and nothing reaches the cart until every line has a
 * decision. A rejected line (or rejected replacement) stays in the comparison as
 * "left out".
 */

export interface BasketLine {
  key: string;
  productId: string | null;
  name: string;
  quantity: number;
  /** Rate on the original bill (or when the cart was held). */
  originalRate: number;
  unit?: string | null;
}

export interface CurrentProductInfo {
  id: string;
  name: string;
  price?: number | null;
  tax_rate?: number | null;
  price_review_required?: boolean | null;
  is_active?: boolean | null;
  status?: string | null;
  stock_available?: number | null;
  unit?: string | null;
}

export type LineState = 'same' | 'price_changed' | 'unavailable';
export type Decision = 'pending' | 'include' | 'leave_out' | 'replace';

export interface Replacement {
  product: CurrentProductInfo;
  rate: number;
}

export interface ComparedLine extends BasketLine {
  state: LineState;
  reason: string | null;
  currentRate: number | null;
  stock: number | null;
  decision: Decision;
  replacement: Replacement | null;
}

/** Rate the cart would charge today for this product and quantity (price lists included). */
export type RateFor = (productId: string, quantity: number, cataloguePrice: number) => number;

const round2 = (v: number) => Math.round(v * 100) / 100;
const round3 = (v: number) => Math.round(v * 1000) / 1000;
const INACTIVE_STATUS = new Set(['inactive', 'discontinued', 'deleted', 'archived']);

export interface InvoiceItemLike {
  product_id?: string | null;
  description?: string | null;
  product_name?: string | null;
  quantity?: number | string | null;
  unit_price?: number | string | null;
  unit?: string | null;
  scheme_role?: string | null;
}

/**
 * The basket of an earlier bill: one line per product (quantities added up, rate weighted
 * by quantity). Free offer lines are skipped because offers are worked out again today.
 * Typed lines (no product) are kept so the cashier sees them; they cannot be repeated.
 */
export function basketFromInvoiceItems(items: InvoiceItemLike[]): BasketLine[] {
  const byProduct = new Map<string, { line: BasketLine; amount: number }>();
  const out: BasketLine[] = [];
  items.forEach((item, index) => {
    if (item.scheme_role === 'reward') return;
    const qty = Number(item.quantity) || 0;
    if (!(qty > 0)) return;
    const rate = Number(item.unit_price) || 0;
    const name = String(item.description || item.product_name || 'Item');
    if (!item.product_id) {
      out.push({ key: `typed-${index}`, productId: null, name, quantity: qty, originalRate: round2(rate), unit: item.unit ?? null });
      return;
    }
    const prev = byProduct.get(item.product_id);
    if (prev) {
      prev.line.quantity = round3(prev.line.quantity + qty);
      prev.amount += qty * rate;
      prev.line.originalRate = round2(prev.amount / prev.line.quantity);
      return;
    }
    const line: BasketLine = { key: item.product_id, productId: item.product_id, name, quantity: qty, originalRate: round2(rate), unit: item.unit ?? null };
    byProduct.set(item.product_id, { line, amount: qty * rate });
    out.push(line);
  });
  return out;
}

/** Why a product cannot be billed today, or null when it can. */
export function unavailableReason(product: CurrentProductInfo | undefined | null): string | null {
  if (!product) return 'No longer in your catalogue';
  if (product.is_active === false || INACTIVE_STATUS.has(String(product.status ?? '').toLowerCase())) return 'Discontinued (inactive)';
  if (product.tax_rate === null || product.tax_rate === undefined) return 'No GST rate set';
  if (product.price_review_required) return 'Price not confirmed';
  return null;
}

export function compareBasket(lines: BasketLine[], products: Map<string, CurrentProductInfo>, rateFor: RateFor): ComparedLine[] {
  return lines.map((line) => {
    if (!line.productId) {
      return { ...line, state: 'unavailable', reason: 'Typed line, not a catalogue product', currentRate: null, stock: null, decision: 'pending', replacement: null };
    }
    const product = products.get(line.productId);
    const reason = unavailableReason(product);
    if (reason || !product) {
      return { ...line, state: 'unavailable', reason, currentRate: null, stock: null, decision: 'pending', replacement: null };
    }
    const currentRate = round2(rateFor(product.id, line.quantity, Number(product.price ?? 0)));
    const changed = Math.abs(currentRate - line.originalRate) >= 0.01;
    return {
      ...line,
      name: product.name || line.name,
      state: changed ? 'price_changed' : 'same',
      reason: null,
      currentRate,
      stock: product.stock_available ?? null,
      decision: changed ? 'pending' : 'include',
      replacement: null,
    };
  });
}

/**
 * Record the cashier's decision for one line. 'include' is refused for an unavailable
 * line; 'replace' needs the replacement the cashier picked.
 */
export function decide(rows: ComparedLine[], key: string, decision: Decision, replacement: Replacement | null = null): ComparedLine[] {
  return rows.map((row) => {
    if (row.key !== key) return row;
    if (decision === 'include' && row.state === 'unavailable') return row;
    if (decision === 'replace') {
      if (!replacement || unavailableReason(replacement.product)) return row;
      return { ...row, decision, replacement };
    }
    return { ...row, decision, replacement: null };
  });
}

export function pendingCount(rows: ComparedLine[]): number {
  return rows.filter((r) => r.decision === 'pending').length;
}

/** Nothing pending and at least one line to add. */
export function readyToApply(rows: ComparedLine[]): boolean {
  return pendingCount(rows) === 0 && linesToAdd(rows).length > 0;
}

/** Whether review is needed at all: a price changed or a line cannot be billed. */
export function needsReview(rows: ComparedLine[]): boolean {
  return rows.some((r) => r.state !== 'same');
}

export function linesToAdd(rows: ComparedLine[]): Array<{ productId: string; quantity: number }> {
  const out: Array<{ productId: string; quantity: number }> = [];
  for (const r of rows) {
    if (r.decision === 'include' && r.productId) out.push({ productId: r.productId, quantity: r.quantity });
    if (r.decision === 'replace' && r.replacement) out.push({ productId: r.replacement.product.id, quantity: r.quantity });
  }
  return out;
}
