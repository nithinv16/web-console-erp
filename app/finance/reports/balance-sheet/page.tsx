import { redirect } from 'next/navigation'
// Read chart_of_accounts (not deployed), so it always showed an empty, 'balanced' sheet of zeros. Not linked from any menu.
export default function LegacyBalanceSheetPage() {
  redirect('/erp/accounting/reports')
}
