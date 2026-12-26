import { redirect } from 'next/navigation'
// The old page read batch_tracking / erp_products, which do not exist. Batches and expiry
// now live in the ERP (20261227000001_batches_and_expiry.sql).
export default function LegacyInventoryExpiringPage() {
  redirect('/erp/inventory/batches')
}
