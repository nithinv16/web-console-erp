// Tests for 20261225000001_trade_schemes.sql: free goods and discount offers on the
// seller's bills, caps, audience, offline replay, usage and supplier share net of returns.
// Run: node scripts/db-tests/schemes.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const R = '00000000-0000-0000-0000-0000000000cc'
const TEA = '10000000-0000-0000-0000-00000000000a'
const SOAP = '10000000-0000-0000-0000-00000000000b'
const SACHET = '10000000-0000-0000-0000-00000000000c'
const P_S2 = '10000000-0000-0000-0000-0000000000b1'
const CA = '20000000-0000-0000-0000-00000000000a'
const CB = '20000000-0000-0000-0000-00000000000b'
const C_S2 = '20000000-0000-0000-0000-0000000000b1'
const SUP = '30000000-0000-0000-0000-00000000000a'
const SUP_S2 = '30000000-0000-0000-0000-0000000000b1'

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
const save = (fields, products = [], members = [], id = null, uid = S, seller = S) =>
  as(uid, `SELECT erp_save_scheme('${seller}', '${j(fields)}', '${j(products)}', '${j(members)}', ${id ? `'${id}'` : 'NULL'}) AS r`)
const status = (id, st, uid = S) => as(uid, `SELECT erp_set_scheme_status('${S}', '${id}', '${st}') AS r`)
let reqN = 0
const invoice = (lines, customer = CA, extra = '') => as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => ${customer ? `'${customer}'` : 'NULL'},
  p_lines => '${j(lines)}', p_request_id => 'inv-${++reqN}'${extra}) AS r`)
const stockOf = async (pid) => n((await pg(`SELECT COALESCE(sum(quantity),0) q FROM inventory_stock WHERE product_id = '${pid}'`)).rows[0].q)
const usage = async (id) => (await as(S, `SELECT * FROM erp_scheme_usage('${S}') WHERE scheme_id = '${id}'`)).rows?.[0]

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002'),('${R}','9000000003');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller'),('${R}','9000000003','retailer');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES
    ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES
    ('${TEA}','${S}','Tea',100,0,'pcs'),('${SOAP}','${S}','Soap',40,0,'pcs'),('${SACHET}','${S}','Shampoo sachet',2,0,'pcs'),
    ('${P_S2}','${S2}','Rice',40,0,'kg');
  INSERT INTO customers (id, seller_id, business_name, phone_number, tags) VALUES
    ('${CA}','${S}','Shop A','9000000011',ARRAY['East']),('${CB}','${S}','Shop B','9000000012',NULL),
    ('${C_S2}','${S2}','Shop X','9000000013',NULL);
  INSERT INTO suppliers (id, seller_id, name) VALUES ('${SUP}','${S}','Tea Co'),('${SUP_S2}','${S2}','Other Co');
`)
ok('fixtures', !r.error, r.error)
for (const [pid, q] of [[TEA, 60], [SOAP, 40], [SACHET, 10]]) {
  r = await as(S, `SELECT erp_apply_stock_movement('${S}', '${pid}', erp_ensure_default_warehouse('${S}'), 'in', ${q}, 60) AS r`)
}
ok('stock in at ₹60 cost', !r.error, r.error)

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------
r = await save({ name: 'B10G1', kind: 'free_goods', buy_quantity: 10, free_quantity: 1 })
ok('free goods need products', /Choose the products/.test(r.error || ''), JSON.stringify(r))
r = await save({ name: 'Disc', kind: 'discount', discount_percent: 0 })
ok('a 0% discount is refused', /more than 0%/.test(r.error || ''), JSON.stringify(r))
r = await save({ name: 'B10G1', kind: 'free_goods', buy_quantity: 10, free_quantity: 1, sponsor_value: 30 }, [TEA])
ok('a supplier share needs a supplier', /Choose the supplier/.test(r.error || ''), JSON.stringify(r))
r = await save({ name: 'B10G1', kind: 'free_goods', buy_quantity: 10, free_quantity: 1, sponsor_supplier_id: SUP_S2, sponsor_value: 30 }, [TEA])
ok("another seller's supplier is refused", /belongs to another seller/.test(r.error || ''), JSON.stringify(r))
r = await save({ name: 'B10G1', kind: 'free_goods', buy_quantity: 10, free_quantity: 1 }, [P_S2])
ok("another seller's product is refused", /not one of your products/.test(r.error || ''), JSON.stringify(r))
r = await save({ name: 'B10G1', kind: 'free_goods', buy_quantity: 10, free_quantity: 1 }, [TEA], [{ customer_id: CA }])
ok('an offer for everyone cannot name customers', /An offer for everyone/.test(r.error || ''), JSON.stringify(r))
r = await save({ name: 'X', kind: 'discount', discount_percent: 5 }, [], [], null, S2, S)
ok('another seller cannot save into this seller', !!r.error, JSON.stringify(r))

// ---------------------------------------------------------------------------
// Buy 10 Tea get 1 Tea, supplier pays ₹30 per free unit
// ---------------------------------------------------------------------------
r = await save({ name: 'Tea 10+1', kind: 'free_goods', buy_quantity: 10, free_quantity: 1, sponsor_supplier_id: SUP, sponsor_value: 30 }, [TEA])
const T1 = r.rows?.[0]?.r?.scheme_id
ok('save a draft offer', !r.error && !!T1, JSON.stringify(r))
r = await save({ name: ' tea 10+1 ', kind: 'discount', discount_percent: 5 })
ok('a second offer with the same name is refused', /already have an offer called/.test(r.error || ''), JSON.stringify(r))
r = await invoice([{ product_id: TEA, quantity: 10, unit_price: 100, scheme_id: T1 }, { product_id: TEA, quantity: 1, unit_price: 0, scheme_id: T1, scheme_role: 'reward' }])
ok('a draft offer cannot be used on a bill', /SCHEME_NOT_ACTIVE/.test(r.error || ''), JSON.stringify(r))
r = await status(T1, 'active')
ok('publish', !r.error, JSON.stringify(r))
r = await as(S, `SELECT erp_customer_schemes('${S}', NULL) AS r`)
ok('the walk-in list shows the offer with its products', r.rows?.[0]?.r?.length === 1 && r.rows[0].r[0].product_ids[0] === TEA && r.rows[0].r[0].used === 0, JSON.stringify(r))

r = await invoice([{ product_id: TEA, quantity: 10, unit_price: 100, scheme_id: T1 }, { product_id: TEA, quantity: 1, unit_price: 0, scheme_id: T1, scheme_role: 'reward' }])
const INV1 = r.rows?.[0]?.r
ok('bill 10 paid + 1 free: total ₹1,000', !r.error && n(INV1?.total_amount) === 1000, JSON.stringify(r))
ok('11 Tea leave stock', (await stockOf(TEA)) === 49)
r = await pg(`SELECT scheme_role, quantity::numeric q, unit_price::numeric p FROM invoice_items WHERE invoice_id = '${INV1?.invoice_id}' ORDER BY sort_order`)
ok('lines carry the offer and their role', r.rows?.[0]?.scheme_role === 'qualifying' && r.rows?.[1]?.scheme_role === 'reward' && n(r.rows[1].p) === 0, JSON.stringify(r))
r = await invoice([{ product_id: TEA, quantity: 1, unit_price: 5, scheme_id: T1, scheme_role: 'reward' }])
ok('a free line with a price is refused', /must have price 0/.test(r.error || ''), JSON.stringify(r))
let u = await usage(T1)
ok('usage: 1 bill, 10 paid, 1 free, free goods cost ₹60, supplier share ₹30',
  u?.bills === 1 && n(u.paid_units) === 10 && n(u.paid_value) === 1000 && n(u.free_units) === 1 && n(u.free_goods_cost) === 60 && n(u.supplier_share) === 30, JSON.stringify(u))

// Return the free unit: usage and the supplier share go down.
r = await pg(`SELECT id FROM invoice_items WHERE invoice_id = '${INV1?.invoice_id}' AND scheme_role = 'reward'`)
const freeItem = r.rows?.[0]?.id
r = await as(S, `SELECT erp_create_credit_note('${S}', '${INV1?.invoice_id}', '[{"invoice_item_id":"${freeItem}","quantity":1}]', 'returned') AS r`)
ok('credit note for the free unit', !r.error, JSON.stringify(r))
u = await usage(T1)
ok('after the return: 0 free units, no supplier share', n(u?.free_units) === 0 && n(u.supplier_share) === 0 && u.bills === 1, JSON.stringify(u))
ok('the returned free unit is back in stock', (await stockOf(TEA)) === 50)

// Changing a running offer needs a pause; pause blocks new bills; offline replay is recorded.
r = await save({ name: 'Tea 10+1', kind: 'free_goods', buy_quantity: 5, free_quantity: 1 }, [TEA], [], T1)
ok('a running offer cannot be changed', /Pause the offer/.test(r.error || ''), JSON.stringify(r))
r = await status(T1, 'paused')
r = await invoice([{ product_id: TEA, quantity: 10, unit_price: 100, scheme_id: T1 }, { product_id: TEA, quantity: 1, unit_price: 0, scheme_id: T1, scheme_role: 'reward' }])
ok('a paused offer is refused', /SCHEME_NOT_ACTIVE/.test(r.error || ''), JSON.stringify(r))
r = await invoice([{ product_id: TEA, quantity: 10, unit_price: 100, scheme_id: T1 }, { product_id: TEA, quantity: 1, unit_price: 0, scheme_id: T1, scheme_role: 'reward' }],
  null, `, p_invoice_number => 'POS1/' || erp_financial_year_label(CURRENT_DATE) || '/00001', p_device_id => 'POS1', p_created_offline_at => NOW() - INTERVAL '1 hour'`)
ok('an offline bill made while it was running is recorded', !r.error, JSON.stringify(r))
r = await status(T1, 'active')
r = await as(S, `SELECT erp_delete_scheme('${S}', '${T1}') AS r`)
ok('a running offer cannot be deleted', /Pause or archive/.test(r.error || ''), JSON.stringify(r))
await status(T1, 'archived')
r = await as(S, `SELECT erp_delete_scheme('${S}', '${T1}') AS r`)
ok('a used offer cannot be deleted (archive keeps it)', /Archive it instead/.test(r.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// Buy 10 of any soap, get a sachet; for group East only; at most 1 bill
// ---------------------------------------------------------------------------
r = await save({ name: 'Soap sachet', kind: 'free_goods', buy_quantity: 10, free_quantity: 1, reward_product_id: SACHET, max_redemptions: 1, audience: 'customers' },
  [SOAP], [{ tag: 'east' }])
const T2 = r.rows?.[0]?.r?.scheme_id
r = await status(T2, 'active')
ok('publish a capped group offer', !r.error, JSON.stringify(r))
r = await as(S, `SELECT erp_customer_schemes('${S}', '${CB}') AS r`)
ok('shop B (not East) does not see it', !(r.rows?.[0]?.r || []).some((s) => s.id === T2), JSON.stringify(r))
const soapLines = [{ product_id: SOAP, quantity: 10, unit_price: 40, scheme_id: T2 }, { product_id: SACHET, quantity: 1, unit_price: 0, scheme_id: T2, scheme_role: 'reward' }]
r = await invoice(soapLines, CB)
ok('shop B cannot use it', /SCHEME_NOT_FOR_CUSTOMER/.test(r.error || ''), JSON.stringify(r))
r = await invoice(soapLines, null)
ok('a walk-in cannot use it', /SCHEME_NOT_FOR_CUSTOMER/.test(r.error || ''), JSON.stringify(r))
r = await invoice(soapLines, CA)
const INV2 = r.rows?.[0]?.r
ok('shop A (East) uses it', !r.error, JSON.stringify(r))
r = await invoice(soapLines, CA)
ok('the second bill hits the cap', /SCHEME_CAP_REACHED/.test(r.error || ''), JSON.stringify(r))
ok('the refused bill left stock untouched', (await stockOf(SOAP)) === 30 && (await stockOf(SACHET)) === 9)
r = await as(S, `SELECT erp_cancel_invoice('${S}', '${INV2?.invoice_id}', 'wrong shop') AS r`)
ok('cancel the first bill', !r.error, JSON.stringify(r))
r = await invoice(soapLines, CA)
ok('cancelling gives the use back', !r.error, JSON.stringify(r))

// ---------------------------------------------------------------------------
// 5% off Tea and Soap above ₹1,000, supplier pays 50% of the discount
// ---------------------------------------------------------------------------
r = await save({ name: '5% over 1000', kind: 'discount', discount_percent: 5, min_amount: 1000, sponsor_supplier_id: SUP, sponsor_value: 50 }, [TEA, SOAP])
const T3 = r.rows?.[0]?.r?.scheme_id
await status(T3, 'active')
r = await invoice([{ product_id: TEA, quantity: 10, unit_price: 100, discount_percentage: 5, scheme_id: T3 }], CB)
ok('a 5% discount bill', !r.error && n(r.rows[0].r.total_amount) === 950, JSON.stringify(r))
u = await usage(T3)
ok('usage: ₹50 discount given, supplier share ₹25', u?.bills === 1 && n(u.discount_given) === 50 && n(u.supplier_share) === 25, JSON.stringify(u))
r = await invoice([{ product_id: TEA, quantity: 1, unit_price: 100, scheme_id: T3, scheme_role: 'reward' }], CB)
ok('a discount offer cannot give free lines', /gives a discount, not free goods/.test(r.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// Isolation
// ---------------------------------------------------------------------------
r = await as(S2, `SELECT erp_create_invoice(p_seller_id => '${S2}', p_customer_id => '${C_S2}', p_lines => '${j([{ product_id: P_S2, quantity: 1, unit_price: 40, scheme_id: T3 }])}') AS r`)
ok("another seller cannot use this seller's offer", /does not belong to this seller/.test(r.error || ''), JSON.stringify(r))
r = await as(R, `SELECT count(*) c FROM seller_schemes`)
ok('a retailer cannot read offers', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S2, `SELECT * FROM erp_scheme_usage('${S}')`)
ok("another seller cannot read this seller's usage", !!r.error, JSON.stringify(r))
r = await as(S, `INSERT INTO seller_schemes (seller_id, name, kind, discount_percent) VALUES ('${S}', 'direct', 'discount', 5)`)
ok('direct writes are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await pg(`SELECT count(*) c FROM invoice_items WHERE scheme_id IS NULL AND scheme_role IS NOT NULL`)
ok('no line has a role without an offer', n(r.rows[0].c) === 0)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
