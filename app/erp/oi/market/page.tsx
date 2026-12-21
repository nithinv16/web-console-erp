import { redirect } from 'next/navigation'
// Market signals were written to the shared oi_market_signals table (no seller_id, so
// every seller saw every other seller's notes). There is no seller-scoped table yet,
// so this page sends sellers to the Command Center.
export default function OiMarketPage() {
  redirect('/erp/oi')
}
