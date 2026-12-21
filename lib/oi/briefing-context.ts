/**
 * Context for the AI briefing (/oi-api/insights). Server-only.
 *
 * Two parts:
 *  - PLATFORM_CONTEXT: what DukaaOn is and which screens exist, so the model's actions
 *    point at real places in the console instead of generic advice.
 *  - loadSellerProfile(): who this seller is (business, type, town, catalogue), read
 *    with the caller's own Supabase session, so it is always their own data.
 *
 * Operational details (customers, dues, stock, visits) come from the Command Center,
 * which already holds them, and are validated by sanitizeBriefingDetails() below.
 */

export const PLATFORM_CONTEXT = [
  'PLATFORM: DukaaOn is a B2B ordering platform in India (strongest in Kerala). Retail shops (kirana stores, mini supermarkets) order from wholesalers, distributors and manufacturers on the DukaaOn retailer app.',
  'The seller uses the DukaaOn seller console (seller.dukaaon.in). Sellers can also use it purely as their ERP, with customers who never use the app.',
  'How things work on the platform:',
  '- A DukaaOn app order arrives as pending; the seller must accept or reject it in Orders. Unanswered orders frustrate retailers.',
  '- Most app orders are cash on delivery. Credit exists only where the seller issued an invoice with a due date.',
  '- Payments against invoices are recorded in ERP > Accounting > Invoices (Record payment) or Payments. A balance only goes down once a payment is recorded there.',
  '- Products whose price is still a placeholder (price review needed) are shown to retailers as "price on delivery"; fixing prices is done in Products.',
  '- Stock goes in through Purchase Orders (receive), opening stock, Stock Adjustments or Stock Taking, and goes out through invoices, Quick Billing (POS) and accepted app orders.',
  'Screens the seller can act in (use these names): Orders; Quick Billing (POS counter sales); Products; Inventory; Customers; Deliveries (book delivery of an order); ERP > Sales Orders, Quotations, Customers; ERP > Purchase Orders, Suppliers, RFQ; ERP > Products, Stock Taking, Stock Adjustments, Warehouses; ERP > Accounting > Invoices, Payments, Expenses, Financial Reports, GST Reconciliation; ERP > HR > Employees, Payroll; Operational Intelligence > Command Center, Retailer Intelligence, Area Coverage, Visit Plan (log customer visits), Field Force, Credit & Collections, Stock Intelligence.',
  'The console cannot send WhatsApp messages or SMS to customers itself: suggest calling or visiting instead.',
].join('\n')

export interface SellerProfile {
  businessName: string
  ownerName: string
  sellerType: string
  yearsInBusiness: number | null
  town: string
  description: string
  catalogue: {
    products: number
    sellable: number
    priceReviewNeeded: number
    outOfStock: number
    topCategories: string[]
  }
}

const clean = (v: unknown, max = 80) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f<>`]/g, ' ') // no control chars or tag-like text in the prompt
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)

/** The seller's own profile and catalogue summary. Never throws: missing parts stay empty. */
export async function loadSellerProfile(supabase: any, sellerId: string): Promise<SellerProfile> {
  const [sd, prods] = await Promise.all([
    supabase.from('seller_details')
      .select('business_name, owner_name, seller_type, years_in_business, address, location_address, description')
      .eq('user_id', sellerId).maybeSingle(),
    // products RLS is not seller-scoped on the shared database: always filter by seller.
    supabase.from('products')
      .select('category, status, is_active, stock_available, price_review_required')
      .eq('seller_id', sellerId).limit(5000),
  ])
  const d = sd?.data || {}
  const addr = d.address && typeof d.address === 'object' ? d.address : {}
  const rows: any[] = prods?.data || []
  const sellable = rows.filter((p) => p.is_active !== false && ['available', 'active'].includes(String(p.status || '').toLowerCase()))
  const byCat = new Map<string, number>()
  for (const p of sellable) {
    const c = clean(p.category, 40)
    if (c) byCat.set(c, (byCat.get(c) || 0) + 1)
  }
  return {
    businessName: clean(d.business_name) || 'this seller',
    ownerName: clean(d.owner_name, 40),
    sellerType: clean(d.seller_type, 30) || 'seller',
    yearsInBusiness: Number.isFinite(Number(d.years_in_business)) && d.years_in_business != null ? Number(d.years_in_business) : null,
    town: [clean(addr.city || addr.district, 40), clean(addr.state, 30)].filter(Boolean).join(', ') || clean(d.location_address, 60),
    description: clean(d.description, 120),
    catalogue: {
      products: rows.length,
      sellable: sellable.length,
      priceReviewNeeded: sellable.filter((p) => p.price_review_required === true).length,
      outOfStock: sellable.filter((p) => Number(p.stock_available) <= 0).length,
      topCategories: Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([c, n]) => `${c} (${n})`),
    },
  }
}

export function describeSeller(p: SellerProfile): string {
  const c = p.catalogue
  return [
    `SELLER: ${p.businessName}${p.ownerName ? `, owner ${p.ownerName}` : ''}. Type: ${p.sellerType}.` +
      `${p.yearsInBusiness != null ? ` ${p.yearsInBusiness} years in business.` : ''}${p.town ? ` Based in ${p.town}.` : ''}` +
      `${p.description && p.description.toLowerCase() !== p.sellerType.toLowerCase() ? ` About: ${p.description}.` : ''}`,
    `Catalogue: ${c.sellable} product${c.sellable === 1 ? '' : 's'} on sale (${c.products} in total)` +
      `${c.topCategories.length ? `; main categories ${c.topCategories.join(', ')}` : ''}.` +
      `${c.priceReviewNeeded ? ` ${c.priceReviewNeeded} products still have a placeholder price.` : ''}` +
      `${c.outOfStock ? ` ${c.outOfStock} products on sale show zero stock.` : ''}`,
    p.ownerName ? `Address the owner by first name (${p.ownerName.split(' ')[0]}) at most once.` : '',
  ].filter(Boolean).join('\n')
}

// ---------------------------------------------------------------------------
// Operational details sent by the Command Center (the seller's own data)
// ---------------------------------------------------------------------------

const MAX_ITEMS = 8

function list(v: unknown, map: (x: any) => Record<string, string | number | null> | null) {
  if (!Array.isArray(v)) return []
  return v.slice(0, MAX_ITEMS).map((x) => (x && typeof x === 'object' ? map(x) : null)).filter(Boolean) as Array<Record<string, string | number | null>>
}
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null)

/** Accept only known fields, short strings and capped lists. Unknown fields are dropped. */
export function sanitizeBriefingDetails(raw: unknown) {
  const d: any = raw && typeof raw === 'object' ? raw : {}
  return {
    topCustomers: list(d.topCustomers, (x) => ({
      name: clean(x.name), area: clean(x.area, 40), channel: clean(x.channel, 20),
      business90: clean(x.business90, 20), outstanding: clean(x.outstanding, 20), overdue: clean(x.overdue, 20),
      lastOrder: clean(x.lastOrder, 20), lastVisit: clean(x.lastVisit, 20), trust: clean(x.trust, 30),
    })),
    toChase: list(d.toChase, (x) => ({
      name: clean(x.name), overdue: clean(x.overdue, 20), outstanding: clean(x.outstanding, 20),
      avgDaysLate: num(x.avgDaysLate), lastVisit: clean(x.lastVisit, 20),
    })),
    visitNext: list(d.visitNext, (x) => ({ name: clean(x.name), area: clean(x.area, 40), why: clean(x.why, 160) })),
    reorder: list(d.reorder, (x) => ({
      product: clean(x.product), inStock: clean(x.inStock, 30), soldLast30Days: clean(x.soldLast30Days, 30),
      daysOfStockLeft: num(x.daysOfStockLeft), suggestedOrder: clean(x.suggestedOrder, 30),
    })),
    notMoving: list(d.notMoving, (x) => ({ product: clean(x.product), inStock: clean(x.inStock, 30), valueAtCost: clean(x.valueAtCost, 20) })),
    alerts: list(d.alerts, (x) => ({ severity: clean(x.severity, 10), message: clean(x.message, 200) })),
  }
}
