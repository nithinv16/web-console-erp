// Tests for 20270104000000_field_rep_orders.sql: rep catalogue (server prices), rep
// orders (credit check, hold for review, replays), rep collections (credited to the
// collector, capped at what is owed), attribution guards, the rep-acting window.
// Run: node scripts/db-tests/field_rep_orders.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const P = '00000000-0000-0000-0000-0000000000a1'
const Q = '00000000-0000-0000-0000-0000000000a2'
const C1 = '20000000-0000-0000-0000-000000000001'
const C2 = '20000000-0000-0000-0000-000000000002'
const C3 = '20000000-0000-0000-0000-000000000003'
const RICE = '10000000-0000-0000-0000-00000000000a'
const OIL = '10000000-0000-0000-0000-00000000000b'
const DRAFTP = '10000000-0000-0000-0000-00000000000c'
const OTHER = '10000000-0000-0000-0000-00000000000d'
const PL = '60000000-0000-0000-0000-000000000001'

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
const today = (await pg(`SELECT erp_today_ist()::text d`)).rows[0].d

await pg(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS location_address TEXT; ALTER TABLE customers ADD COLUMN IF NOT EXISTS latitude NUMERIC; ALTER TABLE customers ADD COLUMN IF NOT EXISTS longitude NUMERIC;`)
let r = await pg(`
  INSERT INTO auth.users (id, phone, phone_confirmed_at) VALUES ('${S}','9000000001',NOW()),('${S2}','9000000002',NOW()),('${P}','9100000001',NOW()),('${Q}','9100000002',NOW());
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES
    ('${C1}','${S}','Shop One','9800000001'),('${C2}','${S}','Shop Two','9800000002'),('${C3}','${S}','Shop Three','9800000003');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES
    ('${RICE}','${S}','Rice 1kg',50,0,'pcs'),('${OIL}','${S}','Oil 1L',150,0,'pcs'),('${OTHER}','${S2}','Not ours',10,0,'pcs');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit, price_review_required) VALUES ('${DRAFTP}','${S}','New biscuit',1,0,'pcs',TRUE);
  INSERT INTO seller_price_lists (id, seller_id, name, audience, status) VALUES ('${PL}','${S}','Shop Two rates','customers','active');
  INSERT INTO seller_price_list_members (price_list_id, seller_id, customer_id) VALUES ('${PL}','${S}','${C2}');
  INSERT INTO seller_price_list_items (price_list_id, seller_id, product_id, min_quantity, price) VALUES ('${PL}','${S}','${RICE}',1,45),('${PL}','${S}','${RICE}',20,42);
`)
ok('fixtures', !r.error, r.error)
const W = (await pg(`SELECT erp_ensure_default_warehouse('${S}') AS w`)).rows[0].w
await as(S, `SELECT erp_apply_stock_movement('${S}', '${RICE}', '${W}', 'in', 500, 30)`)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${OIL}', '${W}', 'in', 50, 100)`)

const MP = (await one(`SELECT erp_save_member('${S}', NULL, NULL, 'Prakash', '9100000001', 'rep') AS r`)).member_id
const MQ = (await one(`SELECT erp_save_member('${S}', NULL, NULL, 'Qadir', '9100000002', 'rep') AS r`)).member_id
await one(`SELECT erp_claim_staff_invites() AS r`, P)
await one(`SELECT erp_claim_staff_invites() AS r`, Q)
const route = (member, stops) => one(`SELECT erp_save_rep_route('${S}', NULL, '${member}', '${today}', NULL, 0, '${j(stops.map((c) => ({ customer_id: c })))}') AS r`)
const RP = (await route(MP, [C1, C2, C3])).route_id
let day = await one(`SELECT erp_rep_day('${S}') AS r`, P)
const stop = (d, i) => d.stops[i].stop_id
const now = new Date().toISOString()
const visit = (uid, id, st) => one(`SELECT erp_rep_record_visit('${S}', '${j({ client_visit_id: id, stop_id: st, check_in_at: now, latitude: 10, longitude: 76 })}') AS r`, uid)

// ---------------------------------------------------------------------------
// Catalogue: the shop's own prices, nothing the rep can change
// ---------------------------------------------------------------------------
let cat = await one(`SELECT erp_rep_catalogue('${S}', '${stop(day, 1)}', 'rice') AS r`, P)
ok("Shop Two's catalogue: Rice at its list rate ₹45, slab 20+ at ₹42, stock shown",
  cat?.products?.length === 1 && n(cat.products[0].price) === 45 && n(cat.products[0].slabs?.[0]?.min_quantity) === 20 && n(cat.products[0].slabs[0].price) === 42 && n(cat.products[0].stock) === 500, JSON.stringify(cat))
cat = await one(`SELECT erp_rep_catalogue('${S}', '${stop(day, 0)}', NULL) AS r`, P)
ok('Shop One (no list): catalogue prices; an unconfirmed price is not offered; no other seller\'s products',
  cat?.products?.length === 2 && n(cat.products.find((p) => p.id === RICE).price) === 50 && !cat.products.some((p) => p.id === DRAFTP || p.id === OTHER), JSON.stringify(cat?.products))
r = await one(`SELECT erp_rep_catalogue('${S}', '${stop(day, 0)}', NULL) AS r`, Q)
ok("Q cannot open P's shop", /not on your route/.test(r?.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// F10.1: P visits two of three shops, one orders
// ---------------------------------------------------------------------------
await visit(P, 'P-1', stop(day, 0))
await visit(P, 'P-2', stop(day, 1))
await visit(P, 'P-2', stop(day, 1))   // synced twice
const order = (uid, st, lines, key, extra = '') => one(`SELECT erp_rep_place_order(p_seller_id => '${S}', p_stop_id => '${st}', p_lines => '${j(lines)}'${extra}, p_request_id => '${key}') AS r`, uid)
r = await order(P, stop(day, 0), [{ product_id: RICE, quantity: 6, unit_price: 1, discount_percentage: 90 }, { product_id: RICE, quantity: 4 }], 'o-1')
const SO1 = r?.sales_order_id
ok('P books 10 Rice at Shop One: priced by the server (₹50), not the ₹1 / 90% sent', !!SO1 && n(r.total_amount) === 500 && r.status === 'confirmed', JSON.stringify(r))
r = await order(P, stop(day, 0), [{ product_id: RICE, quantity: 10 }], 'o-1')
ok('...sent again: the same order', r?.sales_order_id === SO1 && r.idempotent_replay === true, JSON.stringify(r))
r = await pg(`SELECT so.rep_member_id = '${MP}' mine, so.rep_booked_total::numeric b, so.created_by = '${P}' by_p, so.notes, count(i.*) lines, max(i.unit_price)::numeric rate, max(i.discount_percentage)::numeric disc
  FROM sales_orders so JOIN sales_order_items i ON i.sales_order_id = so.id WHERE so.id = '${SO1}' GROUP BY so.id`)
ok('...credited to P, ₹500 booked, one merged line at ₹50, no discount', r.rows[0]?.mine === true && n(r.rows[0].b) === 500 && r.rows[0].by_p === true && n(r.rows[0].lines) === 1 && n(r.rows[0].rate) === 50 && n(r.rows[0].disc) === 0 && /Booked by Prakash/.test(r.rows[0].notes), JSON.stringify(r.rows))
r = await pg(`SELECT count(*) c FROM sales_orders WHERE seller_id = '${S}'`)
ok('...one order only', n(r.rows[0].c) === 1, JSON.stringify(r.rows))
r = await order(P, stop(day, 1), [{ product_id: RICE, quantity: 20 }], 'o-2')
ok('Shop Two at 20: the slab rate ₹42 (₹840)', n(r?.total_amount) === 840, JSON.stringify(r))
await one(`SELECT erp_cancel_rep_route('${S}', '${RP}', 'x') AS r`)   // refused (visits): keeps going
r = await pg(`UPDATE sales_orders SET status = 'cancelled' WHERE so_number IS NOT NULL AND total_amount = 840`)
r = await order(P, stop(day, 0), [{ product_id: DRAFTP, quantity: 1 }], 'o-3')
ok('a product with an unconfirmed price cannot be ordered', /cannot be ordered now/.test(r?.error || ''), JSON.stringify(r))
r = await order(P, stop(day, 0), [{ product_id: OTHER, quantity: 1 }], 'o-4')
ok("another seller's product cannot be ordered", /not in the catalogue/.test(r?.error || ''), JSON.stringify(r))
r = await order(P, stop(day, 0), [{ product_id: RICE, quantity: 0 }], 'o-5')
ok('a zero quantity is refused', /above zero/.test(r?.error || ''), JSON.stringify(r))

// Credit: a ₹100 limit blocks; the rep can hold it for the office.
await pg(`UPDATE customers SET credit_limit = 100 WHERE id = '${C3}'`)
r = await order(P, stop(day, 2), [{ product_id: OIL, quantity: 2 }], 'o-6')
ok('over the credit limit: refused with the reason', /CREDIT_LIMIT: Shop Three would owe Rs 300.00 against a credit limit of Rs 100.00/.test(r?.error || ''), JSON.stringify(r))
r = await pg(`SELECT count(*) c FROM sales_orders WHERE customer_id = '${C3}'`)
ok('...and nothing was saved', n(r.rows[0].c) === 0, JSON.stringify(r.rows))
r = await order(P, stop(day, 2), [{ product_id: OIL, quantity: 2 }], 'o-7', `, p_hold_for_review => TRUE`)
ok('holding it needs a reason', /Say why/.test(r?.error || ''), JSON.stringify(r))
r = await order(P, stop(day, 2), [{ product_id: OIL, quantity: 2 }], 'o-7', `, p_hold_for_review => TRUE, p_review_note => 'over limit, owner to decide'`)
const SO3 = r?.sales_order_id
ok('...held for the office: a draft that grants no credit', r?.held === true && r.status === 'draft', JSON.stringify(r))
r = await pg(`SELECT (erp_customer_exposure_core('${C3}')->>'exposure')::numeric e, (SELECT notes FROM sales_orders WHERE id = '${SO3}') notes`)
ok('...exposure unchanged (0), the reason is on the order', n(r.rows[0].e) === 0 && /Held for the office: over limit/.test(r.rows[0].notes), JSON.stringify(r.rows))

// ---------------------------------------------------------------------------
// F10.1: Q collects ₹500 for that order (next day, Shop One on Q's route)
// ---------------------------------------------------------------------------
r = await one(`SELECT erp_convert_sales_order_to_invoice('${S}', '${SO1}', NULL, NULL, NULL, NULL, 'cv-1') AS r`)
ok('the office bills the order: ₹500', !!r?.invoice_id, JSON.stringify(r))
// P's day becomes yesterday; Q gets Shop One today.
await pg(`UPDATE rep_routes SET route_date = route_date - 1, status = 'finished', finished_at = NOW() WHERE id = '${RP}'; UPDATE rep_route_stops SET route_date = route_date - 1 WHERE route_id = '${RP}';`)
const RQ = (await route(MQ, [C1]))?.route_id
const qday = await one(`SELECT erp_rep_day('${S}') AS r`, Q)
ok("Q's day: Shop One owes ₹500", n(qday?.stops?.[0]?.credit?.amount_due) === 500, JSON.stringify(qday?.stops))
const collect = (uid, st, amount, key, method = 'cash', ref = 'NULL') => one(`SELECT erp_rep_collect('${S}', '${st}', ${amount}, '${method}', ${ref}, NULL, '${key}') AS r`, uid)
r = await collect(Q, qday.stops[0].stop_id, 501, 'c-1')
ok('collecting more than the shop owes is refused', /owes ₹500.00/.test(r?.error || ''), JSON.stringify(r))
r = await collect(Q, qday.stops[0].stop_id, 500, 'c-1')
const RC = r?.receipt_id
ok('Q collects ₹500 cash: a receipt applied to the bill', !!RC && n(r.amount) === 500 && r.allocations?.length === 1 && n(r.allocations[0].balance_after) === 0 && r.collected_by === 'Qadir', JSON.stringify(r))
r = await collect(Q, qday.stops[0].stop_id, 500, 'c-1')
ok('...sent again: the same receipt', r?.receipt_id === RC && r.idempotent_replay === true, JSON.stringify(r))
r = await pg(`SELECT count(*) c, max(collected_by_member_id::text) who, max(created_by::text) by_user FROM customer_receipts WHERE seller_id = '${S}'`)
ok('F10.1: one ₹500 receipt, credited to Q (the collector), not P', n(r.rows[0].c) === 1 && r.rows[0].who === MQ && r.rows[0].by_user === Q, JSON.stringify(r.rows))
r = await collect(P, qday.stops[0].stop_id, 10, 'c-2')
ok('P cannot collect at a shop on Q\'s route', /not on your route/.test(r?.error || ''), JSON.stringify(r))
r = await collect(Q, qday.stops[0].stop_id, 0, 'c-3')
ok('a zero collection is refused', /Enter the amount/.test(r?.error || ''), JSON.stringify(r))
r = await collect(Q, qday.stops[0].stop_id, 10, 'c-4', 'cheque')
ok('a cheque needs its number', /cheque number/.test(r?.error || ''), JSON.stringify(r))
r = await collect(Q, qday.stops[0].stop_id, 10, 'c-5', 'card')
ok('reps collect cash, UPI or cheque only', /cash, UPI or cheque/.test(r?.error || ''), JSON.stringify(r))
const qday2 = await one(`SELECT erp_rep_day('${S}') AS r`, Q)
ok("Q's day shows the collection and today's totals (cash ₹500, nothing booked)",
  qday2.stops[0].collections?.length === 1 && n(qday2.totals?.collected?.cash) === 500 && n(qday2.totals.booked) === 0, JSON.stringify(qday2.totals))
r = await one(`SELECT erp_team_day('${S}', '${today}') AS r`)
ok('the team day shows ₹500 collected at the stop', n(r?.routes?.[0]?.stops?.[0]?.collected) === 500, JSON.stringify(r?.routes))
r = await one(`SELECT erp_team_day('${S}', (CURRENT_DATE - 1)::date) AS r`)
ok("...and P's day shows ₹500 booked at Shop One and one order held", n(r?.routes?.[0]?.stops?.[0]?.booked) === 500 && n(r.routes[0].stops[2].held_orders) === 1, JSON.stringify(r?.routes?.[0]?.stops))
r = await order(P, stop(day, 0), [{ product_id: RICE, quantity: 1 }], 'o-9')
ok("P's finished, past route takes no more orders", /your route is finished|is for/.test(r?.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// Who may do what
// ---------------------------------------------------------------------------
r = await as(S, `UPDATE sales_orders SET rep_member_id = '${MQ}' WHERE id = '${SO1}'`)
ok("the owner cannot move a rep's order to another rep", /cannot be changed/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE sales_orders SET rep_booked_total = 1 WHERE id = '${SO1}'`)
ok('...nor change what was booked', /cannot be changed/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE sales_orders SET status = 'confirmed' WHERE id = '${SO3}'`)
ok('the owner can still work the held order: confirming it runs the credit check', /CREDIT_LIMIT/.test(r.error || ''), JSON.stringify(r))
await pg(`UPDATE customers SET credit_limit = 1000 WHERE id = '${C3}'`)
r = await as(S, `UPDATE sales_orders SET status = 'confirmed' WHERE id = '${SO3}'`)
ok('...and with the limit raised it confirms', !r.error, JSON.stringify(r))
r = await one(`SELECT erp_create_sales_order('${S}', '${j([{ product_id: RICE, quantity: 1, unit_price: 1 }])}', '${C1}') AS r`, Q)
ok('a rep cannot call the owner order command directly', /Access denied/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_record_receipt('${S}', '${C1}', 1) AS r`, Q)
ok('...nor the owner receipt command', /Access denied/.test(r?.error || ''), JSON.stringify(r))
r = await as(Q, `SELECT erp_rep_place_order_core('${S}', '${qday.stops[0].stop_id}', '[]', NULL, FALSE, NULL, 'x')`)
ok('...nor the core functions', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_rep_place_order(p_seller_id => '${S}', p_stop_id => '${qday.stops[0].stop_id}', p_lines => '[]', p_request_id => 'x') AS r`)
ok('the owner login is not a rep here either', /not on this team/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_rep_collect('${S2}', '${qday.stops[0].stop_id}', 1, 'cash', NULL, NULL, 'x') AS r`, Q)
ok('a rep cannot act for another seller', /not on this team/.test(r?.error || ''), JSON.stringify(r))

// The rep-acting window closes when the command returns, even in one transaction.
await db.exec('RESET ROLE')
await db.exec('BEGIN')
await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claims', $2, true)`, [Q, JSON.stringify({ sub: Q, role: 'authenticated' })])
await db.exec('SET LOCAL ROLE authenticated')
await db.query(`SELECT erp_rep_collect('${S}', '${qday.stops[0].stop_id}', 500, 'cash', NULL, NULL, 'c-1')`)
let txErr = null
try { await db.query(`SELECT erp_record_receipt('${S}', '${C1}', 1)`) } catch (e) { txErr = e.message }
await db.exec('ROLLBACK')
await db.exec('RESET ROLE')
ok("after a rep command in the same transaction, the rep still cannot use owner commands", /Access denied/.test(txErr || ''), String(txErr))
await db.exec('BEGIN')
await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claims', $2, true)`, [Q, JSON.stringify({ sub: Q, role: 'authenticated' })])
await db.exec('SET LOCAL ROLE authenticated')
await db.exec('SAVEPOINT a')
await db.query(`SELECT erp_rep_collect('${S}', '${qday.stops[0].stop_id}', 9999, 'cash', NULL, NULL, 'c-9')`).catch(() => undefined)
await db.exec('ROLLBACK TO SAVEPOINT a')
txErr = null
try { await db.query(`SELECT erp_record_receipt('${S}', '${C1}', 1)`) } catch (e) { txErr = e.message }
await db.exec('ROLLBACK')
await db.exec('RESET ROLE')
ok('...nor after a failed rep command', /Access denied/.test(txErr || ''), String(txErr))

// Reassigned stop
await route(MP, [C2])
const pday = await one(`SELECT erp_rep_day('${S}') AS r`, P)
await one(`SELECT erp_reassign_rep_stop('${S}', '${pday.stops[0].stop_id}', '${MQ}') AS r`)
r = await order(P, pday.stops[0].stop_id, [{ product_id: RICE, quantity: 1 }], 'o-10')
ok('a shop given to another rep cannot be ordered for by the old rep', /given to another rep/.test(r?.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
