import { redirect } from 'next/navigation'
// Seller trade schemes live at /erp/sales/schemes (20261225000001_trade_schemes.sql).
export default function OiSchemesPage() {
  redirect('/erp/sales/schemes')
}
