import { redirect } from 'next/navigation'
// Read chart_of_accounts (not deployed) and failed on Generate. Cash received is on ERP Financial Reports.
export default function LegacyCashFlowPage() {
  redirect('/erp/accounting/reports')
}
