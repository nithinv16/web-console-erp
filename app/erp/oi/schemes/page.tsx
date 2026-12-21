import { redirect } from 'next/navigation'
// Schemes read the shared oi_schemes table (no seller_id, empty on live). There is no
// seller-scoped schemes table yet, so this page sends sellers to the Command Center.
export default function OiSchemesPage() {
  redirect('/erp/oi')
}
