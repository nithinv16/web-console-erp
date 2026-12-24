// Tests for 20261223000001_selling_prices_include_gst.sql: catalogue prices contain GST;
// invoices, sales orders (and the invoices converted from them) and quotations take the
// GST out of the price and show it separately. Purchase orders stay before GST.
// Run: node scripts/db-tests/selling_prices_gst.test.mjs
import { buildDb } from './harness.mjs'
const db = await buildDb({ extra: [] })
const A = '00000000-0000-0000-0000-00000000000a'
const P = '10000000-0000-0000-0000-00000000000a'
const CUST = '20000000-0000-0000-0000-00000000000a'
const SUP = '30000000-0000-0000-0000-00000000000a'
let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name) } else { fail++; console.log('FAIL', name, extra) }
}
async function as(uid, sql) {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claim.role', 'authenticated', false),
                         set_config('request.jwt.claims', $2, false)`, [uid, JSON.stringify({ sub: uid, role: 'authenticated' })])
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
const n = (v) => Number(v)

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${A}','9000000001');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${A}','9000000001','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status, gst_number)
    VALUES ('${A}','A Traders','Asha','wholesaler','approved','32ABCDE1234F1Z5');
  INSERT INTO products (id, seller_id, name, price, tax_rate, hsn_code, unit, stock_available)
    VALUES ('${P}','${A}','Soap 1 box',118,18,'3401','box',0);
  INSERT INTO customers (id, seller_id, business_name, phone_number, state_code) VALUES ('${CUST}','${A}','A Shop','9876543210','32');
  INSERT INTO suppliers (id, seller_id, name) VALUES ('${SUP}','${A}','A Mills');
`)
ok('fixtures', !r.error, r.error)
r = await as(A, `SELECT erp_apply_stock_movement('${A}', '${P}', erp_ensure_default_warehouse('${A}'), 'in', 50, 60) AS r`)
ok('stock', !r.error, r.error)

r = await pg(`SELECT tax_inclusive FROM products WHERE id = '${P}'`)
ok('catalogue product is GST-inclusive', r.rows?.[0]?.tax_inclusive === true, JSON.stringify(r))
r = await pg(`SELECT column_default FROM information_schema.columns WHERE table_name = 'products' AND column_name = 'tax_inclusive'`)
ok('new products default to GST-inclusive', /true/i.test(r.rows?.[0]?.column_default || ''), JSON.stringify(r))

// Direct invoice, product line, flag inherited from the product.
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_customer_id => '${CUST}',
  p_lines => '[{"product_id":"${P}","quantity":1}]', p_request_id => 'inv-1') AS r`)
let inv = r.rows?.[0]?.r
ok('invoice ₹118 product totals ₹118', n(inv?.total_amount) === 118, JSON.stringify(r))
r = await pg(`SELECT taxable_amount, tax_amount, cgst_amount, sgst_amount, price_includes_tax FROM invoice_items WHERE invoice_id = '${inv?.invoice_id}'`)
let it = r.rows?.[0]
ok('invoice line shows ₹100 taxable + ₹18 GST (₹9 CGST + ₹9 SGST)',
  n(it?.taxable_amount) === 100 && n(it?.tax_amount) === 18 && n(it?.cgst_amount) === 9 && n(it?.sgst_amount) === 9 && it?.price_includes_tax === true, JSON.stringify(it))

// Seller picks another bracket on the line: 5% of ₹118 inclusive.
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_customer_id => '${CUST}',
  p_lines => '[{"product_id":"${P}","quantity":1,"tax_rate":5,"tax_rate_source":"manual","tax_inclusive":true}]', p_request_id => 'inv-2') AS r`)
inv = r.rows?.[0]?.r
r = await pg(`SELECT taxable_amount, tax_amount FROM invoice_items WHERE invoice_id = '${inv?.invoice_id}'`)
it = r.rows?.[0]
ok('chosen 5% bracket: ₹112.38 + ₹5.62 = ₹118', n(inv?.total_amount) === 118 && n(it?.taxable_amount) === 112.38 && n(it?.tax_amount) === 5.62, JSON.stringify({ inv, it }))

// Sales order -> invoice keeps ₹118.
r = await as(A, `SELECT erp_create_sales_order(p_seller_id => '${A}', p_customer_id => '${CUST}', p_status => 'confirmed',
  p_lines => '[{"product_id":"${P}","quantity":1}]', p_request_id => 'so-1') AS r`)
const so = r.rows?.[0]?.r
ok('sales order ₹118 product totals ₹118 with ₹18 GST', n(so?.total_amount) === 118 && n(so?.tax_amount) === 18, JSON.stringify(r))
r = await pg(`SELECT taxable_amount, tax_amount, total_amount, price_includes_tax FROM sales_order_items WHERE sales_order_id = '${so?.sales_order_id}'`)
it = r.rows?.[0]
ok('order line ₹100 + ₹18, flagged inclusive', n(it?.taxable_amount) === 100 && n(it?.tax_amount) === 18 && n(it?.total_amount) === 118 && it?.price_includes_tax === true, JSON.stringify(it))
r = await pg(`SELECT subtotal, discount_amount, tax_amount, total_amount FROM sales_orders WHERE id = '${so?.sales_order_id}'`)
const h = r.rows?.[0]
ok('order header: subtotal - discount + tax = total', Math.round(n(h?.subtotal) - n(h?.discount_amount) + n(h?.tax_amount)) === n(h?.total_amount), JSON.stringify(h))
r = await as(A, `SELECT erp_convert_sales_order_to_invoice('${A}', '${so?.sales_order_id}', p_request_id => 'conv-1') AS r`)
const conv = r.rows?.[0]?.r
ok('converted invoice ₹118', n(conv?.total_amount) === 118, JSON.stringify(r))
r = await pg(`SELECT i.customer_id, ii.taxable_amount, ii.tax_amount FROM invoices i JOIN invoice_items ii ON ii.invoice_id = i.id WHERE i.id = '${conv?.invoice_id}'`)
ok('converted invoice keeps the customer and ₹100 + ₹18', r.rows?.[0]?.customer_id === CUST && n(r.rows?.[0]?.taxable_amount) === 100 && n(r.rows?.[0]?.tax_amount) === 18, JSON.stringify(r))

// Seller switches the order to "GST added on top".
r = await as(A, `SELECT erp_create_sales_order(p_seller_id => '${A}', p_lines => '[{"product_id":"${P}","quantity":1,"tax_inclusive":false,"unit_price":100}]') AS r`)
ok('explicit exclusive: ₹100 + 18% = ₹118', n(r.rows?.[0]?.r?.total_amount) === 118 && n(r.rows?.[0]?.r?.tax_amount) === 18, JSON.stringify(r))
// Free-text inclusive line.
r = await as(A, `SELECT erp_create_sales_order(p_seller_id => '${A}', p_lines => '[{"description":"Delivery","quantity":1,"unit_price":59,"tax_rate":18,"tax_inclusive":true}]') AS r`)
ok('free-text inclusive ₹59 at 18% = ₹50 + ₹9', n(r.rows?.[0]?.r?.total_amount) === 59 && n(r.rows?.[0]?.r?.tax_amount) === 9, JSON.stringify(r))

// Quotation with 10% discount -> sales order -> invoice.
r = await as(A, `SELECT erp_save_quotation(p_seller_id => '${A}', p_customer_id => '${CUST}',
  p_lines => '[{"product_id":"${P}","quantity":1,"discount_percentage":10,"tax_inclusive":true}]', p_request_id => 'qt-1') AS r`)
const q = r.rows?.[0]?.r
r = await pg(`SELECT subtotal, discount_amount, tax_amount, total_amount FROM quotations WHERE id = '${q?.quotation_id}'`)
const qh = r.rows?.[0]
// 118 - 10% = 106.20 inclusive -> taxable 90.00, GST 16.20
ok('quotation: ₹106.20 after discount = ₹90 + ₹16.20 GST', n(qh?.total_amount) === 106.2 && n(qh?.tax_amount) === 16.2 && n(qh?.discount_amount) === 11.8, JSON.stringify(qh))
ok('quotation header: subtotal - discount + tax = total', Math.abs(n(qh?.subtotal) - n(qh?.discount_amount) + n(qh?.tax_amount) - n(qh?.total_amount)) < 0.005, JSON.stringify(qh))
r = await as(A, `SELECT erp_convert_quotation_to_sales_order('${A}', '${q?.quotation_id}') AS r`)
const qso = r.rows?.[0]?.r
r = await pg(`SELECT taxable_amount, tax_amount, price_includes_tax FROM sales_order_items WHERE sales_order_id = '${qso?.sales_order_id}'`)
ok('quotation -> order keeps GST-inclusive pricing', r.rows?.[0]?.price_includes_tax === true && n(r.rows?.[0]?.taxable_amount) === 90 && n(r.rows?.[0]?.tax_amount) === 16.2, JSON.stringify({ qso, r }))

// Old-style quotation (no flag) and purchase orders stay before GST.
r = await as(A, `SELECT erp_save_quotation(p_seller_id => '${A}', p_lines => '[{"product_id":"${P}","quantity":1,"unit_price":100}]') AS r`)
ok('quotation without the flag adds GST on top', n(r.rows?.[0]?.r?.total_amount) === 118, JSON.stringify(r))
r = await as(A, `SELECT erp_save_purchase_order(p_seller_id => '${A}', p_supplier_id => '${SUP}', p_lines => '[{"product_id":"${P}","quantity":1,"unit_price":100}]') AS r`)
const po = r.rows?.[0]?.r
r = await pg(`SELECT total_amount, tax_amount FROM purchase_orders WHERE id = '${po?.purchase_order_id}'`)
ok('purchase order unchanged: ₹100 + 18% = ₹118', n(r.rows?.[0]?.total_amount) === 118 && n(r.rows?.[0]?.tax_amount) === 18, JSON.stringify({ po, r }))

r = await pg(`SELECT has_function_privilege('authenticated', 'erp_resolve_lines(uuid, jsonb)', 'EXECUTE') AS a, has_function_privilege('anon', 'erp_resolve_lines(uuid, jsonb)', 'EXECUTE') AS b`)
ok('erp_resolve_lines still not callable by clients', r.rows?.[0]?.a === false && r.rows?.[0]?.b === false, JSON.stringify(r))

// Mixed bill: tea ₹118 GST included + coffee ₹100 with 18% added = ₹236 (second audit).
r = await pg(`INSERT INTO products (id, seller_id, name, price, tax_rate, unit, tax_inclusive) VALUES ('10000000-0000-0000-0000-0000000000c0','${A}','Coffee',100,18,'pcs',FALSE)`)
await as(A, `SELECT erp_apply_stock_movement('${A}', '10000000-0000-0000-0000-0000000000c0', erp_ensure_default_warehouse('${A}'), 'in', 10, 50)`)
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_customer_id => '${CUST}',
  p_lines => '[{"product_id":"${P}","quantity":1,"tax_inclusive":true},{"product_id":"10000000-0000-0000-0000-0000000000c0","quantity":1,"tax_inclusive":false}]', p_request_id => 'mixed-1') AS r`)
ok('mixed invoice (explicit per-line flags) totals ₹236', n(r.rows?.[0]?.r?.total_amount) === 236, JSON.stringify(r))
r = await as(A, `SELECT erp_create_invoice(p_seller_id => '${A}', p_customer_id => '${CUST}',
  p_lines => '[{"product_id":"${P}","quantity":1},{"product_id":"10000000-0000-0000-0000-0000000000c0","quantity":1}]', p_request_id => 'mixed-2') AS r`)
ok('mixed invoice (flags inherited from products) totals ₹236', n(r.rows?.[0]?.r?.total_amount) === 236, JSON.stringify(r))
r = await as(A, `SELECT erp_create_sales_order(p_seller_id => '${A}', p_lines => '[{"product_id":"${P}","quantity":1},{"product_id":"10000000-0000-0000-0000-0000000000c0","quantity":1}]') AS r`)
ok('mixed sales order totals ₹236', n(r.rows?.[0]?.r?.total_amount) === 236, JSON.stringify(r))

// Seller default setting.
r = await as(A, `INSERT INTO company_settings (seller_id) VALUES ('${A}') RETURNING prices_include_gst`)
ok('seller setting defaults to prices include GST', r.rows?.[0]?.prices_include_gst === true, JSON.stringify(r))
r = await as(A, `UPDATE company_settings SET prices_include_gst = FALSE WHERE seller_id = '${A}' RETURNING prices_include_gst`)
ok('seller can switch their own setting off', r.rows?.[0]?.prices_include_gst === false, JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
