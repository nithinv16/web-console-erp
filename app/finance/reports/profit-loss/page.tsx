import { redirect } from 'next/navigation'
// Read chart_of_accounts (not deployed; there is no ledger), so every figure was 0. Profit & loss from invoices, expenses and payroll is on ERP Financial Reports.
export default function LegacyProfitLossPage() {
  redirect('/erp/accounting/reports')
}
