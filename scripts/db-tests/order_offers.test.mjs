// Tests for 20270107000000_order_offers.sql: offers on bills raised from sales orders.
// Run: node scripts/db-tests/order_offers.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const TEA = '10000000-0000-0000-0000-00000000000a'
const SOAP = '10000000-0000-0000-0000-00000000000b'
const SACHET = '10000000-0000-0000-0000-00000000000c'
const P_S2 = '10000000-0000-0000-0000-0000000000b1'
const CA = '20000000-0000-0000-0000-00000000000a'
const CB = '20000000-0000-0000-0000-00000000000b'

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name) } else { fail++; console.log('FAIL', name, extra) }
}
async function as(uid, sql) {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claim.role', 'authenticated', false),
                         set_config('request.jwt.claims', $2, false)`, [uid ?? '', JSON.stringify({ sub: uid, role: 'authenticated' })])
  await db.exec('SET ROLE authenticated')
  try { return { rows: (await db.query(sql)).rows } } catch (e) { return { error: e.message } } finally { await db.exec('RESET ROLE') }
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
const one = async (sql, uid = S) => { const r = await as(uid, sql); return r.error ? { error: r.error } : r.rows[0]?.r }
let req = 0
const save = (fields, products = [], members = []) =>
  one(`SELECT erp_save_scheme('${S}', '${j(fields)}', '${j(products)}', '${j(members)}', NULL) AS r`)
const activate = (id) => one(`SELECT erp_set_scheme_status('${S}', '${id}', 'active') AS r`)
const order = async (lines, customer = CA) => {
  const r = await one(`SELECT erp_create_sales_order(p_seller_id => '${S}', p_customer_id => '${customer}', p_status => 'confirmed',
    p_lines => '${j(lines)}', p_request_id => 'so-${++req}') AS r`)
  const items = r?.sales_order_id ? (await pg(`SELECT id, product_id FROM sales_order_items WHERE sales_order_id = '${r.sales_order_id}' ORDER BY sort_order, created_at`)).rows : []
  return { id: r?.sales_order_id, items, error: r?.error }
}
const convert = (so, offers, key = `cv-${++req}`, uid = S) =>
  one(`SELECT erp_convert_sales_order_to_invoice('${S}', '${so}', NULL, NULL, NULL, NULL, '${key}'${offers === undefined ? '' : `, '${j(offers)}'`}) AS r`, uid)
const lines = async (inv) => (await pg(`SELECT product_id, quantity::numeric q, unit_price::numeric p, discount_percentage::numeric d,
  scheme_id, scheme_role, total_amount::numeric t, description FROM invoice_items WHERE invoice_id = '${inv}' ORDER BY sort_order`)).rows
const stockOf = async (pid) => n((await pg(`SELECT COALESCE(sum(quantity),0) q FROM inventory_stock WHERE product_id = '${pid}'`)).rows[0].q)

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES
    ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES
    ('${TEA}','${S}','Tea',100,0,'pcs'),('${SOAP}','${S}','Soap',40,0,'pcs'),('${SACHET}','${S}','Shampoo sachet',2,0,'pcs'),
    ('${P_S2}','${S2}','Rice',40,0,'kg');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CA}','${S}','Shop A','9000000011'),('${CB}','${S}','Shop B','9000000012');
`)
ok('fixtures', !r.error, r.error)
for (const [pid, q] of [[TEA, 60], [SOAP, 40], [SACHET, 10]]) {
  await one(`SELECT erp_apply_stock_movement('${S}', '${pid}', erp_ensure_default_warehouse('${S}'), 'in', ${q}, 60) AS r`)
}
r = await save({ name: 'Tea 10+1', kind: 'free_goods', buy_quantity: 10, free_quantity: 1 }, [TEA])
const T1 = r?.scheme_id
await activate(T1)
r = await save({ name: 'Soap 5%', kind: 'discount', discount_percent: 5 }, [SOAP])
const D1 = r?.scheme_id
await activate(D1)
r = await save({ name: 'Shop B only', kind: 'free_goods', audience: 'customers', buy_quantity: 1, free_quantity: 1, reward_product_id: SACHET, max_redemptions: 1 }, [SOAP], [{ customer_id: CB }])
const B1 = r?.scheme_id
await activate(B1)
ok('three offers running', !!T1 && !!D1 && !!B1, JSON.stringify(r))

// ---------------------------------------------------------------------------
// Free goods and a discount on a converted order
// ---------------------------------------------------------------------------
let so = await order([{ product_id: TEA, quantity: 10, unit_price: 100 }, { product_id: SOAP, quantity: 5, unit_price: 40 }])
ok('a confirmed order: 10 Tea and 5 Soap', !!so.id && so.items.length === 2, JSON.stringify(so))
const offers1 = {
  lines: [{ item_id: so.items[0].id, scheme_id: T1, discount_percentage: null }, { item_id: so.items[1].id, scheme_id: D1, discount_percentage: 5 }],
  rewards: [{ product_id: TEA, quantity: 1, scheme_id: T1, description: 'Tea (free: Tea 10+1)' }],
}
const tea0 = await stockOf(TEA)
r = await convert(so.id, offers1, 'cv-a')
const INV1 = r?.invoice_id
ok('invoiced with the offers: ₹1,000 Tea + ₹190 Soap (5% off ₹200) = ₹1,190', n(r?.total_amount) === 1190 && n(r?.offers_applied) === 2, JSON.stringify(r))
let L = await lines(INV1)
ok('Tea line is the offer\'s qualifying line', L[0]?.scheme_id === T1 && L[0].scheme_role === 'qualifying' && n(L[0].d) === 0, JSON.stringify(L))
ok('Soap line carries the 5% discount offer', L[1]?.scheme_id === D1 && L[1].scheme_role === 'qualifying' && n(L[1].d) === 5 && n(L[1].t) === 190, JSON.stringify(L))
ok('a free Tea line at ₹0, named for the offer', L.length === 3 && L[2].product_id === TEA && n(L[2].q) === 1 && n(L[2].p) === 0
  && L[2].scheme_role === 'reward' && /free: Tea 10\+1/.test(L[2].description), JSON.stringify(L))
ok('11 Tea leave stock (the free one too)', (await stockOf(TEA)) === tea0 - 11)
r = await one(`SELECT jsonb_agg(u) AS r FROM erp_scheme_usage('${S}') u WHERE scheme_id IN ('${T1}', '${D1}')`)
ok('both offers count the bill as used', r?.length === 2 && r.every((u) => n(u.bills) === 1), JSON.stringify(r))
r = await convert(so.id, offers1, 'cv-a')
ok('the same request again replays the same bill', r?.invoice_id === INV1 && r?.idempotent_replay === true, JSON.stringify(r))

// Without offers: as before.
so = await order([{ product_id: TEA, quantity: 10, unit_price: 100 }])
r = await convert(so.id, undefined)
ok('without offers the bill is the order as it was (old 7-argument call)', n(r?.total_amount) === 1000 && (await lines(r?.invoice_id)).length === 1, JSON.stringify(r))

// ---------------------------------------------------------------------------
// Refusals (the order stays uninvoiced)
// ---------------------------------------------------------------------------
so = await order([{ product_id: SOAP, quantity: 2, unit_price: 40 }])
const notInvoiced = async (id) => (await pg(`SELECT invoice_id FROM sales_orders WHERE id = '${id}'`)).rows[0].invoice_id === null
r = await convert(so.id, { lines: [{ item_id: so.items[0].id, scheme_id: B1 }], rewards: [{ product_id: SACHET, quantity: 1, scheme_id: B1 }] })
ok("an offer for another customer is refused", /SCHEME_NOT_FOR_CUSTOMER/.test(r?.error || '') && await notInvoiced(so.id), JSON.stringify(r))
const soB = await order([{ product_id: SOAP, quantity: 2, unit_price: 40 }], CB)
r = await convert(soB.id, { lines: [{ item_id: soB.items[0].id, scheme_id: B1 }], rewards: [{ product_id: SACHET, quantity: 1, scheme_id: B1 }] })
ok('Shop B gets its offer', n(r?.offers_applied) === 1, JSON.stringify(r))
const soB2 = await order([{ product_id: SOAP, quantity: 2, unit_price: 40 }], CB)
r = await convert(soB2.id, { lines: [{ item_id: soB2.items[0].id, scheme_id: B1 }], rewards: [{ product_id: SACHET, quantity: 1, scheme_id: B1 }] })
ok('...but only once (its limit)', /SCHEME_CAP_REACHED/.test(r?.error || '') && await notInvoiced(soB2.id), JSON.stringify(r))
const other = await order([{ product_id: TEA, quantity: 1, unit_price: 100 }])
r = await convert(so.id, { lines: [{ item_id: other.items[0].id, scheme_id: D1, discount_percentage: 5 }], rewards: [] })
ok("a line of another order is refused", /not on/.test(r?.error || '') && await notInvoiced(so.id), JSON.stringify(r))
r = await convert(so.id, { lines: [{ item_id: so.items[0].id, scheme_id: D1, discount_percentage: 150 }], rewards: [] })
ok('a discount of 150% is refused', /between 0 and 100/.test(r?.error || ''), JSON.stringify(r))
r = await convert(so.id, { lines: [], rewards: [{ product_id: P_S2, quantity: 1, scheme_id: T1 }] })
ok("another seller's product as a free line is refused", /not yours/.test(r?.error || ''), JSON.stringify(r))
r = await convert(so.id, { lines: [], rewards: [{ product_id: SOAP, quantity: 1, scheme_id: D1 }] })
ok('a discount offer cannot give free goods', /gives a discount, not free goods/.test(r?.error || ''), JSON.stringify(r))
r = await convert(so.id, { lines: [{ item_id: so.items[0].id, scheme_id: D1 }, { item_id: so.items[0].id, scheme_id: T1 }], rewards: [] })
ok('one offer per line', /one offer only/.test(r?.error || ''), JSON.stringify(r))
const soD = await order([{ product_id: SOAP, quantity: 5, unit_price: 40, discount_percentage: 2 }])
r = await convert(soD.id, { lines: [{ item_id: soD.items[0].id, scheme_id: D1, discount_percentage: 5 }], rewards: [] })
ok('a line already discounted on the order takes no offer', /SCHEME_LINE_DISCOUNTED/.test(r?.error || ''), JSON.stringify(r))
r = await convert(so.id, { lines: 'x' })
ok('a malformed offers value is refused', /Offers must be/.test(r?.error || ''), JSON.stringify(r))
r = await convert(so.id, { lines: [{ item_id: so.items[0].id, scheme_id: D1, discount_percentage: 5 }], rewards: [] })
ok('...the order can still be invoiced with a valid offer', n(r?.total_amount) === 76, JSON.stringify(r))
r = await convert(other.id, undefined, 'cv-x', S2)
ok("another seller cannot invoice this seller's order", /Access denied|not found/i.test(r?.error || ''), JSON.stringify(r))
r = await pg(`SELECT count(*) c FROM pg_proc WHERE proname = 'erp_convert_sales_order_to_invoice'`)
ok('one version of the function (the old one is replaced)', n(r.rows[0].c) === 1, JSON.stringify(r.rows))
r = await pg(`SELECT has_function_privilege('anon', 'erp_convert_sales_order_to_invoice(uuid, uuid, date, date, uuid, uuid, text, jsonb)', 'EXECUTE') a`)
ok('not callable signed out', r.rows[0].a === false, JSON.stringify(r.rows))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
