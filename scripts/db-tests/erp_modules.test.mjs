// Functional tests for 20261204000000_erp_modules.sql: quotations, purchase orders
// (save + goods receipt), RFQs, expenses, employees, payroll, company_settings.
// Requests are simulated the way PostgREST runs them (SET ROLE authenticated + JWT
// claims). Run: node scripts/db-tests/erp_modules.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const PROD_A = '10000000-0000-0000-0000-00000000000a'
const PROD_B = '10000000-0000-0000-0000-00000000000b'
const CUST_A = '20000000-0000-0000-0000-00000000000a'
const CUST_B = '20000000-0000-0000-0000-00000000000b'
const SUP_A = '30000000-0000-0000-0000-00000000000a'
const SUP_B = '30000000-0000-0000-0000-00000000000b'

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name) } else { fail++; console.log('FAIL', name, extra) }
}
async function as(uid, sql) {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claim.role', 'authenticated', false),
                         set_config('request.jwt.claims', $2, false)`, [uid, JSON.stringify({ sub: uid, role: 'authenticated' })])
  await db.exec('SET ROLE authenticated')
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

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${A}','9000000001'),('${B}','9000000002');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${A}','9000000001','seller'),('${B}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status)
    VALUES ('${A}','A Traders','Asha','wholesaler','approved'),('${B}','B Traders','Bala','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, hsn_code, unit)
    VALUES ('${PROD_A}','${A}','Rice 25kg',1000,5,'1006','bag'),('${PROD_B}','${B}','Dal 1kg',80,5,'0713','pcs');
  INSERT INTO customers (id, seller_id, business_name, phone_number)
    VALUES ('${CUST_A}','${A}','A Shop','9876543210'),('${CUST_B}','${B}','B Shop','9111111111');
  INSERT INTO suppliers (id, seller_id, name) VALUES ('${SUP_A}','${A}','A Mills'),('${SUP_B}','${B}','B Mills');
`)
ok('fixtures', !r.error, r.error)

// ---------------- quotations ----------------
r = await as(A, `SELECT erp_save_quotation(p_seller_id => '${A}', p_customer_id => '${CUST_A}',
  p_lines => '[{"product_id":"${PROD_A}","quantity":2,"discount_percentage":10},{"description":"Loading charges","quantity":1,"unit_price":200,"tax_rate":18}]',
  p_request_id => 'qt-1') AS r`)
const q = r.rows?.[0]?.r
ok('quotation created with number', /^QT-/.test(q?.quotation_number || ''), JSON.stringify(r))
// 2 x 1000 = 2000, -10% = 1800, +5% = 90 -> 1890; 200 + 18% = 36 -> 236; total 2126
ok('quotation totals computed server-side', Number(q?.total_amount) === 2126, JSON.stringify(q))
r = await as(A, `SELECT erp_save_quotation(p_seller_id => '${A}', p_customer_id => '${CUST_A}', p_lines => '[{"product_id":"${PROD_A}","quantity":5}]', p_request_id => 'qt-1') AS r`)
ok('quotation save is idempotent per request id', r.rows?.[0]?.r?.quotation_id === q?.quotation_id, JSON.stringify(r))
r = await as(A, `SELECT erp_save_quotation(p_seller_id => '${A}', p_customer_id => '${CUST_B}', p_lines => '[{"product_id":"${PROD_A}","quantity":1}]') AS r`)
ok("cannot quote another seller's customer", /another seller/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `SELECT erp_save_quotation(p_seller_id => '${A}', p_lines => '[{"product_id":"${PROD_B}","quantity":1}]') AS r`)
ok("cannot quote another seller's product", /not one of your products/.test(r.error || ''), JSON.stringify(r))
r = await as(B, `SELECT count(*)::int n FROM quotations`)
ok('B sees no quotations of A', one(r) === 0, JSON.stringify(r))
r = await as(A, `UPDATE quotations SET total_amount = 1 WHERE id = '${q?.quotation_id}'`)
ok('client cannot rewrite quotation totals', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `INSERT INTO quotation_items (quotation_id, description, quantity, unit_price) VALUES ('${q?.quotation_id}','x',1,1)`)
ok('client cannot insert quotation lines directly', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `UPDATE quotations SET status = 'sent' WHERE id = '${q?.quotation_id}' RETURNING status`)
ok('client can mark a quotation sent', r.rows?.[0]?.status === 'sent', JSON.stringify(r))
r = await as(A, `SELECT erp_save_quotation(p_seller_id => '${A}', p_quotation_id => '${q?.quotation_id}', p_lines => '[{"product_id":"${PROD_A}","quantity":1}]') AS r`)
ok('sent quotation cannot be edited', /Only draft quotations/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `DELETE FROM quotations WHERE id = '${q?.quotation_id}'`)
ok('sent quotation cannot be deleted', /Only draft quotations/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `SELECT erp_convert_quotation_to_sales_order('${A}', '${q?.quotation_id}') AS r`)
const so = r.rows?.[0]?.r
ok('quotation converts to a sales order', !!so?.sales_order_id, JSON.stringify(r))
r = await as(A, `SELECT q.status, q.sales_order_id = s.id AS linked, s.status AS so_status, s.customer_id = '${CUST_A}' AS same_customer
                 FROM quotations q JOIN sales_orders s ON s.id = q.sales_order_id WHERE q.id = '${q?.quotation_id}'`)
ok('quotation marked converted and linked', r.rows?.[0]?.status === 'converted' && r.rows?.[0]?.linked && r.rows?.[0]?.same_customer, JSON.stringify(r))
r = await as(A, `SELECT erp_convert_quotation_to_sales_order('${A}', '${q?.quotation_id}') AS r`)
ok('converting twice returns the same order', r.rows?.[0]?.r?.sales_order_id === so?.sales_order_id, JSON.stringify(r))

// ---------------- purchase orders ----------------
r = await as(A, `SELECT erp_save_purchase_order(p_seller_id => '${A}', p_supplier_id => '${SUP_A}',
  p_lines => '[{"product_id":"${PROD_A}","quantity":10,"unit_price":800}]', p_request_id => 'po-1') AS r`)
const po = r.rows?.[0]?.r
ok('purchase order created with number', /^PO-/.test(po?.po_number || ''), JSON.stringify(r))
ok('PO total = 10 x 800 + 5% GST', Number(po?.total_amount) === 8400, JSON.stringify(po))
r = await as(A, `SELECT erp_save_purchase_order(p_seller_id => '${A}', p_supplier_id => '${SUP_B}', p_lines => '[{"product_id":"${PROD_A}","quantity":1,"unit_price":1}]') AS r`)
ok("cannot order from another seller's supplier", /another seller/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `SELECT id, quantity FROM purchase_order_items WHERE purchase_order_id = '${po?.purchase_order_id}'`)
const item = r.rows?.[0]
r = await as(A, `UPDATE purchase_orders SET status = 'received' WHERE id = '${po?.purchase_order_id}'`)
ok('client cannot mark a PO received without a receipt', /cannot go from draft to received/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `UPDATE purchase_orders SET status = 'sent' WHERE id = '${po?.purchase_order_id}' RETURNING status`)
ok('client can send a draft PO', r.rows?.[0]?.status === 'sent', JSON.stringify(r))
r = await as(A, `SELECT erp_receive_purchase_order('${A}', '${po?.purchase_order_id}', '[{"item_id":"${item?.id}","quantity":4}]', NULL, 'grn-1') AS r`)
ok('partial goods receipt', r.rows?.[0]?.r?.status === 'partially_received', JSON.stringify(r))
r = await as(A, `SELECT erp_receive_purchase_order('${A}', '${po?.purchase_order_id}', '[{"item_id":"${item?.id}","quantity":4}]', NULL, 'grn-1') AS r`)
ok('goods receipt is idempotent per request id', r.rows?.[0]?.r?.idempotent_replay === true, JSON.stringify(r))
r = await as(A, `SELECT stock_available FROM products WHERE id = '${PROD_A}'`)
ok('receipt adds stock through the ledger (rollup = 4)', Number(one(r)) === 4, JSON.stringify(r))
r = await as(A, `SELECT average_cost FROM inventory_stock WHERE product_id = '${PROD_A}'`)
ok('receipt sets the average cost from the PO price', Number(one(r)) === 800, JSON.stringify(r))
r = await as(A, `SELECT erp_receive_purchase_order('${A}', '${po?.purchase_order_id}', '[{"item_id":"${item?.id}","quantity":7}]', NULL, 'grn-2') AS r`)
ok('cannot receive more than ordered', /only 6.* left to receive/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `SELECT erp_receive_purchase_order('${A}', '${po?.purchase_order_id}', '[{"item_id":"${item?.id}","quantity":6}]', NULL, 'grn-3') AS r`)
ok('full receipt marks the PO received', r.rows?.[0]?.r?.status === 'received', JSON.stringify(r))
r = await as(A, `DELETE FROM purchase_orders WHERE id = '${po?.purchase_order_id}'`)
ok('received PO cannot be deleted', /Only draft purchase orders/.test(r.error || ''), JSON.stringify(r))
r = await as(B, `SELECT erp_receive_purchase_order('${B}', '${po?.purchase_order_id}', '[{"item_id":"${item?.id}","quantity":1}]', NULL, 'grn-b') AS r`)
ok("B cannot receive A's PO", /not found/.test(r.error || ''), JSON.stringify(r))

// ---------------- RFQ ----------------
r = await as(A, `SELECT erp_next_module_number('${A}', 'rfq') AS n`)
const rfqNo = one(r)
ok('RFQ number', /^RFQ-/.test(rfqNo || ''), JSON.stringify(r))
r = await as(A, `INSERT INTO rfqs (rfq_number, title) VALUES ('${rfqNo}', 'Rice for Diwali') RETURNING id, seller_id`)
const rfq = r.rows?.[0]
ok('seller creates RFQ (seller_id defaults to caller)', rfq?.seller_id === A, JSON.stringify(r))
r = await as(A, `INSERT INTO rfq_items (rfq_id, product_id, description, quantity) VALUES ('${rfq?.id}', '${PROD_B}', 'Dal', 5)`)
ok("RFQ line cannot use another seller's product", /another seller/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `INSERT INTO rfq_quotes (rfq_id, supplier_id, total_amount) VALUES ('${rfq?.id}', '${SUP_B}', 100)`)
ok("RFQ quote cannot be from another seller's supplier", /another seller/.test(r.error || ''), JSON.stringify(r))
r = await as(B, `INSERT INTO rfq_items (rfq_id, description, quantity) VALUES ('${rfq?.id}', 'x', 1)`)
ok("B cannot add lines to A's RFQ", !!r.error, JSON.stringify(r))

// ---------------- expenses ----------------
r = await as(A, `INSERT INTO expenses (expense_number, category, description, amount, tax_amount) VALUES ('EXP-1', 'Rent', 'Shop rent', 10000, 0) RETURNING seller_id`)
ok('seller records an expense', r.rows?.[0]?.seller_id === A, JSON.stringify(r))
r = await as(A, `INSERT INTO expenses (expense_number, category, description, amount, tax_amount) VALUES ('EXP-2', 'Fuel', 'Diesel', 100, 200)`)
ok('expense tax cannot exceed the amount', /expenses_tax_within_amount/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `INSERT INTO expenses (seller_id, expense_number, category, description, amount) VALUES ('${B}', 'EXP-3', 'x', 'x', 1)`)
ok("cannot write an expense into B's books", /row-level security/.test(r.error || ''), JSON.stringify(r))

// ---------------- employees + payroll ----------------
r = await as(A, `INSERT INTO employees (employee_code, full_name, monthly_salary, allowances) VALUES ('EMP-0001', 'Ravi', 15000, 2000) RETURNING id`)
const emp = r.rows?.[0]?.id
ok('seller adds an employee', !!emp, JSON.stringify(r))
r = await as(A, `INSERT INTO payroll_records (employee_id, period_month, basic, allowances, pf, esi) VALUES ('${emp}', '2026-11-01', 15000, 2000, 1800, 128) RETURNING gross_pay, total_deductions, net_pay`)
ok('payroll computes gross / deductions / net', Number(r.rows?.[0]?.net_pay) === 15072 && Number(r.rows?.[0]?.gross_pay) === 17000, JSON.stringify(r))
r = await as(A, `INSERT INTO payroll_records (employee_id, period_month, basic) VALUES ('${emp}', '2026-11-01', 1)`)
ok('one payroll record per employee per month', /payroll_one_per_employee_month/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `INSERT INTO payroll_records (employee_id, period_month, basic) VALUES ('${emp}', '2026-11-15', 1)`)
ok('payroll period must be the 1st of a month', !!r.error, JSON.stringify(r))
r = await as(A, `INSERT INTO payroll_records (employee_id, period_month, basic, tds) VALUES ('${emp}', '2026-10-01', 100, 500)`)
ok('net pay cannot go negative', /payroll_net_not_negative/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `UPDATE payroll_records SET status = 'paid' WHERE employee_id = '${emp}'`)
ok('paid needs a payment date', /payroll_paid_has_date/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `UPDATE payroll_records SET status = 'paid', paid_on = '2026-12-01' WHERE employee_id = '${emp}' RETURNING status`)
ok('payroll marked paid', r.rows?.[0]?.status === 'paid', JSON.stringify(r))
r = await as(A, `UPDATE payroll_records SET basic = 1 WHERE employee_id = '${emp}'`)
ok('paid payroll is locked', /cannot be changed/.test(r.error || ''), JSON.stringify(r))
r = await as(B, `INSERT INTO payroll_records (employee_id, period_month, basic) VALUES ('${emp}', '2026-12-01', 1)`)
ok("B cannot pay A's employee", /another seller/.test(r.error || ''), JSON.stringify(r))
r = await as(B, `SELECT count(*)::int FROM employees`)
ok("B cannot see A's employees", one(r) === 0, JSON.stringify(r))

// ---------------- company settings ----------------
r = await as(A, `INSERT INTO company_settings (bank_name, upi_id, quotation_valid_days) VALUES ('SBI', 'a@upi', 30)
                 ON CONFLICT (seller_id) DO UPDATE SET upi_id = EXCLUDED.upi_id RETURNING seller_id`)
ok('seller saves company settings', r.rows?.[0]?.seller_id === A, JSON.stringify(r))
r = await as(A, `SELECT erp_save_quotation(p_seller_id => '${A}', p_quotation_date => '2026-12-01', p_lines => '[{"product_id":"${PROD_A}","quantity":1}]') AS r`)
const q2 = r.rows?.[0]?.r
r = await as(A, `SELECT valid_until FROM quotations WHERE id = '${q2?.quotation_id}'`)
ok('quotation validity defaults from settings (30 days)', String(r.rows?.[0]?.valid_until).startsWith('2026-12-31') || new Date(r.rows?.[0]?.valid_until).toISOString().startsWith('2026-12-31'), JSON.stringify(r))
r = await as(B, `SELECT count(*)::int FROM company_settings`)
ok("B cannot read A's settings", one(r) === 0, JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
