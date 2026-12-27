// Tests for 20270101000000_counter_billing.sql: pack barcodes, scan resolution, register
// sessions, cash movements and day-end cash.
// Run: node scripts/db-tests/counter_billing.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const TEA = '10000000-0000-0000-0000-00000000000a'
const SOAP = '10000000-0000-0000-0000-00000000000b'
const P_S2 = '10000000-0000-0000-0000-0000000000b1'
const CA = '20000000-0000-0000-0000-00000000000a'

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
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit, barcode) VALUES
    ('${TEA}','${S}','Tea 100g',10,0,'pcs','8901000000017'),('${SOAP}','${S}','Soap',50,0,'pcs','8901000000024'),('${P_S2}','${S2}','Rice',40,0,'kg',NULL);
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CA}','${S}','Shop A','9000000011');
`)
ok('fixtures', !r.error, r.error)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${TEA}', erp_ensure_default_warehouse('${S}'), 'in', 500, 6) AS r`)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${SOAP}', erp_ensure_default_warehouse('${S}'), 'in', 100, 30) AS r`)

// ---------------------------------------------------------------------------
// Pack barcodes (F12.1)
// ---------------------------------------------------------------------------
const saveCode = (code, product, units, extra = '') => one(`SELECT erp_save_product_barcode('${S}', NULL, '${product}', '${code}', ${units}${extra}) AS r`)
r = await saveCode('CASE-TEA-12', TEA, 12, `, 'Case of 12'`)
ok('a case barcode for Tea: 12 units per scan', !!r?.barcode_id, JSON.stringify(r))
r = await saveCode('8901000000024', TEA, 6)
ok("a pack code that is another product's barcode is refused", /already the barcode of Soap/.test(r?.error || ''), JSON.stringify(r))
r = await saveCode('CASE-TEA-12', SOAP, 6)
ok('the same pack code twice is refused', /already a pack barcode of Tea/.test(r?.error || ''), JSON.stringify(r))
r = await saveCode('x', TEA, 1)
ok('a malformed code is refused', /3 to 40 letters/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_save_product_barcode('${S}', NULL, '${P_S2}', 'RICE-25', 25) AS r`)
ok("another seller's product cannot get a code here", /belongs to another seller/.test(r?.error || ''), JSON.stringify(r))
const resolve = async (code, uid = S) => (await as(uid, `SELECT product_name, units::numeric u, source FROM erp_resolve_barcode('${uid}', '${code}') ORDER BY source`)).rows || []
let res = await resolve('CASE-TEA-12')
ok('F12.1: scanning the case resolves to Tea x 12', res.length === 1 && res[0].product_name === 'Tea 100g' && n(res[0].u) === 12, JSON.stringify(res))
res = await resolve('8901000000017')
ok('...the single-piece barcode to Tea x 1', res.length === 1 && n(res[0].u) === 1 && res[0].source === 'product', JSON.stringify(res))
await saveCode('PROMO-1', SOAP, 3, `, 'Promo pack', '2000-01-01', '2000-12-31'`)
res = await resolve('PROMO-1')
ok('a pack code outside its active dates resolves to nothing', res.length === 0, JSON.stringify(res))
await pg(`INSERT INTO product_barcodes (seller_id, product_id, barcode, units) VALUES ('${S}', '${SOAP}', 'DUP-777', 1)`)
await pg(`UPDATE products SET barcode = 'DUP-777' WHERE id = '${TEA}'`)
res = await resolve('DUP-777')
ok('a code that means two products returns both, so the counter asks', res.length === 2, JSON.stringify(res))
await pg(`UPDATE products SET barcode = '8901000000017' WHERE id = '${TEA}'`)
res = await resolve('CASE-TEA-12', S2)
ok('another seller resolves nothing', res.length === 0, JSON.stringify(res))

// ---------------------------------------------------------------------------
// Registers and day end (F12.3)
// ---------------------------------------------------------------------------
const bill = async (device, amount, method, paid = amount) => {
  const r = await as(S, `SELECT erp_create_pos_sale(p_seller_id => '${S}', p_lines => '${j([{ product_id: TEA, quantity: amount / 10, unit_price: 10, tax_inclusive: true }])}',
    p_amount_paid => ${paid}, p_payment_method => '${method}', p_device_id => '${device}', p_request_id => 'pos-${++req}') AS r`)
  if (r.error) throw new Error(r.error)
  return r.rows[0].r.invoice_id
}
const B0 = await bill('POS1', 200, 'cash')   // before the register opens: not in the day
await pg(`UPDATE invoices SET created_at = NOW() - INTERVAL '1 hour' WHERE id = '${B0}'`)
r = await one(`SELECT erp_open_pos_session('${S}', 'POS1', 500) AS r`)
const SES = r?.session_id
ok('open register POS1 with ₹500', !!SES, JSON.stringify(r))
r = await one(`SELECT erp_open_pos_session('${S}', 'POS1', 900) AS r`)
ok('opening again returns the open session', r?.session_id === SES && r.already_open === true, JSON.stringify(r))
const B1 = await bill('POS1', 600, 'CASH')
await bill('POS1', 400, 'cash')
await bill('POS1', 300, 'UPI')
await bill('POS2', 700, 'cash')   // another register
r = await one(`SELECT erp_pos_cash_movement('${S}', '${SES}', 'expense', 100, 'tea and snacks for loaders', 'Staff welfare', NULL, 'cm-1') AS r`)
ok('a ₹100 cash expense', !!r?.expense_id, JSON.stringify(r))
r = await one(`SELECT erp_pos_cash_movement('${S}', '${SES}', 'expense', 100, 'tea and snacks for loaders', 'Staff welfare', NULL, 'cm-1') AS r`)
ok('...recorded once even if the button is pressed twice', r?.idempotent_replay === true, JSON.stringify(r))
r = await pg(`SELECT count(*) c, sum(amount)::numeric s FROM expenses WHERE seller_id = '${S}' AND payment_method = 'cash'`)
ok('...and it is a paid cash expense in the books', n(r.rows[0].c) === 1 && n(r.rows[0].s) === 100, JSON.stringify(r.rows))
r = await one(`SELECT erp_pos_cash_movement('${S}', '${SES}', 'refund', 50, '', NULL, 'CN-1') AS r`)
ok('a refund needs a reason', /Say what the cash was for/.test(r?.error || ''), JSON.stringify(r))
await one(`SELECT erp_pos_cash_movement('${S}', '${SES}', 'refund', 50, 'returned soap', NULL, 'CN-1') AS r`)
let sum = await one(`SELECT erp_pos_session_summary('${S}', '${SES}') AS r`)
ok('F12.3: cash expected ₹1,350 (500 + 1,000 - 100 - 50)', n(sum?.expected_cash) === 1350, JSON.stringify(sum))
ok('...digital ₹300 shown separately', n(sum.digital) === 300 && n(sum.by_method.upi) === 300 && n(sum.cash_sales) === 1000, JSON.stringify(sum.by_method))
ok("...only this register's bills since it opened (3 bills, ₹1,300)", n(sum.bills) === 3 && n(sum.sales_total) === 1300, JSON.stringify(sum))
// A later collection against a register bill (not taken at the counter) is not in the drawer.
const UPI_BILL = await bill('POS1', 500, 'UPI', 0)
r = await one(`SELECT erp_record_payment('${S}', '${UPI_BILL}', 500, 'cash', NULL, NULL, 'paid later') AS r`)
ok('a collection recorded later', !r?.error, JSON.stringify(r))
sum = await one(`SELECT erp_pos_session_summary('${S}', '${SES}') AS r`)
ok('...counts the credit bill but keeps its later cash out of the drawer', n(sum.bills) === 4 && n(sum.expected_cash) === 1350 && n(sum.cash_sales) === 1000, JSON.stringify(sum))
await pg(`UPDATE invoices SET status = 'cancelled' WHERE id = '${UPI_BILL}'`)
r = await one(`SELECT erp_close_pos_session('${S}', '${SES}', 1340) AS r`)
ok('a ₹10 short drawer cannot close without a reason', /short by ₹10/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_close_pos_session('${S}', '${SES}', 1340, 'gave ₹10 extra change') AS r`)
ok('...closes with the reason, difference -₹10 kept', r?.status === 'closed' && n(r.difference) === -10, JSON.stringify(r))
r = await one(`SELECT erp_pos_cash_movement('${S}', '${SES}', 'pay_in', 100, 'float') AS r`)
ok('a closed register takes no more cash movements', /closed for the day/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_open_pos_session('${S}', 'POS1', 1340) AS r`)
ok('the next day opens a new session', !!r?.session_id && r.session_id !== SES, JSON.stringify(r))
r = await one(`SELECT erp_open_pos_session('${S}', 'bad', 0) AS r`)
ok('a register id must be 4 letters or digits', /Invalid register id/.test(r?.error || ''), JSON.stringify(r))

// Online counter sales keep the register id.
r = await pg(`SELECT device_id, created_offline_at FROM invoices WHERE id = '${B1}'`)
ok('an online counter bill records its register, and is not treated as offline', r.rows[0].device_id === 'POS1' && r.rows[0].created_offline_at === null, JSON.stringify(r.rows))

// Isolation
r = await as(S2, `SELECT count(*) c FROM pos_sessions`)
ok('another seller sees no registers', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await one(`SELECT erp_pos_session_summary('${S2}', '${SES}') AS r`, S2)
ok("another seller cannot read this seller's day", /not found/.test(r?.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE pos_sessions SET counted_cash = 0`)
ok('direct edits are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
