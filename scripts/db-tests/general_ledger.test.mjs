// Tests for 20270106000000_general_ledger.sql: posting rules (bill, payment, expense,
// stock), sync (idempotent, reversals on change), coverage and control checks, bank
// exceptions, closing and freezing a month, corrections, reopening.
// Run: node scripts/db-tests/general_ledger.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const CA = '20000000-0000-0000-0000-00000000000a'
const CB = '20000000-0000-0000-0000-00000000000b'
const TEA = '10000000-0000-0000-0000-00000000000a'
const SALT = '10000000-0000-0000-0000-00000000000b'
const SUP = '30000000-0000-0000-0000-00000000000a'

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
const d = (await pg(`SELECT erp_today_ist()::text t, date_trunc('month', erp_today_ist()::timestamp)::date::text m,
  (date_trunc('month', erp_today_ist()::timestamp) - interval '1 month')::date::text lm,
  (date_trunc('month', erp_today_ist()::timestamp) - interval '1 day')::date::text lme,
  (date_trunc('month', erp_today_ist()::timestamp) - interval '1 month' + interval '9 days')::date::text lm10`)).rows[0]
const TODAY = d.t, THIS = d.m, LAST = d.lm, LAST_END = d.lme, LAST10 = d.lm10

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status, gst_number) VALUES
    ('${S}','A Traders','Asha','wholesaler','approved','32ABCDE1234F1Z5'),('${S2}','B Traders','Babu','wholesaler','approved',NULL);
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CA}','${S}','Shop A','9000000011'),('${CB}','${S}','Shop B','9000000012');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${TEA}','${S}','Tea',10,0,'pcs'),('${SALT}','${S}','Salt',20,0,'pcs');
  INSERT INTO suppliers (id, seller_id, supplier_code, name) VALUES ('${SUP}','${S}','S1','Tea Co');
`)
ok('fixtures', !r.error, r.error)
const W = (await pg(`SELECT erp_ensure_default_warehouse('${S}') AS w`)).rows[0].w
const bill = (lines, date, customer = CA) => one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${customer}', p_lines => '${j(lines)}',
  p_invoice_date => '${date}', p_request_id => 'b-${++req}') AS r`)
const receipt = (amount, date, customer = CA, method = 'cash') => one(`SELECT erp_record_receipt('${S}', '${customer}', ${amount}, '${method}', '${date}', p_request_id => 'rc-${++req}') AS r`)
const reconcile = (from, to, uid = S) => one(`SELECT erp_gl_reconcile('${S}', '${from}', '${to}') AS r`, uid)
const journalOf = async (type, id) => (await pg(`SELECT j.id, j.status, j.version, j.journal_date::text dt, (SELECT jsonb_agg(jsonb_build_object('role', a.role, 'dr', l.debit::numeric, 'cr', l.credit::numeric, 'party', l.party_id) ORDER BY a.code)
  FROM gl_lines l JOIN gl_accounts a ON a.id = l.account_id WHERE l.journal_id = j.id) lines FROM gl_journals j WHERE j.source_type = '${type}' AND j.source_id = '${id}' ORDER BY j.version`)).rows
const line = (rows, role) => rows?.find((x) => x.role === role) || {}

// ---------------------------------------------------------------------------
// F15.1: bill ₹118 (sales ₹100 + GST ₹18), collect ₹40, customer owes ₹78
// ---------------------------------------------------------------------------
r = await bill([{ description: 'Service charge', quantity: 1, unit_price: 100, tax_rate: 18, tax_inclusive: false }], LAST10)
const INV1 = r?.invoice_id
ok('a ₹118 bill last month', n(r?.total_amount) === 118, JSON.stringify(r))
r = await receipt(40, LAST10)
ok('₹40 collected in cash', !!r?.receipt_id, JSON.stringify(r))
r = await one(`SELECT erp_gl_sync('${S}') AS r`)
ok('sync posts both', n(r?.posted) === 2, JSON.stringify(r))
let J = await journalOf('invoice', INV1)
let L = J[0]?.lines
ok('F15.1: Dr receivables ₹118 (Shop A); Cr sales ₹100, CGST ₹9, SGST ₹9',
  J.length === 1 && n(line(L, 'receivables').dr) === 118 && line(L, 'receivables').party === CA && n(line(L, 'sales').cr) === 100
  && n(line(L, 'output_cgst').cr) === 9 && n(line(L, 'output_sgst').cr) === 9 && L.length === 4, JSON.stringify(J))
const PAY = (await pg(`SELECT id FROM payments WHERE invoice_id = '${INV1}'`)).rows[0].id
J = await journalOf('payment', PAY)
ok('F15.1: Dr cash ₹40, Cr receivables ₹40', n(line(J[0]?.lines, 'cash').dr) === 40 && n(line(J[0]?.lines, 'receivables').cr) === 40, JSON.stringify(J))
const REC_ACC = (await pg(`SELECT id FROM gl_accounts WHERE seller_id = '${S}' AND role = 'receivables'`)).rows[0].id
r = await one(`SELECT erp_gl_ledger('${S}', '${REC_ACC}', '${LAST}', '${TODAY}') AS r`)
ok('F15.1: the receivables ledger shows Shop A owes ₹78, with both sources', n(r?.parties?.[0]?.balance) === 78 && r.parties[0].name === 'Shop A'
  && r.lines.length === 2 && r.lines.some((x) => x.source_type === 'invoice' && x.source_id === INV1), JSON.stringify(r))
r = await one(`SELECT erp_gl_sync('${S}') AS r`)
ok('syncing again changes nothing', n(r?.unchanged) === 2 && !r.posted, JSON.stringify(r))

// More sources this month: stock bought at cost and sold, an expense, an opening stock with no cost.
r = await one(`SELECT erp_save_purchase_order(p_seller_id => '${S}', p_lines => '${j([{ product_id: TEA, quantity: 10, unit_price: 6 }])}', p_supplier_id => '${SUP}', p_request_id => 'po-1') AS r`)
const PO = r.purchase_order_id
await pg(`UPDATE purchase_orders SET status = 'sent' WHERE id = '${PO}'`)
const ITEM = (await pg(`SELECT id FROM purchase_order_items WHERE purchase_order_id = '${PO}'`)).rows[0].id
await one(`SELECT erp_receive_purchase_order('${S}', '${PO}', '${j([{ item_id: ITEM, quantity: 10 }])}', NULL, 'rcv-1') AS r`)
r = await bill([{ product_id: TEA, quantity: 2, unit_price: 10 }], TODAY, CB)
const INV2 = r?.invoice_id
await one(`SELECT erp_apply_stock_movement('${S}', '${SALT}', '${W}', 'in', 5) AS r`)
await pg(`INSERT INTO expenses (seller_id, expense_number, expense_date, category, description, amount, tax_amount, payment_method, status)
  VALUES ('${S}', 'EXP-1', '${TODAY}', 'Rent', 'Shop rent', 500, 0, 'upi', 'paid')`)
r = await reconcile(THIS, TODAY)
const tb = (role) => r?.trial_balance?.find((a) => a.role === role) || {}
ok('this month: stock received at ₹60 (Dr inventory, Cr goods not billed)', n(tb('grni').credit) === 60, JSON.stringify(r?.trial_balance))
ok('...2 sold at cost ₹12 (Dr COGS), inventory ₹48 left', n(tb('cogs').debit) === 12 && n(tb('inventory').closing) === 48, JSON.stringify(tb('inventory')))
ok('...the expense: Dr expenses ₹500, Cr bank ₹500 (UPI)', n(tb('expenses').debit) === 500 && n(tb('bank').credit) === 500, JSON.stringify(tb('bank')))
ok('...the trial balance balances', n(r.total_debit) === n(r.total_credit) && n(r.total_debit) > 0, `${r.total_debit} / ${r.total_credit}`)
ok('...opening stock with no cost is an exception, not an invented value',
  r.exceptions.some((x) => x.kind === 'missing_cost' && x.explainable === true), JSON.stringify(r.exceptions.map((x) => x.kind)))
ok('...inventory in the ledger agrees with stock at average cost (no exception)', !r.exceptions.some((x) => x.kind === 'inventory_value'), JSON.stringify(r.exceptions))
ok('...receivables agree with bills less payments', !r.exceptions.some((x) => x.kind === 'receivables_mismatch'), JSON.stringify(r.exceptions))
ok('...payables agree with purchase bills, payments and unpaid expenses', !r.exceptions.some((x) => x.kind === 'payables_mismatch'), JSON.stringify(r.exceptions))

// A cancelled bill: the goods come back at the cost they left at, even after the average moved.
r = await bill([{ product_id: TEA, quantity: 3, unit_price: 10 }], TODAY, CB)
const INVC = r?.invoice_id
r = await one(`SELECT erp_save_purchase_order(p_seller_id => '${S}', p_lines => '${j([{ product_id: TEA, quantity: 10, unit_price: 9 }])}', p_supplier_id => '${SUP}', p_request_id => 'po-2') AS r`)
const PO2 = r.purchase_order_id
await pg(`UPDATE purchase_orders SET status = 'sent' WHERE id = '${PO2}'`)
const ITEM2 = (await pg(`SELECT id FROM purchase_order_items WHERE purchase_order_id = '${PO2}'`)).rows[0].id
await one(`SELECT erp_receive_purchase_order('${S}', '${PO2}', '${j([{ item_id: ITEM2, quantity: 10 }])}', NULL, 'rcv-2') AS r`)
r = await one(`SELECT erp_cancel_invoice('${S}', '${INVC}', 'wrong shop', NULL, 'cx-1') AS r`)
ok('a bill of 3 Tea sold at ₹6 cost is cancelled after Tea was bought at ₹9', r?.status === 'cancelled', JSON.stringify(r))
r = await pg(`SELECT reference_type, transaction_type, unit_cost::numeric c FROM inventory_transactions WHERE reference_id = '${INVC}' ORDER BY created_at`)
ok('...the 3 come back at ₹6, the cost they left at', r.rows.length === 2 && n(r.rows[0].c) === 6 && r.rows[1].reference_type === 'invoice_cancellation'
  && r.rows[1].transaction_type === 'in' && n(r.rows[1].c) === 6, JSON.stringify(r.rows))
r = await reconcile(THIS, TODAY)
ok('...COGS for the month is back to the ₹12 of the 2 still sold', n(tb('cogs').debit) - n(tb('cogs').credit) === 12, JSON.stringify(tb('cogs')))
ok('...inventory ₹138 in the ledger agrees with 18 on hand at the new average', n(tb('inventory').closing) === 138
  && !r.exceptions.some((x) => x.kind === 'inventory_value'), JSON.stringify([tb('inventory'), r.exceptions.map((x) => x.kind)]))
r = await one(`SELECT erp_apply_stock_movement('${S}', '${TEA}', '${W}', 'in', 2, NULL, 'stock_take') AS r`)
r = await pg(`SELECT unit_cost::numeric c FROM inventory_transactions WHERE id = '${r?.transaction_id}'`)
const AVG = n(r.rows[0]?.c)
ok('a count finds 2 more Tea, no cost given: they come in at the average on hand', AVG > 7.66 && AVG < 7.67, JSON.stringify(r.rows))
r = await reconcile(THIS, TODAY)
ok('...posted as a stock gain (Dr inventory, Cr stock gains ₹15.33), inventory still agrees', n(tb('stock_gain').credit) === 15.33
  && !r.exceptions.some((x) => x.kind === 'inventory_value'), JSON.stringify([tb('stock_gain'), r.exceptions.map((x) => x.kind)]))
ok('...only the Salt with no cost at all is a missing cost', r.exceptions.filter((x) => x.kind === 'missing_cost').length === 1, JSON.stringify(r.exceptions))

// A purchase bill, and a debit note returning 2 to the supplier: both against goods received not billed.
const cogsNow = async () => n((await pg(`SELECT COALESCE(SUM(l.debit - l.credit), 0) s FROM gl_lines l JOIN gl_accounts a ON a.id = l.account_id
  WHERE l.seller_id = '${S}' AND a.role = 'cogs'`)).rows[0].s)
r = await one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_supplier_id => '${SUP}', p_invoice_type => 'purchase', p_invoice_date => '${TODAY}',
  p_lines => '${j([{ product_id: TEA, quantity: 10, unit_price: 6, tax_rate: 0 }])}', p_request_id => 'pb-2') AS r`)
const PB2 = r?.invoice_id
await pg(`UPDATE invoices SET status = 'sent' WHERE id = '${PB2}'`)
await one(`SELECT erp_gl_sync('${S}') AS r`)
const cogs0 = await cogsNow()
r = await pg(`SELECT count(*) c FROM inventory_transactions WHERE reference_id = '${PB2}'`)
J = await journalOf('invoice', PB2)
ok("the supplier's bill for Tea already received: Dr goods received not billed ₹60, Cr payables ₹60 (no stock moves on the bill)",
  n(r.rows[0].c) === 0 && n(line(J[0]?.lines, 'grni').dr) === 60 && n(line(J[0]?.lines, 'payables').cr) === 60, JSON.stringify(J))
const PB2_ITEM = (await pg(`SELECT id FROM invoice_items WHERE invoice_id = '${PB2}'`)).rows[0].id
r = await one(`SELECT erp_create_credit_note('${S}', '${PB2}', '${j([{ invoice_item_id: PB2_ITEM, quantity: 2 }])}', 'damaged', '${TODAY}', TRUE, NULL, NULL, 'dn-1') AS r`)
const DN = r?.credit_note_id
ok('a debit note returns 2 to the supplier', !!DN, JSON.stringify(r))
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = (await pg(`SELECT id FROM inventory_transactions WHERE reference_id = '${DN}'`)).rows[0]
J = await journalOf('stock', J?.id)
ok('...the 2 going back: Dr goods received not billed, Cr inventory', n(line(J[0]?.lines, 'grni').dr) > 0 && n(line(J[0]?.lines, 'inventory').cr) > 0
  && !line(J[0]?.lines, 'cogs').role, JSON.stringify(J))
J = await journalOf('invoice', DN)
ok('...the debit note: Dr payables ₹12 (Tea Co), Cr goods received not billed ₹12', n(line(J[0]?.lines, 'payables').dr) === 12
  && n(line(J[0]?.lines, 'grni').cr) === 12, JSON.stringify(J))
ok('...cost of goods sold is untouched', (await cogsNow()) === cogs0, `${cogs0}`)

// An expense deleted in an open month: its posting is reversed, nothing to explain.
r = await pg(`INSERT INTO expenses (seller_id, expense_number, expense_date, category, description, amount, tax_amount, payment_method, status)
  VALUES ('${S}', 'EXP-D', '${TODAY}', 'Misc', 'entered twice', 70, 0, 'cash', 'paid') RETURNING id`)
const EXPD = r.rows[0].id
await one(`SELECT erp_gl_sync('${S}') AS r`)
r = await as(S, `DELETE FROM expenses WHERE id = '${EXPD}' RETURNING id`)
ok('an expense entered twice is deleted', r.rows?.length === 1, JSON.stringify(r))
r = await reconcile(THIS, TODAY)
J = await journalOf('expense', EXPD)
ok('...its posting is reversed', J.length === 1 && J[0].status === 'reversed', JSON.stringify(J))
ok('...and it does not hold up the close (deleted on purpose is not a broken link)',
  !r.exceptions.some((x) => x.kind === 'posting_repaired' && x.ref_label === 'EXP-D'), JSON.stringify(r.exceptions.map((x) => x.kind)))

// A change in an open month: reversed and posted again, linked.
await pg(`UPDATE invoices SET status = 'cancelled' WHERE id = '${INV2}'`)
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = await journalOf('invoice', INV2)
r = await pg(`SELECT count(*) c FROM gl_journals WHERE source_type = 'reversal' AND reverses_journal_id = '${J[0]?.id}'`)
ok('a cancelled bill: its posting is reversed, and the reversal points at it', J[0]?.status === 'reversed' && n(r.rows[0].c) === 1, JSON.stringify(J))

// Last month, still open: a ₹100 purchase bill kept as a draft, and a ₹200 expense not paid yet.
r = await one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_supplier_id => '${SUP}', p_invoice_type => 'purchase', p_invoice_date => '${LAST10}',
  p_lines => '${j([{ description: 'Packing material', quantity: 1, unit_price: 100, tax_rate: 0 }])}', p_request_id => 'pb-1') AS r`)
const PB = r?.invoice_id
await pg(`UPDATE invoices SET status = 'draft' WHERE id = '${PB}'`)
r = await pg(`INSERT INTO expenses (seller_id, expense_number, expense_date, category, description, amount, tax_amount, payment_method, status)
  VALUES ('${S}', 'EXP-0', '${LAST10}', 'Repairs', 'Shutter repair', 200, 0, NULL, 'unpaid') RETURNING id`)
const EXP0 = r.rows[0].id
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = await journalOf('expense', EXP0)
ok('an unpaid expense: Dr expenses ₹200, Cr payables ₹200', n(line(J[0]?.lines, 'expenses').dr) === 200 && n(line(J[0]?.lines, 'payables').cr) === 200, JSON.stringify(J))
J = await journalOf('invoice', PB)
ok('a purchase draft: Dr goods received not billed ₹100, Cr payables ₹100 (Tea Co)', n(line(J[0]?.lines, 'grni').dr) === 100
  && n(line(J[0]?.lines, 'payables').cr) === 100 && line(J[0]?.lines, 'payables').party === SUP, JSON.stringify(J))

// ---------------------------------------------------------------------------
// F15.2: a broken source link that still balances, and a ₹1 bank difference
// ---------------------------------------------------------------------------
await pg(`UPDATE gl_journals SET source_id = gen_random_uuid() WHERE source_type = 'invoice' AND source_id = '${INV1}'`)
r = await one(`SELECT erp_save_bank_account('${S}', NULL, 'Current account', 'HDFC Bank', '4321', NULL) AS r`)
const ACC = r.bank_account_id
r = await one(`SELECT erp_import_bank_statement('${S}', '${ACC}', '${j({ file_name: 'last.csv', file_hash: 'h1', opening_balance: 0, closing_balance: 41 })}',
  '${j([{ line_no: 1, date: LAST10, description: 'CASH DEPOSIT', reference: 'DEP1', amount: 40, balance: 40 }])}', 'imp-1') AS r`)
ok('a bank statement for last month that is ₹1 off', !!r?.statement_id, JSON.stringify(r))
const ST = r.statement_id
await pg(`UPDATE bank_statements SET closing_balance = 41 WHERE id = '${ST}'`)
// The ₹40 collected in cash was deposited: matching it moves it from cash to bank, and adds no income.
const DEP_LINE = (await pg(`SELECT id FROM bank_statement_lines WHERE statement_id = '${ST}'`)).rows[0].id
const RC0 = (await pg(`SELECT receipt_id FROM payments WHERE id = '${PAY}'`)).rows[0].receipt_id
r = await one(`SELECT erp_match_bank_lines('${S}', '${j([{ line_id: DEP_LINE }])}', '${j([{ type: 'receipt', id: RC0 }])}', 0, NULL, 'bm-1') AS r`)
const GROUP = r?.group_id
ok('the cash deposit is matched to the ₹40 cash receipt', !!GROUP, JSON.stringify(r))
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = await journalOf('bank_match', GROUP)
ok('...posted Dr bank ₹40, Cr cash ₹40 on the deposit date, nothing else', J.length === 1 && J[0].dt === LAST10 && J[0].lines.length === 2
  && n(line(J[0].lines, 'bank').dr) === 40 && n(line(J[0].lines, 'cash').cr) === 40, JSON.stringify(J))
r = await pg(`SELECT COALESCE(SUM(l.credit - l.debit), 0) s FROM gl_lines l JOIN gl_accounts a ON a.id = l.account_id WHERE l.seller_id = '${S}' AND a.type = 'income'
  AND l.journal_id IN (SELECT id FROM gl_journals WHERE journal_date <= '${LAST_END}')`)
ok('...last month income is still the ₹100 sale', n(r.rows[0].s) === 100, JSON.stringify(r.rows))
r = await reconcile(LAST, LAST_END)
const kinds = (x) => (x?.exceptions || []).filter((e) => e.status !== 'resolved').map((e) => e.kind)
ok('F15.2: source coverage finds the broken link (the posting was repaired and must be explained)', kinds(r).includes('posting_repaired'), JSON.stringify(kinds(r)))
ok('...the bill is posted again exactly once', (await journalOf('invoice', INV1)).filter((x) => x.status === 'posted').length === 1, '')
ok('F15.2: the ₹1 bank difference is an exception', r.exceptions.some((x) => x.kind === 'bank_difference' && n(x.amount) === 1), JSON.stringify(r.exceptions))
ok('...the books still balance', n(r.total_debit) === n(r.total_credit), '')
r = await one(`SELECT erp_gl_close_period('${S}', '${LAST}', 'month end') AS r`)
ok('F15.2: the month cannot close with these open', /GL_NOT_RECONCILED: [3-9] exception/.test(r?.error || ''), JSON.stringify(r))
const exc = async (kind) => (await pg(`SELECT id FROM gl_exceptions WHERE seller_id = '${S}' AND period = '${LAST}' AND kind = '${kind}' AND status <> 'resolved'`)).rows[0]?.id
r = await one(`SELECT erp_gl_explain_exception('${S}', '${await exc('mapping_not_reviewed')}', 'looked at it') AS r`)
ok('an unreviewed mapping cannot be explained away', /fixed, not explained/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_gl_review_mapping('${S}', 'R Iyer, CA', 'Checked the posting matrix') AS r`)
ok('the accountant reviews the mapping', r?.reviewed === true, JSON.stringify(r))
await one(`SELECT erp_gl_explain_exception('${S}', '${await exc('posting_repaired')}', 'Test fixture broke the link; reposted and checked', 'Asha') AS r`)
r = await one(`SELECT erp_gl_close_period('${S}', '${LAST}') AS r`)

ok('...still blocked by the bank difference', /GL_NOT_RECONCILED: 1 exception/.test(r?.error || ''), JSON.stringify(r))
await one(`SELECT erp_gl_explain_exception('${S}', '${await exc('bank_difference')}', 'Bank charged ₹1, statement to be corrected by bank') AS r`)
r = await one(`SELECT erp_gl_close_period('${S}', '${THIS}') AS r`)
ok('the current month cannot be closed before it ends', /after it ends/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_gl_close_period('${S}', '${LAST}', 'Reconciled with explanations') AS r`)
ok('last month closes once everything is explained', r?.status === 'closed', JSON.stringify(r))
r = await pg(`SELECT snapshot->'explained' e, (snapshot->>'total_debit')::numeric d FROM gl_periods WHERE seller_id = '${S}' AND period = '${LAST}'`)
ok('...the close keeps the trial balance and the explanations', r.rows[0].e.length === 2 && n(r.rows[0].d) > 0, JSON.stringify(r.rows))

// ---------------------------------------------------------------------------
// F15.3: a closed month is frozen; a correction is approved once; reopening needs a new close
// ---------------------------------------------------------------------------
r = await bill([{ description: 'Backdated', quantity: 1, unit_price: 50, tax_rate: 0 }], LAST10)
ok('F15.3: a backdated bill is refused', /GL_CLOSED: Bills dated in .* cannot be added/.test(r?.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE payments SET amount = 30 WHERE id = '${PAY}'`)
ok('...so is changing an old payment', /GL_CLOSED/.test(r.error || ''), JSON.stringify(r))
const RC1 = (await pg(`SELECT receipt_id FROM payments WHERE id = '${PAY}'`)).rows[0].receipt_id
r = await one(`SELECT erp_reverse_receipt('${S}', '${RC1}', 'mistake') AS r`)
ok('...and reversing an old receipt', /GL_CLOSED/.test(r?.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE invoices SET total_amount = 1 WHERE id = '${INV1}'`)
ok('...and editing the old bill', /GL_CLOSED/.test(r.error || ''), JSON.stringify(r))
const teaOnHand = async () => n((await pg(`SELECT quantity FROM inventory_stock WHERE product_id = '${TEA}'`)).rows[0].quantity)
const tea0 = await teaOnHand()
r = await bill([{ product_id: TEA, quantity: 1, unit_price: 10 }], LAST10)
ok('...a backdated bill with a product line is refused too', /GL_CLOSED/.test(r?.error || ''), JSON.stringify(r))
ok('...and no stock left for it', (await teaOnHand()) === tea0, `${tea0}`)
r = await as(S, `UPDATE invoices SET due_date = '${TODAY}'::date + 7, notes = 'chase' WHERE id = '${INV1}' RETURNING due_date::text`)
ok('the due date and notes of an old bill can still change (not in the books)', !r.error && r.rows.length === 1, JSON.stringify(r))
r = await as(S, `UPDATE invoices SET status = 'cancelled' WHERE id = '${INV1}'`)
ok('...cancelling it cannot', /GL_CLOSED/.test(r.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_record_payment('${S}', '${PB}', 40, 'cash', '${TODAY}', NULL, NULL, NULL, 'pp-1') AS r`)
ok('paying ₹40 today on the old purchase draft works', !!r?.payment_id, JSON.stringify(r))
const PBPAY = r?.payment_id
r = await pg(`SELECT status, paid_amount::numeric p FROM invoices WHERE id = '${PB}'`)
ok('...the draft records it', r.rows[0].status === 'draft' && n(r.rows[0].p) === 40, JSON.stringify(r.rows))
r = await as(S, `UPDATE invoices SET status = 'sent' WHERE id = '${PB}' RETURNING status`)
ok('...and the old purchase draft can be issued (it posts the same either way)', r.rows?.[0]?.status === 'sent', JSON.stringify(r))
r = await as(S, `UPDATE invoices SET status = 'draft' WHERE id = '${PB}'`)
r = await as(S, `UPDATE invoices SET status = 'cancelled' WHERE id = '${PB}'`)
ok('...but not cancelled', /GL_CLOSED/.test(r.error || ''), JSON.stringify(r))
// A sales draft posts nothing: free to edit while it is a draft; issued only with an open date.
r = await one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${CB}', p_invoice_date => '${TODAY}',
  p_lines => '${j([{ description: 'Quote', quantity: 1, unit_price: 30, tax_rate: 0 }])}', p_request_id => 'sd-1') AS r`)
const SD = r?.invoice_id
await pg(`UPDATE invoices SET status = 'draft', invoice_date = '${LAST10}' WHERE id = '${SD}'`)
r = await as(S, `UPDATE invoices SET notes = 'revised', total_amount = 35, subtotal = 35, taxable_amount = 35 WHERE id = '${SD}' RETURNING id`)
ok('a sales draft dated in the closed month can still be edited', r.rows?.length === 1, JSON.stringify(r))
await pg(`UPDATE invoices SET total_amount = 30, subtotal = 30, taxable_amount = 30 WHERE id = '${SD}'`)
r = await as(S, `UPDATE invoices SET status = 'sent' WHERE id = '${SD}'`)
ok('...but not issued in that month', /GL_CLOSED/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE invoices SET status = 'sent', invoice_date = '${TODAY}' WHERE id = '${SD}' RETURNING status`)
ok('...issued dated today, it is fine', r.rows?.[0]?.status === 'sent', JSON.stringify(r))
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = await journalOf('payment', PBPAY)
ok('...posted today: Dr payables ₹40 (Tea Co), Cr cash ₹40', J[0]?.dt === TODAY && n(line(J[0]?.lines, 'payables').dr) === 40
  && line(J[0]?.lines, 'payables').party === SUP && n(line(J[0]?.lines, 'cash').cr) === 40, JSON.stringify(J))
r = await as(S, `UPDATE expenses SET amount = 250 WHERE id = '${EXP0}'`)
ok("an old expense's amount cannot change", /GL_CLOSED/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE expenses SET status = 'paid', payment_method = 'cash' WHERE id = '${EXP0}' RETURNING paid_on::text`)
ok('...but it can be marked paid today', !r.error && r.rows[0]?.paid_on === TODAY, JSON.stringify(r))
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = await journalOf('expense', EXP0)
ok('...its posting in the closed month is untouched', J.length === 1 && J[0].status === 'posted' && J[0].dt === LAST10, JSON.stringify(J))
J = await journalOf('expense_payment', EXP0)
ok('...the payment posts today: Dr payables ₹200, Cr cash ₹200', J.length === 1 && J[0].dt === TODAY && n(line(J[0].lines, 'payables').dr) === 200
  && n(line(J[0].lines, 'cash').cr) === 200, JSON.stringify(J))
r = await reconcile(THIS, TODAY)
ok('...payables agree: ₹100 + ₹60 bills - ₹40 paid - ₹12 debit note (the expense is paid)', !r.exceptions.some((x) => x.kind === 'payables_mismatch')
  && n(r.trial_balance.find((a) => a.role === 'payables').closing) === -108, JSON.stringify(r.trial_balance.find((a) => a.role === 'payables')))
// Changed behind the books' back (a direct database session passes the lock): the control sees it.
await pg(`UPDATE invoices SET total_amount = 110, taxable_amount = 110, subtotal = 110 WHERE id = '${PB}'`)
r = await reconcile(THIS, TODAY)
ok('payables control: a closed purchase bill changed directly shows as a ₹10 difference',
  r.exceptions.some((x) => x.kind === 'payables_mismatch' && n(x.amount) === -10), JSON.stringify(r.exceptions))
await pg(`UPDATE invoices SET total_amount = 100, taxable_amount = 100, subtotal = 100 WHERE id = '${PB}'`)
r = await reconcile(THIS, TODAY)
ok('...and clears when it is put back', !r.exceptions.some((x) => x.kind === 'payables_mismatch'), JSON.stringify(r.exceptions))
r = await pg(`INSERT INTO expenses (seller_id, expense_number, expense_date, category, description, amount, tax_amount, payment_method, status)
  VALUES ('${S}', 'EXP-X', '${LAST10}', 'Misc', 'slipped in', 30, 0, 'cash', 'paid') RETURNING id`)
const EXPX = r.rows[0].id
r = await reconcile(LAST, TODAY)
const lastExc = (x) => r.exceptions.filter((e) => e.ref_id === EXPX).map((e) => `${e.kind}@${e.period === LAST ? 'last' : 'this'}`).sort().join(',')
ok('source coverage: an expense put into the closed month directly has no posting, is not posted there, and holds up this month',
  lastExc() === 'changed_after_close@this,missing_posting@last' && (await journalOf('expense', EXPX)).length === 0, JSON.stringify(r.exceptions))
await pg(`DELETE FROM expenses WHERE id = '${EXPX}'`)
r = await reconcile(LAST, TODAY)
ok('...once it is gone, so are the exceptions', lastExc() === '', JSON.stringify(r.exceptions))

// Undoing last month's bank match after the month closed: the books cannot follow, so it is listed now.
r = await one(`SELECT erp_unmatch_bank_group('${S}', '${GROUP}', 'matched to the wrong receipt') AS r`)
ok('the bank match of the closed month is undone in bank reconciliation', r?.status === 'unmatched', JSON.stringify(r))
r = await reconcile(THIS, TODAY)
ok('...the ledger keeps it and lists the change in this month, holding up its close',
  r.exceptions.some((x) => x.kind === 'changed_after_close' && x.ref_type === 'bank_match' && x.period === THIS && x.blocking)
  && (await journalOf('bank_match', GROUP))[0]?.status === 'posted', JSON.stringify(r.exceptions.map((x) => [x.kind, x.ref_type, x.period])))

r = await one(`SELECT erp_match_bank_lines('${S}', '${j([{ line_id: DEP_LINE }])}', '${j([{ type: 'receipt', id: RC0 }])}', 0, NULL, 'bm-2') AS r`)
const GROUP2 = r?.group_id
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = await journalOf('bank_match', GROUP2)
ok('matched again now, to a bank line of the closed month: posted today, not into the closed month',
  J.length === 1 && J[0].dt === TODAY && n(line(J[0].lines, 'bank').dr) === 40, JSON.stringify(J))

// A bill that does not add up: listed once, not checked again on every sync, until it changes.
r = await pg(`INSERT INTO invoices (seller_id, invoice_type, invoice_number, customer_id, invoice_date, status, subtotal, taxable_amount, total_amount, paid_amount)
  VALUES ('${S}', 'sales', 'BAD-1', '${CB}', '${TODAY}', 'sent', 100, 100, 150, 0) RETURNING id`)
const BAD = r.rows[0].id
r = await one(`SELECT erp_gl_sync('${S}') AS r`)
r = await one(`SELECT erp_gl_sync('${S}') AS r`)
ok('a bill whose total does not add up is not looked at again on the next sync', !r?.none && !r?.error, JSON.stringify(r))
r = await reconcile(THIS, TODAY)
ok('...it stays listed, and cannot be explained away', r.exceptions.some((x) => x.kind === 'unbalanced_source' && x.ref_id === BAD && !x.explainable && x.status === 'open'),
  JSON.stringify(r.exceptions.map((x) => x.kind)))
await pg(`UPDATE invoices SET total_amount = 100 WHERE id = '${BAD}'`)
r = await reconcile(THIS, TODAY)
ok('...fixed, it posts and the exception goes', !r.exceptions.some((x) => x.kind === 'unbalanced_source' && x.ref_id === BAD)
  && (await journalOf('invoice', BAD)).length === 1, JSON.stringify(r.exceptions.map((x) => x.kind)))
await pg(`UPDATE invoices SET status = 'cancelled' WHERE id = '${BAD}'`)

// Salaries: posted when paid, on the day paid.
const EMP = (await pg(`INSERT INTO employees (seller_id, employee_code, full_name) VALUES ('${S}', 'E1', 'Ravi') RETURNING id`)).rows[0].id
r = await as(S, `INSERT INTO payroll_records (seller_id, employee_id, period_month, basic, pf, other_deductions, status, paid_on, payment_method)
  VALUES ('${S}', '${EMP}', '${LAST}', 10000, 1200, 500, 'paid', '${LAST_END}', 'cash')`)
ok('a salary paid in the closed month cannot be added', /GL_CLOSED: Salary payments/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `INSERT INTO payroll_records (seller_id, employee_id, period_month, basic, pf, other_deductions, status)
  VALUES ('${S}', '${EMP}', '${LAST}', 10000, 1200, 500, 'approved') RETURNING id`)
const PR = r.rows?.[0]?.id
ok("...last month's salary approved now is fine (it posts when paid)", !!PR, JSON.stringify(r))
r = await as(S, `UPDATE payroll_records SET status = 'paid', paid_on = '${TODAY}', payment_method = 'cash' WHERE id = '${PR}' RETURNING id`)
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = await journalOf('payroll', PR)
L = J[0]?.lines
ok('...paid today: Dr salaries ₹10,000; Cr cash ₹8,300 (net), payroll deductions ₹1,200 (PF), salaries payable ₹500 (other deductions)',
  J[0]?.dt === TODAY && n(line(L, 'salaries').dr) === 10000 && n(line(L, 'cash').cr) === 8300 && n(line(L, 'payroll_deductions').cr) === 1200
  && n(line(L, 'salaries_payable').cr) === 500, JSON.stringify(J))
r = await pg(`INSERT INTO expenses (seller_id, expense_number, expense_date, category, description, amount, tax_amount, payment_method, status)
  VALUES ('${S}', 'EXP-PF', '${TODAY}', 'PF, ESI & TDS paid', 'PF for last month', 1200, 0, 'bank_transfer', 'paid') RETURNING id`)
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = await journalOf('expense', r.rows[0].id)
r = await pg(`SELECT COALESCE(SUM(l.credit - l.debit), 0) s FROM gl_lines l JOIN gl_accounts a ON a.id = l.account_id WHERE l.seller_id = '${S}' AND a.role = 'payroll_deductions'`)
ok('the PF paid to the government clears payroll deductions payable (not a second expense)', n(line(J[0]?.lines, 'payroll_deductions').dr) === 1200
  && !line(J[0]?.lines, 'expenses').role && n(r.rows[0].s) === 0, JSON.stringify(J))
r = await receipt(20, TODAY)
ok('collecting on the old bill today still works (the bill only records the settlement)', !!r?.receipt_id, JSON.stringify(r))
r = await pg(`SELECT paid_amount::numeric p FROM invoices WHERE id = '${INV1}'`)
ok('...Shop A now owes ₹58', n(r.rows[0].p) === 60, JSON.stringify(r.rows))
const INV1_ITEM = (await pg(`SELECT id FROM invoice_items WHERE invoice_id = '${INV1}'`)).rows[0].id
const creditNote = (date, key) => one(`SELECT erp_create_credit_note('${S}', '${INV1}', '${j([{ invoice_item_id: INV1_ITEM, quantity: 0.5 }])}',
  'half the service not given', '${date}', TRUE, NULL, NULL, '${key}') AS r`)
r = await creditNote(LAST_END, 'cn-1')
ok('a credit note dated in the closed month is refused', /GL_CLOSED/.test(r?.error || ''), JSON.stringify(r))
r = await creditNote(TODAY, 'cn-2')
const CN = r?.credit_note_id
ok('a credit note today against the old bill works (₹59)', n(r?.total_amount) === -59, JSON.stringify(r))
await one(`SELECT erp_gl_sync('${S}') AS r`)
J = await journalOf('invoice', CN)
L = J[0]?.lines
ok('...posted today: Dr sales returns ₹50, CGST ₹4.50, SGST ₹4.50; Cr receivables ₹59 (Shop A)', J[0]?.dt === TODAY
  && n(line(L, 'sales_returns').dr) === 50 && n(line(L, 'output_cgst').dr) === 4.5 && n(line(L, 'output_sgst').dr) === 4.5
  && n(line(L, 'receivables').cr) === 59 && line(L, 'receivables').party === CA, JSON.stringify(J))
ok("...the old bill's posting is untouched", (await journalOf('invoice', INV1)).filter((x) => x.status === 'posted').every((x) => x.dt === LAST10), '')
const J1 = (await journalOf('invoice', INV1)).find((x) => x.status === 'posted')
const acc = async (role) => (await pg(`SELECT id FROM gl_accounts WHERE seller_id = '${S}' AND role = '${role}'`)).rows[0].id
const SALES = await acc('sales'), ROUND = await acc('round_off')
const corr = [{ account_id: SALES, debit: 1 }, { account_id: ROUND, credit: 1 }]
r = await one(`SELECT erp_gl_propose_correction('${S}', '${J1.id}', 'Re-class ₹1 of sales to round off', '${j(corr)}') AS r`)
const CORR = r?.correction_id
ok('propose a correction of the closed bill posting', r?.status === 'proposed', JSON.stringify(r))
r = await one(`SELECT erp_gl_propose_correction('${S}', '${J1.id}', 'Same again', '${j(corr)}') AS r`)
ok('F15.3: a repeated correction is refused', /already has a correction/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_gl_decide_correction('${S}', '${CORR}', TRUE, 'approved') AS r`)
const CJ = r?.journal_id
ok('approve: posted in this month', r?.status === 'approved' && !!CJ, JSON.stringify(r))
r = await pg(`SELECT corrects_journal_id = '${J1.id}' linked, journal_date::text dt FROM gl_journals WHERE id = '${CJ}'`)
ok('F15.3: the correction links to the original, dated in the open month', r.rows[0].linked === true && r.rows[0].dt === TODAY, JSON.stringify(r.rows))
r = await one(`SELECT erp_gl_decide_correction('${S}', '${CORR}', TRUE) AS r`)
ok('...approving again posts nothing more', r?.unchanged === true && r.journal_id === CJ, JSON.stringify(r))
r = await pg(`SELECT count(*) c FROM gl_journals WHERE source_type = 'correction' AND corrects_journal_id = '${J1.id}'`)
ok('...one correction entry only', n(r.rows[0].c) === 1, JSON.stringify(r.rows))
const J2 = (await journalOf('invoice', INV2))[0]
r = await one(`SELECT erp_gl_propose_correction('${S}', '${J2.id}', 'open month entry', '${j(corr)}') AS r`)
ok('an entry in an open month is fixed at the source, not corrected', /fix the document itself/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_gl_post_manual('${S}', '${LAST10}', 'late accrual', '${j(corr)}', 'man-1') AS r`)
ok('a manual journal in a closed month is refused', /GL_CLOSED/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_gl_post_manual('${S}', '${TODAY}', 'unbalanced', '${j([{ account_id: SALES, debit: 2 }, { account_id: ROUND, credit: 1 }])}', 'man-2') AS r`)
ok('an unbalanced manual journal is refused', /debits 2.00 and credits 1.00 differ/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_gl_post_manual('${S}', '${TODAY}', 'reclass', '${j(corr)}', 'man-3') AS r`)
ok('a balanced manual journal in an open month posts', !!r?.journal_id, JSON.stringify(r))

r = await one(`SELECT erp_gl_reopen_period('${S}', '${LAST}', 'x') AS r`)
ok('reopening needs a reason', /Say why/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_gl_reopen_period('${S}', '${LAST}', 'Missed a supplier bill') AS r`)
ok('F15.3: reopen last month', r?.status === 'open', JSON.stringify(r))
r = await bill([{ description: 'Late bill', quantity: 1, unit_price: 50, tax_rate: 0 }], LAST10, CB)
const INV3 = r?.invoice_id
ok('...now a bill dated last month can be added', !!INV3, JSON.stringify(r))
await one(`SELECT erp_gl_sync('${S}') AS r`)
await pg(`UPDATE gl_journals SET source_id = gen_random_uuid() WHERE source_type = 'invoice' AND source_id = '${INV3}'`)
r = await one(`SELECT erp_gl_close_period('${S}', '${LAST}') AS r`)
ok('F15.3: the reopened month needs reconciling again (a new problem blocks the close)', /GL_NOT_RECONCILED: 1 exception/.test(r?.error || ''), JSON.stringify(r))
await one(`SELECT erp_gl_explain_exception('${S}', (SELECT id FROM gl_exceptions WHERE kind = 'posting_repaired' AND ref_id IN (SELECT id FROM gl_journals WHERE reference = (SELECT invoice_number FROM invoices WHERE id = '${INV3}')) LIMIT 1), 'checked the late bill posting') AS r`)
r = await reconcile(LAST, LAST_END)
const still = r.exceptions.filter((x) => x.status === 'open' && x.blocking)
for (const x of still) await one(`SELECT erp_gl_explain_exception('${S}', '${x.id}', 'checked after reopening') AS r`)
r = await one(`SELECT erp_gl_close_period('${S}', '${LAST}', 'closed again') AS r`)
ok('...and closes again after review', r?.status === 'closed', JSON.stringify(r))
r = await pg(`SELECT string_agg(action, ',' ORDER BY created_at) a, (SELECT times_reopened FROM gl_periods WHERE seller_id = '${S}' AND period = '${LAST}') t FROM gl_period_events WHERE seller_id = '${S}'`)
ok('...the history: closed, reopened, closed', r.rows[0].a === 'closed,reopened,closed' && n(r.rows[0].t) === 1, JSON.stringify(r.rows))

// ---------------------------------------------------------------------------
// A seller with history starts the books from last month
// ---------------------------------------------------------------------------
const d2 = (await pg(`SELECT (date_trunc('month', erp_today_ist()::timestamp) - interval '3 months' + interval '4 days')::date::text a,
  (date_trunc('month', erp_today_ist()::timestamp) - interval '2 months' + interval '4 days')::date::text b,
  (date_trunc('month', erp_today_ist()::timestamp) - interval '1 month' - interval '1 day')::date::text lme`)).rows[0]
const CS2 = '20000000-0000-0000-0000-0000000000c2'
await pg(`INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CS2}', '${S2}', 'Shop Z', '9000000099')`)
for (const [dt, k] of [[d2.a, 'h-1'], [d2.b, 'h-2'], [LAST10, 'h-3']]) {
  await one(`SELECT erp_create_invoice(p_seller_id => '${S2}', p_customer_id => '${CS2}', p_invoice_date => '${dt}',
    p_lines => '${j([{ description: 'Old sale', quantity: 1, unit_price: 100, tax_rate: 0 }])}', p_request_id => '${k}') AS r`, S2)
}
await db.query(`SELECT set_config('erp.gl_sync_batch', '1', false)`)
r = await one(`SELECT erp_gl_sync('${S2}') AS r`, S2)
ok('a long history syncs in batches: 1 now, 2 more to go', n(r?.posted) === 1 && n(r?.more) === 2, JSON.stringify(r))
r = await one(`SELECT erp_gl_reconcile('${S2}', '${LAST}', '${LAST_END}') AS r`, S2)
ok('...reconcile says the books are still being brought up to date (and moves on by a batch)', r?.syncing === true && n(r.sync?.more) === 1
  && !r.exceptions, JSON.stringify(r))
await db.query(`SELECT set_config('erp.gl_sync_batch', '', false)`)
r = await one(`SELECT erp_gl_sync('${S2}') AS r`, S2)
ok('...the next sync finishes it', n(r?.posted) === 1 && !r.more, JSON.stringify(r))
r = await one(`SELECT erp_gl_close_period('${S2}', '${LAST}') AS r`, S2)
ok('closing last month first needs the earlier months closed, or the books started later', /GL_EARLIER_OPEN.*start the books/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_gl_start_books('${S2}', '${LAST}', 'Moving to DukaaOn books') AS r`, S2)
ok('...starting the books needs the mapping reviewed', /GL_MAPPING/.test(r?.error || ''), JSON.stringify(r))
await one(`SELECT erp_gl_review_mapping('${S2}', 'Babu') AS r`, S2)
// Stock entered before movements were kept: 20 on hand at ₹4, no movement behind it.
const PS2 = '10000000-0000-0000-0000-0000000000c2'
await pg(`INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${PS2}', '${S2}', 'Soap', 8, 0, 'pcs');
  INSERT INTO inventory_stock (seller_id, product_id, warehouse_id, quantity, reserved_quantity, average_cost)
  VALUES ('${S2}', '${PS2}', erp_ensure_default_warehouse('${S2}'), 20, 0, 4)`)
r = await one(`SELECT erp_gl_start_books('${S2}', '${LAST}', 'Moving to DukaaOn books') AS r`, S2)
ok('the books start from last month: the 2 months before are closed in one step', n(r?.months_closed) === 2, JSON.stringify(r))
ok('...the ₹80 of stock with no movement behind it comes in as opening stock', n(r?.opening_stock) === 80, JSON.stringify(r))
r = await pg(`SELECT journal_date::text d, (SELECT jsonb_object_agg(a.role, l.debit - l.credit) FROM gl_lines l JOIN gl_accounts a ON a.id = l.account_id WHERE l.journal_id = j.id) x
  FROM gl_journals j WHERE seller_id = '${S2}' AND source_type = 'opening'`)
ok('...Dr inventory ₹80, Cr opening balances ₹80, the day before the books start', r.rows.length === 1 && r.rows[0].d === d2.lme
  && n(r.rows[0].x.inventory) === 80 && n(r.rows[0].x.opening_balance) === -80, JSON.stringify(r.rows))
r = await one(`SELECT erp_gl_reconcile('${S2}', '${LAST}', '${LAST_END}') AS r`, S2)
ok('...so the inventory agrees with the stock', !r.exceptions.some((x) => x.kind === 'inventory_value'), JSON.stringify(r.exceptions.map((x) => x.kind)))
r = await pg(`SELECT count(*) c, bool_and(snapshot->>'books_start' = 'true') s FROM gl_periods WHERE seller_id = '${S2}' AND status = 'closed'`)
ok('...each kept with its trial balance', n(r.rows[0].c) === 2 && r.rows[0].s === true, JSON.stringify(r.rows))
r = await one(`SELECT erp_create_invoice(p_seller_id => '${S2}', p_customer_id => '${CS2}', p_invoice_date => '${d2.a}',
  p_lines => '${j([{ description: 'Forgotten', quantity: 1, unit_price: 5, tax_rate: 0 }])}', p_request_id => 'h-4') AS r`, S2)
ok('...and frozen like any closed month', /GL_CLOSED/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_gl_start_books('${S2}', '${THIS}', 'again') AS r`, S2)
ok('...the books start once', /GL_STARTED/.test(r?.error || ''), JSON.stringify(r))
r = await pg(`INSERT INTO expenses (seller_id, expense_number, expense_date, category, description, amount, tax_amount, payment_method, status)
  VALUES ('${S2}', 'OLD-1', ('${d2.a}'::date - 365), 'Misc', 'year typed wrong', 10, 0, 'cash', 'paid')`)
r = await as(S2, `INSERT INTO expenses (seller_id, expense_number, expense_date, category, description, amount, tax_amount, payment_method, status)
  VALUES ('${S2}', 'OLD-2', ('${d2.a}'::date - 365), 'Misc', 'year typed wrong', 10, 0, 'cash', 'paid')`)
ok('...a document dated before the books start is refused like a closed month', /GL_CLOSED/.test(r.error || ''), JSON.stringify(r))
await pg(`DELETE FROM expenses WHERE seller_id = '${S2}'`)
// A bill of a closed month changed behind the books' back: listed in the next month to close (last month).
const CS3 = '20000000-0000-0000-0000-0000000000c3'
await pg(`INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CS3}', '${S2}', 'Shop Y', '9000000098')`)
const OLDBILL = (await pg(`SELECT id FROM invoices WHERE seller_id = '${S2}' AND invoice_date = '${d2.b}'`)).rows[0].id
await pg(`UPDATE invoices SET customer_id = '${CS3}' WHERE id = '${OLDBILL}'`)
r = await one(`SELECT erp_gl_close_period('${S2}', '${LAST}', 'first close') AS r`, S2)
ok('a closed-month bill changed directly holds up the next month to close', /GL_NOT_RECONCILED: 1 exception/.test(r?.error || ''), JSON.stringify(r))
await one(`SELECT erp_gl_reconcile('${S2}', '${LAST}', '${LAST_END}') AS r`, S2)
const CAC = (await pg(`SELECT id, period::text p FROM gl_exceptions WHERE seller_id = '${S2}' AND kind = 'changed_after_close' AND status = 'open'`)).rows
ok('...listed in last month', CAC.length === 1 && CAC[0].p === LAST, JSON.stringify(CAC))
await one(`SELECT erp_gl_explain_exception('${S2}', '${CAC[0]?.id}', 'Customer corrected; balance moved by journal', 'Babu') AS r`, S2)
r = await one(`SELECT erp_gl_close_period('${S2}', '${LAST}', 'first close') AS r`, S2)
ok('...last month closes once it is explained', r?.status === 'closed', JSON.stringify(r))
r = await one(`SELECT erp_gl_reconcile('${S2}', '${THIS}', '${TODAY}') AS r`, S2)
ok('...and it does not move on to this month', !r.exceptions.some((x) => x.kind === 'changed_after_close'), JSON.stringify(r.exceptions))
r = await one(`SELECT erp_gl_reopen_period('${S2}', '${d2.b}', 'need to fix the old bill') AS r`, S2)
ok('months before the books start cannot be reopened', /GL_BEFORE_START|reopen the latest/.test(r?.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// Access
// ---------------------------------------------------------------------------
r = await one(`SELECT erp_gl_reconcile('${S}', '${THIS}', '${TODAY}') AS r`, S2)
ok("another seller cannot reconcile this seller's books", /Access denied/.test(r?.error || ''), JSON.stringify(r))
r = await as(S2, `SELECT count(*) c FROM gl_journals WHERE seller_id = '${S}'`)
ok('...nor read its journals', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S, `UPDATE gl_lines SET debit = debit + 1`)
ok('ledger lines cannot be edited directly', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_gl_post_source('${S}', 'invoice', '${INV1}')`)
ok('internal posting functions are not callable', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await pg(`BEGIN; INSERT INTO gl_journals (seller_id, journal_date, period, source_type, source_id) VALUES ('${S}', '${TODAY}', '${THIS}', 'manual', gen_random_uuid());
  INSERT INTO gl_lines (seller_id, journal_id, account_id, debit) SELECT '${S}', id, '${SALES}', 5 FROM gl_journals WHERE memo IS NULL AND source_type = 'manual' ORDER BY posted_at DESC LIMIT 1; COMMIT;`)
ok('an unbalanced journal cannot be saved even directly', /GL_UNBALANCED/.test(r.error || ''), JSON.stringify(r))
await pg('ROLLBACK')

// Deleting a seller's account takes its books with it (closed months included).
r = await pg(`DELETE FROM auth.users WHERE id = '${S2}'`)
ok("deleting a seller's account with closed months and books works", !r.error, JSON.stringify(r))
r = await pg(`SELECT (SELECT count(*) FROM gl_journals WHERE seller_id = '${S2}') + (SELECT count(*) FROM gl_source_deletions WHERE seller_id = '${S2}') c`)
ok('...nothing of its books is left', n(r.rows[0].c) === 0, JSON.stringify(r.rows))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
