import { redirect } from 'next/navigation'
// Its API read invoice_line_items / invoices.company_id (not deployed) and failed with DATABASE_ERROR. The GST summary (CGST/SGST/IGST) is on ERP Financial Reports.
export default function LegacyStateLiabilityPage() {
  redirect('/erp/accounting/reports')
}
