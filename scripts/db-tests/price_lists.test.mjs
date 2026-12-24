// Tests for 20261225000000_seller_price_lists.sql: private price lists, quantity slabs,
// customer groups, seller-only access and the app order price floor.
// Run: node scripts/db-tests/price_lists.test.mjs
import fs from 'fs'
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const MIGRATION = new URL('../../supabase/migrations/20261225000000_seller_price_lists.sql', import.meta.url)

const S = '00000000-0000-0000-0000-00000000000a'   // seller
const S2 = '00000000-0000-0000-0000-00000000000b'  // another seller
const R1 = '00000000-0000-0000-0000-0000000000c1'  // shop A: linked customer
const R2 = '00000000-0000-0000-0000-0000000000c2'  // shop B: added by hand (phone), not linked
const R3 = '00000000-0000-0000-0000-0000000000c3'  // shop C: not a customer
const TEA = '10000000-0000-0000-0000-00000000000a'
const OIL = '10000000-0000-0000-0000-00000000000b'
const TBD = '10000000-0000-0000-0000-00000000000c'  // price to be confirmed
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
const price = async (customer, product, qty) => (await pg(
  `SELECT unit_price::numeric p, source, list_name FROM erp_effective_price('${S}', ${customer ? `'${customer}'` : 'NULL'}, '${product}', ${qty})`)).rows[0]
const save = (uid, args) => as(uid, `SELECT erp_save_price_list(${args}) AS r`)
const setStatus = (uid, id, status) => as(uid, `SELECT erp_set_price_list_status('${S}', '${id}', '${status}') AS r`)
const lists = async () => n((await pg(`SELECT count(*) c FROM seller_price_lists WHERE seller_id = '${S}'`)).rows[0].c)
const order = (uid, id, lines, seller = S) => as(uid, `INSERT INTO orders (id, seller_id, user_id, items, status, total_amount)
  VALUES ('${id}', '${seller}', '${uid}', '${j(lines)}', 'placed', 0)`)
let oid = 0
const nextOrder = () => `40000000-0000-0000-0000-${String(++oid).padStart(12, '0')}`

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002'),('${R1}','9000000003'),('${R2}','9000000004'),('${R3}','9000000005');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller'),
    ('${R1}','9000000003','retailer'),('${R2}','+91 90000 00004','retailer'),('${R3}','9000000005','retailer');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES
    ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES
    ('${TEA}','${S}','Tea',118,18,'pcs'),('${OIL}','${S}','Oil',200,5,'pcs'),('${TBD}','${S}','Fish',50,0,'kg'),
    ('${P_S2}','${S2}','Rice',40,0,'kg');
  UPDATE products SET price_review_required = TRUE WHERE id = '${TBD}';
  INSERT INTO customers (id, seller_id, business_name, phone_number, retailer_profile_id) VALUES
    ('${CA}','${S}','Shop A','9000000003','${R1}'),('${CB}','${S}','Shop B','09000000004',NULL),
    ('${C_S2}','${S2}','Shop A at B Traders','9000000003','${R1}');
`)
ok('fixtures', !r.error, r.error)

// ---------------------------------------------------------------------------
// Validation: nothing is written when any row is wrong
// ---------------------------------------------------------------------------
r = await save(S, `'${S}', 'Shop A rates', '${j([{ product_id: TEA, price: 110 }, { product_id: '10000000-0000-0000-0000-0000000000ff', price: 5 }])}', '${j([{ customer_id: CA }])}'`)
ok('unknown product: refused and names the line', /Line 2: product .* is not one of your products/.test(r.error || ''), JSON.stringify(r))
ok('unknown product: nothing written', (await lists()) === 0)
r = await save(S, `'${S}', 'Shop A rates', '${j([{ product_id: P_S2, price: 5 }])}', '${j([{ customer_id: CA }])}'`)
ok("another seller's product is refused", /Line 1: product .* is not one of your products/.test(r.error || ''), JSON.stringify(r))
r = await save(S, `'${S}', 'Shop A rates', '${j([{ product_id: TEA, price: 110 }, { product_id: TEA, price: 109, min_quantity: 1 }])}', '${j([{ customer_id: CA }])}'`)
ok('two prices for the same product and quantity are refused', /Line 2: this product already has a price from quantity 1/.test(r.error || ''), JSON.stringify(r))
r = await save(S, `'${S}', 'Shop A rates', '${j([{ product_id: TEA, price: 110.555 }])}', '${j([{ customer_id: CA }])}'`)
ok('a price with more than two decimals is refused', /Line 1: the price/.test(r.error || ''), JSON.stringify(r))
r = await save(S, `'${S}', 'Shop A rates', '${j([{ product_id: TEA, price: 110, min_quantity: 0 }])}', '${j([{ customer_id: CA }])}'`)
ok('a zero minimum quantity is refused', /Line 1: the minimum quantity/.test(r.error || ''), JSON.stringify(r))
r = await save(S, `'${S}', 'Shop A rates', '${j([{ product_id: TEA, price: 110 }])}', '${j([{ customer_id: C_S2 }])}'`)
ok("another seller's customer is refused", /belongs to another seller/.test(r.error || ''), JSON.stringify(r))
r = await save(S, `'${S}', 'All shops', '${j([{ product_id: TEA, price: 110 }])}', '${j([{ customer_id: CA }])}', NULL, 'everyone'`)
ok('a list for everyone cannot also name customers', /A list for everyone has no customers/.test(r.error || ''), JSON.stringify(r))
r = await save(S2, `'${S}', 'Shop A rates', '[]', '[]'`)
ok('another seller cannot save into this seller', !!r.error, JSON.stringify(r))
ok('validation failures wrote nothing', (await lists()) === 0)

// ---------------------------------------------------------------------------
// A private list with a case slab
// ---------------------------------------------------------------------------
r = await save(S, `'${S}', 'Shop A rates', '${j([{ product_id: TEA, price: 110 }, { product_id: TEA, price: 105, min_quantity: 12 }])}', '${j([{ customer_id: CA }])}', p_request_id => 'pl-1'`)
const L1 = r.rows?.[0]?.r?.price_list_id
ok('save a draft list', !r.error && !!L1 && r.rows[0].r.status === 'draft', JSON.stringify(r))
r = await save(S, `'${S}', 'Shop A rates', '${j([{ product_id: TEA, price: 110 }, { product_id: TEA, price: 105, min_quantity: 12 }])}', '${j([{ customer_id: CA }])}', p_request_id => 'pl-1'`)
ok('a retried save returns the first result', r.rows?.[0]?.r?.idempotent_replay === true && r.rows[0].r.price_list_id === L1 && (await lists()) === 1, JSON.stringify(r))
r = await save(S, `'${S}', ' shop a RATES ', '${j([{ product_id: TEA, price: 1 }])}', '${j([{ customer_id: CA }])}'`)
ok('a second list with the same name is refused', /already have a price list called/.test(r.error || ''), JSON.stringify(r))

let p = await price(CA, TEA, 1)
ok('a draft list does not apply', n(p.p) === 118 && p.source === 'catalogue', JSON.stringify(p))
r = await setStatus(S, L1, 'active')
ok('publish', !r.error && r.rows[0].r.status === 'active', JSON.stringify(r))
p = await price(CA, TEA, 11)
ok('shop A pays ₹110 for 11', n(p.p) === 110 && p.source === 'customer' && p.list_name === 'Shop A rates', JSON.stringify(p))
p = await price(CA, TEA, 12)
ok('shop A pays ₹105 from 12', n(p.p) === 105, JSON.stringify(p))
p = await price(CB, TEA, 12)
ok('shop B still pays the catalogue ₹118', n(p.p) === 118 && p.source === 'catalogue', JSON.stringify(p))
p = await price(null, TEA, 12)
ok('a walk-in buyer pays ₹118', n(p.p) === 118, JSON.stringify(p))
p = await price(CA, OIL, 1)
ok('products not on the list keep their catalogue price', n(p.p) === 200, JSON.stringify(p))

// ---------------------------------------------------------------------------
// Groups (customers.tags) and a list for everyone
// ---------------------------------------------------------------------------
r = await as(S, `UPDATE customers SET tags = ARRAY['East'] WHERE id IN ('${CA}', '${CB}')`)
ok('seller tags shops A and B as East', !r.error, r.error)
r = await save(S, `'${S}', 'East area', '${j([{ product_id: TEA, price: 115 }])}', '${j([{ tag: 'east' }])}'`)
const L2 = r.rows?.[0]?.r?.price_list_id
r = await setStatus(S, L2, 'active')
ok('publish a group list (group names ignore case)', !r.error, JSON.stringify(r))
p = await price(CB, TEA, 1)
ok('shop B gets the East rate ₹115', n(p.p) === 115 && p.source === 'group', JSON.stringify(p))
p = await price(CA, TEA, 1)
ok("shop A's own ₹110 beats its group's ₹115", n(p.p) === 110 && p.source === 'customer', JSON.stringify(p))

r = await save(S, `'${S}', 'Bulk for everyone', '${j([{ product_id: TEA, price: 100, min_quantity: 24 }])}', '[]', NULL, 'everyone'`)
const L3 = r.rows?.[0]?.r?.price_list_id
r = await setStatus(S, L3, 'active')
ok('publish a list for everyone with only a 24+ slab', !r.error, JSON.stringify(r))
p = await price(null, TEA, 23)
ok('a walk-in buyer below the slab pays ₹118', n(p.p) === 118, JSON.stringify(p))
p = await price(null, TEA, 24)
ok('a walk-in buyer reaching the slab pays ₹100', n(p.p) === 100 && p.source === 'everyone', JSON.stringify(p))
p = await price(CB, TEA, 24)
ok("a group rate beats the everyone slab (rank first)", n(p.p) === 115, JSON.stringify(p))

// Two group lists that both apply: the lower price wins.
r = await as(S, `UPDATE customers SET tags = ARRAY['East', 'Gold'] WHERE id = '${CB}'`)
r = await save(S, `'${S}', 'Gold', '${j([{ product_id: TEA, price: 112 }])}', '${j([{ tag: 'Gold' }])}'`)
const L4 = r.rows?.[0]?.r?.price_list_id
await setStatus(S, L4, 'active')
p = await price(CB, TEA, 1)
ok('two group lists: the lower price wins', n(p.p) === 112, JSON.stringify(p))

// Dates.
r = await save(S, `'${S}', 'Gold', '${j([{ product_id: TEA, price: 112 }])}', '${j([{ tag: 'Gold' }])}', '${L4}', 'customers', NULL, NULL, (NOW() AT TIME ZONE 'Asia/Kolkata')::date - 1`)
p = await price(CB, TEA, 1)
ok('a list that ended yesterday no longer applies (edit of an active list)', !r.error && n(p.p) === 115, JSON.stringify({ r, p }))
r = await save(S, `'${S}', 'Gold', '${j([{ product_id: TEA, price: 112 }])}', '[]', '${L4}'`)
ok('an active list cannot lose all its customers', /needs at least one customer or group/.test(r.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// What a retailer can see
// ---------------------------------------------------------------------------
r = await as(R1, `SELECT count(*) c FROM seller_price_lists`)
ok('a retailer cannot read price lists', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(R1, `SELECT count(*) c FROM seller_price_list_items`)
ok('a retailer cannot read price list lines', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(R1, `SELECT * FROM erp_customer_prices('${S}', '${CA}')`)
ok('a retailer cannot call the seller lookup', !!r.error, JSON.stringify(r))
r = await as(R1, `SELECT * FROM erp_effective_price('${S}', '${CB}', '${TEA}', 1)`)
ok('a retailer cannot call the internal resolver', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(S2, `SELECT count(*) c FROM seller_price_lists`)
ok('another seller cannot read the lists', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S2, `SELECT erp_set_price_list_status('${S2}', '${L1}', 'archived') AS r`)
ok("another seller cannot archive this seller's list", /not found/.test(r.error || ''), JSON.stringify(r))
// ---------------------------------------------------------------------------
// App orders cannot go below the seller's published prices
// ---------------------------------------------------------------------------
r = await order(R1, nextOrder(), [{ product_id: TEA, name: 'Tea', quantity: 11, price: '110' }])
ok('shop A orders 11 at its ₹110', !r.error, r.error)
r = await order(R1, nextOrder(), [{ product_id: TEA, name: 'Tea', quantity: 12, price: 105 }])
ok('shop A orders 12 at the ₹105 slab', !r.error, r.error)
r = await order(R1, nextOrder(), [{ product_id: TEA, name: 'Tea', quantity: 11, price: 105 }])
ok('the slab price below the slab is refused', /PRICE_CHANGED: the price of Tea is Rs 110.00/.test(r.error || ''), JSON.stringify(r))
r = await order(R1, nextOrder(), [{ product_id: TEA, name: 'Tea', quantity: 1, price: 118 }])
ok('an older app sending the catalogue price is accepted', !r.error, r.error)
r = await order(R3, nextOrder(), [{ product_id: TEA, name: 'Tea', quantity: 1, price: 110 }])
ok("shop C cannot use shop A's price", /PRICE_CHANGED: the price of Tea is Rs 118.00/.test(r.error || ''), JSON.stringify(r))
r = await order(R3, nextOrder(), [{ product_id: OIL, name: 'Oil', quantity: 1, price: 1 }])
ok('a tampered catalogue price is refused', /PRICE_CHANGED/.test(r.error || ''), JSON.stringify(r))
// A shop the seller charges more than the catalogue price: the app still sends the
// catalogue price, which is never refused.
r = await save(S, `'${S}', 'Far shop', '${j([{ product_id: OIL, price: 220 }])}', '${j([{ customer_id: CB }])}'`)
await setStatus(S, r.rows?.[0]?.r?.price_list_id, 'active')
r = await order(R2, nextOrder(), [{ product_id: OIL, name: 'Oil', quantity: 1, price: 200 }])
ok('a shop with a higher private rate can still order at the catalogue price', !r.error, r.error)
r = await order(R2, nextOrder(), [{ product_id: OIL, name: 'Oil', quantity: 1, price: 199 }])
ok('...but not below it', /PRICE_CHANGED: the price of Oil is Rs 200.00/.test(r.error || ''), JSON.stringify(r))
r = await order(R3, nextOrder(), [{ product_id: TEA, name: 'Tea', quantity: 24, price: 100 }])
ok('shop C gets the everyone slab at 24', !r.error, r.error)
r = await order(R3, nextOrder(), [{ product_id: TBD, name: 'Fish', quantity: 1, price: 0 }])
ok('a product with a price to be confirmed is not checked', !r.error, r.error)
r = await order(R3, nextOrder(), [{ product_id: TEA, variant_id: '90000000-0000-0000-0000-000000000001', name: 'Tea 1kg', quantity: 1, price: 50 }])
ok('variant lines are not checked here', !r.error, r.error)
r = await order(R3, nextOrder(), [{ product_id: null, name: 'Loose sugar', quantity: 1, price: 5 }])
ok('custom lines are not checked', !r.error, r.error)
r = await order(R3, nextOrder(), [{ product_id: TEA, name: 'Tea', quantity: 1, price: 'abc' }])
ok('a non-numeric price is refused', /PRICE_INVALID/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `INSERT INTO orders (id, seller_id, user_id, items, status) VALUES ('${nextOrder()}', '${S}', '${R3}', '${j([{ product_id: TEA, quantity: 1, price: 1 }])}', 'placed')`)
ok('the seller may record an order at any price', !r.error, r.error)
r = await pg(`INSERT INTO orders (id, seller_id, user_id, items, status) VALUES ('${nextOrder()}', '${S}', '${R3}', '${j([{ product_id: TEA, quantity: 1, price: 1 }])}', 'placed')`)
ok('service / admin inserts are not checked', !r.error, r.error)

// ---------------------------------------------------------------------------
// Archive, restore, delete
// ---------------------------------------------------------------------------
r = await as(S, `SELECT erp_delete_price_list('${S}', '${L1}') AS r`)
ok('an active list cannot be deleted', /Unpublish or archive/.test(r.error || ''), JSON.stringify(r))
r = await setStatus(S, L1, 'archived')
p = await price(CA, TEA, 11)
ok('archiving shop A rates: A falls back to its group rate ₹115', !r.error && n(p.p) === 115, JSON.stringify({ r, p }))
r = await order(R1, nextOrder(), [{ product_id: TEA, name: 'Tea', quantity: 11, price: 110 }])
ok('a cart still at the archived ₹110 is refused', /PRICE_CHANGED: the price of Tea is Rs 115.00/.test(r.error || ''), JSON.stringify(r))
r = await pg(`SELECT (items->0->>'price')::numeric p FROM orders WHERE user_id = '${R1}' ORDER BY created_at LIMIT 1`)
ok('orders placed earlier keep ₹110', n(r.rows?.[0]?.p) === 110, JSON.stringify(r))
r = await save(S, `'${S}', 'Shop A rates', '[]', '[]', '${L1}'`)
ok('an archived list cannot be edited', /archived/.test(r.error || ''), JSON.stringify(r))
r = await save(S, `'${S}', 'Shop A rates', '${j([{ product_id: TEA, price: 108 }])}', '${j([{ customer_id: CA }])}'`)
const L5 = r.rows?.[0]?.r?.price_list_id
ok('the archived name can be reused', !r.error && !!L5, JSON.stringify(r))
r = await setStatus(S, L1, 'draft')
ok('restoring is refused while another list has the name', /already called/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `SELECT erp_delete_price_list('${S}', '${L1}') AS r`)
ok('an archived list can be deleted', !r.error, JSON.stringify(r))
r = await save(S, `'${S}', 'Empty', '[]', '[]'`)
const L6 = r.rows?.[0]?.r?.price_list_id
r = await setStatus(S, L6, 'active')
ok('a list without products cannot be published', /Add at least one product/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `INSERT INTO seller_price_lists (seller_id, name) VALUES ('${S}', 'direct')`)
ok('direct writes to the tables are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(S, `UPDATE seller_price_list_items SET price = 1`)
ok('direct price edits are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// Variant lines and re-applying the migration

// ---------------------------------------------------------------------------
r = await pg(`
  CREATE TABLE IF NOT EXISTS product_variants (id uuid PRIMARY KEY, product_id uuid, price numeric, sku text,
    variant_value text, variant_type text, is_active boolean DEFAULT true);
`)
ok('product_variants stand-in (retailer-app table)', !r.error, r.error)
r = await pg(fs.readFileSync(MIGRATION, 'utf8'))
ok('the migration re-applies cleanly (idempotent)', !r.error, r.error)
const V1 = '90000000-0000-0000-0000-000000000002'
await pg(`INSERT INTO product_variants (id, product_id, price, sku, variant_value, variant_type) VALUES ('${V1}', '${TEA}', 50, 'T1', '1', 'kg')`)
r = await order(R3, nextOrder(), [{ product_id: TEA, variant_id: V1, name: 'Tea 1kg', quantity: 1, price: 40 }])
ok('a variant line below the variant price is refused', /PRICE_CHANGED: the price of Tea is Rs 50.00/.test(r.error || ''), JSON.stringify(r))
r = await order(R3, nextOrder(), [{ product_id: TEA, variant_id: V1, name: 'Tea 1kg', quantity: 1, price: 50 }])
ok('a variant line at the variant price is accepted', !r.error, r.error)
console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
