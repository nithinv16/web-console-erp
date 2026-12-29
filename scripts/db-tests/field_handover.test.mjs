// Tests for 20270105000000_field_handover.sql: cash handover (shortage stays open until
// resolved with a note, receipts never change), cheques and UPI, the per-rep report
// (F10.1 conversion, collections credited to the collector, Unassigned visits).
// Run: node scripts/db-tests/field_handover.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const P = '00000000-0000-0000-0000-0000000000a1'
const Q = '00000000-0000-0000-0000-0000000000a2'
const V = '00000000-0000-0000-0000-0000000000a3'
const C1 = '20000000-0000-0000-0000-000000000001'
const C2 = '20000000-0000-0000-0000-000000000002'
const C3 = '20000000-0000-0000-0000-000000000003'
const C4 = '20000000-0000-0000-0000-000000000004'
const RICE = '10000000-0000-0000-0000-00000000000a'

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
  INSERT INTO auth.users (id, phone, phone_confirmed_at) VALUES ('${S}','9000000001',NOW()),('${P}','9100000001',NOW()),('${Q}','9100000002',NOW()),('${V}','9100000003',NOW());
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES ('${S}','A Traders','Asha','wholesaler','approved');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES
    ('${C1}','${S}','Shop One','9800000001'),('${C2}','${S}','Shop Two','9800000002'),('${C3}','${S}','Shop Three','9800000003'),('${C4}','${S}','Shop Four','9800000004');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${RICE}','${S}','Rice 1kg',50,0,'pcs');
`)
ok('fixtures', !r.error, r.error)
const W = (await pg(`SELECT erp_ensure_default_warehouse('${S}') AS w`)).rows[0].w
await as(S, `SELECT erp_apply_stock_movement('${S}', '${RICE}', '${W}', 'in', 500, 30)`)
const MP = (await one(`SELECT erp_save_member('${S}', NULL, NULL, 'Prakash', '9100000001', 'rep') AS r`)).member_id
const MQ = (await one(`SELECT erp_save_member('${S}', NULL, NULL, 'Qadir', '9100000002', 'rep') AS r`)).member_id
const MV = (await one(`SELECT erp_save_member('${S}', NULL, NULL, 'Vimal', '9100000003', 'supervisor') AS r`)).member_id
for (const u of [P, Q, V]) await one(`SELECT erp_claim_staff_invites() AS r`, u)
const route = (member, custs) => one(`SELECT erp_save_rep_route('${S}', NULL, '${member}', '${today}', NULL, 0, '${j(custs.map((c) => ({ customer_id: c })))}') AS r`)
const now = new Date().toISOString()
const visit = (uid, id, st) => one(`SELECT erp_rep_record_visit('${S}', '${j({ client_visit_id: id, stop_id: st, check_in_at: now, latitude: 10, longitude: 76 })}') AS r`, uid)

// ---------------------------------------------------------------------------
// F10.1: P visits two of three shops and one orders; Q collects ₹500 for that order
// ---------------------------------------------------------------------------
const RP = (await route(MP, [C1, C2, C3])).route_id
let pd = await one(`SELECT erp_rep_day('${S}') AS r`, P)
await visit(P, 'P-1', pd.stops[0].stop_id)
await visit(P, 'P-2', pd.stops[1].stop_id)
await visit(P, 'P-2', pd.stops[1].stop_id)  // synced twice
r = await one(`SELECT erp_rep_place_order(p_seller_id => '${S}', p_stop_id => '${pd.stops[0].stop_id}', p_lines => '${j([{ product_id: RICE, quantity: 10 }])}', p_request_id => 'o-1') AS r`, P)
const SO = r?.sales_order_id
ok('P books ₹500 at Shop One', n(r?.total_amount) === 500, JSON.stringify(r))
r = await one(`SELECT erp_convert_sales_order_to_invoice('${S}', '${SO}', NULL, NULL, NULL, NULL, 'cv-1') AS r`)
const INV = r?.invoice_id
ok('the office bills it', !!INV, JSON.stringify(r))
await pg(`UPDATE rep_routes SET route_date = route_date - 1, status = 'finished', finished_at = NOW() WHERE id = '${RP}'; UPDATE rep_route_stops SET route_date = route_date - 1 WHERE route_id = '${RP}';`)
await route(MQ, [C1, C4])
const qd = await one(`SELECT erp_rep_day('${S}') AS r`, Q)
const collect = (key, amount, method = 'cash', ref = null, st = qd.stops[0].stop_id) =>
  one(`SELECT erp_rep_collect('${S}', '${st}', ${amount}, '${method}', ${ref ? `'${ref}'` : 'NULL'}, NULL, '${key}') AS r`, Q)
r = await collect('c-1', 500)
const RC = r?.receipt_id
ok('Q collects ₹500 cash', !!RC, JSON.stringify(r))
// The owner logs a visit with their own login: Unassigned.
await as(S, `INSERT INTO field_visits (seller_id, client_visit_id, customer_id, check_in_at) VALUES ('${S}', 'owner-1', '${C3}', NOW())`)

const yesterday = (await pg(`SELECT (erp_today_ist() - 1)::text d`)).rows[0].d
let rep = await one(`SELECT erp_field_report('${S}', '${yesterday}', '${today}') AS r`)
const row = (name) => rep?.members?.find((m) => m.name === name)
// Visits were recorded "now" but P's route was moved to yesterday; visits count by their own time.
ok('F10.1: P has 2 visits to 2 shops, 1 of them ordered: 50% conversion',
  n(row('Prakash')?.visits) === 2 && n(row('Prakash').visited_shops) === 2 && n(row('Prakash').ordering_shops) === 1 && n(row('Prakash').conversion) === 50, JSON.stringify(row('Prakash')))
ok('...3 stops assigned, ₹500 booked and ₹500 delivered (billed), no collection for P',
  n(row('Prakash').assigned_stops) === 3 && n(row('Prakash').booked) === 500 && n(row('Prakash').delivered) === 500 && n(row('Prakash').collected_total) === 0, JSON.stringify(row('Prakash')))
ok('F10.1: Q has the ₹500 collection only (no visits, no orders)',
  n(row('Qadir')?.collected_total) === 500 && n(row('Qadir').collected.cash) === 500 && n(row('Qadir').visits) === 0 && n(row('Qadir').orders) === 0 && row('Qadir').conversion === null, JSON.stringify(row('Qadir')))
ok('...Q holds ₹500 cash', n(row('Qadir').cash_in_hand) === 500, JSON.stringify(row('Qadir')))
ok('the owner-login visit is Unassigned', n(rep.unassigned?.visits) === 1 && n(rep.unassigned.visited_shops) === 1, JSON.stringify(rep.unassigned))

// ---------------------------------------------------------------------------
// F10.2: Q hands over ₹480; the ₹20 shortage stays until resolved; the receipt stays ₹500
// ---------------------------------------------------------------------------
r = await collect('c-2', 100, 'cheque', '000123', qd.stops[1].stop_id)
ok('(Shop Four owes nothing: a cheque there is refused)', /owes ₹0.00/.test(r?.error || ''), JSON.stringify(r))
await one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${C4}', p_lines => '${j([{ description: 'Goods', quantity: 1, unit_price: 300, tax_rate: 0 }])}', p_request_id => 'inv-4') AS r`)
r = await collect('c-3', 100, 'cheque', '000123', qd.stops[1].stop_id)
ok('Q collects a ₹100 cheque at Shop Four', !!r?.receipt_id, JSON.stringify(r))
r = await collect('c-4', 50, 'upi', 'UPI123', qd.stops[1].stop_id)
ok('...and ₹50 by UPI', !!r?.receipt_id, JSON.stringify(r))
let cash = await one(`SELECT erp_rep_cash('${S}') AS r`, Q)
ok("Q's own view: ₹500 cash and a ₹100 cheque in hand, ₹50 UPI today (to the bank)",
  n(cash?.cash) === 500 && n(cash.cheque) === 100 && n(cash.cheque_count) === 1 && n(cash.upi_today) === 50 && cash.receipts.length === 2, JSON.stringify(cash))
const hand = (counted, cheques, key, uid = S, note = null) =>
  one(`SELECT erp_record_handover('${S}', '${MQ}', ${counted}, ${cheques}, ${note ? `'${note}'` : 'NULL'}, '${key}') AS r`, uid)
r = await hand(480, false, 'h-1', Q)
ok('a rep cannot record their own handover', /owner or a supervisor/.test(r?.error || ''), JSON.stringify(r))
r = await hand(480, false, 'h-1', V)
const H1 = r?.handover_id
ok('F10.2: the supervisor receives ₹480 against ₹500 of cash receipts: ₹20 short, open',
  !!H1 && r.status === 'short' && n(r.cash_expected) === 500 && n(r.difference) === -20 && n(r.shortage_open) === 20 && n(r.receipts) === 1, JSON.stringify(r))
r = await hand(480, false, 'h-1', V)
ok('...saving it again changes nothing', r?.handover_id === H1 && r.idempotent_replay === true, JSON.stringify(r))
r = await collect('c-1', 500)
ok('F10.2: retrying the receipt returns the same ₹500 receipt', r?.receipt_id === RC && r.idempotent_replay === true && n(r.amount) === 500, JSON.stringify(r))
r = await pg(`SELECT amount::numeric a, status, (SELECT count(*) FROM customer_receipts WHERE customer_id = '${C1}') c FROM customer_receipts WHERE id = '${RC}'`)
ok('...the receipt still says ₹500 and there is only one', n(r.rows[0].a) === 500 && r.rows[0].status === 'completed' && n(r.rows[0].c) === 1, JSON.stringify(r.rows))
r = await hand(0, false, 'h-2', V)
ok('...and it cannot be handed over a second time (nothing left in cash)', /nothing to hand over/.test(r?.error || ''), JSON.stringify(r))
cash = await one(`SELECT erp_rep_cash('${S}') AS r`, Q)
ok('Q now holds no cash, the cheque, and a ₹20 shortage', n(cash.cash) === 0 && n(cash.cheque) === 100 && n(cash.shortage_open) === 20, JSON.stringify(cash))
const resolve = (action, amount, note, key, uid = S) =>
  one(`SELECT erp_resolve_handover_shortage('${S}', '${H1}', '${action}', ${amount}, '${note}', NULL, '${key}') AS r`, uid)
r = await resolve('paid', 10, '', 'rs-1')
ok('resolving needs a note', /Write down/.test(r?.error || ''), JSON.stringify(r))
r = await resolve('paid', 25, 'more cash from Q', 'rs-1')
ok('...and cannot exceed what is short', /Only ₹20.00 is short/.test(r?.error || ''), JSON.stringify(r))
r = await resolve('paid', 10, 'Q found ₹10 in the bag', 'rs-1', V)
ok('Q hands over ₹10 more: ₹10 still open', n(r?.shortage_open) === 10 && r.status === 'short', JSON.stringify(r))
r = await resolve('paid', 10, 'Q found ₹10 in the bag', 'rs-1', V)
ok('...saving it again changes nothing', r?.idempotent_replay === true && n(r.shortage_open) === 10, JSON.stringify(r))
r = await one(`SELECT erp_team_cash('${S}') AS r`, V)
const qcash = r?.members?.find((m) => m.member_id === MQ)
const h = r?.handovers?.find((x) => x.id === H1)
ok('the team view shows the open ₹10 and the history', n(qcash?.shortage_open) === 10 && h?.status === 'short' && h.events.length === 2 && h.events[1].action === 'paid', JSON.stringify(r))
r = await resolve('write_off', null, 'Agreed with owner: change given wrongly', 'rs-2')
ok('the owner writes off the rest with a note: settled', n(r?.shortage_open) === 0 && r.status === 'settled', JSON.stringify(r))
r = await resolve('write_off', null, 'again', 'rs-3')
ok('...nothing left to resolve', /no open shortage/.test(r?.error || ''), JSON.stringify(r))
r = await pg(`SELECT amount::numeric a FROM customer_receipts WHERE id = '${RC}'`)
ok('F10.2: the receipt amount stays ₹500 throughout', n(r.rows[0].a) === 500, JSON.stringify(r.rows))

// Cheques, excess, supervisor's own collections
r = await hand(0, true, 'h-3', V)
ok('the cheque handed over later: settled, nothing in cash expected', r?.status === 'settled' && n(r.cheques_amount) === 100 && n(r.cash_expected) === 0, JSON.stringify(r))
cash = await one(`SELECT erp_rep_cash('${S}') AS r`, Q)
ok('Q holds nothing now (UPI never counted as cash in hand)', n(cash.cash) === 0 && n(cash.cheque) === 0 && n(cash.shortage_open) === 0, JSON.stringify(cash))
await one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${C1}', p_lines => '${j([{ description: 'Goods', quantity: 1, unit_price: 200, tax_rate: 0 }])}', p_request_id => 'inv-5') AS r`)
await collect('c-5', 200)
r = await hand(210, false, 'h-4', V)
ok('handing over more than the receipts needs a note', /₹10.00 more than the receipts/.test(r?.error || ''), JSON.stringify(r))
r = await hand(210, false, 'h-4', V, 'Q paid back yesterday')
ok('...with a note it is saved (difference +₹10 kept)', r?.status === 'settled' && n(r.difference) === 10, JSON.stringify(r))
await route(MV, [C2])
const vd = await one(`SELECT erp_rep_day('${S}') AS r`, V)
await one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${C2}', p_lines => '${j([{ description: 'Goods', quantity: 1, unit_price: 80, tax_rate: 0 }])}', p_request_id => 'inv-6') AS r`)
await one(`SELECT erp_rep_collect('${S}', '${vd.stops[0].stop_id}', 80, 'cash', NULL, NULL, 'v-1') AS r`, V)
r = await one(`SELECT erp_record_handover('${S}', '${MV}', 80, false, NULL, 'h-5') AS r`, V)
ok("a supervisor's own collections are received by the owner", /received by the owner/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_record_handover('${S}', '${MV}', 80, false, NULL, 'h-5') AS r`)
ok('...the owner can', r?.status === 'settled', JSON.stringify(r))

// Reversed receipts are not expected; reports and isolation
await one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${C1}', p_lines => '${j([{ description: 'Goods', quantity: 1, unit_price: 70, tax_rate: 0 }])}', p_request_id => 'inv-7') AS r`)
r = await collect('c-6', 70)
await one(`SELECT erp_reverse_receipt('${S}', '${r.receipt_id}', 'entered by mistake') AS r`)
cash = await one(`SELECT erp_rep_cash('${S}') AS r`, Q)
ok('a reversed receipt is not cash in hand', n(cash.cash) === 0, JSON.stringify(cash))
r = await one(`SELECT erp_field_report('${S}', '${today}', '${today}') AS r`, Q)
ok('a rep cannot read the team report', /owner or a supervisor/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_field_report('${S}', '${today}', '${today}') AS r`, V)
ok('a supervisor can', Array.isArray(r?.members), JSON.stringify(r))
r = await as(S, `UPDATE rep_handovers SET shortage_open = 0`)
ok('handovers cannot be edited directly', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(Q, `SELECT count(*) c FROM rep_handovers`)
ok('a rep reads no handover rows directly', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(Q, `SELECT erp_rep_custody('${S}', '${MP}')`)
ok("a rep cannot look at another rep's cash", /permission denied/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
