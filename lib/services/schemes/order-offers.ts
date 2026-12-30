/**
 * Offers for a bill raised from a sales order (20270107000000_order_offers.sql).
 *
 * The same arithmetic as the invoice screens and the POS (evaluate.ts), over the order's
 * lines. A line with a discount already on the order takes no offer (as on the invoice
 * screens, where a typed discount switches the offer off for that line). The result is
 * what erp_convert_sales_order_to_invoice takes as p_offers; the database checks it.
 */
import { evaluateSchemes, rewardLines, schemeLineTags, type SchemeDef, type SchemeResult } from './evaluate';

export interface OrderLine {
  id: string;
  product_id: string | null;
  quantity: number | string;
  unit_price: number | string;
  discount_percentage?: number | string | null;
}

export interface OrderOffers {
  lines: { item_id: string; scheme_id: string; discount_percentage: number | null }[];
  rewards: { product_id: string; quantity: number; scheme_id: string; description: string }[];
}

export function orderOffers(
  items: OrderLine[],
  schemes: SchemeDef[],
  catalogue: (productId: string) => number,
  productName: (productId: string) => string,
  declined: Set<string> = new Set()
): { result: SchemeResult; offers: OrderOffers } {
  const lines = items
    .filter((i) => i.product_id && !(Number(i.discount_percentage) > 0))
    .map((i) => ({ key: i.id, product_id: i.product_id, quantity: Number(i.quantity) || 0, unit_price: Number(i.unit_price) || 0 }));
  const result = evaluateSchemes(lines, schemes, catalogue, { declined });
  const tags = schemeLineTags(result);
  return {
    result,
    offers: {
      lines: Array.from(tags.entries()).map(([item_id, t]) => ({ item_id, scheme_id: t.scheme_id, discount_percentage: t.discount_percentage })),
      rewards: rewardLines(result, productName).map((r) => ({
        product_id: r.product_id, quantity: r.quantity, scheme_id: r.scheme_id, description: r.description,
      })),
    },
  };
}
