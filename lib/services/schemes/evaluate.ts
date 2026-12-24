/**
 * Which trade offers (20261225000001_trade_schemes.sql) a bill earns.
 *
 * Shared by both invoice screens and the POS so the same cart always gets the same
 * offers. The server records the result (invoice_items.scheme_id / scheme_role) and
 * enforces dates, audience and the cap; this decides the arithmetic.
 *
 *   free_goods, no reward product: each listed product earns its own free units:
 *              floor(paid qty / buy) x free of the same product.
 *   free_goods, reward product:    the listed products' paid quantities are added up and
 *              earn floor(total / buy) x free of the reward product.
 *   discount:  discount_percent off the listed products' lines (every product line when
 *              none is listed) once their value reaches min_amount and their quantity
 *              reaches buy_quantity (each only when set).
 *
 * One offer per bill line: the offer worth most to the customer is taken first, its
 * lines are then not available to other offers, and so on. Free lines never qualify.
 */

export interface SchemeDef {
  id: string;
  name: string;
  kind: 'free_goods' | 'discount';
  buy_quantity: number | string | null;
  free_quantity: number | string | null;
  reward_product_id: string | null;
  min_amount: number | string | null;
  discount_percent: number | string | null;
  max_redemptions: number | null;
  used: number;
  product_ids: string[];
}

export interface BillLine {
  key: string;
  product_id: string | null | undefined;
  quantity: number;
  /** Unit price before any discount (the price-list / typed rate). */
  unit_price: number;
}

export interface AppliedScheme {
  scheme: SchemeDef;
  /** Paid lines the offer used (tag them scheme_role 'qualifying'). */
  lineKeys: string[];
  /** Free lines to add at price 0 (scheme_role 'reward'). */
  rewards: { product_id: string; quantity: number }[];
  /** Discount offers: the percent to set on each line in lineKeys. */
  discountPercent: number | null;
  /** Rupees the customer gains (free goods at catalogue price, or the discount). */
  benefit: number;
}

export interface NearScheme {
  scheme: SchemeDef;
  /** What is missing, e.g. { kind: 'units', amount: 3, productId } or { kind: 'value', amount: 120 }. */
  missing: { kind: 'units' | 'value'; amount: number; productId?: string | null };
  /** What it would give, for the message. */
  reward: { kind: 'free'; quantity: number; productId: string } | { kind: 'discount'; percent: number };
}

export interface SchemeResult {
  applied: AppliedScheme[];
  near: NearScheme[];
  /** Offers that would apply but have used up their limit. */
  capped: SchemeDef[];
}

const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
const EPS = 1e-9;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function candidate(
  s: SchemeDef,
  lines: BillLine[],
  catalogue: (productId: string) => number
): { applied: AppliedScheme | null; near: NearScheme | null } {
  const listed = new Set(s.product_ids || []);
  const buy = num(s.buy_quantity);
  const productLines = lines.filter((l) => l.product_id && l.quantity > 0 && l.unit_price > 0);

  if (s.kind === 'free_goods') {
    const free = num(s.free_quantity) || 0;
    if (!buy || buy <= 0 || free <= 0) return { applied: null, near: null };
    const mine = productLines.filter((l) => listed.has(l.product_id as string));
    if (mine.length === 0) return { applied: null, near: null };
    if (s.reward_product_id) {
      const qty = mine.reduce((a, l) => a + l.quantity, 0);
      const groups = Math.floor(qty / buy + EPS);
      if (groups === 0) {
        return { applied: null, near: { scheme: s, missing: { kind: 'units', amount: r2(buy - qty), productId: null }, reward: { kind: 'free', quantity: free, productId: s.reward_product_id } } };
      }
      const q = groups * free;
      return {
        applied: { scheme: s, lineKeys: mine.map((l) => l.key), rewards: [{ product_id: s.reward_product_id, quantity: q }], discountPercent: null, benefit: r2(q * catalogue(s.reward_product_id)) },
        near: null,
      };
    }
    // Each product earns its own free units.
    const byProduct = new Map<string, { qty: number; keys: string[] }>();
    for (const l of mine) {
      const e = byProduct.get(l.product_id as string) || { qty: 0, keys: [] };
      e.qty += l.quantity;
      e.keys.push(l.key);
      byProduct.set(l.product_id as string, e);
    }
    const rewards: { product_id: string; quantity: number }[] = [];
    const keys: string[] = [];
    let benefit = 0;
    let near: NearScheme | null = null;
    byProduct.forEach((e, pid) => {
      const groups = Math.floor(e.qty / buy + EPS);
      if (groups > 0) {
        rewards.push({ product_id: pid, quantity: groups * free });
        keys.push(...e.keys);
        benefit += groups * free * catalogue(pid);
      } else if (!near) {
        near = { scheme: s, missing: { kind: 'units', amount: r2(buy - e.qty), productId: pid }, reward: { kind: 'free', quantity: free, productId: pid } };
      }
    });
    if (rewards.length === 0) return { applied: null, near };
    return { applied: { scheme: s, lineKeys: keys, rewards, discountPercent: null, benefit: r2(benefit) }, near: null };
  }

  // discount
  const pct = num(s.discount_percent) || 0;
  if (pct <= 0) return { applied: null, near: null };
  const mine = listed.size ? productLines.filter((l) => listed.has(l.product_id as string)) : productLines;
  if (mine.length === 0) return { applied: null, near: null };
  const value = r2(mine.reduce((a, l) => a + l.quantity * l.unit_price, 0));
  const qty = mine.reduce((a, l) => a + l.quantity, 0);
  const min = num(s.min_amount);
  if (min !== null && value + EPS < min) {
    return { applied: null, near: { scheme: s, missing: { kind: 'value', amount: r2(min - value) }, reward: { kind: 'discount', percent: pct } } };
  }
  if (buy !== null && qty + EPS < buy) {
    return { applied: null, near: { scheme: s, missing: { kind: 'units', amount: r2(buy - qty), productId: null }, reward: { kind: 'discount', percent: pct } } };
  }
  return {
    applied: { scheme: s, lineKeys: mine.map((l) => l.key), rewards: [], discountPercent: pct, benefit: r2((value * pct) / 100) },
    near: null,
  };
}

export function evaluateSchemes(
  lines: BillLine[],
  schemes: SchemeDef[],
  catalogue: (productId: string) => number,
  options: { declined?: Set<string> } = {}
): SchemeResult {
  const declined = options.declined ?? new Set<string>();
  const capped: SchemeDef[] = [];
  const open = schemes.filter((s) => {
    if (declined.has(s.id)) return false;
    if (s.max_redemptions != null && Number(s.used) >= s.max_redemptions) {
      if (candidate(s, lines, catalogue).applied) capped.push(s);
      return false;
    }
    return true;
  });
  const applied: AppliedScheme[] = [];
  const claimed = new Set<string>();
  const remaining = [...open];
  for (;;) {
    const free = lines.filter((l) => !claimed.has(l.key));
    let best: AppliedScheme | null = null;
    for (const s of remaining) {
      const c = candidate(s, free, catalogue).applied;
      if (c && c.benefit > 0 && (!best || c.benefit > best.benefit + EPS
        || (Math.abs(c.benefit - best.benefit) <= EPS && (c.scheme.name.localeCompare(best.scheme.name) || c.scheme.id.localeCompare(best.scheme.id)) < 0))) {
        best = c;
      }
    }
    if (!best) break;
    applied.push(best);
    best.lineKeys.forEach((k) => claimed.add(k));
    remaining.splice(remaining.indexOf(best.scheme), 1);
  }
  const unclaimed = lines.filter((l) => !claimed.has(l.key));
  const near = remaining
    .map((s) => candidate(s, unclaimed, catalogue).near)
    .filter((x): x is NearScheme => !!x);
  return { applied, near, capped };
}

/** Line tags and free lines to send with the bill (erp_create_invoice p_lines). */
export function schemeLineTags(result: SchemeResult): Map<string, { scheme_id: string; discount_percentage: number | null }> {
  const tags = new Map<string, { scheme_id: string; discount_percentage: number | null }>();
  for (const a of result.applied) for (const k of a.lineKeys) tags.set(k, { scheme_id: a.scheme.id, discount_percentage: a.discountPercent });
  return tags;
}

export function rewardLines(
  result: SchemeResult,
  productName: (id: string) => string
): { product_id: string; quantity: number; unit_price: 0; discount_percentage: 0; scheme_id: string; scheme_role: 'reward'; description: string }[] {
  return result.applied.flatMap((a) =>
    a.rewards.map((r) => ({
      product_id: r.product_id,
      quantity: r.quantity,
      unit_price: 0 as const,
      discount_percentage: 0 as const,
      scheme_id: a.scheme.id,
      scheme_role: 'reward' as const,
      // Printed on the bill: "Tea (free: Tea 10+1)".
      description: `${productName(r.product_id)} (free: ${a.scheme.name})`.slice(0, 250),
    })));
}

/** Plain text for "Buy 3 more to get 1 free" / "Add ₹120 more for 5% off". */
export function nearMessage(n: NearScheme, productName: (id: string) => string): string {
  const what = n.reward.kind === 'free'
    ? `${n.reward.quantity} ${productName(n.reward.productId)} free`
    : `${n.reward.percent}% off`;
  if (n.missing.kind === 'value') return `Add ₹${n.missing.amount.toLocaleString('en-IN')} more of ${n.scheme.name} items for ${what}`;
  const of = n.missing.productId ? ` ${productName(n.missing.productId)}` : '';
  return `Add ${n.missing.amount} more${of} for ${what} (${n.scheme.name})`;
}
