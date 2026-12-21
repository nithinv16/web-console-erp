import { redirect } from 'next/navigation'
// Older inventory dashboard written against the company-based schema: every load
// failed with "Failed to fetch warehouses" and it rendered outside the app layout.
// Stock, valuation and low-stock now live on /inventory (and /erp/inventory/*).
export default function LegacyInventoryDashboardPage() {
  redirect('/inventory')
}
