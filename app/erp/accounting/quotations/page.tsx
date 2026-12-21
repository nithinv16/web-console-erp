import { redirect } from 'next/navigation'

// One quotations module: /erp/sales/quotations (table `quotations`, seller-scoped).
// This duplicate read a different schema (company_id / `date`) and never loaded.
export default function LegacyQuotationsPage() {
  redirect('/erp/sales/quotations')
}
