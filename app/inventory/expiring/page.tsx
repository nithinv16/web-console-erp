import { redirect } from 'next/navigation'
// Read batch_tracking / erp_products, which do not exist; stock is not tracked by batch or expiry date yet, so there is nothing to list.
export default function LegacyInventoryExpiringPage() {
  redirect('/inventory')
}
