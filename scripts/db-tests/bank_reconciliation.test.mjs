// Tests for 20261229000000_bank_reconciliation.sql: statement import and duplicates,
// matching (group, split, fee), suggestions, unmatch / rematch, close, reopen, balances.
// Run: node scripts/db-tests/bank_reconciliation.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const CA = '20000000-0000-0000-0000-00000000000a'
const CB = '20000000-0000-0000-0000-00000000000b'
const SUP = '30000000-0000-0000-0000-00000000000a'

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
const one = async (sql, uid = S) => { const r = await as(uid, sql); return r.error ? { error: r.error } : r.rows[0]?.r }

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES
    ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CA}','${S}','Shop A','9000000011'),('${CB}','${S}','Shop B','9000000012');
  INSERT INTO suppliers (id, seller_id, name) VALUES ('${SUP}','${S}','Tea Co');
`)
ok('fixtures', !r.error, r.error)
const bill = async (customer, amount, type = 'sales') => (await one(`SELECT erp_create_invoice(p_seller_id => '${S}',
  ${type === 'sales' ? `p_customer_id => '${customer}'` : `p_supplier_id => '${customer}', p_invoice_type => 'purchase'`},
  p_lines => '${j([{ description: 'Goods', quantity: 1, unit_price: amount, tax_rate: 0 }])}', p_request_id => 'inv-${++req}') AS r`)).invoice_id
const pay = async (inv, amount, method = 'bank_transfer', ref = null, date = '2026-12-11') => (await one(`SELECT erp_record_payment('${S}', '${inv}', ${amount}, '${method}', '${date}',
  ${ref ? `'${ref}'` : 'NULL'}, NULL, NULL, 'pay-${++req}') AS r`)).payment_id
const B400 = await bill(CA, 400), B250 = await bill(CB, 250), B1000 = await bill(CA, 1000), B980a = await bill(CA, 980), B980b = await bill(CB, 980)
const P400 = await pay(B400, 400), P250 = await pay(B250, 250), P1000 = await pay(B1000, 1000, 'upi')
const P980a = await pay(B980a, 980, 'upi'), P980b = await pay(B980b, 980, 'upi')
const PB = await bill(SUP, 100, 'purchase')
const PMADE = await pay(PB, 100, 'cheque', 'CHQ1001')
ok('bills and payments in the books', [P400, P250, P1000, P980a, P980b, PMADE].every(Boolean))

r = await one(`SELECT erp_save_bank_account('${S}', NULL, 'Current account', 'HDFC Bank', '4321', 'HDFC0001234') AS r`)
const ACC = r?.bank_account_id
ok('add a bank account', !!ACC, JSON.stringify(r))
r = await one(`SELECT erp_save_bank_account('${S}', NULL, ' current ACCOUNT ', NULL, NULL, NULL) AS r`)
ok('two accounts with the same name are refused', /already have a bank account/.test(r?.error || ''), JSON.stringify(r))

const rows1 = [
  { line_no: 1, date: '2026-12-10', description: 'NEFT CR SHOP A AND B', reference: 'UTR650', amount: 650, balance: 5650 },
  { line_no: 2, date: '2026-12-11', description: 'CHQ 1001 TEA CO', reference: 'CHQ1001', amount: -100, balance: 5550 },
  { line_no: 3, date: '2026-12-12', description: 'UPI SETTLEMENT', reference: null, amount: 980, balance: 6530 },
]
const importStmt = (rows, meta) => one(`SELECT erp_import_bank_statement('${S}', '${ACC}', '${j(meta)}', '${j(rows)}', 'imp-${++req}') AS r`)
r = await importStmt(rows1, { file_name: 'dec.csv', file_hash: 'hash-dec' })
const ST = r?.statement_id
ok('import 3 rows; opening ₹5000 and closing ₹6530 come from the balances', r?.imported === 3 && !!ST, JSON.stringify(r))
r = await pg(`SELECT opening_balance::numeric o, closing_balance::numeric c, period_from::text f, period_to::text t FROM bank_statements WHERE id = '${ST}'`)
ok('...balances and period stored', n(r.rows[0].o) === 5000 && n(r.rows[0].c) === 6530 && r.rows[0].f === '2026-12-10' && r.rows[0].t === '2026-12-12', JSON.stringify(r.rows))
r = await importStmt(rows1, { file_name: 'dec.csv', file_hash: 'hash-dec' })
ok('F13.1: the same file again is refused', /already imported/.test(r?.error || ''), JSON.stringify(r))
r = await importStmt(rows1, { file_name: 'dec (copy).csv', file_hash: 'hash-dec-2' })
const ST_DUP = r?.statement_id
ok('...a re-saved copy imports only the row without a bank reference, flagged', r?.imported === 1 && r.skipped_duplicates === 2 && r.possible_duplicates === 1, JSON.stringify(r))
const lineId = async (st, no) => (await pg(`SELECT id FROM bank_statement_lines WHERE statement_id = '${st}' AND line_no = ${no}`)).rows[0]?.id
const L1 = await lineId(ST, 1), L2 = await lineId(ST, 2), L3 = await lineId(ST, 3)
const DUP = await lineId(ST_DUP, 3)
r = await one(`SELECT erp_review_bank_line('${S}', '${DUP}', 'excluded', 'same row as dec.csv') AS r`)
ok('the duplicate row is excluded', r?.review === 'excluded', JSON.stringify(r))
r = await one(`SELECT erp_bank_statement_summary('${S}', '${ST_DUP}') AS r`)
ok('...and no longer counts in that statement', n(r.money_in) === 0 && n(r.possible_duplicates) === 0, JSON.stringify(r))

// ---------------------------------------------------------------------------
// F13.1: one ₹650 deposit = ₹400 + ₹250 receipts
// ---------------------------------------------------------------------------
const countBooks = async () => (await pg(`SELECT (SELECT count(*) FROM invoices) i, (SELECT count(*) FROM payments) p, (SELECT count(*) FROM customer_receipts) rc`)).rows[0]
const booksBefore = await countBooks()
const match = (lines, entries, fee = 0, key = `m-${++req}`) =>
  one(`SELECT erp_match_bank_lines('${S}', '${j(lines)}', '${j(entries)}', ${fee}, NULL, '${key}') AS r`)
r = await match([{ line_id: L1 }], [{ type: 'payment', id: P400 }])
ok('₹650 against ₹400 alone is refused (difference)', /the bank shows ₹650/.test(r?.error || ''), JSON.stringify(r))
r = await match([{ line_id: L1 }], [])
ok('a bank line cannot be matched to nothing (no new income)', /cannot create new income/.test(r?.error || ''), JSON.stringify(r))
r = await match([{ line_id: L1 }], [{ type: 'payment', id: P400 }, { type: 'payment', id: P250 }])
const G1 = r?.group_id
ok('match the deposit to both receipts', !!G1, JSON.stringify(r))
r = await match([{ line_id: L1 }], [{ type: 'payment', id: P400 }, { type: 'payment', id: P250 }])
ok('...the deposit cannot be matched again', /left to match/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_unmatch_bank_group('${S}', '${G1}', '') AS r`)
ok('undoing needs a reason', /reason/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_unmatch_bank_group('${S}', '${G1}', 'wrong receipts') AS r`)
ok('unmatch', r?.status === 'unmatched', JSON.stringify(r))
r = await match([{ line_id: L1 }], [{ type: 'payment', id: P400 }, { type: 'payment', id: P250 }])
ok('rematch', !!r?.group_id, JSON.stringify(r))
r = await pg(`SELECT count(*) c FROM bank_match_items i JOIN bank_match_groups g ON g.id = i.group_id WHERE i.line_id IS NULL AND g.status = 'active' AND g.statement_id = '${ST}'`)
const remaining = n((await pg(`SELECT amount - erp_bank_line_matched(id) x FROM bank_statement_lines WHERE id = '${L1}'`)).rows[0].x)
ok('F13.1: one deposit, two allocations, nothing left', n(r.rows[0].c) === 2 && remaining === 0, JSON.stringify({ r: r.rows, remaining }))
ok('...and no new sale or receipt', JSON.stringify(await countBooks()) === JSON.stringify(booksBefore), JSON.stringify({ booksBefore, now: await countBooks() }))

// Split: one book entry across two bank lines is allowed, never beyond its amount.
r = await as(S, `SELECT * FROM erp_bank_suggestions('${S}', '${ST}') WHERE line_id = '${L2}'`)
ok('the cheque whose number is in the bank text is a sure suggestion', r.rows?.length === 1 && r.rows[0].kind === 'reference' && r.rows[0].sure === true && r.rows[0].book_id === PMADE, JSON.stringify(r))
r = await match([{ line_id: L2 }], [{ type: 'payment', id: PMADE }])
ok('the ₹100 cheque out matches the supplier payment', !!r?.group_id, JSON.stringify(r))

// ---------------------------------------------------------------------------
// F13.2: ₹1,000 settled as ₹980 with a ₹20 fee; two ₹980 candidates
// ---------------------------------------------------------------------------
r = await as(S, `SELECT * FROM erp_bank_suggestions('${S}', '${ST}') WHERE line_id = '${L3}'`)
const sug = r.rows || []
ok('F13.2: two ₹980 candidates are offered, neither as sure', sug.length === 2 && sug.every((s) => !s.sure && s.kind === 'amount_date'), JSON.stringify(sug))
r = await match([{ line_id: L3 }], [{ type: 'payment', id: P1000 }])
ok('₹980 against ₹1000 without the fee is refused', /Enter the bank charge/.test(r?.error || ''), JSON.stringify(r))
r = await match([{ line_id: L3 }], [{ type: 'payment', id: P1000 }], 20, 'fee-1')
const G3 = r?.group_id
ok('match ₹980 = ₹1000 less a ₹20 bank charge', !!G3 && !!r.fee_expense_id, JSON.stringify(r))
r = await match([{ line_id: L3 }], [{ type: 'payment', id: P1000 }], 20, 'fee-1')
ok('...retrying replays it', r?.idempotent_replay === true && r.group_id === G3, JSON.stringify(r))
r = await pg(`SELECT count(*) c, sum(amount)::numeric s FROM expenses WHERE category = 'Bank charges'`)
ok('...the ₹20 charge is recorded once, as a paid expense', n(r.rows[0].c) === 1 && n(r.rows[0].s) === 20, JSON.stringify(r.rows))
r = await as(S, `SELECT * FROM erp_bank_open_book_entries('${S}') WHERE book_id = '${P1000}'`)
ok('...and the ₹1000 receipt is settled gross', (r.rows || []).length === 0, JSON.stringify(r))
r = await as(S, `SELECT book_id FROM erp_bank_open_book_entries('${S}') WHERE book_type = 'expense'`)
ok('the charge does not show as a book entry waiting for the bank', (r.rows || []).length === 0, JSON.stringify(r))

// ---------------------------------------------------------------------------
// Close, lock, reopen
// ---------------------------------------------------------------------------
r = await one(`SELECT erp_bank_statement_summary('${S}', '${ST}') AS r`)
ok('the statement adds up: 5000 + 650 + 980 - 100 = 6530', n(r.expected_closing) === 6530 && n(r.difference) === 0 && n(r.unmatched) === 0, JSON.stringify(r))
r = await one(`SELECT erp_close_bank_statement('${S}', '${ST}', 'December done') AS r`)
ok('close it', r?.status === 'closed', JSON.stringify(r))
r = await one(`SELECT erp_unmatch_bank_group('${S}', '${G3}', 'oops') AS r`)
ok('a closed statement is locked', /statement is closed/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_reopen_bank_statement('${S}', '${ST}', 'fee was wrong') AS r`)
ok('reopen (recorded)', r?.status === 'open', JSON.stringify(r))
r = await one(`SELECT erp_unmatch_bank_group('${S}', '${G3}', 'fee was wrong') AS r`)
r = await pg(`SELECT count(*) c FROM expenses WHERE category = 'Bank charges'`)
ok('undoing the fee match removes its charge', n(r.rows[0].c) === 0, JSON.stringify(r.rows))
r = await pg(`SELECT kind FROM bank_recon_events WHERE statement_id = '${ST}' ORDER BY created_at`)
ok('the history keeps import, matches, unmatches, close and reopen', ['imported', 'matched', 'unmatched', 'closed', 'reopened'].every((k) => r.rows.some((x) => x.kind === k)), JSON.stringify(r.rows))

// ---------------------------------------------------------------------------
// F13.3: opening 5000, +650, -100, statement says 5551
// ---------------------------------------------------------------------------
r = await importStmt([
  { line_no: 1, date: '2027-01-05', description: 'DEPOSIT', reference: 'DEP-J1', amount: 650 },
  { line_no: 2, date: '2027-01-06', description: 'ATM', reference: 'ATM-J2', amount: -100 },
], { file_name: 'jan.csv', file_hash: 'hash-jan', opening_balance: 5000, closing_balance: 5551 })
const ST3 = r?.statement_id
r = await one(`SELECT erp_bank_statement_summary('${S}', '${ST3}') AS r`)
ok('F13.3: expected ₹5550, ₹1 difference', n(r.expected_closing) === 5550 && n(r.difference) === 1, JSON.stringify(r))
const J1 = await lineId(ST3, 1), J2 = await lineId(ST3, 2)
r = await one(`SELECT erp_review_bank_line('${S}', '${J1}', 'outstanding', 'deposit of a cash sale not billed yet') AS r`)
ok('approving an outstanding line needs a next review date', /look at it again/.test(r?.error || ''), JSON.stringify(r))
await one(`SELECT erp_review_bank_line('${S}', '${J1}', 'outstanding', 'deposit of a cash sale not billed yet', '2099-01-31') AS r`)
await one(`SELECT erp_review_bank_line('${S}', '${J2}', 'outstanding', 'ATM cash for petty expenses', '2099-01-31') AS r`)
r = await one(`SELECT erp_close_bank_statement('${S}', '${ST3}') AS r`)
ok('...the ₹1 difference blocks closing', /difference ₹1/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_update_bank_statement('${S}', '${ST3}', NULL, 5550, 'misread the closing balance') AS r`)
r = await one(`SELECT erp_close_bank_statement('${S}', '${ST3}') AS r`)
ok('...corrected with a reason, it closes', r?.status === 'closed', JSON.stringify(r))

// ---------------------------------------------------------------------------
// Guards
// ---------------------------------------------------------------------------
r = await match([{ line_id: L3, amount: -980 }], [{ type: 'payment', id: P980a }])
ok('a line cannot be used with the wrong sign', /left to match/.test(r?.error || ''), JSON.stringify(r))
r = await match([{ line_id: L3, amount: 500 }], [{ type: 'payment', id: P980a, amount: 500 }])
ok('part of a line against part of a receipt (split)', !!r?.group_id, JSON.stringify(r))
r = await match([{ line_id: L3 }], [{ type: 'payment', id: P980b, amount: 480 }])
ok('...the rest of the line against another receipt', !!r?.group_id, JSON.stringify(r))
r = await as(S, `SELECT remaining::numeric x FROM erp_bank_open_book_entries('${S}') WHERE book_id IN ('${P980a}', '${P980b}') ORDER BY 1`)
ok('...each receipt keeps what is left (₹480 and ₹500)', JSON.stringify((r.rows || []).map((x) => n(x.x))) === '[480,500]', JSON.stringify(r))
await pg(`UPDATE payments SET payment_method = 'supplier_credit' WHERE id = '${PMADE}'`)
r = await as(S, `SELECT count(*) c FROM erp_bank_open_book_entries('${S}') WHERE book_id = '${PMADE}'`)
ok('supplier credits (no money moved) are not bank entries', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S2, `SELECT count(*) c FROM bank_statement_lines`)
ok('another seller sees no bank lines', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S2, `SELECT erp_match_bank_lines('${S2}', '${j([{ line_id: L3 }])}', '${j([{ type: 'payment', id: P980a }])}') AS r`)
ok("another seller cannot match this seller's lines", /not found/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE bank_statement_lines SET amount = 1`)
ok('direct edits are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT * FROM erp_bank_book_rows('${S}')`)
ok('internal helpers cannot be called by a seller', /permission denied/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
