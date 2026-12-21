import { redirect } from 'next/navigation'
// Read products by company_id (not a column) and never finished loading. Products are managed on /products and /erp/inventory/products.
export default function LegacyInventoryProductsPage() {
  redirect('/products')
}
