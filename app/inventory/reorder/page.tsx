import { redirect } from 'next/navigation'
// Needs reorder_alerts / purchase_requisitions tables that do not exist, and loaded warehouses by company_id. Low and out-of-stock products are on the Inventory page tabs.
export default function LegacyInventoryReorderPage() {
  redirect('/inventory')
}
