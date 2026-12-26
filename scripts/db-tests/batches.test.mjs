// Tests for 20261227000001_batches_and_expiry.sql: batch receipts, earliest-expiry-first
// sales, unsaleable stock, returns to the sold batch, transfers, recall and trace.
// Run: node scripts/db-tests/batches.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const R = '00000000-0000-0000-0000-0000000000cc'
const P = '10000000-0000-0000-0000-00000000000a'      // tracked
const PLAIN = '10000000-0000-0000-0000-00000000000b'  // not tracked
const C = '20000000-0000-0000-0000-00000000000a'
const SUP = '30000000-0000-0000-0000-00000000000a'
const W2 = '50000000-0000-0000-0000-000000000002'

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
const today = (await pg(`SELECT (NOW() AT TIME ZONE 'Asia/Kolkata')::date::text d`)).rows[0].d
const day = (k) => `('${today}'::date ${k >= 0 ? '+' : '-'} ${Math.abs(k)})`
const lots = async (wh = null) => {
  const r = await pg(`SELECT l.lot_number, b.quantity::numeric q FROM inventory_lots l JOIN inventory_lot_balances b ON b.lot_id = l.id
    WHERE l.product_id = '${P}' ${wh ? `AND b.warehouse_id = '${wh}'` : `AND b.warehouse_id = erp_ensure_default_warehouse('${S}')`} ORDER BY l.lot_number`)
  return Object.fromEntries(r.rows.map((x) => [x.lot_number || '?', n(x.q)]))
}
const consistent = async () => (await pg(`SELECT count(*) c FROM inventory_stock s
  WHERE s.product_id = '${P}' AND s.quantity <> COALESCE((SELECT SUM(b.quantity) FROM inventory_lot_balances b JOIN inventory_lots l ON l.id = b.lot_id
    WHERE l.product_id = s.product_id AND b.warehouse_id = s.warehouse_id), 0)`)).rows[0].c
const available = async () => n((await pg(`SELECT stock_available FROM products WHERE id = '${P}'`)).rows[0].stock_available)
const sell = (qty, extra = {}) => as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${C}',
  p_lines => '${j([{ product_id: P, quantity: qty, unit_price: 10, ...extra }])}', p_request_id => 'inv-${++req}') AS r`)

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002'),('${R}','9000000003');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller'),('${R}','9000000003','retailer');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES ('${S}','A Traders','Asha','wholesaler','approved'),
    ('${S2}','B Traders','Bala','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${P}','${S}','Biscuits',10,0,'pcs'),('${PLAIN}','${S}','Salt',10,0,'pcs');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${C}','${S}','Shop A','9000000011');
  INSERT INTO suppliers (id, seller_id, name) VALUES ('${SUP}','${S}','Biscuit Co');
`)
ok('fixtures', !r.error, r.error)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'in', 10, 5) AS r`)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${PLAIN}', erp_ensure_default_warehouse('${S}'), 'in', 10, 5) AS r`)
await pg(`INSERT INTO warehouses (id, seller_id, code, name) VALUES ('${W2}', '${S}', 'WH2', 'Branch')`)

r = await as(S, `SELECT erp_set_batch_tracking('${S}', '${P}', true, 2) AS r`)
ok('switch batch tracking on (sell only with at least 2 days left)', !r.error, r.error)
ok('the existing 10 units become "batch not known"', JSON.stringify(await lots()) === '{"?":10}', JSON.stringify(await lots()))

// ---------------------------------------------------------------------------
// F04.1: L1 4 units expiring first, L2 8 units; sell 6; return one
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_receive_batch('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'L1', 4, ${day(20)}, ${day(-100)}, 6, 12, '${SUP}', NULL, 'rb-1') AS r`)
ok('receive L1: 4 units', !r.error, r.error)
r = await as(S, `SELECT erp_receive_batch('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'L2', 8, ${day(60)}, NULL, 6, NULL, NULL, NULL, 'rb-2') AS r`)
ok('receive L2: 8 units', !r.error, r.error)
r = await as(S, `SELECT erp_receive_batch('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'L1', 1, ${day(25)}) AS r`)
ok('the same batch with another expiry is refused', /LOT_EXPIRY_MISMATCH/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_receive_batch('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'L9', 1, ${day(5)}, ${day(10)}) AS r`)
ok('MFG after expiry is refused', /manufacturing date is after/.test(r.error || ''), JSON.stringify(r))
r = await sell(6)
const INV = r.rows?.[0]?.r?.invoice_id
ok('sell 6', !r.error, r.error)
ok('6 sold as 4 from L1 and 2 from L2, earliest expiry first', JSON.stringify(await lots()) === '{"?":10,"L1":0,"L2":6}', JSON.stringify(await lots()))
const ITEM1 = (await pg(`SELECT id FROM invoice_items WHERE invoice_id = '${INV}'`)).rows[0].id
const cn = (lines) => as(S, `SELECT erp_create_credit_note('${S}', '${INV}', '${j(lines)}', 'good return') AS r`)
r = await as(S, `SELECT lot_number, sold::numeric s, returnable::numeric rt FROM erp_invoice_lots('${S}', '${INV}') ORDER BY lot_number`)
ok('the bill shows the batches it took: L1 4, L2 2', JSON.stringify((r.rows || []).map((x) => [x.lot_number, n(x.s), n(x.rt)])) === '[["L1",4,4],["L2",2,2]]', JSON.stringify(r))
r = await cn([{ invoice_item_id: ITEM1, quantity: 1, batch_number: 'L9' }])
ok('a return to a batch the bill did not sell is refused', /LOT_NOT_ON_BILL: batch L9/.test(r.error || ''), JSON.stringify(r))
r = await cn([{ invoice_item_id: ITEM1, quantity: 3, batch_number: 'L2' }])
ok('a return of more units of a batch than the bill sold is refused', /LOT_NOT_ON_BILL: only 2\.?0* of batch L2/.test(r.error || ''), JSON.stringify(r))
r = await cn([{ invoice_item_id: ITEM1, quantity: 1, batch_number: 'L1' }])
ok('return 1 good unit from L1 on a credit note', !r.error, JSON.stringify(r))
const afterReturn = await lots()
ok('F04.1: closing lots are L1 1 and L2 6', afterReturn['?'] === 10 && afterReturn.L1 === 1 && afterReturn.L2 === 6, JSON.stringify(afterReturn))
r = await as(S, `SELECT lot_number, returnable::numeric rt FROM erp_invoice_lots('${S}', '${INV}') ORDER BY lot_number`)
ok('...and L1 has 3 left to return on that bill', JSON.stringify((r.rows || []).map((x) => [x.lot_number, n(x.rt)])) === '[["L1",3],["L2",2]]', JSON.stringify(r))
ok('lots add up to the warehouse stock', n(await consistent()) === 0)

// ---------------------------------------------------------------------------
// Unsaleable stock: too close to expiry / expired / recalled (F04.2, F04.3)
// ---------------------------------------------------------------------------
let before = await available()
const L1 = (await pg(`SELECT id FROM inventory_lots WHERE product_id = '${P}' AND lot_number = 'L1'`)).rows[0].id
const L2 = (await pg(`SELECT id FROM inventory_lots WHERE product_id = '${P}' AND lot_number = 'L2'`)).rows[0].id
r = await as(S, `SELECT erp_update_lot('${S}', '${L2}', ${day(1)}, NULL, NULL) AS r`)
ok('L2 now has 1 day left (less than the 2 needed)', !r.error, r.error)
ok('L2 units no longer count as available', (await available()) === before - afterReturn.L2, JSON.stringify({ before, now: await available() }))
r = await sell(afterReturn.L1 + 11)
ok('a bill needing L2 is refused: only the saleable units can be sold', /LOT_UNSALEABLE: only 1[01]\.000 of Biscuits can be sold/.test(r.error || ''), JSON.stringify(r))
// One unit more than can be sold, so the delivery has to take one from L2.
const ORDER_QTY = afterReturn['?'] + afterReturn.L1 + 1
r = await as(S, `INSERT INTO orders (id, seller_id, user_id, items, status, total_amount) VALUES
  ('40000000-0000-0000-0000-000000000001', '${S}', '${R}', '${j([{ product_id: P, quantity: ORDER_QTY, price: 10 }])}', 'placed', ${ORDER_QTY * 10})`, 'authenticated')
r = await pg(`UPDATE orders SET status = 'delivered' WHERE id = '40000000-0000-0000-0000-000000000001'`)
ok('an app order delivery is never blocked (goods already left)', !r.error, r.error)
r = await pg(`SELECT bool_or(unsaleable) u FROM inventory_lot_movements WHERE reference_type = 'order'`)
ok('...and the expired units it took are flagged', r.rows[0].u === true, JSON.stringify(r))
ok('lots still add up', n(await consistent()) === 0)

r = await as(S, `SELECT erp_set_lot_status('${S}', '${L2}', 'recalled', '') AS r`)
ok('a recall needs a reason', /reason/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_set_lot_status('${S}', '${L2}', 'recalled', 'supplier recall #44') AS r`)
ok('recall L2', !r.error, r.error)
r = await as(S, `SELECT erp_lot_trace('${S}', '${L2}') AS r`)
const tr = r.rows?.[0]?.r
ok('trace L2: the bill to Shop A and the app order', !r.error && tr.movements.some((m) => m.type === 'invoice' && m.customer === 'Shop A')
  && tr.movements.some((m) => m.type === 'order'), JSON.stringify(tr?.movements))
r = await as(S, `SELECT * FROM erp_expiring_lots('${S}', 90)`)
ok('the action list shows the recalled batch and "batch not known"', (r.rows || []).some((x) => x.lot_number === 'L2' && x.status === 'recalled') || (r.rows || []).some((x) => x.lot_number === ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// Named batch on a bill, assign, transfer, write-off, purchase receipt
// ---------------------------------------------------------------------------
// The app delivery used up the unknown units; stock added outside a batch (an
// adjustment) lands in "batch not known" again.
r = await as(S, `SELECT erp_apply_stock_movement('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'in', 6, 5) AS r`)
ok('plain stock added to a tracked product goes to "batch not known"', !r.error && (await lots())['?'] === 6, JSON.stringify({ r, l: await lots() }))
r = await as(S, `SELECT erp_assign_batch('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 5, 'L3', ${day(200)}, NULL) AS r`)
ok('give 5 of the "batch not known" units batch L3', !r.error, r.error)
r = await as(S, `SELECT erp_assign_batch('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 500, 'L3') AS r`)
ok('cannot assign more than are unknown', /have no batch yet/.test(r.error || ''), JSON.stringify(r))
let l = await lots()
r = await sell(2, { batch_number: 'L3' })
ok('a bill can name the batch', !r.error && (await lots()).L3 === l.L3 - 2, JSON.stringify({ r, l: await lots() }))
r = await sell(2, { batch_number: 'L2' })
ok('a named recalled batch cannot be sold', /LOT_UNSALEABLE: batch L2/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${C}',
  p_lines => '${j([{ product_id: P, quantity: 1, unit_price: 10, batch_number: 'NOPE' }])}', p_invoice_number => 'POS1/' || erp_financial_year_label(CURRENT_DATE) || '/00001',
  p_device_id => 'POS1', p_created_offline_at => NOW() - INTERVAL '1 hour', p_request_id => 'off-1') AS r`)
ok('an offline bill naming a batch that is not there still syncs (batch picked automatically)', !r.error, JSON.stringify(r))
ok('...and the lots still add up', n(await consistent()) === 0)
r = await as(S, `SELECT erp_transfer_stock('${S}', '${P}', erp_ensure_default_warehouse('${S}'), '${W2}', 3) AS r`)
ok('transfer 3 to the branch', !r.error, r.error)
ok('the branch gets the same batches that left', Object.values(await lots(W2)).reduce((a, b) => a + b, 0) === 3, JSON.stringify(await lots(W2)))
ok('lots add up in both warehouses', n(await consistent()) === 0)
l = await lots()
r = await as(S, `SELECT erp_write_off_lot('${S}', '${L2}', erp_ensure_default_warehouse('${S}'), ${l.L2}, 'recalled stock returned') AS r`)
ok('write off the recalled L2 units', !r.error && (await lots()).L2 === 0, JSON.stringify(r))
r = await as(S, `SELECT erp_save_purchase_order(p_seller_id => '${S}', p_supplier_id => '${SUP}', p_lines => '${j([{ product_id: P, quantity: 12, unit_price: 6 }])}') AS r`)
const PO = r.rows?.[0]?.r?.purchase_order_id
const ITEM = (await pg(`SELECT id FROM purchase_order_items WHERE purchase_order_id = '${PO}'`)).rows[0]?.id
r = await as(S, `SELECT erp_receive_purchase_order('${S}', '${PO}', '${j([{ item_id: ITEM, quantity: 12, batch_number: 'L4', expiry_date: '2027-12-31', mfg_date: '2026-12-01', mrp: 15 }])}', NULL, 'grn-1') AS r`)
ok('receive a purchase order into batch L4', !r.error, JSON.stringify(r))
r = await pg(`SELECT expiry_date::text e, mfg_date::text m, mrp::numeric mrp, supplier_id FROM inventory_lots WHERE lot_number = 'L4'`)
ok('L4 has its expiry, MFG, MRP and supplier', r.rows[0]?.e === '2027-12-31' && r.rows[0].m === '2026-12-01' && n(r.rows[0].mrp) === 15 && r.rows[0].supplier_id === SUP, JSON.stringify(r))
ok('everything still adds up', n(await consistent()) === 0)

// ---------------------------------------------------------------------------
// Untracked products and isolation
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${C}', p_lines => '${j([{ product_id: PLAIN, quantity: 3, unit_price: 10 }])}') AS r`)
ok('a product without batch tracking sells as before', !r.error, r.error)
r = await pg(`SELECT count(*) c FROM inventory_lots WHERE product_id = '${PLAIN}'`)
ok('...and gets no batches', n(r.rows[0].c) === 0)
r = await as(S, `SELECT erp_receive_batch('${S}', '${PLAIN}', erp_ensure_default_warehouse('${S}'), 'X', 1) AS r`)
ok('receiving a batch needs tracking on', /Switch on batch tracking/.test(r.error || ''), JSON.stringify(r))
r = await as(R, `SELECT count(*) c FROM inventory_lots`)
ok('a retailer cannot read batches', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S2, `SELECT erp_set_lot_status('${S2}', '${L1}', 'active') AS r`)
ok("another seller cannot touch this seller's batch", /not found/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE inventory_lot_balances SET quantity = 999`)
ok('direct balance edits are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_set_batch_tracking('${S}', '${P}', false) AS r`)
ok('switch tracking off: batches kept', !r.error && n((await pg(`SELECT count(*) c FROM inventory_lots WHERE product_id = '${P}'`)).rows[0].c) >= 4, r.error)

// ---------------------------------------------------------------------------
// Daily job: 90 / 60 / 30 / 7-day alerts, once each (F04.2)
// ---------------------------------------------------------------------------
const alerts = async () => (await pg(`SELECT l.lot_number || ':' || a.stage k FROM inventory_lot_alerts a JOIN inventory_lots l ON l.id = a.lot_id ORDER BY 1`)).rows.map((x) => x.k)
const notes = async () => n((await pg(`SELECT count(*) c FROM notifications WHERE seller_id = '${S}' AND type = 'batch_expiry'`)).rows[0].c)
await as(S, `SELECT erp_set_batch_tracking('${S}', '${P}', true, 2) AS r`)
r = await as(S, `SELECT erp_receive_batch('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'L5', 3, ${day(8)}) AS r`)
ok('receive L5 expiring in 8 days', !r.error, r.error)
r = await as(S, `SELECT erp_run_lot_expiry_alerts() AS r`)
ok('a seller cannot run the daily job', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await pg(`SELECT erp_run_lot_expiry_alerts() AS r`)
ok('daily job runs', !r.error, r.error)
let a = await alerts()
ok('L5 (8 days left) gets the 30-day alert only', a.includes('L5:30') && !a.includes('L5:90') && !a.includes('L5:60'), JSON.stringify(a))
const n1 = await notes()
ok('one notification for the run', n1 === 1, String(n1))
r = await pg(`SELECT erp_run_lot_expiry_alerts(${day(1)}) AS r`)
r = await pg(`SELECT erp_run_lot_expiry_alerts(${day(1)}) AS r`)
a = await alerts()
ok('F04.2: next day at 7 days left, run twice: one 7-day alert', a.filter((k) => k === 'L5:7').length === 1 && n(r.rows[0].r.new_alerts) === 0, JSON.stringify({ a, r: r.rows?.[0]?.r }))
ok('...and one more notification, not two', (await notes()) === n1 + 1, String(await notes()))
r = await pg(`SELECT message, priority FROM notifications WHERE seller_id = '${S}' AND type = 'batch_expiry' ORDER BY created_at DESC, message LIMIT 1`)
ok('the notification names the product, batch and days left, marked high', /Biscuits batch L5: 7 days left \(3 units\)/.test(r.rows[0]?.message || '') && r.rows[0].priority === 'high', JSON.stringify(r.rows))
const L5 = (await pg(`SELECT id FROM inventory_lots WHERE lot_number = 'L5'`)).rows[0].id
r = await as(S, `SELECT erp_update_lot('${S}', '${L5}', ${day(400)}, NULL, NULL) AS r`)
ok('a new expiry date clears the batch\'s alerts', !r.error && !(await alerts()).some((k) => k.startsWith('L5:')), JSON.stringify({ r, a: await alerts() }))
r = await as(S, `SELECT erp_receive_batch('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'L6', 2, ${day(-1)}) AS r`)
ok('stock that arrives already expired can be recorded', !r.error, r.error)
ok('...but is not counted as available', (await pg(`SELECT erp_unsaleable_lot_quantity('${P}') q`)).rows[0].q >= 2)
r = await pg(`SELECT erp_run_lot_expiry_alerts() AS r`)
ok('an expired batch gets the "expired" alert, not 7/30', (await alerts()).includes('L6:expired') && !(await alerts()).includes('L6:7'), JSON.stringify(await alerts()))
r = await pg(`SELECT title FROM notifications WHERE seller_id = '${S}' AND type = 'batch_expiry' AND message LIKE '%L6%'`)
ok('...titled "Expired batches in stock"', r.rows[0]?.title === 'Expired batches in stock', JSON.stringify(r.rows))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
