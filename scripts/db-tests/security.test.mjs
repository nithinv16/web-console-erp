// Functional tests for 20261031000000 + 20261031000001, run against the full migration
// chain in PGlite. Requests are simulated the way PostgREST runs them: SET ROLE
// authenticated plus request.jwt.claim(s) settings.
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })

const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const R = '00000000-0000-0000-0000-0000000000cc'

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name) } else { fail++; console.log('FAIL', name, extra) }
}

async function as(uid, sql, role = 'authenticated') {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false),
                         set_config('request.jwt.claim.role', $2, false),
                         set_config('request.jwt.claims', $3, false)`,
    [uid ?? '', role, JSON.stringify({ sub: uid, role })])
  await db.exec(`SET ROLE ${role === 'service_role' ? 'service_role' : role}`)
  try {
    if (/;\s*\S/.test(sql.trim().replace(/;\s*$/, ''))) { await db.exec(sql); return { rows: [] } }
    return { rows: (await db.query(sql)).rows }
  } catch (e) {
    return { error: e.message, code: e.code }
  } finally {
    await db.exec('RESET ROLE')
  }
}
async function asPostgres(sql) {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', '', false),
                         set_config('request.jwt.claim.role', '', false),
                         set_config('request.jwt.claims', '', false)`)
  try {
    if (/;\s*\S/.test(sql.trim().replace(/;\s*$/, ''))) { await db.exec(sql); return { rows: [] } }
    return { rows: (await db.query(sql)).rows }
  } catch (e) { return { error: e.message, code: e.code } }
}
const one = (r) => r.rows?.[0] ? Object.values(r.rows[0])[0] : undefined

// ---------------- fixtures (as postgres, like the SQL editor) ----------------
let r = await asPostgres(`
  INSERT INTO auth.users (id, phone) VALUES ('${A}','9000000001'),('${B}','9000000002'),('${R}','9000000003');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${A}','9000000001','seller'),('${B}','9000000002','seller'),('${R}','9000000003','retailer');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status, gst_number)
    VALUES ('${A}','A Traders','Asha','wholesaler','approved','27AAAPA1234A1Z5'),
           ('${B}','B Traders','Bala','wholesaler','approved','27BBBPB1234B1Z5');
  INSERT INTO products (id, seller_id, name, price, tax_rate, hsn_code, unit)
    VALUES ('10000000-0000-0000-0000-00000000000a','${A}','Rice 5kg',100,18,'1006','pcs'),
           ('10000000-0000-0000-0000-00000000000b','${B}','Dal 1kg',80,5,'0713','pcs');
  INSERT INTO customers (id, seller_id, business_name, phone_number, gst_number, state_code)
    VALUES ('20000000-0000-0000-0000-00000000000a','${A}','Karnataka Retail','9876543210','29AAACK1234K1Z1','29'),
           ('20000000-0000-0000-0000-0000000000a2','${A}','Local Shop','9123456780',NULL,'27'),
           ('20000000-0000-0000-0000-00000000000b','${B}','B Customer','9111111111',NULL,'27');
`)
ok('fixtures', !r.error, r.error)

// Opening stock through the command as a direct postgres session (service path).
r = await asPostgres(`
  SELECT erp_apply_stock_movement('${A}','10000000-0000-0000-0000-00000000000a',
           erp_ensure_default_warehouse('${A}'),'in',50,60,'opening',NULL,NULL,NULL,'opening',NULL,0);
  SELECT erp_apply_stock_movement('${B}','10000000-0000-0000-0000-00000000000b',
           erp_ensure_default_warehouse('${B}'),'in',40,50,'opening',NULL,NULL,NULL,'opening',NULL,0);`)
ok('service path (postgres, no JWT) still works', !r.error, r.error)

const wA = one(await asPostgres(`SELECT id FROM warehouses WHERE seller_id='${A}' AND is_default`))
const wB = one(await asPostgres(`SELECT id FROM warehouses WHERE seller_id='${B}' AND is_default`))

// ---------------- E2: ownership guard ----------------
r = await as(A, `SELECT erp_assert_seller_owner('${B}')`)
ok('authenticated A cannot act as seller B (42501)', r.code === '42501', JSON.stringify(r))
r = await as(A, `SELECT erp_assert_seller_owner('${A}')`)
ok('A can act as A', !r.error, r.error)
r = await as(R, `SELECT erp_assert_seller_owner('${R}')`)
ok('retailer without seller_details is refused', r.code === '42501', JSON.stringify(r))
r = await as(B, `SELECT erp_assert_seller_owner('${A}')`, 'service_role')
ok('service_role JWT passes', !r.error, r.error)
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${B}', p_lines => '[{"product_id":"10000000-0000-0000-0000-00000000000b","quantity":1}]')`)
ok('A cannot invoice as B', r.code === '42501', JSON.stringify(r))

// ---------------- helpers no longer callable ----------------
r = await as(A, `SELECT erp_lookup_operation('${B}','create_invoice','x')`)
ok('erp_lookup_operation not callable by clients', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `SELECT erp_ensure_default_warehouse('${B}')`)
ok('erp_ensure_default_warehouse(B) refused for A', r.code === '42501', JSON.stringify(r))
r = await as(A, `SELECT erp_reserve_document_number('${A}','invoice','20261031',9223372036854775807)`)
ok('erp_reserve_document_number not callable by clients', /permission denied/.test(r.error || ''), JSON.stringify(r))

// ---------------- D4: cross-tenant stock ----------------
r = await as(A, `SELECT erp_apply_stock_movement('${A}','10000000-0000-0000-0000-00000000000b','${wA}','in',100000)`)
ok("A cannot move B's product stock via command", r.code === '42501', JSON.stringify(r))
r = await as(A, `INSERT INTO inventory_stock (seller_id, product_id, warehouse_id, quantity, reserved_quantity) VALUES ('${A}','10000000-0000-0000-0000-00000000000b','${wA}',100000,0)`)
ok("A cannot insert stock for B's product directly", r.code === '42501', JSON.stringify(r))
r = await as(A, `INSERT INTO inventory_stock (seller_id, product_id, warehouse_id, quantity, reserved_quantity) VALUES ('${A}','10000000-0000-0000-0000-00000000000a','${wB}',5,0)`)
ok("A cannot use B's warehouse", r.code === '42501', JSON.stringify(r))
ok("B's stock_available unchanged (40)", Number(one(await asPostgres(`SELECT stock_available FROM products WHERE id='10000000-0000-0000-0000-00000000000b'`))) === 40)

// ---------------- invoice validation ----------------
const line = (extra = '') => `[{"product_id":"10000000-0000-0000-0000-00000000000a","quantity":2${extra}}]`
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line(',"discount_percentage":150')}', p_customer_id => '20000000-0000-0000-0000-00000000000a')`)
ok('discount 150% rejected', r.code === '22023' && /discount/.test(r.error), JSON.stringify(r))
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line(',"tax_rate":13')}', p_customer_id => '20000000-0000-0000-0000-00000000000a')`)
ok('non-GST rate 13 rejected', r.code === '22023' && /not a GST rate/.test(r.error), JSON.stringify(r))
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-00000000000a', p_warehouse_id => '${wB}')`)
ok("B's warehouse rejected", r.code === 'P0002', JSON.stringify(r))
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-00000000000a', p_created_offline_at => now())`)
ok('fake offline claim (no number/device) rejected', r.code === '22023', JSON.stringify(r))
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-00000000000a', p_invoice_number => 'INV-20261031-0005', p_device_id => 'AB12', p_created_offline_at => now())`)
ok('offline number outside device series rejected', r.code === '22023', JSON.stringify(r))
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-00000000000a', p_place_of_supply => 'KA')`)
ok('bad place_of_supply rejected', r.code === '22023', JSON.stringify(r))

// Interstate B2B: seller 27, customer 29 -> IGST
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-00000000000a', p_request_id => 'req-1') AS r`)
const inv1 = r.rows?.[0]?.r
ok('online number is GST-compliant (INV/FY/NNNNNN, <=16)', /^INV\/\d{4}\/\d{6}$/.test(inv1?.invoice_number || '') && inv1.invoice_number.length <= 16, inv1?.invoice_number)
ok('interstate invoice -> IGST only', inv1 && Number(inv1.igst_amount) > 0 && Number(inv1.cgst_amount) === 0 && Number(inv1.total_amount) === 200, JSON.stringify(r))
ok('buyer GSTIN snapshotted', one(await asPostgres(`SELECT buyer_gstin FROM invoices WHERE id='${inv1?.invoice_id}'`)) === '29AAACK1234K1Z1')
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-00000000000a', p_request_id => 'req-1') AS r`)
ok('same request id replays the first invoice', r.rows?.[0]?.r?.invoice_id === inv1?.invoice_id && r.rows?.[0]?.r?.idempotent_replay === true, JSON.stringify(r))

// Export to an intrastate place of supply is still IGST
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-0000000000a2', p_supply_segment => 'export') AS r`)
ok('export -> IGST even when place of supply = seller state', Number(r.rows?.[0]?.r?.igst_amount) > 0 && Number(r.rows?.[0]?.r?.cgst_amount) === 0, JSON.stringify(r))

// Valid offline invoice in the device series
const fy = one(await asPostgres(`SELECT erp_financial_year_label(CURRENT_DATE)`))
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-0000000000a2', p_invoice_number => 'AB12/${fy}/00003', p_device_id => 'AB12', p_created_offline_at => now() - interval '1 hour', p_request_id => 'off-1') AS r`)
ok('genuine offline invoice (GST device series) accepted', r.rows?.[0]?.r?.invoice_number === `AB12/${fy}/00003`, JSON.stringify(r))
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-0000000000a2', p_invoice_number => 'INV-AB12-' || to_char(CURRENT_DATE,'YYYYMMDD') || '-0007', p_device_id => 'AB12', p_created_offline_at => now() - interval '1 hour', p_request_id => 'off-legacy') AS r`)
ok('pre-upgrade offline number still syncs', /^INV-AB12-\d{8}-0007$/.test(r.rows?.[0]?.r?.invoice_number || ''), JSON.stringify(r))
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '${line()}', p_customer_id => '20000000-0000-0000-0000-0000000000a2', p_invoice_number => 'AB12/1920/00004', p_device_id => 'AB12', p_created_offline_at => now() - interval '1 hour') AS r`)
ok('offline number from another FY rejected', r.code === '22023', JSON.stringify(r))

// ---------------- direct-write guards ----------------
r = await as(A, `UPDATE invoices SET total_amount = 1 WHERE id='${inv1.invoice_id}'`)
ok('cannot change money on an issued invoice', r.code === '42501', JSON.stringify(r))
r = await as(A, `UPDATE invoices SET notes = 'deliver by Monday' WHERE id='${inv1.invoice_id}'`)
ok('can edit notes on an issued invoice', !r.error, r.error)
r = await as(A, `UPDATE invoices SET status = 'paid' WHERE id='${inv1.invoice_id}'`)
ok('cannot mark paid directly', r.code === '42501', JSON.stringify(r))
r = await as(A, `DELETE FROM invoices WHERE id='${inv1.invoice_id}'`)
ok('cannot delete an issued invoice', r.code === '42501', JSON.stringify(r))
r = await as(A, `UPDATE invoice_items SET quantity = 99 WHERE invoice_id='${inv1.invoice_id}'`)
ok('cannot edit lines of an issued invoice', r.code === '42501', JSON.stringify(r))
r = await as(A, `INSERT INTO payments (seller_id, payment_number, invoice_id, amount) VALUES ('${A}','X-1','${inv1.invoice_id}',10)`)
ok('cannot insert payments directly', r.code === '42501', JSON.stringify(r))
r = await as(A, `INSERT INTO invoices (seller_id, invoice_number, status, total_amount) VALUES ('${A}','DRAFT-1','draft',0) RETURNING id`)
ok('can insert a draft directly', !r.error, r.error)
const draftId = r.rows?.[0]?.id
r = await as(A, `DELETE FROM invoices WHERE id='${draftId}'`)
ok('can delete a draft', !r.error, r.error)

// ---------------- payments + credit notes ----------------
const total1 = Number(inv1.total_amount) // 2 x 100 + 18% = 236
r = await as(A, `SELECT erp_record_payment('${A}','${inv1.invoice_id}',100,'cash',NULL,NULL,NULL,NULL,'pay-1') AS r`)
ok('partial payment recorded', r.rows?.[0]?.r?.status === 'partial', JSON.stringify(r))
const item1 = one(await asPostgres(`SELECT id FROM invoice_items WHERE invoice_id='${inv1.invoice_id}'`))
r = await as(A, `SELECT erp_create_credit_note('${A}','${inv1.invoice_id}','[{"invoice_item_id":"${item1}","quantity":1,"unit_price":99999,"tax_rate":0}]','damaged',NULL,true,NULL,NULL,'cn-1') AS r`)
const cn1 = r.rows?.[0]?.r
ok('credit note number CN/FY/NNNNNN', /^CN\/\d{4}\/\d{6}$/.test(cn1?.credit_note_number || ''), cn1?.credit_note_number)
ok('credit note for 1 of 2 units created (was always failing)', cn1 && Number(cn1.total_amount) === -100, JSON.stringify(r))
ok('client price/rate ignored; tax from original line', cn1 && Number(cn1.tax_amount) === -15.25 && Number(cn1.taxable_amount) === -84.75, JSON.stringify(cn1))
r = await as(A, `SELECT erp_create_credit_note('${A}','${inv1.invoice_id}','[{"invoice_item_id":"${item1}","quantity":2}]') AS r`)
ok('cannot credit more than remains (1)', r.code === '23514', JSON.stringify(r))
r = await as(A, `SELECT erp_create_credit_note('${A}','${inv1.invoice_id}','[{"product_id":"10000000-0000-0000-0000-00000000000b","quantity":1}]') AS r`)
ok('cannot credit a product not on the invoice', r.code === 'P0002', JSON.stringify(r))
r = await as(A, `SELECT erp_create_credit_note('${A}','${cn1?.credit_note_id}','[{"invoice_item_id":"${item1}","quantity":1}]') AS r`)
ok('cannot credit a credit note', r.code === '23514', JSON.stringify(r))
r = await as(A, `SELECT erp_record_payment('${A}','${inv1.invoice_id}',1,'cash') AS r`)
ok('payment beyond outstanding (200-100-100=0) rejected', r.code === '23514', JSON.stringify(r))
ok('paid + credited covering the total marks it paid', one(await asPostgres(`SELECT status FROM invoices WHERE id='${inv1.invoice_id}'`)) === 'paid')
r = await as(A, `SELECT erp_create_credit_note('${A}','${inv1.invoice_id}','[{"invoice_item_id":"${item1}","quantity":1}]') AS r`)
ok('crediting the last unit takes the exact remainder (99.99 + 100.00 = 200 charged... capped)', r.rows?.[0]?.r && Number(r.rows[0].r.total_amount) === -100, JSON.stringify(r))
const bal = await asPostgres(`SELECT balance_amount, credited_amount FROM invoices WHERE id='${inv1.invoice_id}'`)
ok('credited capped at total; refund due shows as negative balance', Number(bal.rows[0].credited_amount) === 200 && Number(bal.rows[0].balance_amount) === -100, JSON.stringify(bal))
// stock: 50 - 2 (inv1) - 2 (export) - 2 (offline) - 2 (legacy offline) + 2 (credit restock) = 44
ok('restock on credit notes', Number(one(await asPostgres(`SELECT quantity FROM inventory_stock WHERE product_id='10000000-0000-0000-0000-00000000000a'`))) === 44)

// ---------------- cancellation ----------------
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_lines => '[{"product_id":"10000000-0000-0000-0000-00000000000a","quantity":5}]', p_customer_id => '20000000-0000-0000-0000-0000000000a2') AS r`)
const inv2 = r.rows?.[0]?.r
ok('stock after 5-unit sale = 39', Number(one(await asPostgres(`SELECT quantity FROM inventory_stock WHERE product_id='10000000-0000-0000-0000-00000000000a'`))) === 39)
r = await as(A, `SELECT erp_cancel_invoice('${A}','${inv2.invoice_id}','wrong customer') AS r`)
ok('cancel returns stock', r.rows?.[0]?.r?.status === 'cancelled' && Number(one(await asPostgres(`SELECT quantity FROM inventory_stock WHERE product_id='10000000-0000-0000-0000-00000000000a'`))) === 44, JSON.stringify(r))
r = await as(A, `SELECT erp_cancel_invoice('${A}','${inv1.invoice_id}')`)
ok('cannot cancel an invoice with payments', r.code === '23514', JSON.stringify(r))
r = await as(B, `SELECT erp_cancel_invoice('${A}','${inv1.invoice_id}')`)
ok('B cannot cancel A invoice', r.code === '42501', JSON.stringify(r))

// ---------------- sales order -> invoice ----------------
r = await as(A, `SELECT erp_create_sales_order(p_seller_id => '${A}', p_customer_id => '20000000-0000-0000-0000-0000000000a2', p_status => 'confirmed', p_lines => '[{"product_id":"10000000-0000-0000-0000-00000000000a","quantity":2,"unit_price":100,"discount_percentage":10,"tax_rate":18,"tax_inclusive":false}]') AS r`)
const so = r.rows?.[0]?.r
const stockBefore = Number(one(await asPostgres(`SELECT quantity FROM inventory_stock WHERE product_id='10000000-0000-0000-0000-00000000000a'`)))
r = await as(A, `SELECT erp_convert_sales_order_to_invoice('${A}','${so?.sales_order_id}', p_request_id => 'conv-1') AS r`)
const conv = r.rows?.[0]?.r
ok('confirmed sales order converts to an invoice (180 + 18% = 212.40 -> 212)', conv && Number(conv.total_amount) === 212, JSON.stringify(r))
ok('conversion moves stock', Number(one(await asPostgres(`SELECT quantity FROM inventory_stock WHERE product_id='10000000-0000-0000-0000-00000000000a'`))) === stockBefore - 2)
ok('sales order and invoice are linked', one(await asPostgres(`SELECT invoice_id FROM sales_orders WHERE id='${so?.sales_order_id}'`)) === conv?.invoice_id && one(await asPostgres(`SELECT source_sales_order_id FROM invoices WHERE id='${conv?.invoice_id}'`)) === so?.sales_order_id)
r = await as(A, `SELECT erp_convert_sales_order_to_invoice('${A}','${so?.sales_order_id}') AS r`)
ok('a sales order cannot be invoiced twice', r.code === '23505', JSON.stringify(r))
r = await as(A, `SELECT erp_convert_sales_order_to_invoice('${A}','${so?.sales_order_id}', p_request_id => 'conv-1') AS r`)
ok('conversion retry with the same key replays', r.rows?.[0]?.r?.invoice_id === conv?.invoice_id, JSON.stringify(r))
r = await as(A, `SELECT erp_create_sales_order(p_seller_id => '${A}', p_lines => '[{"product_id":"10000000-0000-0000-0000-00000000000a","quantity":1}]') AS r`)
r = await as(A, `SELECT erp_convert_sales_order_to_invoice('${A}','${r.rows?.[0]?.r?.sales_order_id}') AS r`)
ok('draft sales order cannot be invoiced', r.code === '23514', JSON.stringify(r))
r = await as(B, `SELECT erp_convert_sales_order_to_invoice('${A}','${so?.sales_order_id}') AS r`)
ok("B cannot convert A's sales order", r.code === '42501', JSON.stringify(r))

// ---------------- gst_returns ----------------
r = await as(A, `INSERT INTO gst_returns (company_id, return_type, tax_period, return_data) VALUES ('${A}','GSTR1','2026-09-01','{}') RETURNING id`)
ok('seller can store a GST return', !r.error, r.error)
r = await as(B, `SELECT count(*)::int AS n FROM gst_returns`)
ok("B cannot see A's GST returns", r.rows?.[0]?.n === 0, JSON.stringify(r))
r = await as(A, `UPDATE gst_returns SET acknowledgement_number = 'not-an-arn' WHERE company_id = '${A}'`)
ok('malformed ARN rejected', r.code === '23514', JSON.stringify(r))

// ---------------- shared rate limiter ----------------
let last
for (let i = 0; i < 4; i++) last = await as(A, `SELECT erp_rate_limit_hit('test:scope', 3, 60) AS r`)
ok('4th hit over a limit of 3 is refused with retry_after', last.rows?.[0]?.r?.allowed === false && last.rows[0].r.retry_after > 0, JSON.stringify(last))
r = await as(B, `SELECT erp_rate_limit_hit('test:scope', 3, 60) AS r`)
ok('limits are per user', r.rows?.[0]?.r?.allowed === true, JSON.stringify(r))
r = await as(null, `SELECT erp_rate_limit_hit('test:scope', 3, 60) AS r`, 'anon')
ok('anon cannot use the limiter', /permission denied/.test(r.error || ''), JSON.stringify(r))

// ---------------- numbering ----------------
await asPostgres(`INSERT INTO erp_document_sequences (seller_id, doc_type, period, last_value) VALUES ('${A}','test','20261031',9999)`)
r = await as(A, `SELECT erp_next_document_number('${A}','test','T','20261031') AS n`)
ok('10000th number not truncated', r.rows?.[0]?.n === 'T-20261031-10000', JSON.stringify(r))

// ---------------- profiles role ----------------
r = await as(A, `UPDATE profiles SET role = 'admin' WHERE id = '${A}'`)
ok('cannot self-promote to admin', r.code === '42501', JSON.stringify(r))
r = await as(R, `INSERT INTO profiles (id, phone_number, role) VALUES ('${R}', '9000000009', 'super_admin') ON CONFLICT (id) DO UPDATE SET role = 'super_admin'`)
ok('cannot upsert self to super_admin', r.code === '42501', JSON.stringify(r))
r = await asPostgres(`UPDATE profiles SET role = 'admin' WHERE id = '${R}'; UPDATE profiles SET role = 'retailer' WHERE id = '${R}';`)
ok('platform (postgres) can change roles', !r.error, r.error)

// ---------------- companies ----------------
r = await as(null, `SELECT * FROM companies`, 'anon')
ok('anon cannot read companies', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `INSERT INTO companies (name) VALUES ('A Co') RETURNING owner_id`)
ok('company owner defaults to caller', r.rows?.[0]?.owner_id === A, JSON.stringify(r))
r = await as(B, `SELECT count(*)::int AS n FROM companies`)
ok("B cannot see A's company", r.rows?.[0]?.n === 0, JSON.stringify(r))

// ---------------- stats ----------------
r = await as(A, `SELECT * FROM get_order_stats('${B}')`)
ok("A cannot read B's order stats", r.code === '42501', JSON.stringify(r))
r = await as(A, `SELECT * FROM get_order_stats('${A}')`)
ok('A can read own order stats', !r.error, r.error)

// ---------------- notifications ----------------
r = await as(A, `INSERT INTO notifications (user_id, title, message, type) VALUES ('${R}','Order accepted','Your order was accepted','order') RETURNING seller_id`)
ok("notification for a buyer is not filed in the seller's feed", r.error ? true : r.rows?.[0]?.seller_id === R, JSON.stringify(r))
await as(A, `SELECT erp_create_sales_order(p_seller_id => '${A}', p_lines => '[{"product_id":"10000000-0000-0000-0000-00000000000a","quantity":3}]')`)
const msg = one(await asPostgres(`SELECT message FROM notifications WHERE type='sales_order' ORDER BY created_at DESC LIMIT 1`))
ok('sales-order notification shows the real total', typeof msg === 'string' && !/for 0\.00/.test(msg), String(msg))
r = await as(A, `SELECT erp_create_sales_order(p_seller_id => '${A}', p_lines => '[{"product_id":"10000000-0000-0000-0000-00000000000a","quantity":1,"discount_percentage":120}]')`)
ok('sales order discount >100 rejected', r.code === '22023', JSON.stringify(r))

// ---------------- customers ----------------
r = await as(A, `SELECT erp_upsert_customer('${A}','30000000-0000-0000-0000-000000000001','Someone Else','+91 98765 43210', NULL, NULL, '29ZZZZZ9999Z1Z9') AS r`)
const c = r.rows?.[0]?.r
ok('+91-formatted phone resolves to the existing customer', c?.customer_id === '20000000-0000-0000-0000-00000000000a', JSON.stringify(r))
ok("phone match does not overwrite the other business's name/GSTIN", c?.business_name === 'Karnataka Retail' && c?.gst_number === '29AAACK1234K1Z1', JSON.stringify(c))

// ---------------- IST ----------------
const cfg = one(await asPostgres(`SELECT array_to_string(proconfig, ',') FROM pg_proc WHERE proname='erp_create_invoice'`))
ok('commands run in Asia/Kolkata', /timezone=Asia\/Kolkata/i.test(cfg || ''), cfg)

r = await as(B, `INSERT INTO customers (seller_id, business_name, phone_number) VALUES ('${A}','Planted','9555555555')`)
ok("permissive seed policy removed: B cannot insert A's customer", /row-level security/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
