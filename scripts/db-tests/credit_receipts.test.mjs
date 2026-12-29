// Tests for 20261226000000_credit_limits_and_receipts.sql: credit limits, holds,
// overdue blocks, exceptions, sales-order commitments, and one receipt across bills.
// Run: node scripts/db-tests/credit_receipts.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const P = '10000000-0000-0000-0000-00000000000a'
const P_S2 = '10000000-0000-0000-0000-0000000000b1'
const CA = '20000000-0000-0000-0000-00000000000a'
const CB = '20000000-0000-0000-0000-00000000000b'
const C_S2 = '20000000-0000-0000-0000-0000000000b1'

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
const bill = (amount, customer = CA, extra = '') => as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${customer}',
  p_lines => '${j([{ product_id: P, quantity: amount / 10, unit_price: 10 }])}', p_request_id => 'b-${++req}'${extra}) AS r`)
const exposure = async (c = CA) => (await as(S, `SELECT erp_customer_exposure('${S}', '${c}') AS r`)).rows?.[0]?.r
const terms = (limit, days = null, hold = false, overdue = null, c = CA) =>
  as(S, `SELECT erp_set_customer_credit('${S}', '${c}', ${limit ?? 'NULL'}, ${days ?? 'NULL'}, ${hold}, ${overdue ?? 'NULL'}) AS r`)
const invoiceRow = async (id) => (await pg(`SELECT status, paid_amount::numeric paid, balance_amount::numeric bal, due_date::text due FROM invoices WHERE id = '${id}'`)).rows[0]

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES
    ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${P}','${S}','Tea',10,0,'pcs'),('${P_S2}','${S2}','Rice',10,0,'kg');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES
    ('${CA}','${S}','Shop A','9000000011'),('${CB}','${S}','Shop B','9000000012'),('${C_S2}','${S2}','Shop A (other seller)','9000000011');
`)
ok('fixtures', !r.error, r.error)
r = await as(S, `SELECT erp_apply_stock_movement('${S}', '${P}', erp_ensure_default_warehouse('${S}'), 'in', 1000, 6) AS r`)
r = await as(S2, `SELECT erp_apply_stock_movement('${S2}', '${P_S2}', erp_ensure_default_warehouse('${S2}'), 'in', 1000, 6) AS r`)

// ---------------------------------------------------------------------------
// No terms: nothing changes
// ---------------------------------------------------------------------------
r = await bill(5000)
ok('a customer without a limit can owe anything (as before)', !r.error, r.error)
r = await as(S, `SELECT erp_cancel_invoice('${S}', '${r.rows?.[0]?.r?.invoice_id}', 'test') AS r`)
await pg(`UPDATE customers SET credit_limit = 0 WHERE id = '${CB}'`)
r = await bill(5000, CB)
ok('a limit of 0 (the live default and what the retailer app writes) means no limit', !r.error, r.error)
r = await as(S, `SELECT erp_cancel_invoice('${S}', '${r.rows?.[0]?.r?.invoice_id}', 'test') AS r`)
r = await as(S, `SELECT erp_customer_exposure('${S}', '${CB}') AS r`)
ok('...and is shown as no limit', r.rows?.[0]?.r?.credit_limit === null && r.rows[0].r.blocked_reason === null, JSON.stringify(r))

// ---------------------------------------------------------------------------
// F07.1: limit 1,000, owes 700, 200 committed on a sales order; 150 more is refused
// ---------------------------------------------------------------------------
r = await terms(1000, 30)
ok('set a ₹1,000 limit and 30 credit days', !r.error, r.error)
r = await as(S, `SELECT erp_set_customer_credit('${S}', '${CA}', -1, NULL, false, NULL) AS r`)
ok('a negative limit is refused', /zero or more/.test(r.error || ''), JSON.stringify(r))
r = await bill(700)
const B700 = r.rows?.[0]?.r?.invoice_id
ok('bill ₹700 on credit', !r.error, r.error)
ok('the bill took 30 credit days as its due date', (await invoiceRow(B700)).due !== null)
r = await as(S, `SELECT erp_create_sales_order(p_seller_id => '${S}', p_lines => '${j([{ product_id: P, quantity: 20, unit_price: 10 }])}', p_customer_id => '${CA}', p_status => 'confirmed', p_request_id => 'so-1') AS r`)
const SO = r.rows?.[0]?.r?.sales_order_id
ok('confirm a ₹200 sales order', !r.error && !!SO, JSON.stringify(r))
let e = await exposure()
ok('exposure ₹900 = ₹700 owed + ₹200 committed, ₹100 available',
  n(e?.invoiced_outstanding) === 700 && n(e.committed_orders) === 200 && n(e.exposure) === 900 && n(e.available) === 100, JSON.stringify(e))
r = await bill(150)
ok('another ₹150 on credit is refused at ₹1,050', /CREDIT_LIMIT: Shop A would owe Rs 1050.00 against a credit limit of Rs 1000.00 \(Rs 50.00 over\)/.test(r.error || ''), JSON.stringify(r))
r = await pg(`SELECT count(*) c FROM invoices WHERE seller_id = '${S}' AND total_amount = 150`)
ok('the refused bill left nothing behind', n(r.rows[0].c) === 0)
r = await bill(150, CA, `, p_amount_paid => 150, p_payment_method => 'cash'`)
ok('the same ₹150 paid in full at the counter is allowed', !r.error, r.error)
r = await bill(150, CA, `, p_amount_paid => 50, p_payment_method => 'cash'`)
ok('₹150 with ₹50 paid now fits (₹1,000 exactly)', !r.error, r.error)
const B150 = r.rows?.[0]?.r?.invoice_id
r = await bill(10)
ok('₹10 more is refused', /CREDIT_LIMIT/.test(r.error || ''), JSON.stringify(r))

// Collect ₹100 (one receipt, oldest first), then invoicing the sales order adds nothing.
r = await as(S, `SELECT erp_record_receipt('${S}', '${CA}', 100, 'cash', p_request_id => 'rc-1') AS r`)
const RC1 = r.rows?.[0]?.r
ok('receipt ₹100 goes to the oldest bill', !r.error && RC1?.allocations?.length === 1 && RC1.allocations[0].invoice_id === B700, JSON.stringify(r))
e = await exposure()
ok('after collecting ₹100: exposure ₹900', n(e?.exposure) === 900, JSON.stringify(e))
r = await as(S, `SELECT erp_convert_sales_order_to_invoice('${S}', '${SO}', p_request_id => 'conv-1') AS r`)
ok('invoicing the sales order is allowed', !r.error, JSON.stringify(r))
e = await exposure()
ok('invoicing moves the ₹200 from committed to owed: exposure stays ₹900', n(e?.exposure) === 900 && n(e.committed_orders) === 0 && n(e.invoiced_outstanding) === 900, JSON.stringify(e))

// ---------------------------------------------------------------------------
// Exceptions, hold, overdue block
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_approve_customer_credit('${S}', '${CA}', 200, 'x') AS r`)
ok('an exception needs a reason', /reason/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_approve_customer_credit('${S}', '${CA}', 200, 'festival stock') AS r`)
ok('allow ₹200 more until end of today', !r.error && n(r.rows[0].r.available) === 300, JSON.stringify(r))
r = await bill(200)
ok('a ₹200 bill fits under the exception', !r.error, r.error)
r = await bill(150)
ok('the exception is not unlimited', /CREDIT_LIMIT: .* \+ Rs 200.00 allowed/.test(r.error || ''), JSON.stringify(r))
await pg(`UPDATE customer_credit_approvals SET expires_at = NOW() - INTERVAL '1 minute'`)
e = await exposure()
ok('an expired exception no longer counts', n(e?.approved_extra) === 0 && e.blocked_reason === 'limit', JSON.stringify(e))
r = await terms(null, 30, true)
ok('put shop A on hold (no limit)', !r.error, r.error)
r = await bill(10)
ok('on hold: any credit bill is refused', /CREDIT_HOLD: Shop A is on credit hold/.test(r.error || ''), JSON.stringify(r))
r = await bill(10, CA, `, p_amount_paid => 10`)
ok('on hold: paid in full is allowed', !r.error, r.error)
r = await terms(null, 30, false, 5)
await pg(`UPDATE invoices SET due_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 6 WHERE id = '${B700}'`)
r = await bill(10)
ok('a bill 6 days past due blocks credit when 5 are allowed', /CREDIT_OVERDUE: Shop A has Rs 600.00 overdue, the oldest 6 days past due \(allowed 5\)/.test(r.error || ''), JSON.stringify(r))
await pg(`UPDATE invoices SET due_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 5 WHERE id = '${B700}'`)
r = await bill(10)
ok('exactly 5 days past due is still allowed', !r.error, r.error)
r = await as(S, `SELECT erp_create_sales_order(p_seller_id => '${S}', p_lines => '${j([{ product_id: P, quantity: 1, unit_price: 10 }])}', p_customer_id => '${CA}', p_status => 'draft', p_request_id => 'so-2') AS r`)
const SO2 = r.rows?.[0]?.r?.sales_order_id
await terms(null, 30, true)
r = await as(S, `UPDATE sales_orders SET status = 'confirmed' WHERE id = '${SO2}'`)
ok('confirming a draft sales order on hold is refused', /CREDIT_HOLD/.test(r.error || ''), JSON.stringify(r))
r = await bill(10, CA, `, p_invoice_number => 'POS1/' || erp_financial_year_label((NOW() AT TIME ZONE 'Asia/Kolkata')::date) || '/00001', p_device_id => 'POS1', p_created_offline_at => NOW() - INTERVAL '1 hour'`)
ok('an offline POS bill is recorded even on hold (the sale happened)', !r.error, r.error)
await terms(null, null, false, null)

// Another seller's terms are independent (F07.2).
r = await as(S2, `SELECT erp_create_invoice(p_seller_id => '${S2}', p_customer_id => '${C_S2}', p_lines => '${j([{ product_id: P_S2, quantity: 10, unit_price: 10 }])}') AS r`)
ok("another seller's customer with the same phone is not affected", !r.error, r.error)
r = await as(S2, `SELECT erp_customer_exposure('${S2}', '${CA}') AS r`)
ok("another seller cannot read this seller's exposure", !!r.error, JSON.stringify(r))
r = await as(S2, `SELECT erp_set_customer_credit('${S2}', '${CA}', 0, NULL, true, NULL) AS r`)
ok("another seller cannot change this seller's terms", !!r.error, JSON.stringify(r))

// ---------------------------------------------------------------------------
// F08: one receipt across two bills (₹400 and ₹500, ₹650 received)
// ---------------------------------------------------------------------------
r = await bill(400, CB, `, p_due_date => (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 2`)
const B400 = r.rows?.[0]?.r?.invoice_id
r = await bill(500, CB, `, p_due_date => (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 5`)
const B500 = r.rows?.[0]?.r?.invoice_id
r = await as(S, `SELECT erp_record_receipt('${S}', '${CB}', 650, 'upi', p_reference => 'UPI123', p_request_id => 'rc-b') AS r`)
const RB = r.rows?.[0]?.r
ok('₹650 receipt: ₹400 to the older bill, ₹250 to the next', !r.error && RB.allocations.length === 2
  && RB.allocations[0].invoice_id === B400 && n(RB.allocations[0].amount) === 400 && n(RB.allocations[1].amount) === 250, JSON.stringify(r))
ok('bills: first paid, second ₹250 due', (await invoiceRow(B400)).status === 'paid' && n((await invoiceRow(B500)).bal) === 250)
r = await as(S, `SELECT erp_record_receipt('${S}', '${CB}', 650, 'upi', p_reference => 'UPI123', p_request_id => 'rc-b') AS r`)
ok('a retried receipt returns the first one', r.rows?.[0]?.r?.idempotent_replay === true && r.rows[0].r.receipt_id === RB.receipt_id, JSON.stringify(r))
r = await pg(`SELECT count(*) c, sum(amount)::numeric s FROM payments WHERE receipt_id = '${RB.receipt_id}'`)
ok('one receipt, two payments, ₹650 counted once', n(r.rows[0].c) === 2 && n(r.rows[0].s) === 650, JSON.stringify(r))
r = await as(S, `SELECT erp_record_receipt('${S}', '${CB}', 300, 'cash', p_request_id => 'rc-over') AS r`)
ok('more than the customer owes is refused', /RECEIPT_EXCEEDS_DUE: the customer owes Rs 250.00/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_reverse_receipt('${S}', '${RB.receipt_id}', 'cheque bounced') AS r`)
ok('reverse the receipt', !r.error, JSON.stringify(r))
r = await as(S, `SELECT erp_reverse_receipt('${S}', '${RB.receipt_id}', 'again') AS r`)
ok('reversing twice changes nothing', r.rows?.[0]?.r?.unchanged === true, JSON.stringify(r))
ok('both bills are due again: ₹400 and ₹500', n((await invoiceRow(B400)).bal) === 400 && n((await invoiceRow(B500)).bal) === 500
  && (await invoiceRow(B400)).status === 'sent', JSON.stringify([await invoiceRow(B400), await invoiceRow(B500)]))
r = await pg(`SELECT count(*) FILTER (WHERE status = 'cancelled') c, count(*) t FROM payments WHERE receipt_id = '${RB.receipt_id}'`)
ok('the reversed payments stay as history', n(r.rows[0].c) === 2 && n(r.rows[0].t) === 2)
r = await as(S, `SELECT erp_record_receipt('${S}', '${CB}', 950, 'cash', p_request_id => 'rc-950') AS r`)
ok('₹950 against ₹900 owed is refused (no advances)', /RECEIPT_EXCEEDS_DUE/.test(r.error || ''), JSON.stringify(r))

// Manual split, and refusals that leave nothing behind (F08.2).
r = await as(S, `SELECT erp_record_receipt('${S}', '${CB}', 300, 'cash', p_allocations => '${j([{ invoice_id: B500, amount: 300 }])}', p_request_id => 'rc-m') AS r`)
ok('manual: ₹300 to the newer bill only', !r.error && n((await invoiceRow(B500)).bal) === 200 && n((await invoiceRow(B400)).bal) === 400, JSON.stringify(r))
r = await as(S, `SELECT erp_record_receipt('${S}', '${CB}', 300, 'cash', p_allocations => '${j([{ invoice_id: B400, amount: 100 }, { invoice_id: B500, amount: 300 }])}', p_request_id => 'rc-m2') AS r`)
ok('parts that do not add up are refused', /RECEIPT_UNALLOCATED|exceeds the outstanding/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_record_receipt('${S}', '${CB}', 400, 'cash', p_allocations => '${j([{ invoice_id: B400, amount: 100 }, { invoice_id: B500, amount: 300 }])}', p_request_id => 'rc-m3') AS r`)
ok('a part bigger than the bill is refused', /exceeds the outstanding balance/.test(r.error || ''), JSON.stringify(r))
ok('...and no part of it was kept', n((await invoiceRow(B400)).bal) === 400)
r = await pg(`SELECT count(*) c FROM customer_receipts WHERE seller_id = '${S}' AND status = 'completed' AND customer_id = '${CB}'`)
ok('only the good receipts exist', n(r.rows[0].c) === 1, JSON.stringify(r))
r = await as(S, `SELECT erp_record_receipt('${S}', '${CB}', 100, 'cash', p_allocations => '${j([{ invoice_id: B700, amount: 100 }])}', p_request_id => 'rc-x') AS r`)
ok("another customer's bill cannot take this receipt", /not one of this customer/.test(r.error || ''), JSON.stringify(r))
r = await as(S2, `SELECT erp_record_receipt('${S2}', '${CB}', 100, 'cash') AS r`)
ok("another seller cannot record against this seller's customer", !!r.error, JSON.stringify(r))
r = await as(S, `INSERT INTO customer_receipts (seller_id, receipt_number, customer_id, amount, payment_date) VALUES ('${S}', 'X', '${CB}', 1, (NOW() AT TIME ZONE 'Asia/Kolkata')::date)`)
ok('direct receipt writes are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await pg(`SELECT count(*) c FROM customer_credit_events WHERE customer_id = '${CA}'`)
ok('every change of terms and exception is in the history', n(r.rows[0].c) >= 6, JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
