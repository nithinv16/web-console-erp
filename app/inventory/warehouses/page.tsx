import { redirect } from 'next/navigation'
// Written for a company-based warehouses schema (company_id, status, capacity) that is not deployed: every load failed with 'Failed to fetch warehouses'. One warehouse page only.
export default function LegacyInventoryWarehousesPage() {
  redirect('/erp/inventory/warehouses')
}
