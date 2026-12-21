/**
 * Set a product's on-hand stock through the ERP stock ledger.
 *
 * `products.stock_available` is a rollup: a trigger on `inventory_stock` rewrites it to
 * SUM(available_quantity) after every movement (erp_rollup_product_stock). Writing the
 * column directly therefore only lasts until the next POS sale, invoice or shipment,
 * which recompute it from the ledger and silently undo the edit. And a product that
 * has stock_available but no inventory_stock row cannot be invoiced at all: the POS and
 * invoice commands check inventory_stock and report "only 0 in stock".
 *
 * This posts the difference between the target and the current ledger total as one
 * movement in the seller's default warehouse, so the ledger, its audit rows
 * (inventory_transactions) and the rollup all agree.
 */
export interface StockLedgerClient {
  from: (table: string) => any
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: any; error: any }>
}

export interface SetStockResult {
  /** Signed change that was posted (0 when nothing needed to change). */
  delta: number
}

export async function setProductStock(
  supabase: StockLedgerClient,
  sellerId: string,
  productId: string,
  targetQuantity: number,
  note: string
): Promise<SetStockResult> {
  if (!Number.isFinite(targetQuantity) || targetQuantity < 0) {
    throw new Error('Stock must be zero or more')
  }

  const { data: rows, error: readError } = await supabase
    .from('inventory_stock')
    .select('available_quantity')
    .eq('seller_id', sellerId)
    .eq('product_id', productId)
  if (readError) throw new Error(readError.message)

  const current = (rows || []).reduce(
    (sum: number, r: { available_quantity: number | string | null }) => sum + (Number(r.available_quantity) || 0),
    0
  )
  // Quantities are NUMERIC(14,3); compare at that precision.
  const delta = Math.round((targetQuantity - current) * 1000) / 1000
  if (delta === 0) return { delta: 0 }

  const { data: warehouseId, error: warehouseError } = await supabase.rpc('erp_ensure_default_warehouse', {
    p_seller_id: sellerId,
  })
  if (warehouseError) throw new Error(warehouseError.message)

  // erp_apply_stock_movement treats every type except 'in' as outbound.
  const { error: moveError } = await supabase.rpc('erp_apply_stock_movement', {
    p_seller_id: sellerId,
    p_product_id: productId,
    p_warehouse_id: warehouseId,
    p_transaction_type: delta > 0 ? 'in' : 'out',
    p_quantity: Math.abs(delta),
    p_reference_type: 'stock_adjustment',
    p_notes: note,
    p_created_by: sellerId,
  })
  if (moveError) throw new Error(moveError.message)

  return { delta }
}
