// Tests for 20261228000000_supplier_claims.sql: claims from scheme shares, damaged
// batches and purchase shortages; decisions; credit / cash / replacement / write-off
// settlements; reversal; reopening; caps and isolation.
// Run: node scripts/db-tests/supplier_claims.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const R = '00000000-0000-0000-0000-0000000000cc'
const TEA = '10000000-0000-0000-0000-00000000000a'   // tracks batches
const SOAP = '10000000-0000-0000-0000-00000000000b'  // plain
const CA = '20000000-0000-0000-0000-00000000000a'
const SUP = '30000000-0000-0000-0000-00000000000a'
const SUP2 = '30000000-0000-0000-0000-00000000000b'
const SUP_S2 = '30000000-0000-0000-0000-0000000000b1'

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
const WH = `erp_ensure_default_warehouse('${S}')`
const saveClaim = (fields, lines, id = null, uid = S) =>
  as(uid, `SELECT erp_save_supplier_claim('${S}', ${id ? `'${id}'` : 'NULL'}, '${j(fields)}', '${j(lines)}', 'save-${++req}') AS r`)
const submit = (id, ref = null) => as(S, `SELECT erp_submit_supplier_claim('${S}', '${id}', ${ref ? `'${ref}'` : 'NULL'}) AS r`)
const decide = (id, lines, note = null) => as(S, `SELECT erp_record_claim_decision('${S}', '${id}', '${j(lines)}', NULL, ${note ? `'${note}'` : 'NULL'}) AS r`)
const settle = (id, kind, amount, details = {}, key = `set-${++req}`) =>
  as(S, `SELECT erp_record_claim_settlement('${S}', '${id}', '${kind}', ${amount ?? 'NULL'}, '${j(details)}', '${key}') AS r`)
const claim = async (id) => (await pg(`SELECT * FROM supplier_claims WHERE id = '${id}'`)).rows[0]
const lineOf = async (id) => (await pg(`SELECT * FROM supplier_claim_lines WHERE claim_id = '${id}' ORDER BY sort_order`)).rows
const avail = async (pid) => n((await pg(`SELECT stock_available FROM products WHERE id = '${pid}'`)).rows[0].stock_available)

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002'),('${R}','9000000003');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller'),('${R}','9000000003','retailer');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES
    ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${TEA}','${S}','Tea',100,0,'pcs'),('${SOAP}','${S}','Soap',40,0,'pcs');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CA}','${S}','Shop A','9000000011');
  INSERT INTO suppliers (id, seller_id, name) VALUES ('${SUP}','${S}','Tea Co'),('${SUP2}','${S}','Soap Co'),('${SUP_S2}','${S2}','Other Co');
`)
ok('fixtures', !r.error, r.error)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${TEA}', ${WH}, 'in', 40, 60) AS r`)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${SOAP}', ${WH}, 'in', 40, 20) AS r`)

// ---------------------------------------------------------------------------
// F05.1: submit ₹500, approve ₹400, dispute ₹100, apply ₹250 credit twice
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_supplier_id => '${SUP}', p_invoice_type => 'purchase',
  p_lines => '${j([{ description: 'Tea purchase', quantity: 1, unit_price: 1000, tax_rate: 0 }])}', p_request_id => 'pb-1') AS r`)
const BILL = r.rows?.[0]?.r?.invoice_id
ok('a ₹1000 purchase bill from Tea Co', !r.error && !!BILL, JSON.stringify(r))
const bal = async () => n((await pg(`SELECT balance_amount FROM invoices WHERE id = '${BILL}'`)).rows[0].balance_amount)

r = await saveClaim({ supplier_id: SUP, reason: 'rate_difference', deadline: '2099-01-31', preferred_settlement: 'credit', assigned_to: 'Ravi' },
  [{ source_type: 'manual', description: 'Rate difference on October bills', amount: 500 }])
const C1 = r.rows?.[0]?.r?.claim_id
ok('draft claim for ₹500', !r.error && /^CLM-/.test(r.rows[0].r.claim_number), JSON.stringify(r))
r = await settle(C1, 'cash', 10)
ok('a draft cannot be settled', /Submit the claim/.test(r.error || ''), JSON.stringify(r))
r = await submit(C1, 'TC/CL/77')
ok('submit', r.rows?.[0]?.r?.status === 'submitted', JSON.stringify(r))
r = await saveClaim({ supplier_id: SUP, reason: 'other' }, [{ description: 'x', amount: 1 }], C1)
ok('a submitted claim cannot be edited', /Only a draft claim/.test(r.error || ''), JSON.stringify(r))
r = await settle(C1, 'credit', 100)
ok('nothing can be recovered before approval', /only ₹0\.00 approved/.test(r.error || ''), JSON.stringify(r))
const L1 = (await lineOf(C1))[0].id
r = await decide(C1, [{ line_id: L1, approved: 400, disputed: 150 }])
ok('approved + disputed above the claim is refused', /add up to more than/.test(r.error || ''), JSON.stringify(r))
r = await decide(C1, [{ line_id: L1, approved: 400, disputed: 100 }], 'Supplier accepts 400')
ok('approve ₹400, dispute ₹100', r.rows?.[0]?.r?.status === 'disputed', JSON.stringify(r))
r = await settle(C1, 'credit', 250, { purchase_invoice_id: BILL, reference: 'TC-CN-12' }, 'credit-250')
const SET1 = r.rows?.[0]?.r?.settlement_id
ok('apply ₹250 credit to the purchase bill', !r.error && !!r.rows[0].r.payment_id, JSON.stringify(r))
r = await settle(C1, 'credit', 250, { purchase_invoice_id: BILL, reference: 'TC-CN-12' }, 'credit-250')
ok('...the same request again replays it', r.rows?.[0]?.r?.idempotent_replay === true && r.rows[0].r.settlement_id === SET1, JSON.stringify(r))
let c = await claim(C1)
ok('F05.1: ₹150 approved and unrecovered, ₹100 still disputed', n(c.approved_amount) - n(c.recovered_amount) - n(c.written_off_amount) === 150 && n(c.disputed_amount) === 100, JSON.stringify(c))
r = await pg(`SELECT count(*) c, sum(amount)::numeric s FROM payments WHERE invoice_id = '${BILL}' AND status <> 'cancelled'`)
ok('...only one ₹250 adjustment exists, and the bill owes ₹750', n(r.rows[0].c) === 1 && n(r.rows[0].s) === 250 && (await bal()) === 750, JSON.stringify({ r: r.rows, bal: await bal() }))
r = await pg(`SELECT payment_type, payment_method FROM payments WHERE invoice_id = '${BILL}'`)
ok('...recorded as a supplier credit, not cash', r.rows[0].payment_type === 'made' && r.rows[0].payment_method === 'supplier_credit', JSON.stringify(r.rows))
r = await settle(C1, 'cash', 200)
ok('more than the approved remainder is refused', /only ₹150\.00 approved/.test(r.error || ''), JSON.stringify(r))
r = await decide(C1, [{ line_id: L1, approved: 200, disputed: 100 }])
ok('approval cannot drop below what is already settled', /already settled/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_cancel_supplier_claim('${S}', '${C1}', 'changed mind') AS r`)
ok('a claim with settlements cannot be withdrawn', /Reverse them/.test(r.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// F05.3: reverse the credit; reopen a rejected claim with new evidence
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_reverse_claim_settlement('${S}', '${SET1}', 'wrong bill') AS r`)
ok('reverse the ₹250 credit', r.rows?.[0]?.r?.status === 'reversed', JSON.stringify(r))
r = await as(S, `SELECT erp_reverse_claim_settlement('${S}', '${SET1}', 'wrong bill') AS r`)
ok('...reversing again changes nothing', r.rows?.[0]?.r?.unchanged === true, JSON.stringify(r))
c = await claim(C1)
ok('F05.3: the bill and the claim reopen exactly once', (await bal()) === 1000 && n(c.recovered_amount) === 0 && n(c.approved_amount) === 400, JSON.stringify({ bal: await bal(), c }))
r = await decide(C1, [{ line_id: L1, approved: 400, disputed: 0, rejected: 100 }], 'Supplier refuses the last 100')
ok('the disputed ₹100 is rejected', r.rows?.[0]?.r?.status === 'approved', JSON.stringify(r))
r = await settle(C1, 'cash', 300, { method: 'upi', reference: 'UTR123' })
r = await settle(C1, 'write_off', 100, { note: 'not worth chasing' })
c = await claim(C1)
ok('₹300 cash + ₹100 written off settle the approved ₹400', c.status === 'settled' && n(c.recovered_amount) === 300 && n(c.written_off_amount) === 100, JSON.stringify(c))
r = await as(S, `SELECT erp_reopen_supplier_claim('${S}', '${C1}', 'Found the signed rate agreement') AS r`)
ok('reopen the rejected ₹100 with new evidence', r.rows?.[0]?.r?.status === 'submitted', JSON.stringify(r))
r = await pg(`SELECT kind FROM supplier_claim_events WHERE claim_id = '${C1}' ORDER BY created_at, kind`)
const kinds = r.rows.map((x) => x.kind)
ok('...earlier decisions, the reversal and the evidence stay in the history', ['created', 'submitted', 'decision', 'settlement', 'reversal', 'reopened'].every((k) => kinds.includes(k)) && kinds.filter((k) => k === 'decision').length === 2, JSON.stringify(kinds))
r = await pg(`SELECT evidence FROM supplier_claims WHERE id = '${C1}'`)
ok('...and the evidence is kept on the claim', /signed rate agreement/.test(r.rows[0].evidence || ''), JSON.stringify(r.rows))
r = await pg(`SELECT count(*) c FROM supplier_claim_events WHERE claim_id = '${C1}' AND actor IS NULL`)
ok('every event records who did it', n(r.rows[0].c) === 0, JSON.stringify(r.rows))

// ---------------------------------------------------------------------------
// F05.2: three damaged units of a batch; two good replacements
// ---------------------------------------------------------------------------
await as(S, `SELECT erp_set_batch_tracking('${S}', '${TEA}', true, 0) AS r`)
r = await as(S, `SELECT erp_receive_batch('${S}', '${TEA}', ${WH}, 'T1', 5, '2099-06-30', NULL, 60, NULL, '${SUP}', NULL, 'rb-1') AS r`)
const LOT = r.rows?.[0]?.r?.lot_id
ok('receive batch T1 (5 units) from Tea Co', !r.error && !!LOT, JSON.stringify(r))
await as(S, `SELECT erp_set_lot_status('${S}', '${LOT}', 'quarantined', 'cartons crushed') AS r`)
const beforeAvail = await avail(TEA)
r = await as(S, `SELECT * FROM erp_supplier_claim_entitlements('${S}', '${SUP}')`)
const ent = (r.rows || []).find((x) => x.source_type === 'lot' && x.source_id === LOT)
ok('the held batch shows as claimable: 5 units', !!ent && n(ent.remaining_units) === 5 && ent.suggested_reason === 'damaged', JSON.stringify(r))
r = await saveClaim({ supplier_id: SUP2, reason: 'damaged' }, [{ source_type: 'lot', source_id: LOT, quantity: 3, amount: 180 }])
ok("a batch cannot be claimed from another supplier", /belongs to another supplier/.test(r.error || ''), JSON.stringify(r))
r = await saveClaim({ supplier_id: SUP, reason: 'damaged' }, [{ source_type: 'lot', source_id: LOT, quantity: 6, amount: 360 }])
ok('more units than the batch received are refused', /allows 5(\.0+)? units/.test(r.error || ''), JSON.stringify(r))
r = await saveClaim({ supplier_id: SUP, reason: 'damaged', preferred_settlement: 'replacement' }, [{ source_type: 'lot', source_id: LOT, quantity: 3, amount: 180 }])
const C2 = r.rows?.[0]?.r?.claim_id
ok('claim 3 damaged units (₹180)', !r.error && !!C2, JSON.stringify(r))
r = await saveClaim({ supplier_id: SUP, reason: 'damaged' }, [{ source_type: 'lot', source_id: LOT, quantity: 3, amount: 180 }])
ok('a second claim on the same batch is capped at the 2 units left', /at most 2(\.0+)? more/.test(r.error || ''), JSON.stringify(r))
await submit(C2)
const L2 = (await lineOf(C2))[0].id
await decide(C2, [{ line_id: L2, approved: 180 }])
r = await settle(C2, 'replacement', null, { line_id: L2, received_quantity: 3, accepted_quantity: 2 })
ok('a tracked product needs the replacement batch number', /enter the batch number/.test(r.error || ''), JSON.stringify(r))
r = await settle(C2, 'replacement', null, { line_id: L2, received_quantity: 3, accepted_quantity: 2, batch_number: 'T1R', expiry_date: '2099-12-31' })
ok('3 replacements arrive, 2 pass inspection', !r.error && n(r.rows[0].r.amount) === 120, JSON.stringify(r))
ok('F05.2: only the 2 good units become available', (await avail(TEA)) === beforeAvail + 2, JSON.stringify({ beforeAvail, now: await avail(TEA) }))
let ln = (await lineOf(C2))[0]
c = await claim(C2)
ok('...one unit remains unresolved (₹60 approved, not recovered)', n(ln.replaced_quantity) === 2 && n(c.approved_amount) - n(c.recovered_amount) === 60 && c.status === 'approved', JSON.stringify({ ln, c }))
r = await pg(`SELECT status FROM inventory_lots WHERE id = '${LOT}'`)
ok('...and the damaged batch stays blocked', r.rows[0].status === 'quarantined', JSON.stringify(r.rows))
r = await settle(C2, 'replacement', null, { line_id: L2, received_quantity: 2, accepted_quantity: 2, batch_number: 'T1R' })
ok('more replacements than units still owed are refused', /only 1(\.0+)? units/.test(r.error || ''), JSON.stringify(r))
const REPL = (await pg(`SELECT id FROM supplier_claim_settlements WHERE claim_id = '${C2}' AND kind = 'replacement'`)).rows[0].id
r = await as(S, `SELECT erp_reverse_claim_settlement('${S}', '${REPL}', 'supplier took them back') AS r`)
ok('reversing the replacement takes the 2 units back out', !r.error && (await avail(TEA)) === beforeAvail && n((await lineOf(C2))[0].replaced_quantity) === 0, JSON.stringify({ r, a: await avail(TEA) }))

// ---------------------------------------------------------------------------
// Scheme share
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_save_scheme('${S}', '${j({ name: 'Soap 10+1', kind: 'free_goods', buy_quantity: 10, free_quantity: 1, sponsor_supplier_id: SUP2, sponsor_value: 15 })}', '${j([SOAP])}', '[]', NULL) AS r`)
const SCH = r.rows?.[0]?.r?.scheme_id
await as(S, `SELECT erp_set_scheme_status('${S}', '${SCH}', 'active') AS r`)
r = await as(S, `SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${CA}', p_lines => '${j([
  { product_id: SOAP, quantity: 20, unit_price: 40, scheme_id: SCH }, { product_id: SOAP, quantity: 2, unit_price: 0, scheme_id: SCH, scheme_role: 'reward' }])}', p_request_id => 'inv-s1') AS r`)
ok('a bill with 2 free soaps (Soap Co pays ₹15 each)', !r.error, JSON.stringify(r))
r = await as(S, `SELECT * FROM erp_supplier_claim_entitlements('${S}', '${SUP2}') WHERE source_type = 'scheme'`)
ok('the scheme share shows ₹30 to claim', n(r.rows?.[0]?.remaining_amount) === 30, JSON.stringify(r))
r = await saveClaim({ supplier_id: SUP2, reason: 'scheme' }, [{ source_type: 'scheme', source_id: SCH, amount: 40 }])
ok('more than the share is refused', /allows ₹30/.test(r.error || ''), JSON.stringify(r))
r = await saveClaim({ supplier_id: SUP2, reason: 'scheme' }, [{ source_type: 'scheme', source_id: SCH, amount: 30 }])
const C3 = r.rows?.[0]?.r?.claim_id
ok('claim the ₹30 share', !r.error, JSON.stringify(r))
r = await as(S, `SELECT * FROM erp_supplier_claim_entitlements('${S}', '${SUP2}') WHERE source_type = 'scheme'`)
ok('...after which nothing is left to claim on it', (r.rows || []).length === 0, JSON.stringify(r))
r = await as(S, `SELECT erp_cancel_supplier_claim('${S}', '${C3}', NULL) AS r`)
ok('withdrawing the draft frees the share again', r.rows?.[0]?.r?.status === 'cancelled'
  && n((await as(S, `SELECT * FROM erp_supplier_claim_entitlements('${S}', '${SUP2}') WHERE source_type = 'scheme'`)).rows?.[0]?.remaining_amount) === 30)

// ---------------------------------------------------------------------------
// Purchase shortage
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_save_purchase_order(p_seller_id => '${S}', p_supplier_id => '${SUP2}', p_lines => '${j([{ product_id: SOAP, quantity: 10, unit_price: 20 }])}') AS r`)
const PO = r.rows?.[0]?.r?.purchase_order_id
const PI = (await pg(`SELECT id FROM purchase_order_items WHERE purchase_order_id = '${PO}'`)).rows[0].id
const receive = (q, key) => as(S, `SELECT erp_receive_purchase_order('${S}', '${PO}', '${j([{ item_id: PI, quantity: q }])}', NULL, '${key}') AS r`)
r = await receive(6, 'grn-1')
ok('receive 6 of 10', r.rows?.[0]?.r?.status === 'partially_received', JSON.stringify(r))
r = await as(S, `SELECT * FROM erp_supplier_claim_entitlements('${S}', '${SUP2}') WHERE source_type = 'po_item'`)
ok('the shortage of 4 (₹80) shows as claimable', n(r.rows?.[0]?.remaining_units) === 4 && n(r.rows[0].remaining_amount) === 80, JSON.stringify(r))
r = await saveClaim({ supplier_id: SUP2, reason: 'shortage' }, [{ source_type: 'po_item', source_id: PI, quantity: 4, amount: 80 }])
const C4 = r.rows?.[0]?.r?.claim_id
ok('claim the 4 short units', !r.error, JSON.stringify(r))
r = await pg(`SELECT status FROM purchase_orders WHERE id = '${PO}'`)
ok('...the purchase order is complete (received or claimed short)', r.rows[0].status === 'received', JSON.stringify(r.rows))
r = await receive(1, 'grn-2')
ok('...and cannot receive the claimed units', /cannot receive goods|only 0/.test(r.error || ''), JSON.stringify(r))
await as(S, `SELECT erp_cancel_supplier_claim('${S}', '${C4}', NULL) AS r`)
r = await pg(`SELECT status FROM purchase_orders WHERE id = '${PO}'`)
ok('withdrawing the claim reopens the purchase order', r.rows[0].status === 'partially_received', JSON.stringify(r.rows))
r = await receive(4, 'grn-3')
ok('...which can then receive the rest', r.rows?.[0]?.r?.status === 'received', JSON.stringify(r))

// ---------------------------------------------------------------------------
// Isolation
// ---------------------------------------------------------------------------
r = await as(S2, `SELECT count(*) c FROM supplier_claims`)
ok('another seller sees no claims', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S2, `SELECT erp_submit_supplier_claim('${S}', '${C1}') AS r`)
ok("another seller cannot act on this seller's claim", !!r.error, JSON.stringify(r))
r = await as(S2, `SELECT erp_save_supplier_claim('${S2}', NULL, '${j({ supplier_id: SUP_S2, reason: 'damaged' })}', '${j([{ source_type: 'lot', source_id: LOT, quantity: 1, amount: 1 }])}') AS r`)
ok("another seller cannot claim this seller's batch", /cannot claim/.test(r.error || ''), JSON.stringify(r))
r = await as(R, `SELECT count(*) c FROM supplier_claim_lines`)
ok('a retailer reads nothing', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S, `UPDATE supplier_claims SET recovered_amount = 999`)
ok('direct edits are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_claim_recompute('${C1}') AS r`)
ok('internal helpers cannot be called by a seller', /permission denied/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
