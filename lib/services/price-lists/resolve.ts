/**
 * Which price applies to a customer for a product and quantity.
 *
 * Mirrors erp_effective_price() in supabase/migrations/20261225000000_seller_price_lists.sql:
 *   - rank 1 = the customer's own list, 2 = a list for one of its groups,
 *     3 = a list for everyone; the catalogue price applies when none reaches.
 *   - Among lines whose minimum quantity the order reaches, the best rank wins, then
 *     the largest minimum quantity, then the lower price.
 */

export interface PriceCandidate {
  product_id: string;
  rank: number;
  min_quantity: number | string;
  price: number | string;
  price_list_id?: string | null;
  list_name?: string | null;
}

export type PriceSource = 'customer' | 'group' | 'everyone' | 'catalogue';

export interface ResolvedPrice {
  price: number;
  source: PriceSource;
  priceListId: string | null;
  listName: string | null;
  /** The slab that applied (null for the catalogue price). */
  minQuantity: number | null;
  /** The next better slab for this product, if buying more would reach one. */
  nextSlab: { minQuantity: number; price: number } | null;
}

const SOURCE: Record<number, PriceSource> = { 1: 'customer', 2: 'group', 3: 'everyone' };

export function pickPrice(
  candidates: PriceCandidate[],
  productId: string,
  quantity: number,
  cataloguePrice: number
): ResolvedPrice {
  const qty = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
  const own = candidates
    .filter((c) => c.product_id === productId)
    .map((c) => ({ ...c, min: Number(c.min_quantity), p: Number(c.price), rank: Number(c.rank) }));
  const reached = own
    .filter((c) => c.min <= qty + 1e-9)
    .sort((a, b) => a.rank - b.rank || b.min - a.min || a.p - b.p
      || String(a.price_list_id ?? '').localeCompare(String(b.price_list_id ?? '')));
  const best = reached[0];
  const price = best ? best.p : Number(cataloguePrice) || 0;
  // The smallest slab above this quantity that would lower the unit price.
  const next = own
    .filter((c) => c.min > qty + 1e-9 && c.p < price - 0.004 && (!best || c.rank <= best.rank))
    .sort((a, b) => a.min - b.min || a.p - b.p)[0];
  return {
    price,
    source: best ? SOURCE[best.rank] ?? 'everyone' : 'catalogue',
    priceListId: best?.price_list_id ?? null,
    listName: best?.list_name ?? null,
    minQuantity: best ? best.min : null,
    nextSlab: next ? { minQuantity: next.min, price: next.p } : null,
  };
}

export const SOURCE_LABEL: Record<PriceSource, string> = {
  customer: "Customer's own rate",
  group: 'Group rate',
  everyone: 'Rate for everyone',
  catalogue: 'Catalogue price',
};
