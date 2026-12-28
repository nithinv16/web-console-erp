// Tests for 20270102000000_replenishment.sql: replenishment plans, proposals, approval,
// ordering (draft POs grouped by supplier, transfers from usable stock), PO remainder
// cancellation.
// Run: node scripts/db-tests/replenishment.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const RICE = '10000000-0000-0000-0000-00000000000a'
const OIL = '10000000-0000-0000-0000-00000000000b'
const NEWP = '10000000-0000-0000-0000-00000000000c'
const SALT = '10000000-0000-0000-0000-00000000000d'
const OLD = '10000000-0000-0000-0000-00000000000e'
const DAL = '10000000-0000-0000-0000-00000000000f'
const SUP = '30000000-0000-0000-0000-00000000000a'
const SUP2 = '30000000-0000-0000-0000-00000000000b'
const W2 = '40000000-0000-0000-0000-00000000000b'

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

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES
    ('${RICE}','${S}','Rice 1kg',55,0,'pcs'),('${OIL}','${S}','Oil 1L',150,0,'pcs'),('${NEWP}','${S}','New biscuit',10,0,'pcs'),
    ('${SALT}','${S}','Salt 1kg',20,0,'pcs'),('${OLD}','${S}','Old item',30,0,'pcs'),('${DAL}','${S}','Dal 1kg',120,0,'pcs');
  INSERT INTO suppliers (id, seller_id, supplier_code, name) VALUES ('${SUP}','${S}','SUP1','Rice Mills'),('${SUP2}','${S}','SUP2','Oil Co');
  INSERT INTO warehouses (id, seller_id, code, name) VALUES ('${W2}','${S}','W2','Branch shop');
`)
ok('fixtures', !r.error, r.error)
const W1 = (await pg(`SELECT erp_ensure_default_warehouse('${S}') AS w`)).rows[0].w
const move = (p, w, type, q, ref = null, cost = 40) =>
  as(S, `SELECT erp_apply_stock_movement('${S}', '${p}', '${w}', '${type}', ${q}, ${cost}${ref ? `, '${ref}', gen_random_uuid()` : ''}) AS r`)
const savePolicy = (p, w, settings) => one(`SELECT erp_save_replenishment_policy('${S}', '${p}', ${w ? `'${w}'` : 'NULL'}, '${j(settings)}') AS r`)
const run = () => one(`SELECT erp_run_replenishment('${S}') AS r`)
const active = async (p, w = W1) => (await pg(`SELECT * FROM replenishment_proposals WHERE product_id = '${p}' AND warehouse_id = '${w}'
  AND status IN ('open','needs_input','approved','snoozed')`)).rows[0]
const approve = (ids) => one(`SELECT erp_approve_replenishment('${S}', ARRAY[${ids.map((i) => `'${i}'`).join(',')}]::uuid[]) AS r`)
const order = (ids, key = `ord-${++req}`) => one(`SELECT erp_order_replenishment('${S}', ARRAY[${ids.map((i) => `'${i}'`).join(',')}]::uuid[], '${key}') AS r`)
const savePo = (lines, supplier = SUP, extra = '') => one(`SELECT erp_save_purchase_order(p_seller_id => '${S}', p_lines => '${j(lines)}', p_supplier_id => '${supplier}'${extra}, p_request_id => 'po-${++req}') AS r`)

// ---------------------------------------------------------------------------
// F06.1: 10 a day, 3 lead + 2 review, 10 safety, 12 usable, 8 inbound, case of 12
// ---------------------------------------------------------------------------
await move(RICE, W1, 'in', 15)
await pg(`UPDATE inventory_stock SET reserved_quantity = 3 WHERE product_id = '${RICE}' AND warehouse_id = '${W1}'`) // held for an order
r = await savePo([{ product_id: RICE, quantity: 8, unit_price: 40 }])
const PO8 = r?.purchase_order_id
await pg(`UPDATE purchase_orders SET status = 'sent' WHERE id = '${PO8}'`)
r = await savePo([{ product_id: RICE, quantity: 100, unit_price: 40 }])   // a draft: not ordered yet
const DRAFT = r?.purchase_order_id
r = await savePo([{ product_id: RICE, quantity: 50, unit_price: 40 }], SUP, `, p_order_date => CURRENT_DATE, p_expected_date => CURRENT_DATE + 30`)
const LATE = r?.purchase_order_id
await pg(`UPDATE purchase_orders SET status = 'sent' WHERE id = '${LATE}'`)
r = await savePolicy(RICE, null, { daily_demand: 10, lead_days: 3, review_days: 2, safety_units: 10, pack_size: 12, supplier_id: SUP })
ok('a plan for Rice (default warehouse)', !!r?.policy_id, JSON.stringify(r))
let p = await active(RICE)
ok('F06.1: target 60, usable 12 (15 less 3 held), inbound 8, shortage 40, order 48',
  p && n(p.target) === 60 && n(p.usable) === 12 && n(p.inbound) === 8 && n(p.shortage) === 40 && n(p.proposed_quantity) === 48 && p.status === 'open', JSON.stringify(p))
ok('...the draft PO is not inbound; a PO due after lead + review is shown as late, not counted', n(p.inbound_late) === 50, JSON.stringify(p))
ok('...the reason names the inputs', /10 a day \(typed\) x 5 days \+ 10 safety/.test(p.reason), p.reason)
const P1 = p.id
r = await run()
ok('running again changes nothing (same proposal)', (await active(RICE)).id === P1 && n(r?.counts?.unchanged) >= 1, JSON.stringify(r))

r = await approve([P1])
ok('approve', r?.results?.[0]?.result === 'approved' && n(r.results[0].quantity) === 48, JSON.stringify(r))
r = await approve([P1])
ok('...approving again changes nothing', r?.results?.[0]?.result === 'approved', JSON.stringify(r))
r = await order([P1])
const PO48 = r?.orders?.[0]?.order_id
ok('create the draft PO', !!PO48 && r.orders[0].order_type === 'purchase_order', JSON.stringify(r))
r = await order([P1])
ok('F06.1: ordering twice yields one linked PO', r?.orders?.[0]?.order_id === PO48 && r.orders[0].already === true, JSON.stringify(r))
r = await approve([P1])
ok('...and approving after ordering returns the same PO', r?.results?.[0]?.result === 'ordered' && r.results[0].order_id === PO48, JSON.stringify(r))
r = await pg(`SELECT po.status, po.supplier_id, po.warehouse_id, i.quantity::numeric q, i.unit_price::numeric rate, i.product_id
  FROM purchase_orders po JOIN purchase_order_items i ON i.purchase_order_id = po.id WHERE po.id = '${PO48}'`)
ok('...a DRAFT PO to Rice Mills for 48 at the last rate paid (40)',
  r.rows.length === 1 && r.rows[0].status === 'draft' && r.rows[0].supplier_id === SUP && n(r.rows[0].q) === 48 && n(r.rows[0].rate) === 40, JSON.stringify(r.rows))
r = await run()
ok('while the PO is a draft, no second suggestion', !(await active(RICE)) && (r?.details || []).some((d) => /draft purchase order/.test(d.why)), JSON.stringify(r))

// ---------------------------------------------------------------------------
// F06.2: receive 24 of 48, cancel the rest; original 8 still due
// ---------------------------------------------------------------------------
await pg(`UPDATE purchase_orders SET status = 'sent' WHERE id = '${PO48}'`)
r = await run()
ok('once sent, the 48 count as inbound: nothing more to order', !(await active(RICE)), JSON.stringify(r))
const ITEM48 = (await pg(`SELECT id FROM purchase_order_items WHERE purchase_order_id = '${PO48}'`)).rows[0].id
r = await one(`SELECT erp_receive_purchase_order('${S}', '${PO48}', '${j([{ item_id: ITEM48, quantity: 24 }])}', NULL, 'rcv-1') AS r`)
ok('receive 24 of 48', r?.status === 'partially_received', JSON.stringify(r))
r = await one(`SELECT erp_cancel_po_remainder('${S}', '${PO48}', '', 'can-1') AS r`)
ok('cancelling the rest needs a reason', /Say why/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_cancel_po_remainder('${S}', '${PO48}', 'supplier out of stock', 'can-1') AS r`)
ok('cancel the remaining 24: the PO is closed', r?.status === 'received' && n(r.cancelled_quantity) === 24, JSON.stringify(r))
r = await one(`SELECT erp_cancel_po_remainder('${S}', '${PO48}', 'supplier out of stock', 'can-1') AS r`)
ok('...repeating it is a replay', r?.idempotent_replay === true, JSON.stringify(r))
r = await one(`SELECT erp_receive_purchase_order('${S}', '${PO48}', '${j([{ item_id: ITEM48, quantity: 1 }])}', NULL, 'rcv-2') AS r`)
ok('...and no more can be received on it', /cannot receive/.test(r?.error || ''), JSON.stringify(r))
r = await pg(`SELECT units::numeric u FROM erp_claim_source_entitlement('${S}', 'po_item', '${ITEM48}')`)
ok('...cancelled units cannot be claimed as short', n(r.rows[0]?.u) === 0, JSON.stringify(r))
r = await run()
p = await active(RICE)
ok('F06.2: usable 36 plus 8 inbound; need 16, rounded to 24; cancelled units excluded',
  p && n(p.usable) === 36 && n(p.inbound) === 8 && n(p.shortage) === 16 && n(p.proposed_quantity) === 24 && p.version === 1, JSON.stringify(p))
r = await pg(`SELECT status, closed_reason FROM replenishment_proposals WHERE id = '${P1}'`)
ok('the first proposal stays ordered, linked to its PO', r.rows[0].status === 'ordered', JSON.stringify(r.rows))
const P2 = p.id

// Edit, snooze, recompute
r = await one(`SELECT erp_edit_replenishment('${S}', '${P2}', 30, 'rounding to a bag') AS r`)
ok('the buyer edits the quantity to 30', n(r?.final_quantity) === 30, JSON.stringify(r))
await approve([P2])
r = await run()
p = await active(RICE)
ok('an unchanged rerun keeps the approval and the edit', p.id === P2 && p.status === 'approved' && n(p.final_quantity) === 30, JSON.stringify(p))
await move(RICE, W1, 'in', 6)
r = await run()
p = await active(RICE)
ok('stock moved: the approved suggestion is recalculated (version 2, usable 42, need 10 -> 12), the edit survives',
  p.version === 2 && n(p.usable) === 42 && n(p.proposed_quantity) === 12 && n(p.final_quantity) === 30 && p.status === 'open', JSON.stringify(p))
r = await pg(`SELECT status, closed_reason FROM replenishment_proposals WHERE id = '${P2}'`)
ok('...version 1 is kept, superseded with the reason', r.rows[0].status === 'superseded' && /Recalculated: now 12 \(was 24\); usable 42, inbound 8/.test(r.rows[0].closed_reason), JSON.stringify(r.rows))
const P2b = p.id
await move(RICE, W1, 'in', 1)
r = await approve([P2b])
ok('stock moved again before approval: the new numbers come back for review instead', r?.results?.[0]?.result === 'changed' && !!r.results[0].new_proposal_id, JSON.stringify(r))
p = await active(RICE)
ok('...version 3 open, not approved', p.version === 3 && n(p.usable) === 43 && p.status === 'open', JSON.stringify(p))
const P3 = p.id
r = await one(`SELECT erp_snooze_replenishment('${S}', '${P3}', CURRENT_DATE + 3, 'wait for the festival rate') AS r`)
ok('snooze for 3 days', !!r?.snoozed_until, JSON.stringify(r))
r = await run()
ok('...a run leaves it alone', (await active(RICE)).status === 'snoozed' && (r?.details || []).some((d) => /Snoozed until/.test(d.why)), JSON.stringify(r))
await pg(`UPDATE replenishment_proposals SET snoozed_until = CURRENT_DATE - 1 WHERE id = '${P3}'`)
await run()
p = await active(RICE)
ok('...after the date it is open again, same proposal', p.id === P3 && p.status === 'open', JSON.stringify(p))
await move(RICE, W1, 'in', 20)
r = await run()
r = await pg(`SELECT status, closed_reason FROM replenishment_proposals WHERE id = '${P3}'`)
ok('enough stock arrives: the suggestion closes and says why', r.rows[0].status === 'resolved' && /No longer needed: usable 63 \+ inbound 8 covers the target of 60/.test(r.rows[0].closed_reason), JSON.stringify(r.rows))

// ---------------------------------------------------------------------------
// F06.3: transfer only usable source stock; a new item gets no invented forecast
// ---------------------------------------------------------------------------
await move(OIL, W1, 'in', 5)
r = await savePolicy(OIL, W2, { method: 'min_max', min_level: 0, target_level: 12, source_type: 'warehouse', source_warehouse_id: W1 })
p = await active(OIL, W2)
ok('F06.3: the branch needs 12 but the main shop has only 5 usable: transfer 5, never 12',
  p && p.kind === 'transfer' && n(p.shortage) === 12 && n(p.proposed_quantity) === 5 && n(p.source_usable) === 5 && /only 5 usable: transfer 5, 7 still short/.test(p.reason), JSON.stringify(p))
r = await one(`SELECT erp_edit_replenishment('${S}', '${p.id}', 12) AS r`)
ok('...editing the transfer up to 12 is refused', /only 5 usable/.test(r?.error || ''), JSON.stringify(r))
const PT = p.id
await approve([PT])
await move(OIL, W1, 'out', 3, 'invoice')
r = await order([PT])
ok('...source stock sold before ordering: the transfer is refused, nothing moves', /only 2 usable at the source now/.test(r?.error || ''), JSON.stringify(r))
r = await pg(`SELECT warehouse_id, quantity::numeric q FROM inventory_stock WHERE product_id = '${OIL}' ORDER BY quantity`)
ok('...main still 2, branch nothing', r.rows.length === 1 && n(r.rows[0].q) === 2, JSON.stringify(r.rows))
await move(OIL, W1, 'in', 3)
r = await order([PT])
ok('...with 5 back, the transfer of 5 goes through', r?.orders?.[0]?.order_type === 'transfer' && n(r.orders[0].quantity) === 5, JSON.stringify(r))
r = await pg(`SELECT (SELECT quantity::numeric FROM inventory_stock WHERE product_id = '${OIL}' AND warehouse_id = '${W1}') a, (SELECT quantity::numeric FROM inventory_stock WHERE product_id = '${OIL}' AND warehouse_id = '${W2}') b`)
ok('...main 0, branch 5', n(r.rows[0].a) === 0 && n(r.rows[0].b) === 5, JSON.stringify(r.rows))
await savePolicy(SALT, W2, { method: 'min_max', min_level: 2, target_level: 10, source_type: 'warehouse', source_warehouse_id: W1 })
p = await active(SALT, W2)
ok('a transfer from a source with no usable stock asks for input instead', p?.status === 'needs_input' && n(p.proposed_quantity) === 0 && /no usable stock to transfer/.test(p.reason), JSON.stringify(p))
r = await approve([p.id])
ok('...and cannot be approved as is', r?.results?.[0]?.result === 'needs_input', JSON.stringify(r))

await savePolicy(NEWP, null, { lead_days: 3, review_days: 4, supplier_id: SUP })
p = await active(NEWP)
ok('F06.3: a new item with no sales and no level asks for input (no forecast)', p?.status === 'needs_input' && p.demand_source === 'none' && p.daily_demand === null && /No sales history yet/.test(p.reason), JSON.stringify(p))
r = await one(`SELECT erp_edit_replenishment('${S}', '${p.id}', 24, 'first order') AS r`)
r = await approve([p.id])
ok('...the buyer can answer with a quantity and approve it', r?.results?.[0]?.result === 'approved' && n(r.results[0].quantity) === 24, JSON.stringify(r))
await one(`SELECT erp_dismiss_replenishment('${S}', '${p.id}', 'testing') AS r`)
await savePolicy(NEWP, null, { lead_days: 3, review_days: 4, min_level: 20, target_level: 40, supplier_id: SUP })
p = await active(NEWP)
ok('...with a configured level, that level is the target', p?.status === 'open' && p.demand_source === 'levels' && n(p.target) === 40 && n(p.proposed_quantity) === 40, JSON.stringify(p))

// Demand from history; a long-stocked item with no sales has a real zero.
await move(DAL, W1, 'in', 400, null, 100)
await pg(`UPDATE inventory_transactions SET created_at = NOW() - INTERVAL '40 days' WHERE product_id = '${DAL}'`)
await move(DAL, W1, 'out', 300, 'invoice')
await savePolicy(DAL, null, { lead_days: 3, review_days: 2, safety_units: 10, supplier_id: SUP2 })
p = await active(DAL)
ok('history: 300 sold in 30 days = 10 a day; usable 100 covers the target 60', !p, JSON.stringify(p))
r = await pg(`SELECT erp_replen_compute(id) AS c FROM replenishment_policies WHERE product_id = '${DAL}'`)
ok('...computed from history', r.rows[0].c.demand_source === 'history' && n(r.rows[0].c.daily_demand) === 10 && n(r.rows[0].c.target) === 60, JSON.stringify(r.rows[0]?.c))
await move(OLD, W1, 'in', 1)
await pg(`UPDATE inventory_transactions SET created_at = NOW() - INTERVAL '90 days' WHERE product_id = '${OLD}'`)
await savePolicy(OLD, null, { lead_days: 3, review_days: 2, safety_units: 5, supplier_id: SUP })
p = await active(OLD)
ok('a long-stocked item with no sales: demand 0 is real, target = safety 5, order 4', p && p.demand_source === 'history' && n(p.daily_demand) === 0 && n(p.proposed_quantity) === 4, JSON.stringify(p))

// Grouping by supplier: two Rice Mills products -> one PO, Oil Co -> another
await move(DAL, W1, 'out', 90, 'invoice')
await run()
const pd = await active(DAL), po = await active(OLD), pn = await active(NEWP)
await approve([pd.id, po.id, pn.id])
r = await order([pd.id, po.id, pn.id])
const pos = (r?.orders || []).filter((o) => o.order_type === 'purchase_order')
ok('approved lines are grouped by supplier: 2 draft POs for 3 lines', pos.length === 2 && pos.some((o) => o.proposal_ids.length === 2), JSON.stringify(r))
r = await pg(`SELECT count(*) c FROM purchase_orders WHERE notes LIKE 'Created from replenishment suggestions%'`)
ok('...3 replenishment POs in all (with the Rice one)', n(r.rows[0].c) === 3, JSON.stringify(r.rows))
r = await one(`SELECT erp_order_replenishment('${S}', ARRAY['${pn.id}']::uuid[], 'x-1') AS r`)
ok('ordering an ordered one again returns its PO', r?.orders?.[0]?.already === true, JSON.stringify(r))

// Guards
await savePolicy(SALT, null, { daily_demand: 1, lead_days: 1, review_days: 1, safety_units: 5 })
p = await active(SALT)
await approve([p.id])
r = await order([p.id])
ok('no supplier: ordering asks for one', /choose a supplier for Salt/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_edit_replenishment('${S}', '${p.id}', 6, NULL, '${SUP2}') AS r`)
r = await pg(`SELECT supplier_id FROM replenishment_policies WHERE product_id = '${SALT}' AND warehouse_id = '${W1}'`)
ok('...choosing one on the suggestion makes it the plan supplier', r.rows[0].supplier_id === SUP2, JSON.stringify(r.rows))
r = await order([p.id])
ok('...an edit after approval needs approving again', /approve Salt 1kg first/.test(r?.error || ''), JSON.stringify(r))
r = await savePolicy(SALT, W2, { source_type: 'warehouse', source_warehouse_id: W2 })
ok('a transfer from the same warehouse is refused', /another warehouse/.test(r?.error || ''), JSON.stringify(r))
r = await savePolicy(SALT, null, { method: 'min_max', min_level: 10 })
ok('a fixed plan needs both levels', /minimum and a target/.test(r?.error || ''), JSON.stringify(r))

// Isolation and write guards
r = await as(S2, `SELECT count(*) c FROM replenishment_proposals`)
ok('another seller sees no suggestions', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await one(`SELECT erp_approve_replenishment('${S2}', ARRAY['${p.id}']::uuid[]) AS r`, S2)
ok("another seller cannot approve this seller's suggestion", /not found/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_save_replenishment_policy('${S2}', '${RICE}', NULL, '{}') AS r`, S2)
ok("...nor plan this seller's product", /belongs to another seller|not found/i.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_run_replenishment('${S}') AS r`, S2)
ok('...nor run it for them', !!r?.error, JSON.stringify(r))
r = await as(S, `UPDATE replenishment_proposals SET proposed_quantity = 1`)
ok('direct edits are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_replen_refresh(id) FROM replenishment_policies LIMIT 1`)
ok('internal helpers are not callable', /permission denied/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
