// Tests for 20261230000000_profit_drilldown.sql: profit per bill line from recorded issue
// cost, free goods, supplier share, returns at original cost, damaged returns, unknown cost.
// Run: node scripts/db-tests/profit.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const R = '00000000-0000-0000-0000-0000000000cc'
const TEA = '10000000-0000-0000-0000-00000000000a'
const SOAP = '10000000-0000-0000-0000-00000000000b'
const RICE = '10000000-0000-0000-0000-00000000000c'
const CA = '20000000-0000-0000-0000-00000000000a'
const SUP = '30000000-0000-0000-0000-00000000000a'

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name) } else { fail++; console.log('FAIL', name, extra) }
}
async function as(uid, sql, role = 'authenticated') {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claim.role', $2, false),
                         set_config('request.jwt.claims', $3, false)`, [uid ?? '', role, JSON.stringify({ sub: uid, role })])
  await db.exec(`SET ROLE ${role}`)
  try {
    if (/;\s*\S/.test(sql.trim().replace(/;\s*$/, ''))) { await db.exec(sql); return { rows: [] } }
    return { rows: (await db.query(sql)).rows }
  } catch (e) { return { error: e.message } } finally { await db.exec('RESET ROLE') }
}
async function pg(sql) {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', '', false), set_config('request.jwt.claims', '', false)`)
  try {
    if (/;\s*\S/.test(sql.trim().replace(/;\s*$/, ''))) { await db.exec(sql); return { rows: [] } }
    return { rows: (await db.query(sql)).rows }
  } catch (e) { return { error: e.message } }
}
const n = Number
const j = (v) => JSON.stringify(v).replace(/'/g, "''")
let req = 0
const WH = `erp_ensure_default_warehouse('${S}')`
const stockIn = (p, q, cost) => as(S, `SELECT erp_apply_stock_movement('${S}', '${p}', ${WH}, 'in', ${q}, ${cost}) AS r`)
const bill = async (lines, extra = '') => {
  const r = await as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${CA}', p_lines => '${j(lines)}', p_request_id => 'inv-${++req}'${extra}) AS r`)
  if (r.error) throw new Error(r.error)
  return r.rows[0].r.invoice_id
}
const lines = async (inv) => (await as(S, `SELECT * FROM erp_profit_lines('${S}', NULL, NULL, '${inv}')`)).rows || []
const totals = (rows) => {
  const known = rows.filter((r) => r.cost_status !== 'unknown')
  const revenue = rows.reduce((s, r) => s + n(r.net_revenue), 0)
  const cost = known.reduce((s, r) => s + n(r.cost || 0), 0)
  const kr = known.reduce((s, r) => s + n(r.net_revenue), 0)
  return { revenue: Math.round(revenue * 100) / 100, cost: Math.round(cost * 100) / 100, profit: Math.round((kr - cost) * 100) / 100,
    margin: kr > 0 ? Math.round(((kr - cost) / kr) * 10000) / 100 : null, unknown: rows.length - known.length }
}

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002'),('${R}','9000000003');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller'),('${R}','9000000003','retailer');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status, gst_number) VALUES
    ('${S}','A Traders','Asha','wholesaler','approved','32ABCDE1234F1Z5'),('${S2}','B Traders','Babu','wholesaler','approved',NULL);
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit, tax_inclusive) VALUES
    ('${TEA}','${S}','Tea',100,0,'pcs',false),('${SOAP}','${S}','Soap',118,18,'pcs',true),('${RICE}','${S}','Rice',50,0,'kg',false);
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CA}','${S}','Shop A','9000000011');
  INSERT INTO suppliers (id, seller_id, name) VALUES ('${SUP}','${S}','Tea Co');
`)
ok('fixtures', !r.error, r.error)
await stockIn(TEA, 30, 60)
await stockIn(SOAP, 10, 70)

// ---------------------------------------------------------------------------
// F14.1: 10 at ₹100 net and 1 free, all at ₹60 cost; paid in two parts
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_save_scheme('${S}', '${j({ name: 'Tea 10+1', kind: 'free_goods', buy_quantity: 10, free_quantity: 1, sponsor_supplier_id: SUP, sponsor_value: 30 })}', '${j([TEA])}', '[]', NULL) AS r`)
const SCH = r.rows?.[0]?.r?.scheme_id
await as(S, `SELECT erp_set_scheme_status('${S}', '${SCH}', 'active') AS r`)
const INV1 = await bill([{ product_id: TEA, quantity: 10, unit_price: 100, scheme_id: SCH }, { product_id: TEA, quantity: 1, unit_price: 0, scheme_id: SCH, scheme_role: 'reward' }])
await as(S, `SELECT erp_record_payment('${S}', '${INV1}', 400, 'cash', NULL, NULL, NULL, NULL, 'p1') AS r`)
await as(S, `SELECT erp_record_payment('${S}', '${INV1}', 600, 'upi', NULL, NULL, NULL, NULL, 'p2') AS r`)
let L = await lines(INV1)
let t = totals(L)
ok('F14.1: revenue ₹1000, cost ₹660, profit ₹340, margin 34%', t.revenue === 1000 && t.cost === 660 && t.profit === 340 && t.margin === 34, JSON.stringify({ t, L }))
ok('...the free unit is its own line: ₹0 revenue, ₹60 cost', L.some((x) => x.is_free && n(x.net_revenue) === 0 && n(x.cost) === 60), JSON.stringify(L))
ok("...the supplier's share (₹30) is shown apart, not in profit", L.reduce((s, x) => s + n(x.supplier_share), 0) === 30, JSON.stringify(L))
ok('...two payments do not change anything (one row per line)', L.length === 2)

// ---------------------------------------------------------------------------
// F14.2: cost goes up to ₹80; the old bill keeps ₹340; a bill with no issue is unknown
// ---------------------------------------------------------------------------
await stockIn(TEA, 100, 92)   // average now (19*60 + 100*92) / 119 ≈ 86.9
r = await pg(`SELECT round(average_cost, 2) a FROM inventory_stock WHERE product_id = '${TEA}'`)
ok('the current average cost has moved up', n(r.rows[0].a) > 80, JSON.stringify(r.rows))
t = totals(await lines(INV1))
ok('F14.2: the old bill still shows ₹340', t.profit === 340 && t.cost === 660, JSON.stringify(t))
const INV_NOSTOCK = await bill([{ product_id: RICE, quantity: 5, unit_price: 50 }], `, p_apply_stock_movement => false`)
L = await lines(INV_NOSTOCK)
ok('...a bill whose goods never left stock is flagged unknown, not costed at today\'s price', L[0]?.cost_status === 'unknown' && L[0].cost == null && totals(L).margin === null, JSON.stringify(L))

// ---------------------------------------------------------------------------
// F14.3: 2 at ₹100 net costing ₹60; good return of 1 after the cost changed
// ---------------------------------------------------------------------------
// Set the cost to ₹60 for the sale, then to ₹80 before the return.
await pg(`UPDATE inventory_stock SET average_cost = 60 WHERE product_id = '${TEA}'`)
const INV3 = await bill([{ product_id: TEA, quantity: 2, unit_price: 100 }])
await pg(`UPDATE inventory_stock SET average_cost = 80 WHERE product_id = '${TEA}'`)
const ITEM3 = (await pg(`SELECT id FROM invoice_items WHERE invoice_id = '${INV3}'`)).rows[0].id
r = await as(S, `SELECT erp_create_credit_note('${S}', '${INV3}', '${j([{ invoice_item_id: ITEM3, quantity: 1 }])}', 'good return') AS r`)
ok('a good return of 1 unit', !r.error, JSON.stringify(r))
L = await lines(INV3)
t = totals(L)
ok('F14.3: net revenue ₹100, net cost ₹60, profit ₹40', t.revenue === 100 && t.cost === 60 && t.profit === 40, JSON.stringify({ t, L }))
r = await pg(`SELECT unit_cost::numeric c FROM inventory_transactions WHERE reference_type = 'credit_note' AND product_id = '${TEA}' AND transaction_type = 'in'`)
ok('...the returned unit came back into stock at its ₹60 sale cost, not ₹80', n(r.rows[0]?.c) === 60, JSON.stringify(r.rows))
r = await pg(`SELECT round(average_cost, 2) a, quantity::numeric q FROM inventory_stock WHERE product_id = '${TEA}'`)
const expectedAvg = Math.round(((n(r.rows[0].q) - 1) * 80 + 60) / n(r.rows[0].q) * 100) / 100
ok('...and the average cost takes it in at ₹60', n(r.rows[0].a) === expectedAvg, JSON.stringify({ rows: r.rows, expectedAvg }))

// Damaged return: not put back in stock, so the cost stays as a loss.
const INV4 = await bill([{ product_id: SOAP, quantity: 2, unit_price: 118 }])
const ITEM4 = (await pg(`SELECT id FROM invoice_items WHERE invoice_id = '${INV4}'`)).rows[0].id
await as(S, `SELECT erp_create_credit_note('${S}', '${INV4}', '${j([{ invoice_item_id: ITEM4, quantity: 1 }])}', 'damaged in transit', NULL, false) AS r`)
L = await lines(INV4)
const ret = L.find((x) => x.is_return)
ok('a damaged return reverses revenue only; its cost stays as a loss', ret?.cost_status === 'kept_as_loss' && n(ret.cost) === 0 && n(ret.net_revenue) === -100, JSON.stringify(L))
t = totals(L)
ok('...soap: revenue ₹100 (ex GST), cost ₹140 for 2 units, loss ₹40', t.revenue === 100 && t.cost === 140 && t.profit === -40, JSON.stringify(t))

// Service lines carry no cost; period filter; drill-through.
const INV5 = await bill([{ description: 'Delivery', quantity: 1, unit_price: 50, tax_rate: 0 }])
L = await lines(INV5)
ok('a service line is "not stock", cost 0', L[0]?.cost_status === 'not_stock' && n(L[0].cost) === 0, JSON.stringify(L))
r = await as(S, `SELECT count(*) c FROM erp_profit_lines('${S}', (NOW() AT TIME ZONE 'Asia/Kolkata')::date, (NOW() AT TIME ZONE 'Asia/Kolkata')::date)`)
ok('the period report includes every line of every bill once', n(r.rows[0].c) === 2 + 1 + 2 + 2 + 1, JSON.stringify(r))
r = await as(S, `SELECT direction, quantity::numeric q, unit_cost::numeric c FROM erp_profit_movements('${S}', '${INV3}') ORDER BY created_at`)
ok('drill-through shows the issue and the return movements with their cost', r.rows?.length === 2 && r.rows[0].direction === 'out' && n(r.rows[0].c) === 60 && r.rows[1].direction === 'in', JSON.stringify(r))

// Buyers and other sellers see no cost.
r = await as(R, `SELECT * FROM erp_profit_lines('${S}')`)
ok('a retailer cannot read the profit lines', !!r.error, JSON.stringify(r))
r = await as(S2, `SELECT * FROM erp_profit_lines('${S}')`)
ok('another seller cannot read them', !!r.error, JSON.stringify(r))
r = await as(S2, `SELECT count(*) c FROM erp_profit_lines('${S2}')`)
ok("...and its own report has none of this seller's lines", n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S, `SELECT erp_sale_issue_unit_cost('${INV3}', '${TEA}') AS r`)
ok('the internal cost helper is not callable by a seller', /permission denied/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
