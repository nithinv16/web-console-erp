// Tests for 20261224000000_order_stock_and_sale_cost.sql: a confirmed app order holds its
// stock in the same transaction, delivery takes it out of the ledger, cancellation
// releases it; outbound movements record the cost at the time of the movement.
// Run: node scripts/db-tests/order_stock.test.mjs
import { buildDb } from './harness.mjs'
const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'   // seller
const R = '00000000-0000-0000-0000-0000000000cc'   // retailer
const P = '10000000-0000-0000-0000-00000000000a'
const P2 = '10000000-0000-0000-0000-00000000000b'
const CUST = '20000000-0000-0000-0000-00000000000a'
const O1 = '40000000-0000-0000-0000-000000000001'
const O2 = '40000000-0000-0000-0000-000000000002'
const O3 = '40000000-0000-0000-0000-000000000003'
const O4 = '40000000-0000-0000-0000-000000000004'
const O5 = '40000000-0000-0000-0000-000000000005'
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
const stock = async (pid = P) => (await pg(`SELECT COALESCE(sum(quantity),0)::numeric q, COALESCE(sum(reserved_quantity),0)::numeric r,
  (SELECT stock_available FROM products WHERE id = '${pid}')::numeric cat FROM inventory_stock WHERE product_id = '${pid}'`)).rows[0]
const order = async (id) => (await pg(`SELECT status, erp_fulfillment_status fs, erp_reserved held FROM orders WHERE id = '${id}'`)).rows[0]
const items = (qty, pid = P) => JSON.stringify([{ product_id: pid, name: 'Soap', quantity: qty, price: 10 }])
const n = Number

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${R}','9000000003');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${R}','9000000003','retailer');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES ('${S}','A Traders','Asha','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${P}','${S}','Soap',10,0,'pcs'),('${P2}','${S}','Oil',20,0,'pcs');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CUST}','${S}','A Shop','9876543210');
`)
ok('fixtures', !r.error, r.error)
r = await as(S, `SELECT erp_apply_stock_movement('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'in', 50, 6) AS r`)
ok('50 units in at ₹6', !r.error, r.error)

// The audit scenario: confirm 3, then try to sell all 50 through the POS / invoice.
r = await as(R, `INSERT INTO orders (id, seller_id, user_id, items, status, total_amount) VALUES ('${O1}', '${S}', '${R}', '${items(3)}', 'placed', 30)`)
ok('retailer places an order for 3', !r.error, r.error)
let st = await stock()
ok('placing does not hold stock', n(st.r) === 0 && n(st.cat) === 50, JSON.stringify(st))
r = await as(S, `UPDATE orders SET status = 'confirmed' WHERE id = '${O1}'`)
ok('seller confirms', !r.error, r.error)
st = await stock(); let o = await order(O1)
ok('confirmation reserves 3 in the same update', n(st.r) === 3 && n(st.q) === 50 && n(st.cat) === 47 && o.fs === 'reserved' && o.held === true, JSON.stringify({ st, o }))
r = await as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${CUST}', p_lines => '[{"product_id":"${P}","quantity":50,"tax_rate":0}]', p_request_id => 'pos-50') AS r`)
ok('selling all 50 is rejected and says 47 are free', /only 47(\.0+)? free to sell \(50(\.0+)? in stock, 3(\.0+)? held for confirmed orders\)/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${CUST}', p_lines => '[{"product_id":"${P}","quantity":47,"tax_rate":0}]', p_request_id => 'pos-47') AS r`)
ok('selling the free 47 works', !r.error, r.error)
r = await pg(`SELECT unit_cost::numeric c FROM inventory_transactions WHERE reference_type = 'invoice' AND product_id = '${P}'`)
ok('sale movement records the cost at sale (₹6)', n(r.rows?.[0]?.c) === 6, JSON.stringify(r))

// Delivery (any actor) takes the held units out of the ledger.
r = await as(S, `UPDATE orders SET status = 'delivered' WHERE id = '${O1}'`)
st = await stock(); o = await order(O1)
ok('delivery ships the reserved 3', !r.error && n(st.q) === 0 && n(st.r) === 0 && o.fs === 'delivered' && o.held === false, JSON.stringify({ r, st, o }))
r = await pg(`SELECT quantity::numeric q, unit_cost::numeric c FROM inventory_transactions WHERE reference_type = 'order' AND reference_id = '${O1}'`)
ok('order movement recorded with cost', n(r.rows?.[0]?.q) === 3 && n(r.rows?.[0]?.c) === 6, JSON.stringify(r))

// Not enough stock: confirmation is refused, order stays as it was.
r = await as(R, `INSERT INTO orders (id, seller_id, user_id, items, status, total_amount) VALUES ('${O2}', '${S}', '${R}', '${items(5)}', 'placed', 50)`)
r = await as(S, `UPDATE orders SET status = 'confirmed' WHERE id = '${O2}'`)
o = await order(O2)
ok('confirming without stock is refused', /Not enough stock for this order/.test(r.error || '') && o.status === 'placed', JSON.stringify({ r, o }))

// A delivery partner accepting the batch moves a still-'placed' order to 'accepted':
// never refused for stock, the order is just left unreserved.
r = await pg(`UPDATE orders SET status = 'accepted' WHERE id = '${O2}'`)
o = await order(O2)
ok('delivery acceptance is not blocked by missing stock', !r.error && o.status === 'accepted' && o.fs === 'unfulfilled', JSON.stringify({ r, o }))
await pg(`ALTER TABLE orders DISABLE TRIGGER trg_orders_sync_stock; UPDATE orders SET status = 'placed' WHERE id = '${O2}'; ALTER TABLE orders ENABLE TRIGGER trg_orders_sync_stock;`)

// Restock, confirm, retailer cancels: reservation released.
await as(S, `SELECT erp_apply_stock_movement('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'in', 10, 8)`)
r = await as(S, `UPDATE orders SET status = 'confirmed' WHERE id = '${O2}'`)
st = await stock()
ok('confirm 5 after restock', !r.error && n(st.r) === 5 && n(st.cat) === 5, JSON.stringify({ r, st }))
r = await as(S, `UPDATE orders SET items = '${items(7)}' WHERE id = '${O2}'`)
st = await stock()
ok('editing a reserved order moves the reservation (5 -> 7)', !r.error && n(st.r) === 7, JSON.stringify({ r, st }))
r = await as(R, `UPDATE orders SET status = 'cancelled' WHERE id = '${O2}'`)
st = await stock(); o = await order(O2)
ok('retailer cancel releases the hold', !r.error && n(st.r) === 0 && n(st.cat) === 10 && o.fs === 'cancelled', JSON.stringify({ r, st, o }))

// Only custom lines: confirmation goes through, nothing held.
r = await as(R, `INSERT INTO orders (id, seller_id, user_id, items, status, total_amount) VALUES ('${O3}', '${S}', '${R}', '[{"product_id":null,"product_name":"Custom","quantity":2,"is_custom":true}]', 'placed', 20)`)
r = await as(S, `UPDATE orders SET status = 'confirmed' WHERE id = '${O3}'`)
o = await order(O3)
ok('custom-only order confirms without a hold', !r.error && o.fs === 'unfulfilled', JSON.stringify({ r, o }))

// Console flow still works: reserve button on a placed order, then ship.
r = await as(R, `INSERT INTO orders (id, seller_id, user_id, items, status, total_amount) VALUES ('${O4}', '${S}', '${R}', '${items(2)}', 'placed', 20)`)
r = await as(S, `SELECT erp_reserve_order('${S}', '${O4}') AS r`)
ok('console reserve still works', !r.error, r.error)
r = await as(S, `UPDATE orders SET status = 'confirmed' WHERE id = '${O4}'`)
st = await stock()
ok('confirming an already-reserved order does not hold twice', !r.error && n(st.r) === 2, JSON.stringify({ r, st }))
r = await as(S, `SELECT erp_ship_order('${S}', '${O4}') AS r`)
st = await stock(); o = await order(O4)
ok('console ship consumes once', !r.error && n(st.q) === 8 && n(st.r) === 0 && o.fs === 'shipped', JSON.stringify({ r, st, o }))
r = await as(S, `UPDATE orders SET status = 'delivered' WHERE id = '${O4}'`)
st = await stock()
ok('marking a shipped order delivered moves nothing more', !r.error && n(st.q) === 8, JSON.stringify({ r, st }))

// Old confirmed order (never reserved) delivered: takes what is free, never blocks.
r = await pg(`INSERT INTO orders (id, seller_id, user_id, items, status, total_amount, erp_fulfillment_status) VALUES ('${O5}', '${S}', '${R}', '${items(20)}', 'placed', 200, 'unfulfilled');
              UPDATE orders SET status = 'confirmed', erp_fulfillment_status = 'unfulfilled' WHERE id = '${O5}' AND false;`)
await pg(`ALTER TABLE orders DISABLE TRIGGER trg_orders_sync_stock; UPDATE orders SET status = 'confirmed' WHERE id = '${O5}'; ALTER TABLE orders ENABLE TRIGGER trg_orders_sync_stock;`)
r = await as(S, `UPDATE orders SET status = 'delivered' WHERE id = '${O5}'`)
st = await stock(); o = await order(O5)
ok('pre-existing confirmed order delivered: takes the 8 free, does not block', !r.error && n(st.q) === 0 && o.fs === 'delivered', JSON.stringify({ r, st, o }))

// Cost at sale is preserved after the average changes.
await as(S, `SELECT erp_apply_stock_movement('${S}', '${P2}', erp_ensure_default_warehouse('${S}'), 'in', 10, 60)`)
await as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${CUST}', p_lines => '[{"product_id":"${P2}","quantity":1,"unit_price":100,"tax_rate":0}]', p_request_id => 'sale-oil')`)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${P2}', erp_ensure_default_warehouse('${S}'), 'in', 9, 100)`)
r = await pg(`SELECT (SELECT unit_cost FROM inventory_transactions WHERE reference_type = 'invoice' AND product_id = '${P2}')::numeric sale_cost,
                     (SELECT average_cost FROM inventory_stock WHERE product_id = '${P2}')::numeric avg_now`)
ok('sale keeps ₹60 cost after the average moves to ₹80', n(r.rows?.[0]?.sale_cost) === 60 && n(r.rows?.[0]?.avg_now) === 80, JSON.stringify(r))

r = await pg(`SELECT has_function_privilege('authenticated', 'erp_stock_movement_core(uuid,uuid,uuid,text,numeric,numeric,text,uuid,text,date,text,uuid,numeric)', 'EXECUTE') a,
                     has_function_privilege('authenticated', 'erp_order_reserve_lines(uuid,uuid,jsonb)', 'EXECUTE') b`)
ok('internal functions not callable by clients', r.rows?.[0]?.a === false && r.rows?.[0]?.b === false, JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
