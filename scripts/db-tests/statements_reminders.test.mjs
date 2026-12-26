// Tests for 20261227000000_statements_and_reminders.sql: customer statement, ageing,
// promises / disputes, and the payment reminder outbox (queue, schedule, claim, finish).
// Run: node scripts/db-tests/statements_reminders.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const P = '10000000-0000-0000-0000-00000000000a'
const CA = '20000000-0000-0000-0000-00000000000a'
const CB = '20000000-0000-0000-0000-00000000000b'
const CN = '20000000-0000-0000-0000-00000000000c'  // no phone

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
const bill = (amount, customer, date, due = null) => as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${customer}',
  p_lines => '${j([{ product_id: P, quantity: amount / 10, unit_price: 10 }])}', p_invoice_date => ${date}, p_due_date => ${due ?? 'NULL'},
  p_request_id => 'b-${++req}') AS r`)
const today = (await pg(`SELECT (NOW() AT TIME ZONE 'Asia/Kolkata')::date::text d`)).rows[0].d
const dayOffset = (k) => `('${today}'::date ${k >= 0 ? '+' : '-'} ${Math.abs(k)})`

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES
    ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${P}','${S}','Tea',10,0,'pcs');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES
    ('${CA}','${S}','Shop A','9000000011'),('${CB}','${S}','Shop B','+91 90000 00012'),('${CN}','${S}','Shop N','12');
`)
ok('fixtures', !r.error, r.error)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'in', 100000, 6) AS r`)

// ---------------------------------------------------------------------------
// F09.1: opening ₹100, bills ₹900, credit note ₹100, receipt ₹650 -> closing ₹250
// ---------------------------------------------------------------------------
r = await bill(100, CA, dayOffset(-40))
const OPEN = r.rows?.[0]?.r?.invoice_id
r = await bill(400, CA, dayOffset(-10))
const B400 = r.rows?.[0]?.r?.invoice_id
r = await bill(500, CA, dayOffset(-5))
const B500 = r.rows?.[0]?.r?.invoice_id
ok('three bills', !!OPEN && !!B400 && !!B500, JSON.stringify(r))
r = await pg(`SELECT id FROM invoice_items WHERE invoice_id = '${B500}'`)
r = await as(S, `SELECT erp_create_credit_note('${S}', '${B500}', '[{"invoice_item_id":"${r.rows[0].id}","quantity":10}]', 'damaged', ${dayOffset(-3)}) AS r`)
ok('₹100 credit note', !r.error, JSON.stringify(r))
r = await as(S, `SELECT erp_record_receipt('${S}', '${CA}', 650, 'upi', ${dayOffset(-1)}, p_request_id => 'rc-1') AS r`)
ok('₹650 receipt', !r.error, JSON.stringify(r))
r = await as(S, `SELECT erp_customer_statement('${S}', '${CA}', ${dayOffset(-30)}, '${today}') AS r`)
const st = r.rows?.[0]?.r
ok('statement: opening ₹100, billed ₹900, credited ₹100, received ₹650, closing ₹250',
  n(st?.opening_balance) === 100 && n(st.total_billed) === 900 && n(st.total_credited) === 100 && n(st.total_received) === 650 && n(st.closing_balance) === 250, JSON.stringify(st))
ok('statement lines: each document once (the receipt is one line), running balance ends at ₹250',
  st?.lines?.length === 4 && st.lines[3].kind === 'payment' && n(st.lines[3].credit) === 650
  && n(st.lines[3].balance) === 250, JSON.stringify(st?.lines))
r = await as(S, `SELECT erp_customer_statement('${S}', '${CA}', ${dayOffset(-60)}, '${today}') AS r`)
ok('a longer period starts from ₹0 and ends the same', n(r.rows?.[0]?.r?.opening_balance) === 0 && n(r.rows[0].r.closing_balance) === 250, JSON.stringify(r.rows?.[0]?.r))
const reversedId = (await as(S, `SELECT id FROM customer_receipts WHERE seller_id = '${S}' LIMIT 1`)).rows[0].id
await as(S, `SELECT erp_reverse_receipt('${S}', '${reversedId}', 'bounced') AS r`)
r = await as(S, `SELECT erp_customer_statement('${S}', '${CA}', ${dayOffset(-30)}, '${today}') AS r`)
ok('a reversed receipt drops out: closing ₹900', n(r.rows?.[0]?.r?.closing_balance) === 900, JSON.stringify(r.rows?.[0]?.r))
r = await as(S2, `SELECT erp_customer_statement('${S2}', '${CA}', ${dayOffset(-30)}, '${today}') AS r`)
ok("another seller cannot read this customer's statement", !!r.error, JSON.stringify(r))

// ---------------------------------------------------------------------------
// F09.3: ageing buckets 0, 1, 30, 31, 60, 61, 90, 91 days past due (Shop B)
// ---------------------------------------------------------------------------
for (const late of [0, 1, 30, 31, 60, 61, 90, 91]) {
  r = await bill(10, CB, dayOffset(-late - 1), dayOffset(-late))
}
r = await as(S, `SELECT * FROM erp_receivables_ageing('${S}') WHERE customer_id = '${CB}'`)
const ag = r.rows?.[0]
ok('ageing: 8 bills, ₹10 not yet due, ₹20 in 1-30, ₹20 in 31-60, ₹20 in 61-90, ₹10 over 90',
  ag?.bills === 8 && n(ag.not_due) === 10 && n(ag.d1_30) === 20 && n(ag.d31_60) === 20 && n(ag.d61_90) === 20 && n(ag.d90_plus) === 10 && n(ag.total) === 80 && ag.oldest_days === 91, JSON.stringify(ag))

// ---------------------------------------------------------------------------
// Reminders: manual queue, re-check at send, suppression reasons (F09.2)
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_queue_payment_reminder('${S}', '${CN}') AS r`)
ok('no reminder without a valid mobile number', /REMINDER_BLOCKED: no reminder: no valid mobile number/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_queue_payment_reminder('${S}', '${CB}') AS r`)
const RB = r.rows?.[0]?.r
ok('queue a reminder for shop B', !r.error && RB?.status === 'queued', JSON.stringify(r))
r = await as(S, `SELECT erp_queue_payment_reminder('${S}', '${CB}') AS r`)
ok('a second one the same day is the same reminder', r.rows?.[0]?.r?.reminder_id === RB.reminder_id, JSON.stringify(r))
r = await as(S, `SELECT * FROM erp_claim_payment_reminders(10)`)
ok('a seller cannot run the sender', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await pg(`SELECT * FROM erp_claim_payment_reminders(10)`)
const claimed = r.rows || []
ok('the sender claims it with the message values (₹80 due, ₹70 overdue, 10-digit phone)',
  claimed.length === 1 && claimed[0].phone === '9000000012' && n(claimed[0].amount_due) === 80 && n(claimed[0].overdue_amount) === 70
  && claimed[0].seller_name === 'A Traders' && claimed[0].customer_name === 'Shop B', JSON.stringify(r))
r = await pg(`SELECT * FROM erp_claim_payment_reminders(10)`)
ok('a claimed reminder is not claimed twice', (r.rows || []).length === 0, JSON.stringify(r))
await pg(`SELECT erp_finish_payment_reminder('${RB.reminder_id}', 'unknown', NULL, 'timeout')`)
r = await pg(`SELECT status, reason FROM payment_reminders WHERE id = '${RB.reminder_id}'`)
ok('a timeout is recorded as unknown, not retried', r.rows[0].status === 'unknown', JSON.stringify(r))
r = await pg(`SELECT * FROM erp_claim_payment_reminders(10)`)
ok('...and the sender does not pick it up again', (r.rows || []).length === 0)

// Paid before it was sent / opted out / disputed: suppressed with distinct reasons.
await pg(`DELETE FROM payment_reminders`)
r = await as(S, `SELECT erp_queue_payment_reminder('${S}', '${CB}') AS r`)
const R1 = r.rows?.[0]?.r?.reminder_id
await as(S, `SELECT erp_record_receipt('${S}', '${CB}', 80, 'cash', p_request_id => 'rc-b') AS r`)
r = await pg(`SELECT * FROM erp_claim_payment_reminders(10)`)
let row = (await pg(`SELECT status, reason FROM payment_reminders WHERE id = '${R1}'`)).rows[0]
ok('paid before sending: suppressed "nothing due"', (r.rows || []).length === 0 && row.status === 'suppressed' && row.reason === 'nothing due', JSON.stringify(row))

await bill(50, CB, dayOffset(-20), dayOffset(-10))
await pg(`DELETE FROM payment_reminders`)
r = await as(S, `SELECT erp_queue_payment_reminder('${S}', '${CB}') AS r`)
const R2 = r.rows?.[0]?.r?.reminder_id
await as(S, `SELECT erp_set_reminder_opt_out('${S}', '${CB}', true) AS r`)
row = (await pg(`SELECT status, reason FROM payment_reminders WHERE id = '${R2}'`)).rows[0]
ok('opting out cancels queued reminders', row.status === 'cancelled' && row.reason === 'customer opted out', JSON.stringify(row))
r = await as(S, `SELECT erp_queue_payment_reminder('${S}', '${CB}') AS r`)
ok('an opted-out customer gets no new reminder', /customer opted out/.test(r.error || ''), JSON.stringify(r))
await as(S, `SELECT erp_set_reminder_opt_out('${S}', '${CB}', false) AS r`)

await pg(`DELETE FROM payment_reminders`)
r = await as(S, `SELECT erp_queue_payment_reminder('${S}', '${CB}') AS r`)
const R3 = r.rows?.[0]?.r?.reminder_id
r = await as(S, `SELECT erp_save_collection_note('${S}', '${CB}', 'dispute', 'says 2 cases were damaged') AS r`)
const DISPUTE = r.rows?.[0]?.r?.note_id
await pg(`SELECT * FROM erp_claim_payment_reminders(10)`)
row = (await pg(`SELECT status, reason FROM payment_reminders WHERE id = '${R3}'`)).rows[0]
ok('an open dispute suppresses the reminder', row.status === 'suppressed' && row.reason === 'open dispute', JSON.stringify(row))
r = await as(S, `SELECT erp_close_collection_note('${S}', '${DISPUTE}', 'kept') AS r`)
ok('a dispute is resolved, not kept', /resolved/.test(r.error || ''), JSON.stringify(r))
await as(S, `SELECT erp_close_collection_note('${S}', '${DISPUTE}', 'resolved') AS r`)

// Promise: blocks reminders until its date; a passed promise shows as broken.
r = await as(S, `SELECT erp_save_collection_note('${S}', '${CB}', 'promise', NULL, 50, ${dayOffset(-1)}) AS r`)
ok('a promise in the past is refused', /from today on/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_save_collection_note('${S}', '${CB}', 'promise', 'will pay Friday', 50, ${dayOffset(3)}) AS r`)
const PROMISE = r.rows?.[0]?.r?.note_id
r = await as(S, `SELECT erp_queue_payment_reminder('${S}', '${CB}') AS r`)
ok('no reminder while a promise is in date', /promised to pay/.test(r.error || ''), JSON.stringify(r))
await pg(`UPDATE customer_collection_notes SET promise_date = ${dayOffset(-1)} WHERE id = '${PROMISE}'`)
r = await as(S, `SELECT promise_broken, promise_date::text FROM erp_receivables_ageing('${S}') WHERE customer_id = '${CB}'`)
ok('a missed promise shows as broken in the ageing', r.rows?.[0]?.promise_broken === true, JSON.stringify(r))
await pg(`DELETE FROM payment_reminders`)
r = await as(S, `SELECT erp_queue_payment_reminder('${S}', '${CB}') AS r`)
ok('after a missed promise reminders are possible again', !r.error, JSON.stringify(r))

// ---------------------------------------------------------------------------
// Scheduled reminders follow the seller's days
// ---------------------------------------------------------------------------
await pg(`DELETE FROM payment_reminders`)
r = await pg(`SELECT erp_schedule_payment_reminders() n`)
ok('nothing is scheduled while the seller has reminders off', n(r.rows[0].n) === 0, JSON.stringify(r))
r = await as(S, `SELECT erp_save_reminder_settings('${S}', true, ARRAY[]::int[]) AS r`)
ok('switching on needs at least one day', /Choose when/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_save_reminder_settings('${S}', true, ARRAY[10, 1, 10]) AS r`)
ok('switch on for 1 and 10 days past due (duplicates dropped)', !r.error && JSON.stringify(r.rows[0].r.after_due_days) === '[1,10]', JSON.stringify(r))
r = await pg(`SELECT erp_schedule_payment_reminders() n`)
ok('shops A and B each have a bill exactly 10 days past due: one scheduled reminder each', n(r.rows[0].n) === 2, JSON.stringify(r))
r = await pg(`SELECT count(*) c FROM payment_reminders WHERE customer_id = '${CB}'`)
ok('...one for shop B, though it has two matching bills', n(r.rows[0].c) === 1, JSON.stringify(r))
r = await pg(`SELECT erp_schedule_payment_reminders() n`)
ok('running the schedule again the same day adds nothing', n(r.rows[0].n) === 0, JSON.stringify(r))
r = await as(S2, `SELECT count(*) c FROM payment_reminders`)
ok("another seller cannot see this seller's reminders", n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S, `INSERT INTO payment_reminders (seller_id, customer_id, trigger, occurrence_key) VALUES ('${S}', '${CB}', 'manual', 'x')`)
ok('direct reminder writes are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
