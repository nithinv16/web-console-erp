// Tests for 20261227000002_invoice_typed_first_line.sql: bills whose lines have no
// product (delivery charge, service), alone, first, or after a product line.
// Run: node scripts/db-tests/invoice_typed_lines.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const C = '20000000-0000-0000-0000-00000000000a'
const SUP = '30000000-0000-0000-0000-00000000000a'
const P = '10000000-0000-0000-0000-00000000000a'
let pass = 0, fail = 0
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('PASS', name) } else { fail++; console.log('FAIL', name, extra) } }
async function as(uid, sql) {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claim.role', 'authenticated', false),
                         set_config('request.jwt.claims', $2, false)`, [uid, JSON.stringify({ sub: uid, role: 'authenticated' })])
  await db.exec('SET ROLE authenticated')
  try { return { rows: (await db.query(sql)).rows } } catch (e) { return { error: e.message } } finally { await db.exec('RESET ROLE') }
}
const j = (v) => JSON.stringify(v).replace(/'/g, "''")
const n = Number
await db.exec(`INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status, gst_number) VALUES ('${S}','A Traders','Asha','wholesaler','approved','32ABCDE1234F1Z5');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${C}','${S}','Shop A','9000000011');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit, hsn_code) VALUES ('${P}','${S}','Tea',118,18,'pcs','0902');
  INSERT INTO suppliers (id, seller_id, name) VALUES ('${SUP}','${S}','Tea Co');`)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'in', 10, 60) AS r`)
let k = 0
const bill = (lines, extra = '') => as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${C}', p_lines => '${j(lines)}', p_request_id => 't-${++k}'${extra}) AS r`)
const items = async (id) => (await db.query(`SELECT product_id, description, hsn_code, tax_rate::numeric t, total_amount::numeric tot FROM invoice_items WHERE invoice_id = '${id}' ORDER BY sort_order`)).rows

let r = await bill([{ description: 'Delivery charge', quantity: 1, unit_price: 50, tax_rate: 18 }])
ok('a bill with only a typed line', !r.error, r.error)
r = await bill([{ description: 'Delivery charge', quantity: 1, unit_price: 50, tax_rate: 18 }, { product_id: P, quantity: 1, unit_price: 118 }])
ok('a typed line first, then a product', !r.error, r.error)
let it = r.rows ? await items(r.rows[0].r.invoice_id) : []
ok('...the product line keeps its own HSN and GST', it[1]?.hsn_code === '0902' && n(it[1].t) === 18 && n(it[1].tot) === 118, JSON.stringify(it))
r = await bill([{ product_id: P, quantity: 1, unit_price: 118 }, { description: 'Packing', quantity: 1, unit_price: 10, tax_rate: 0 }])
it = r.rows ? await items(r.rows[0].r.invoice_id) : []
ok('a product, then a typed line: the typed line takes nothing from the product', !r.error && it[1]?.product_id === null && it[1].hsn_code === null && n(it[1].t) === 0, JSON.stringify({ r, it }))
r = await bill([{ description: 'Consulting', quantity: 1, unit_price: 100 }])
ok('a typed line without a GST rate is still refused with a clear message', !!r.error && !/not assigned/.test(r.error), r.error)
r = await as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_supplier_id => '${SUP}', p_invoice_type => 'purchase',
  p_lines => '${j([{ description: 'Freight', quantity: 1, unit_price: 1000, tax_rate: 0 }])}', p_request_id => 'pb-1') AS r`)
ok('a purchase bill with a typed line', !r.error, r.error)
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
