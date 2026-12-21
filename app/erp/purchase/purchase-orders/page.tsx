import { redirect } from 'next/navigation'

// Duplicate of /erp/purchase/orders written against a different (non-existent) schema;
// its filter crashed on the first real purchase order. One purchase-order list only.
export default function LegacyPurchaseOrdersPage() {
  redirect('/erp/purchase/orders')
}
