// Tests for 20261223000000_product_stock_writes_use_ledger.sql: a direct write to
// products.stock_available (admin console, retailer app seller screens, old console
// screens) is posted to the ERP stock ledger, so every app sees the same stock.
// Run: node scripts/db-tests/product_stock_ledger.test.mjs
import { buildDb } from './harness.mjs'
const db = await buildDb({ extra: [] })
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const P1 = '10000000-0000-0000-0000-000000000001'
const P2 = '10000000-0000-0000-0000-000000000002'
const P3 = '10000000-0000-0000-0000-000000000003'
const CUST = '20000000-0000-0000-0000-00000000000a'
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
const one = (r) => (r.rows?.[0] ? Object.values(r.rows[0])[0] : undefined)
const state = async (pid) => (await pg(`
  SELECT (SELECT stock_available FROM products WHERE id = '${pid}')::numeric AS catalogue,
         (SELECT COALESCE(SUM(quantity),0) FROM inventory_stock WHERE product_id = '${pid}')::numeric AS on_hand,
         (SELECT COALESCE(SUM(available_quantity),0) FROM inventory_stock WHERE product_id = '${pid}')::numeric AS available,
         (SELECT count(*) FROM inventory_transactions WHERE product_id = '${pid}')::int AS moves`)).rows[0]

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${A}','9000000001'),('${B}','9000000002');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${A}','9000000001','seller'),('${B}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status)
    VALUES ('${A}','A Traders','Asha','wholesaler','approved'),('${B}','B Traders','Bala','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${P1}','${A}','Soap',100,18,'pcs'),('${P2}','${A}','Oil',200,5,'pcs');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CUST}','${A}','A Shop','9876543210');
`)
ok('fixtures', !r.error, r.error)

// ERP ledger receives 50 units the normal way; the rollup must not trigger a second movement.
r = await as(A, `SELECT erp_apply_stock_movement('${A}', '${P1}', erp_ensure_default_warehouse('${A}'), 'in', 50, 60) AS r`)
ok('ledger movement in', !r.error, r.error)
let s = await state(P1)
ok('rollup write is not re-posted', Number(s.catalogue) === 50 && Number(s.on_hand) === 50 && s.moves === 1, JSON.stringify(s))

// Admin console bulk "update stock" (service role) sets the product to 0.
r = await as(null, `UPDATE products SET stock_available = 0 WHERE id = '${P1}'`, 'service_role')
ok('admin set-to-zero accepted', !r.error, r.error)
s = await state(P1)
ok('admin zero reaches the ledger', Number(s.catalogue) === 0 && Number(s.available) === 0 && Number(s.on_hand) === 0, JSON.stringify(s))

// The ERP must now refuse to sell it, and must not put 49 back.
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_customer_id => '${CUST}',
  p_lines => '[{"product_id":"${P1}","quantity":1}]', p_request_id => 'inv-zero') AS r`)
ok('ERP sale at zero rejected for stock', /stock/i.test(r.error || ''), JSON.stringify(r))
s = await state(P1)
ok('catalogue still 0 after the rejected sale', Number(s.catalogue) === 0, JSON.stringify(s))

// Retailer-app seller screen sets stock to 30 on its own product.
r = await as(A, `UPDATE products SET stock_available = 30 WHERE id = '${P1}'`)
ok('seller direct write accepted', !r.error, r.error)
s = await state(P1)
ok('seller write posted as an in movement', Number(s.catalogue) === 30 && Number(s.on_hand) === 30, JSON.stringify(s))
r = await pg(`SELECT count(*)::int FROM inventory_transactions WHERE product_id = '${P1}' AND reference_type = 'stock_adjustment'`)
ok('direct writes are audited as stock adjustments', one(r) === 2, JSON.stringify(r))

// A sale now works and the catalogue follows the ledger.
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_customer_id => '${CUST}',
  p_lines => '[{"product_id":"${P1}","quantity":1}]', p_request_id => 'inv-one') AS r`)
ok('ERP sale after restock', !r.error, r.error)
s = await state(P1)
ok('catalogue 29 after selling one', Number(s.catalogue) === 29 && Number(s.on_hand) === 29, JSON.stringify(s))

// Another seller cannot change A's stock (RLS), and nothing is posted.
r = await as(B, `UPDATE products SET stock_available = 999 WHERE id = '${P1}'`)
s = await state(P1)
ok("other seller cannot set A's stock", Number(s.catalogue) === 29, JSON.stringify({ r, s }))

// Reserved units are never removed by a direct write.
r = await pg(`UPDATE inventory_stock SET reserved_quantity = 5 WHERE product_id = '${P1}'`)
ok('reserve 5 (fixture)', !r.error, r.error)
s = await state(P1)
ok('available excludes reserved', Number(s.catalogue) === 24 && Number(s.on_hand) === 29, JSON.stringify(s))
r = await as(A, `UPDATE products SET stock_available = 0 WHERE id = '${P1}'`)
s = await state(P1)
ok('setting available to 0 keeps the 5 reserved units', !r.error && Number(s.catalogue) === 0 && Number(s.on_hand) === 5, JSON.stringify({ r, s }))
r = await as(A, `UPDATE products SET stock_available = -1 WHERE id = '${P1}'`)
ok('negative stock rejected', /negative/.test(r.error || ''), JSON.stringify(r))

// Two warehouses: a decrease drains the default warehouse first, then the other.
r = await as(A, `
  INSERT INTO warehouses (seller_id, code, name) VALUES ('${A}', 'WH2', 'Second');
  SELECT erp_apply_stock_movement('${A}', '${P2}', erp_ensure_default_warehouse('${A}'), 'in', 10);
  SELECT erp_apply_stock_movement('${A}', '${P2}', (SELECT id FROM warehouses WHERE seller_id = '${A}' AND code = 'WH2'), 'in', 20);
`)
ok('two-warehouse fixture', !r.error, r.error)
r = await as(A, `UPDATE products SET stock_available = 5 WHERE id = '${P2}'`)
s = await state(P2)
ok('decrease spread over warehouses', !r.error && Number(s.catalogue) === 5 && Number(s.on_hand) === 5, JSON.stringify({ r, s }))
r = await pg(`SELECT s.quantity::numeric FROM inventory_stock s JOIN warehouses w ON w.id = s.warehouse_id WHERE s.product_id = '${P2}' AND w.is_default`)
ok('default warehouse drained first', Number(one(r)) === 0, JSON.stringify(r))

// A product created with stock (retailer app add, dashboard quick add, admin import).
r = await as(A, `INSERT INTO products (id, seller_id, name, price, unit, stock_available) VALUES ('${P3}', '${A}', 'Salt', 20, 'pcs', 12)`)
ok('insert with stock accepted', !r.error, r.error)
s = await state(P3)
ok('opening stock posted to the ledger', Number(s.catalogue) === 12 && Number(s.on_hand) === 12 && s.moves === 1, JSON.stringify(s))

// A write that does not change stock posts nothing.
r = await as(A, `UPDATE products SET stock_available = 12, price = 25 WHERE id = '${P3}'`)
s = await state(P3)
ok('unchanged stock posts nothing', !r.error && s.moves === 1, JSON.stringify({ r, s }))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
