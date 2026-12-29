// Tests for 20270103000000_field_reps.sql: staff invites and sign-in linking, rep routes,
// rep visits (replays, conflicts, location rules), supervisor review, write guards.
// Run: node scripts/db-tests/field_reps.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const P = '00000000-0000-0000-0000-0000000000a1'   // rep
const Q = '00000000-0000-0000-0000-0000000000a2'   // rep
const V = '00000000-0000-0000-0000-0000000000a3'   // supervisor
const C1 = '20000000-0000-0000-0000-000000000001'
const C2 = '20000000-0000-0000-0000-000000000002'
const C3 = '20000000-0000-0000-0000-000000000003'
const C5 = '20000000-0000-0000-0000-000000000005'
const C9 = '20000000-0000-0000-0000-000000000009' // S2's shop
const C6 = '20000000-0000-0000-0000-000000000006'
const X = '00000000-0000-0000-0000-0000000000a9'   // signs up with a rep's number but never confirms it
const EMP_P = '50000000-0000-0000-0000-000000000001'

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name) } else { fail++; console.log('FAIL', name, extra) }
}
async function as(uid, sql, role = 'authenticated') {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claim.role', $3, false),
                         set_config('request.jwt.claims', $2, false)`, [uid ?? '', JSON.stringify({ sub: uid, role }), role])
  await db.exec(`SET ROLE ${role}`)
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

// Live customers carries these (added outside the migration chain).
await pg(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS location_address TEXT; ALTER TABLE customers ADD COLUMN IF NOT EXISTS latitude NUMERIC; ALTER TABLE customers ADD COLUMN IF NOT EXISTS longitude NUMERIC;`)
let r = await pg(`
  INSERT INTO auth.users (id, phone, phone_confirmed_at) VALUES ('${S}','9000000001',NOW()),('${S2}','9000000002',NOW()),('${P}','9100000001',NOW()),
    ('${Q}','919100000002',NOW()),('${V}','9100000003',NOW()),('${X}','919100000044',NULL);
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller'),('${Q}','9100000002','retailer');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO customers (id, seller_id, business_name, phone_number, location_address) VALUES
    ('${C1}','${S}','Shop One','9800000001','MG Road'),('${C2}','${S}','Shop Two','9800000002','Market'),
    ('${C3}','${S}','Shop Three','9800000003','Bus stand'),('${C5}','${S}','Shop Five','9800000005','Temple'),
    ('${C6}','${S}','Shop Six','9800000006','Station'),
    ('${C9}','${S2}','Other Shop','9800000009','Elsewhere');
  INSERT INTO employees (id, seller_id, employee_code, full_name, phone) VALUES ('${EMP_P}','${S}','E1','Prakash','9100000001');
`)
ok('fixtures', !r.error, r.error)

// ---------------------------------------------------------------------------
// Invites and sign-in
// ---------------------------------------------------------------------------
r = await as(null, `SELECT erp_staff_phone_status('9100000001') AS s`, 'anon')
ok('before an invite, a phone is not staff (asked signed out)', r.rows?.[0]?.s === 'none', JSON.stringify(r))
r = await one(`SELECT erp_save_member('${S}', NULL, '${EMP_P}', NULL, NULL, 'rep') AS r`)
const MP = r?.member_id
ok('invite the employee Prakash as a rep (name and phone from the employee)', !!MP && r.status === 'invited', JSON.stringify(r))
r = await one(`SELECT erp_save_member('${S}', NULL, NULL, 'Qadir', '+91 91000 00002', 'rep') AS r`)
const MQ = r?.member_id
ok('invite Qadir by phone (formatted number accepted)', !!MQ, JSON.stringify(r))
r = await one(`SELECT erp_save_member('${S}', NULL, NULL, 'Vimal', '9100000003', 'supervisor') AS r`)
const MV = r?.member_id
ok('invite Vimal as supervisor', !!MV, JSON.stringify(r))
r = await one(`SELECT erp_save_member('${S}', NULL, NULL, 'Babu', '9000000002', 'rep') AS r`)
ok("another seller's account cannot be staff", /is a seller account/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_save_member('${S2}', NULL, NULL, 'Prakash', '9100000001', 'rep') AS r`, S2)
ok("a phone is on one team at a time (without naming the other seller)", /already on another seller's team/.test(r?.error || '') && !/A Traders/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_save_member('${S}', NULL, NULL, 'X', '12345', 'rep') AS r`)
ok('a bad phone is refused', /valid 10-digit/.test(r?.error || ''), JSON.stringify(r))
r = await as(null, `SELECT erp_staff_phone_status('9100000001') AS s`, 'anon')
ok('after the invite the phone can ask for a code', r.rows?.[0]?.s === 'staff', JSON.stringify(r))

r = await one(`SELECT erp_rep_day('${S}') AS r`, P)
ok('before signing in, the invite gives no access', /not on this team/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_save_member('${S}', NULL, NULL, 'Xavier', '9100000044', 'rep') AS r`)
const MX = r?.member_id
r = await one(`SELECT erp_claim_staff_invites() AS r`, X)
r = await pg(`SELECT status, user_id FROM seller_members WHERE id = '${MX}'`)
ok('an account whose phone was never confirmed by SMS cannot claim the invite', r.rows[0]?.status === 'invited' && r.rows[0].user_id === null, JSON.stringify(r.rows))
await one(`SELECT erp_set_member_access('${S}', '${MX}', false) AS r`)
r = await one(`SELECT erp_claim_staff_invites() AS r`, P)
ok('first sign-in links the invite: on A Traders as rep', Array.isArray(r) && r.length === 1 && r[0].business_name === 'A Traders' && r[0].role === 'rep', JSON.stringify(r))
r = await one(`SELECT erp_claim_staff_invites() AS r`, Q)
ok('a phone stored with 91 in front links too (Qadir, who is also a DukaaOn retailer)', r?.[0]?.member_id === MQ, JSON.stringify(r))
await one(`SELECT erp_claim_staff_invites() AS r`, V)
r = await as(P, `SELECT (SELECT count(*) FROM seller_members) m, (SELECT count(*) FROM customers) c, (SELECT count(*) FROM rep_routes) rt`)
ok('a rep reads no team, customer or route rows directly', n(r.rows?.[0]?.m) === 0 && n(r.rows[0].c) === 0 && n(r.rows[0].rt) === 0, JSON.stringify(r))

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
const route = (member, stops, date = today, id = 'NULL', uid = S, target = 1000) =>
  one(`SELECT erp_save_rep_route('${S}', ${id === 'NULL' ? 'NULL' : `'${id}'`}, '${member}', '${date}', 'North', ${target}, '${j(stops)}') AS r`, uid)
r = await route(MP, [{ customer_id: C1, window_start: '10:00', window_end: '11:00' }, { customer_id: C2 }, { customer_id: C3 }])
const RP = r?.route_id
ok("assign P's route for today: 3 shops in order", !!RP && n(r.stops) === 3, JSON.stringify(r))
r = await route(MQ, [{ customer_id: C3 }])
ok('a shop is on one rep\'s route per day', /Shop Three is already on Prakash's route/.test(r?.error || ''), JSON.stringify(r))
r = await route(MQ, [])
const RQ = r?.route_id
ok("Q's route, empty for now", !!RQ, JSON.stringify(r))
r = await route(MP, [{ customer_id: C1 }], '2020-01-01')
ok('a past day is refused', /today or a later day/.test(r?.error || ''), JSON.stringify(r))
r = await route(MP, [{ customer_id: C9 }], today, RP)
ok("another seller's shop cannot be added", /another seller|not found/i.test(r?.error || ''), JSON.stringify(r))
r = await route(MP, [{ customer_id: C1 }], today, 'NULL', Q)
ok('a rep cannot plan routes', /owner or a supervisor/.test(r?.error || ''), JSON.stringify(r))

// Amount due for Shop One: a ₹500 bill.
r = await one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${C1}', p_lines => '${j([{ description: 'Goods', quantity: 1, unit_price: 500, tax_rate: 0 }])}', p_request_id => 'inv-1') AS r`)
ok('a ₹500 bill for Shop One', !!r?.invoice_id, JSON.stringify(r))
await pg(`UPDATE customers SET credit_limit = 2000 WHERE id = '${C1}'`)
let day = await one(`SELECT erp_rep_day('${S}') AS r`, P)
const stop = (d, c) => d?.stops?.find((s) => s.customer.id === c)
ok("P's day: 3 stops in order, Shop One shows ₹500 due and ₹1,500 available",
  day?.stops?.length === 3 && day.stops[0].customer.name === 'Shop One' && n(stop(day, C1).credit.amount_due) === 500 && n(stop(day, C1).credit.available) === 1500 && day.location_mode === 'ask', JSON.stringify(day))
const qday = await one(`SELECT erp_rep_day('${S}') AS r`, Q)
ok("Q's day shows none of P's shops", qday?.route?.id === RQ && qday.stops.length === 0, JSON.stringify(qday))

// ---------------------------------------------------------------------------
// Visits (F10.1: P visits two of three shops; synced twice)
// ---------------------------------------------------------------------------
const visit = (uid, payload) => one(`SELECT erp_rep_record_visit('${S}', '${j(payload)}') AS r`, uid)
const now = new Date().toISOString()
const v1 = { client_visit_id: 'P-1', stop_id: stop(day, C1).stop_id, check_in_at: now, latitude: 10.01, longitude: 76.3, accuracy_m: 12, outcome: 'order' }
r = await visit(P, v1)
const V1 = r?.visit_id
ok('P checks in at Shop One with GPS', !!V1 && r.location_source === 'gps', JSON.stringify(r))
r = await visit(P, { ...v1, check_out_at: new Date(Date.now() + 60000).toISOString() })
ok('...the same visit sent again is a replay (and takes the check-out)', r?.visit_id === V1 && r.replay === true, JSON.stringify(r))
r = await visit(P, { client_visit_id: 'P-2', stop_id: stop(day, C2).stop_id, check_in_at: now })
ok('no location and no reason is refused (mode "ask")', /say where you are/.test(r?.error || ''), JSON.stringify(r))
r = await visit(P, { client_visit_id: 'P-2', stop_id: stop(day, C2).stop_id, check_in_at: now, manual_location_reason: 'GPS off, inside the shop', outcome: 'no_order' })
ok('...with a reason it is a manual-location visit', r?.location_source === 'manual', JSON.stringify(r))
r = await pg(`SELECT count(*) c, count(DISTINCT customer_id) shops FROM field_visits WHERE member_id = '${MP}'`)
ok('F10.1: P has two visits, two shops, no duplicate', n(r.rows[0].c) === 2 && n(r.rows[0].shops) === 2, JSON.stringify(r.rows))
r = await pg(`SELECT check_out_at IS NOT NULL co FROM field_visits WHERE id = '${V1}'`)
ok('...the replay recorded the check-out', r.rows[0].co === true, JSON.stringify(r.rows))
r = await visit(P, { ...v1, outcome: 'rewritten' })
r = await pg(`SELECT outcome FROM field_visits WHERE id = '${V1}'`)
ok('...a resend never rewrites what was recorded', r.rows[0].outcome === 'order', JSON.stringify(r.rows))
r = await visit(P, { client_visit_id: 'P-old', stop_id: stop(day, C2).stop_id, check_in_at: new Date(Date.now() - 3 * 86400000).toISOString(), latitude: 10, longitude: 76 })
ok('a visit dated on another day waits for review', r?.conflict === true && r.reason === 'wrong_day', JSON.stringify(r))
r = await visit(Q, { client_visit_id: 'Q-1', stop_id: stop(day, C3).stop_id, check_in_at: now, latitude: 10, longitude: 76 })
ok("Q posting on P's stop becomes a conflict, not a visit", r?.conflict === true && r.reason === 'not_your_stop' && /Prakash's route/.test(r.message), JSON.stringify(r))
r = await visit(P, { client_visit_id: 'Q-1', stop_id: stop(day, C1).stop_id, check_in_at: now, latitude: 10, longitude: 76 })
ok("P cannot pick up Q's conflict by reusing its id", /belongs to someone else/.test(r?.error || ''), JSON.stringify(r))
r = await visit(Q, { client_visit_id: 'P-1', stop_id: stop(day, C1).stop_id, check_in_at: now, latitude: 10, longitude: 76 })
ok("Q cannot reuse P's visit id", /belongs to someone else/.test(r?.error || ''), JSON.stringify(r))
r = await pg(`SELECT status, visit_id = '${V1}' first FROM rep_route_stops WHERE id = '${stop(day, C1).stop_id}'`)
ok('the stop is marked visited, linked to the visit', r.rows[0].status === 'visited' && r.rows[0].first === true, JSON.stringify(r.rows))
r = await pg(`SELECT status FROM rep_routes WHERE id = '${RP}'`)
ok('the first visit starts the route', r.rows[0].status === 'started', JSON.stringify(r.rows))

// ---------------------------------------------------------------------------
// F10.3: reassign while P is offline; P posts on the old assignment
// ---------------------------------------------------------------------------
r = await one(`SELECT erp_reassign_rep_stop('${S}', '${stop(day, C3).stop_id}', '${MQ}', 'P is running late') AS r`, V)
const NEWSTOP = r?.stop_id
ok('the supervisor gives Shop Three to Q', !!NEWSTOP && r.route_id === RQ, JSON.stringify(r))
r = await one(`SELECT erp_reassign_rep_stop('${S}', '${stop(day, C1).stop_id}', '${MQ}') AS r`, V)
ok('a visited stop cannot be reassigned', /not yet visited/.test(r?.error || ''), JSON.stringify(r))
const offline = { client_visit_id: 'P-3', stop_id: stop(day, C3).stop_id, check_in_at: now, latitude: 10.02, longitude: 76.31, outcome: 'payment' }
r = await visit(P, offline)
const K1 = r?.conflict_id
ok('F10.3: P posts on the old assignment: conflict "given to Qadir", not a visit', r?.conflict === true && r.reason === 'reassigned' && /given to Qadir/.test(r.message), JSON.stringify(r))
r = await visit(P, offline)
ok('...sending it again returns the same conflict', r?.conflict_id === K1 && r.replay === true, JSON.stringify(r))
r = await pg(`SELECT status FROM rep_route_stops WHERE id = '${NEWSTOP}'`)
ok("...Q's assignment is preserved (still to visit)", r.rows[0].status === 'pending', JSON.stringify(r.rows))
let team = await one(`SELECT erp_team_day('${S}', '${today}') AS r`, V)
ok('the supervisor sees the conflicts to review (P on the old stop, Q on P\'s stop, P on the wrong day)', team?.conflicts?.length === 3 && team.conflicts.some((k) => k.id === K1 && k.member_name === 'Prakash' && k.customer_name === 'Shop Three'), JSON.stringify(team?.conflicts))
ok("...and P's old stop shows it moved to Qadir", team.routes.find((x) => x.id === RP).stops.find((s) => s.customer_id === C3)?.moved_to === 'Qadir', JSON.stringify(team.routes))
r = await one(`SELECT erp_resolve_visit_conflict('${S}', '${K1}', 'accept', '') AS r`, V)
ok('resolving needs a note', /Say why/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_resolve_visit_conflict('${S}', '${K1}', 'accept', 'P did go there before the change') AS r`, V)
ok('accept: recorded as P\'s visit to the shop', r?.status === 'accepted' && !!r.visit_id, JSON.stringify(r))
r = await pg(`SELECT v.member_id = '${MP}' mine, v.stop_id IS NULL nostop, s.status FROM field_visits v, rep_route_stops s WHERE v.client_visit_id = 'P-3' AND s.id = '${NEWSTOP}'`)
ok("...credited to P, not to a stop; Q's stop untouched", r.rows[0]?.mine === true && r.rows[0].nostop === true && r.rows[0].status === 'pending', JSON.stringify(r.rows))
r = await one(`SELECT erp_resolve_visit_conflict('${S}', '${K1}', 'reject', 'again') AS r`, V)
ok('...resolving twice changes nothing', r?.unchanged === true && r.status === 'accepted', JSON.stringify(r))

// Location rules
r = await route(MP, [{ customer_id: C1 }, { customer_id: C2 }, { customer_id: C5 }], today, RP)
ok('add Shop Five to P\'s route (visited stops kept)', n(r?.stops) === 3, JSON.stringify(r))
day = await one(`SELECT erp_rep_day('${S}') AS r`, P)
await one(`SELECT erp_set_field_settings('${S}', 'required') AS r`)
r = await visit(P, { client_visit_id: 'P-4', stop_id: stop(day, C5).stop_id, check_in_at: now, manual_location_reason: 'phone GPS broken' })
ok('location required: a visit without GPS waits for review', r?.conflict === true && r.reason === 'location_missing', JSON.stringify(r))
await one(`SELECT erp_set_field_settings('${S}', 'off') AS r`)
r = await visit(P, { client_visit_id: 'P-5', stop_id: stop(day, C5).stop_id, check_in_at: now, latitude: 10, longitude: 76 })
r = await pg(`SELECT check_in_lat, location_source FROM field_visits WHERE client_visit_id = 'P-5'`)
ok('location off: coordinates are not stored', r.rows[0]?.check_in_lat === null && r.rows[0].location_source === 'off', JSON.stringify(r.rows))
// A supervisor's own conflict is the owner's to review.
await one(`SELECT erp_set_field_settings('${S}', 'required') AS r`)
await route(MV, [{ customer_id: C6 }])
const vday = await one(`SELECT erp_rep_day('${S}') AS r`, V)
r = await visit(V, { client_visit_id: 'V-1', stop_id: vday.stops[0].stop_id, check_in_at: now, manual_location_reason: 'no GPS' })
const KV = r?.conflict_id
r = await one(`SELECT erp_resolve_visit_conflict('${S}', '${KV}', 'accept', 'my own visit') AS r`, V)
ok('a supervisor cannot accept their own conflict', /reviewed by the owner/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_resolve_visit_conflict('${S}', '${KV}', 'accept', 'checked with Vimal') AS r`)
ok('...the owner can', r?.status === 'accepted', JSON.stringify(r))
r = await one(`SELECT erp_set_field_settings('${S}', 'ask') AS r`, V)
ok('only the owner changes the location setting', !!r?.error, JSON.stringify(r))
await one(`SELECT erp_set_field_settings('${S}', 'ask') AS r`)

// Skip, finish, after-finish
const qd = await one(`SELECT erp_rep_day('${S}') AS r`, Q)
r = await one(`SELECT erp_rep_skip_stop('${S}', '${qd.stops[0].stop_id}', 'shop closed') AS r`, Q)
ok('Q skips Shop Three (closed)', r?.status === 'skipped', JSON.stringify(r))
r = await one(`SELECT erp_rep_skip_stop('${S}', '${stop(day, C5).stop_id}', 'closed') AS r`, Q)
ok("Q cannot touch P's stop", /not on your route/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_rep_finish_day('${S}', '${RP}', 'done') AS r`, P)
ok('P finishes the day', r?.status === 'finished', JSON.stringify(r))
r = await visit(P, { client_visit_id: 'P-6', stop_id: stop(day, C5).stop_id, check_in_at: new Date(Date.now() + 120000).toISOString(), latitude: 10, longitude: 76 })
ok('a visit after finishing waits for review', r?.conflict === true && r.reason === 'after_finish', JSON.stringify(r))
r = await one(`SELECT erp_cancel_rep_route('${S}', '${RP}', 'mistake') AS r`)
ok('a route with visits cannot be cancelled', /already/.test(r?.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// Who may do what
// ---------------------------------------------------------------------------
r = await one(`SELECT erp_team_day('${S}', '${today}') AS r`, Q)
ok('a rep cannot see the team day', /owner or a supervisor/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_team_day('${S}', '${today}') AS r`)
ok('the owner can', Array.isArray(r?.routes) && r.routes.length === 3, JSON.stringify(r))
r = await one(`SELECT erp_save_member('${S}', NULL, NULL, 'New', '9100000077', 'rep') AS r`, V)
ok('a supervisor cannot add staff (owner only)', !!r?.error, JSON.stringify(r))
r = await one(`SELECT erp_team_day('${S}', '${today}') AS r`, S2)
ok('another seller cannot see this team', !!r?.error, JSON.stringify(r))
r = await one(`SELECT erp_rep_day('${S}') AS r`, S)
ok('the owner login is not a rep', /not on this team/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_team_customers('${S}', 'shop') AS r`, V)
ok("the supervisor can pick this seller's shops only", r?.length === 5 && !r.some((c) => c.name === 'Other Shop'), JSON.stringify(r))

// Visit evidence guards (owner login cannot forge or edit a rep's visit)
// The rep functions' permission lasts only while they run, even inside one transaction.
await db.exec('RESET ROLE')
await db.exec('BEGIN')
await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claims', $2, true)`, [P, JSON.stringify({ sub: P, role: 'authenticated' })])
await db.exec('SET LOCAL ROLE authenticated')
await db.query(`SELECT erp_rep_record_visit('${S}', '${j({ client_visit_id: 'P-tx', stop_id: stop(day, C5).stop_id, check_in_at: now, latitude: 10, longitude: 76 })}')`).catch(() => undefined)
await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`, [S, JSON.stringify({ sub: S, role: 'authenticated' })])
let txErr = null
try { await db.query(`UPDATE field_visits SET outcome = 'forged' WHERE id = '${V1}'`) } catch (e) { txErr = e.message }
await db.exec('ROLLBACK')
await db.exec('RESET ROLE')
ok("after a rep call in the same transaction, the owner still cannot edit a rep's visit", /only be changed by the rep/.test(txErr || ''), String(txErr))
// ...nor after a rep call that failed and was caught.
await db.exec('BEGIN')
await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claim.role', 'authenticated', true), set_config('request.jwt.claims', $2, true)`, [P, JSON.stringify({ sub: P, role: 'authenticated' })])
await db.exec('SET LOCAL ROLE authenticated')
await db.exec('SAVEPOINT a')
await db.query(`SELECT erp_rep_record_visit('${S}', '${j({ client_visit_id: 'P-bad', stop_id: stop(day, C5).stop_id, check_in_at: '2999-01-01T00:00:00Z' })}')`).catch(() => undefined)
await db.exec('ROLLBACK TO SAVEPOINT a')
await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`, [S, JSON.stringify({ sub: S, role: 'authenticated' })])
txErr = null
try { await db.query(`UPDATE field_visits SET outcome = 'forged' WHERE id = '${V1}'`) } catch (e) { txErr = e.message }
await db.exec('ROLLBACK')
await db.exec('RESET ROLE')
ok("...nor after a failed rep call that was caught", /only be changed by the rep/.test(txErr || ''), String(txErr))
r = await as(P, `SELECT erp_rep_record_visit_core('${S}', '{}')`)
ok('the core functions cannot be called directly', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `INSERT INTO field_visits (seller_id, client_visit_id, member_id, check_in_at) VALUES ('${S}', 'forge', '${MQ}', NOW())`)
ok('the owner cannot record a visit as a rep', /rep app only/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE field_visits SET outcome = 'changed' WHERE id = '${V1}'`)
ok("...nor change a rep's visit", /only be changed by the rep/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `DELETE FROM field_visits WHERE id = '${V1}'`)
ok('...nor delete it', /cannot be deleted/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `INSERT INTO field_visits (seller_id, client_visit_id, customer_id, check_in_at) VALUES ('${S}', 'owner-1', '${C1}', NOW())`)
ok('the owner can still log their own visit (Unassigned)', !r.error, JSON.stringify(r))
r = await as(S, `DELETE FROM customers WHERE id = '${C2}'`)
r = await pg(`SELECT customer_id, stop_id, member_id = '${MP}' mine FROM field_visits WHERE client_visit_id = 'P-2'`)
ok("deleting a shop still works; the rep's visit is kept, unlinked", r.rows[0]?.customer_id === null && r.rows[0].stop_id === null && r.rows[0].mine === true, JSON.stringify(r.rows))
r = await as(P, `UPDATE rep_route_stops SET status = 'visited'`)
ok('direct edits to routes are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))

// Access off
r = await one(`SELECT erp_set_member_access('${S}', '${MP}', false) AS r`)
ok('turn P off', r?.status === 'disabled', JSON.stringify(r))
r = await one(`SELECT erp_rep_day('${S}') AS r`, P)
ok('...P can no longer act', /access was turned off/.test(r?.error || ''), JSON.stringify(r))
r = await as(null, `SELECT erp_staff_phone_status('9100000001') AS s`, 'anon')
ok('...and cannot ask for a staff code', r.rows?.[0]?.s === 'none', JSON.stringify(r))
r = await one(`SELECT erp_set_member_access('${S}', '${MP}', true) AS r`)
ok('turn P back on: active again (already signed in once)', r?.status === 'active', JSON.stringify(r))
r = await one(`SELECT erp_save_member('${S}', '${MQ}', NULL, 'Qadir', '9100000055', 'rep') AS r`)
ok('a new phone for Q is a new member record waiting for sign-in', r?.status === 'invited' && r.member_id !== MQ, JSON.stringify(r))
r = await pg(`SELECT status FROM seller_members WHERE id = '${MQ}'`)
ok("...the old record (and Q's visits under it) is kept, turned off", r.rows[0].status === 'disabled', JSON.stringify(r.rows))
r = await one(`SELECT erp_rep_day('${S}') AS r`, Q)
ok('...so the old sign-in can no longer act as Q', /access was turned off/.test(r?.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
