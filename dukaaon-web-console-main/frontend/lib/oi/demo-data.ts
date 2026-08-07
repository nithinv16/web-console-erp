import {
  OiDataset, Retailer, Order, Invoice, Rep, RouteBeat, Visit,
  StockItem, StockMovement, Scheme, MarketSignal, MemoryNote
} from './types'

// Deterministic seeded RNG so demo data is stable across reloads
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rnd = mulberry32(42)
const pick = <T,>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)]
const between = (min: number, max: number) => min + rnd() * (max - min)
const int = (min: number, max: number) => Math.floor(between(min, max + 1))

const TODAY = new Date()
TODAY.setHours(12, 0, 0, 0)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const daysAgo = (n: number) => {
  const d = new Date(TODAY)
  d.setDate(d.getDate() - n)
  return d
}
const daysAhead = (n: number) => daysAgo(-n)

const AREAS = ['Gandhi Market', 'Station Road', 'Old City', 'Nehru Nagar', 'Ring Road', 'Industrial Area']
const SHOP_PREFIX = ['Shri', 'New', 'Royal', 'Balaji', 'Krishna', 'Om', 'Ganesh', 'Laxmi', 'Annapurna', 'Mahavir', 'Sagar', 'Apna']
const SHOP_TYPE = ['Kirana Store', 'General Store', 'Super Mart', 'Traders', 'Provision Store', 'Departmental Store', 'Enterprises']
const OWNERS = ['Ramesh Gupta', 'Suresh Patel', 'Mahesh Jain', 'Dinesh Sharma', 'Rakesh Agarwal', 'Vijay Verma', 'Anil Mehta', 'Sanjay Singh', 'Prakash Yadav', 'Mukesh Soni', 'Kishore Bansal', 'Naresh Mittal']

function buildRetailers(): Retailer[] {
  const list: Retailer[] = []
  const archetypes: Retailer['archetype'][] = []
  for (let i = 0; i < 28; i++) {
    archetypes.push(i < 10 ? 'reliable' : i < 21 ? 'average' : 'risky')
  }
  for (let i = 0; i < 28; i++) {
    const area = AREAS[i % AREAS.length]
    const seg: Retailer['segment'] = i % 7 === 0 ? 'A' : i % 3 === 0 ? 'B' : 'C'
    list.push({
      id: `RET-${String(i + 1).padStart(3, '0')}`,
      name: `${pick(SHOP_PREFIX)} ${pick(SHOP_TYPE)} ${i + 1}`,
      owner: pick(OWNERS),
      area,
      phone: `98${int(10000000, 99999999)}`,
      credit_limit: seg === 'A' ? int(150, 300) * 1000 : seg === 'B' ? int(60, 140) * 1000 : int(20, 60) * 1000,
      credit_days: pick([7, 14, 21, 30]),
      segment: seg,
      archetype: archetypes[i],
      since: iso(daysAgo(int(200, 1400)))
    })
  }
  return list
}

function buildReps(): Rep[] {
  return [
    { id: 'REP-01', name: 'Arjun Kumar', phone: '9811223344', joined: iso(daysAgo(700)) },
    { id: 'REP-02', name: 'Salman Shaikh', phone: '9822334455', joined: iso(daysAgo(450)) },
    { id: 'REP-03', name: 'Deepak Rathod', phone: '9833445566', joined: iso(daysAgo(900)) },
    { id: 'REP-04', name: 'Manoj Pawar', phone: '9844556677', joined: iso(daysAgo(150)) }
  ]
}

function buildRoutes(retailers: Retailer[], reps: Rep[]): RouteBeat[] {
  return AREAS.map((area, idx) => ({
    id: `ROUTE-${idx + 1}`,
    name: `${area} Beat`,
    area,
    day: (idx % 6) + 1, // Mon..Sat
    rep_id: reps[idx % reps.length].id,
    retailer_ids: retailers.filter(r => r.area === area).map(r => r.id)
  }))
}

function delayFor(archetype: Retailer['archetype']): number {
  if (archetype === 'reliable') return rnd() < 0.85 ? int(-2, 1) : int(2, 6)
  if (archetype === 'average') return rnd() < 0.55 ? int(-1, 3) : int(4, 15)
  return rnd() < 0.25 ? int(0, 4) : int(8, 45)
}

function buildOrdersInvoices(retailers: Retailer[]): { orders: Order[]; invoices: Invoice[] } {
  const orders: Order[] = []
  const invoices: Invoice[] = []
  let oi = 1
  for (const r of retailers) {
    const freq = r.segment === 'A' ? 5 : r.segment === 'B' ? 7 : 10 // days between orders
    const base = r.segment === 'A' ? 42000 : r.segment === 'B' ? 18000 : 7500
    let day = int(0, freq)
    while (day < 90) {
      if (!(r.archetype === 'risky' && rnd() < 0.2)) {
        const amount = Math.round(base * between(0.6, 1.5) / 10) * 10
        const orderDate = daysAgo(day)
        const id = `ORD-${String(oi).padStart(4, '0')}`
        orders.push({ id, retailer_id: r.id, date: iso(orderDate), amount, items: int(4, 22), status: 'delivered' })
        const due = new Date(orderDate)
        due.setDate(due.getDate() + r.credit_days)
        const delay = delayFor(r.archetype)
        const paidDay = new Date(due)
        paidDay.setDate(paidDay.getDate() + delay)
        const isPaid = paidDay <= TODAY && !(day < r.credit_days && rnd() < 0.5)
        invoices.push({
          id: `INV-${String(oi).padStart(4, '0')}`,
          order_id: id,
          retailer_id: r.id,
          amount,
          issue_date: iso(orderDate),
          due_date: iso(due),
          paid_date: isPaid ? iso(paidDay) : null,
          paid_amount: isPaid ? amount : 0
        })
        oi++
      }
      day += int(Math.max(2, freq - 2), freq + 3)
    }
  }
  return { orders, invoices }
}

const NO_ORDER_REASONS = ['Stock still available', 'Shop closed', 'Owner not present', 'Waiting for scheme', 'Cash crunch', 'Bought from competitor']

function buildVisits(routes: RouteBeat[], retailers: Retailer[]): Visit[] {
  const visits: Visit[] = []
  let vi = 1
  for (let d = 13; d >= 0; d--) {
    const date = daysAgo(d)
    const dow = date.getDay()
    for (const route of routes) {
      if (route.day !== dow) continue
      for (const rid of route.retailer_ids) {
        const ret = retailers.find(r => r.id === rid)!
        const roll = rnd()
        let status: Visit['status'] = 'productive'
        if (roll > 0.9) status = 'missed'
        else if (roll > 0.62) status = 'no_order'
        const orderAmt = status === 'productive'
          ? Math.round((ret.segment === 'A' ? 40000 : ret.segment === 'B' ? 16000 : 7000) * between(0.5, 1.4) / 10) * 10
          : 0
        const collected = status !== 'missed' && rnd() < 0.55
          ? Math.round(between(2000, ret.segment === 'A' ? 60000 : 20000) / 100) * 100
          : 0
        visits.push({
          id: `VIS-${String(vi++).padStart(4, '0')}`,
          date: iso(date),
          route_id: route.id,
          rep_id: route.rep_id,
          retailer_id: rid,
          status,
          order_amount: orderAmt,
          collected_amount: collected,
          no_order_reason: status === 'no_order' ? pick(NO_ORDER_REASONS) : undefined
        })
      }
    }
  }
  return visits
}

const PRODUCTS: Array<[string, string, number, number]> = [
  ['Parle-G 800g Family Pack', 'Biscuits', 78, 90], ['Britannia Good Day 600g', 'Biscuits', 95, 110],
  ['Tata Salt 1kg', 'Staples', 24, 28], ['Aashirvaad Atta 10kg', 'Staples', 415, 465],
  ['Fortune Sunflower Oil 1L', 'Edible Oil', 132, 150], ['Saffola Gold 5L', 'Edible Oil', 890, 999],
  ['Surf Excel 1kg', 'Detergent', 118, 135], ['Ghadi Detergent 1kg', 'Detergent', 52, 60],
  ['Colgate MaxFresh 150g', 'Personal Care', 82, 95], ['Lifebuoy Soap 4x100g', 'Personal Care', 96, 112],
  ['Clinic Plus Shampoo 340ml', 'Personal Care', 148, 172], ['Maggi Noodles 12-pack', 'Instant Food', 132, 144],
  ['Everest Garam Masala 100g', 'Spices', 68, 78], ['MDH Chana Masala 100g', 'Spices', 62, 72],
  ['Amul Taaza 1L', 'Dairy', 62, 68], ['Mother Dairy Ghee 1L', 'Dairy', 545, 610],
  ['Red Label Tea 500g', 'Beverages', 245, 270], ['Nescafe Classic 90g', 'Beverages', 265, 290],
  ['Thums Up 750ml x6', 'Beverages', 210, 240], ['Frooti 160ml x30', 'Beverages', 255, 300],
  ['Haldiram Bhujia 400g', 'Snacks', 88, 99], ['Lays Magic Masala Box', 'Snacks', 190, 220],
  ['Dettol Antiseptic 550ml', 'Hygiene', 176, 199], ['Harpic 1L', 'Hygiene', 158, 178],
  ['Good Knight Refill x4', 'Household', 268, 300], ['Vim Bar 600g x3', 'Household', 78, 90],
  ['Sunfeast Dark Fantasy 300g', 'Biscuits', 105, 120], ['Bourbon 400g Value Pack', 'Biscuits', 72, 82],
  ['Kissan Ketchup 950g', 'Instant Food', 128, 145], ['Rajdhani Besan 1kg', 'Staples', 92, 105],
  ['India Gate Basmati 5kg', 'Staples', 545, 620], ['Bru Instant 100g', 'Beverages', 155, 175],
  ['Ponds Talc 400g', 'Personal Care', 165, 190], ['Fair & Lovely 80g', 'Personal Care', 118, 135],
  ['Ariel Matic 2kg', 'Detergent', 385, 430], ['Rin Bar 250g x4', 'Detergent', 68, 80],
  ['Bikaji Soan Papdi 500g', 'Snacks', 132, 150], ['Cadbury Celebrations 130g', 'Snacks', 95, 110],
  ['Pampers Medium 42s', 'Baby Care', 545, 620], ['Cerelac Wheat 300g', 'Baby Care', 232, 260]
]

function buildStock(): { stock: StockItem[]; movements: StockMovement[] } {
  const stock: StockItem[] = []
  const movements: StockMovement[] = []
  const warehouses = ['Main Godown', 'City Depot']
  let mi = 1
  PRODUCTS.forEach(([name, category, cost, mrp], i) => {
    const velocity = i % 5 === 0 ? between(28, 60) : i % 3 === 0 ? between(8, 22) : i % 7 === 0 ? between(0, 0.6) : between(2, 9)
    const qty = Math.round(velocity * between(2, i % 7 === 0 ? 90 : 25))
    const wh = warehouses[i % 2]
    stock.push({
      sku: `SKU-${String(i + 1).padStart(3, '0')}`,
      name, category,
      warehouse: wh,
      qty,
      unit_cost: cost,
      mrp,
      avg_daily_sales: Math.round(velocity * 10) / 10,
      last_sold_days_ago: velocity < 1 ? int(20, 75) : int(0, 3),
      reorder_level: Math.ceil(velocity * 7)
    })
    for (let d = 0; d < 5; d++) {
      const day = int(0, 13)
      const out = rnd() < 0.7
      movements.push({
        id: `MOV-${String(mi++).padStart(4, '0')}`,
        sku: `SKU-${String(i + 1).padStart(3, '0')}`,
        type: out ? 'out' : 'in',
        qty: out ? int(2, Math.max(3, Math.round(velocity * 3))) : int(20, 200),
        date: iso(daysAgo(day)),
        ref: out ? `ORD-${int(1, 400)}` : `GRN-${int(100, 300)}`,
        warehouse: wh
      })
    }
  })
  return { stock, movements }
}

function buildSchemes(retailers: Retailer[]): Scheme[] {
  const ids = retailers.map(r => r.id)
  const sample = (n: number) => Array.from(new Set(Array.from({ length: n * 2 }, () => pick(ids)))).slice(0, n)
  return [
    { id: 'SCH-01', name: 'Monsoon Bonanza — Buy 10 Get 1', type: 'free_goods', product_focus: 'Biscuits', start_date: iso(daysAgo(25)), end_date: iso(daysAhead(5)), budget: 150000, spent: 96000, target_count: 25, participating_ids: sample(17), baseline_sales: 410000, scheme_sales: 588000 },
    { id: 'SCH-02', name: '5% Slab Discount on Oil (5L+)', type: 'qty_discount', product_focus: 'Edible Oil', start_date: iso(daysAgo(40)), end_date: iso(daysAgo(10)), budget: 100000, spent: 100000, target_count: 28, participating_ids: sample(21), baseline_sales: 380000, scheme_sales: 502000 },
    { id: 'SCH-03', name: 'Shelf Display Incentive — Beverages', type: 'display', product_focus: 'Beverages', start_date: iso(daysAgo(15)), end_date: iso(daysAhead(15)), budget: 60000, spent: 22000, target_count: 15, participating_ids: sample(8), baseline_sales: 210000, scheme_sales: 246000 },
    { id: 'SCH-04', name: 'Detergent Cashback ₹50/case', type: 'cashback', product_focus: 'Detergent', start_date: iso(daysAgo(60)), end_date: iso(daysAgo(30)), budget: 80000, spent: 71000, target_count: 22, participating_ids: sample(12), baseline_sales: 260000, scheme_sales: 291000 },
    { id: 'SCH-05', name: 'Festive Advance Booking — Snacks', type: 'qty_discount', product_focus: 'Snacks', start_date: iso(daysAgo(5)), end_date: iso(daysAhead(25)), budget: 200000, spent: 31000, target_count: 28, participating_ids: sample(6), baseline_sales: 180000, scheme_sales: 214000 }
  ]
}

function buildSignals(reps: Rep[]): MarketSignal[] {
  const raw: Array<[MarketSignal['type'], string, MarketSignal['severity'], number, string]> = [
    ['competitor', 'Metro Distributors offering extra 2% margin on Parle range in Gandhi Market', 'high', 2, 'Gandhi Market'],
    ['competitor', 'New sub-distributor appointed by HUL covering Ring Road belt', 'high', 5, 'Ring Road'],
    ['price', 'Retailers reporting loose atta selling ₹4/kg below branded — pressure on Aashirvaad 10kg', 'medium', 3, 'Old City'],
    ['demand', 'Strong pull for small-pack shampoo sachets ahead of wedding season', 'medium', 1, 'Nehru Nagar'],
    ['stockout', 'Thums Up 750ml unavailable at 6 outlets — customers switching to Pepsi', 'high', 0, 'Station Road'],
    ['demand', 'Retailers asking for festive gift packs — advance booking interest high', 'medium', 4, 'Gandhi Market'],
    ['competitor', 'Competitor giving 21-day credit vs our 14-day on detergent category', 'medium', 6, 'Industrial Area'],
    ['price', 'MRP violation spotted: two outlets selling Fortune 1L above MRP', 'low', 7, 'Old City'],
    ['demand', 'Baby care range requested by 4 new outlets in Nehru Nagar', 'medium', 2, 'Nehru Nagar'],
    ['stockout', 'Maggi 12-pack short in Main Godown, reps unable to book orders', 'high', 1, 'Station Road'],
    ['competitor', 'Local brand tea sampling activity outside Krishna Super Mart', 'low', 9, 'Ring Road'],
    ['demand', 'Monsoon uptick in instant food & noodles across all beats', 'low', 8, 'Industrial Area']
  ]
  return raw.map((s, i) => ({
    id: `SIG-${String(i + 1).padStart(2, '0')}`,
    date: iso(daysAgo(s[3])),
    area: s[4],
    rep_id: reps[i % reps.length].id,
    type: s[0],
    note: s[1],
    severity: s[2]
  }))
}

function buildMemories(retailers: Retailer[]): MemoryNote[] {
  const notes: MemoryNote[] = []
  const templates: Array<[MemoryNote['tag'], string]> = [
    ['preference', 'Prefers delivery before 11 AM — shop gets crowded after noon'],
    ['preference', 'Only accepts stock with 6+ months shelf life remaining'],
    ['credit', 'Asks for credit extension in last week of every month — school fee cycle'],
    ['credit', 'Always pays by UPI same day if reminded on phone before visit'],
    ['complaint', 'Complained about damaged outer cartons in last delivery — check packing'],
    ['opportunity', 'Renovating shop, planning to add a cold drinks fridge — pitch beverages'],
    ['opportunity', 'Interested in baby care range if margin > 12%'],
    ['general', 'Brother runs another shop in Ring Road — potential referral'],
    ['preference', 'Does not stock loose items, only branded packs'],
    ['credit', 'Payment habits improved after moving to weekly settlement'],
    ['complaint', 'Was billed twice for INV in March — resolved, but sensitive about billing'],
    ['opportunity', 'High footfall on weekends — good candidate for display schemes']
  ]
  const authors = ['Arjun Kumar', 'Salman Shaikh', 'Deepak Rathod', 'Manoj Pawar']
  retailers.forEach((r, i) => {
    const count = i % 3 === 0 ? 3 : i % 2 === 0 ? 2 : 1
    for (let k = 0; k < count; k++) {
      const t = templates[(i + k * 5) % templates.length]
      notes.push({
        id: `MEM-${r.id}-${k}`,
        retailer_id: r.id,
        date: iso(daysAgo(int(2, 80))),
        author: authors[(i + k) % authors.length],
        note: t[1],
        tag: t[0]
      })
    }
  })
  return notes
}

let cached: OiDataset | null = null

export function getDemoDataset(): OiDataset {
  if (cached) return cached
  const retailers = buildRetailers()
  const reps = buildReps()
  const routes = buildRoutes(retailers, reps)
  const { orders, invoices } = buildOrdersInvoices(retailers)
  const visits = buildVisits(routes, retailers)
  const { stock, movements } = buildStock()
  const schemes = buildSchemes(retailers)
  const signals = buildSignals(reps)
  const memories = buildMemories(retailers)
  cached = { retailers, orders, invoices, reps, routes, visits, stock, movements, schemes, signals, memories, source: 'demo' }
  return cached
}
