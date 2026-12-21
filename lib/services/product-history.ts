/**
 * Can a product be deleted, or only deactivated?
 *
 * Deleting a `products` row CASCADES to inventory_stock, inventory_transactions (the
 * stock ledger), purchase_history (retailers' buying history in the DukaaOn app),
 * product_reviews and more, and blanks the product on invoice, quotation and order
 * lines. A product that has ever moved stock, been billed or been bought must be
 * deactivated instead, so its history and stock value survive.
 */
interface Client {
  from: (table: string) => any
}

export async function productHasHistory(supabase: Client, sellerId: string, productId: string): Promise<boolean> {
  const head = { count: 'exact', head: true }
  const [ledger, billed, bought] = await Promise.all([
    supabase.from('inventory_transactions').select('id', head).eq('seller_id', sellerId).eq('product_id', productId),
    supabase.from('invoice_items').select('id', head).eq('product_id', productId),
    supabase.from('purchase_history').select('id', head).eq('product_id', productId),
  ])
  // A lookup that fails must not allow the delete: assume there is history.
  if (ledger.error || billed.error) return true
  // purchase_history may not be readable by sellers; treat an error there as "unknown, keep".
  return (ledger.count || 0) > 0 || (billed.count || 0) > 0 || !!bought.error || (bought.count || 0) > 0
}
