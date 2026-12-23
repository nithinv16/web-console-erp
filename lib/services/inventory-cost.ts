/**
 * Cost per unit of each product across all of its warehouse rows (inventory_stock).
 *
 * Quantity-weighted: SUM(quantity x average_cost) / SUM(quantity), over rows with a
 * positive cost. When none of those rows holds stock any more, the plain mean of their
 * costs is used. The result does not depend on the order of the rows. Products with no
 * positive cost anywhere are left out, so callers can report them as uncosted.
 */
export interface StockCostRow {
  product_id: string
  average_cost: number | string | null
  quantity: number | string | null
}

export function weightedAverageCosts(rows: StockCostRow[]): Map<string, number> {
  const acc = new Map<string, { value: number; qty: number; costSum: number; costCount: number }>()
  for (const row of rows) {
    const cost = Number(row.average_cost)
    if (!(cost > 0)) continue
    const qty = Math.max(0, Number(row.quantity) || 0)
    const a = acc.get(row.product_id) || { value: 0, qty: 0, costSum: 0, costCount: 0 }
    a.value += qty * cost
    a.qty += qty
    a.costSum += cost
    a.costCount += 1
    acc.set(row.product_id, a)
  }
  const out = new Map<string, number>()
  acc.forEach((a, productId) => {
    out.set(productId, a.qty > 0 ? a.value / a.qty : a.costSum / a.costCount)
  })
  return out
}
