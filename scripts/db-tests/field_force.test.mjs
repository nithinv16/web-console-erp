// Functional tests for 20261031000003_field_force.sql (field_visits, visit_photos, and the
// visit-photos Storage policies), run against the full migration chain in PGlite.
// Requests are simulated the way PostgREST runs them: SET ROLE authenticated/anon plus
// request.jwt.claim(s) settings. Run: node scripts/db-tests/field_force.test.mjs
import fs from 'fs'
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const MIGRATION = new URL('../../supabase/migrations/20261031000003_field_force.sql', import.meta.url)

const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const CUST_A = '20000000-0000-0000-0000-00000000000a'
const CUST_B = '20000000-0000-0000-0000-00000000000b'
const PROD_A = '10000000-0000-0000-0000-00000000000a'
const PROD_B = '10000000-0000-0000-0000-00000000000b'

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

// ---------------- fixtures ----------------
let r = await asPostgres(`
  INSERT INTO auth.users (id, phone) VALUES ('${A}','9000000001'),('${B}','9000000002');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${A}','9000000001','seller'),('${B}','9000000002','seller');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status)
    VALUES ('${A}','A Traders','Asha','wholesaler','approved'),('${B}','B Traders','Bala','wholesaler','approved');
  INSERT INTO products (id, seller_id, name, price, tax_rate, hsn_code, unit)
    VALUES ('${PROD_A}','${A}','Rice 5kg',100,5,'1006','pcs'),('${PROD_B}','${B}','Dal 1kg',80,5,'0713','pcs');
  INSERT INTO customers (id, seller_id, business_name, phone_number, state_code)
    VALUES ('${CUST_A}','${A}','A Shop','9876543210','27'),('${CUST_B}','${B}','B Shop','9111111111','27');
`)
ok('fixtures', !r.error, r.error)

r = await as(B, `SELECT erp_create_sales_order(p_seller_id => '${B}', p_lines => '[{"product_id":"${PROD_B}","quantity":1}]', p_customer_id => '${CUST_B}', p_status => 'confirmed') AS r`)
const soB = r.rows?.[0]?.r?.sales_order_id
ok("fixture: B's sales order", !!soB, JSON.stringify(r))
r = await as(A, `SELECT erp_create_sales_order(p_seller_id => '${A}', p_lines => '[{"product_id":"${PROD_A}","quantity":2}]', p_customer_id => '${CUST_A}', p_status => 'confirmed', p_reference_number => 'ORD-local-1', p_request_id => 'mobile:ORD-local-1') AS r`)
const soA = r.rows?.[0]?.r?.sales_order_id
ok("fixture: A's sales order (mobile request id)", !!soA, JSON.stringify(r))

// ---------------- field_visits: own rows ----------------
r = await as(A, `INSERT INTO field_visits (customer_id, client_visit_id, check_in_at, check_in_lat, check_in_lng, purpose)
                 VALUES ('${CUST_A}', 'visit_1', now(), 19.076090, 72.877426, 'order') RETURNING id, seller_id`)
const visitA = r.rows?.[0]?.id
ok('seller inserts own visit (seller_id defaults to auth.uid())', r.rows?.[0]?.seller_id === A, JSON.stringify(r))

r = await as(A, `SELECT count(*)::int AS n FROM field_visits`)
ok('seller reads own visits', one(r) === 1, JSON.stringify(r))

r = await as(A, `UPDATE field_visits SET order_id = '${soA}', check_out_at = now(), outcome = 'ordered' WHERE id = '${visitA}' RETURNING order_id`)
ok("seller links own sales order to visit", r.rows?.[0]?.order_id === soA, JSON.stringify(r))

// ---------------- cross-tenant references ----------------
r = await as(A, `INSERT INTO field_visits (customer_id, client_visit_id) VALUES ('${CUST_B}', 'visit_x')`)
ok("cannot reference another seller's customer (42501)", r.code === '42501', JSON.stringify(r))

r = await as(A, `UPDATE field_visits SET customer_id = '${CUST_B}' WHERE id = '${visitA}'`)
ok("cannot re-point a visit to another seller's customer", r.code === '42501', JSON.stringify(r))

r = await as(A, `INSERT INTO field_visits (customer_id, client_visit_id, order_id) VALUES ('${CUST_A}', 'visit_y', '${soB}')`)
ok("cannot reference another seller's sales order (42501)", r.code === '42501', JSON.stringify(r))

r = await as(A, `INSERT INTO field_visits (seller_id, customer_id, client_visit_id) VALUES ('${B}', '${CUST_B}', 'visit_z')`)
ok('cannot insert a visit as another seller (RLS)', /row-level security/.test(r.error || ''), JSON.stringify(r))

// ---------------- isolation ----------------
r = await as(B, `SELECT count(*)::int AS n FROM field_visits`)
ok("other seller cannot read A's visits", one(r) === 0, JSON.stringify(r))

r = await as(B, `UPDATE field_visits SET notes = 'hijack' WHERE id = '${visitA}' RETURNING id`)
ok("other seller cannot update A's visits", !r.error && r.rows.length === 0, JSON.stringify(r))

r = await as(B, `DELETE FROM field_visits WHERE id = '${visitA}' RETURNING id`)
ok("other seller cannot delete A's visits", !r.error && r.rows.length === 0, JSON.stringify(r))

// B may use the same client id for their own visit (unique per seller).
r = await as(B, `INSERT INTO field_visits (customer_id, client_visit_id) VALUES ('${CUST_B}', 'visit_1') RETURNING id`)
ok('client_visit_id is unique per seller, not globally', !!r.rows?.[0]?.id, JSON.stringify(r))

// ---------------- idempotent upsert by client_visit_id ----------------
const upsert = (notes) => `INSERT INTO field_visits (seller_id, customer_id, client_visit_id, check_in_at, notes)
  VALUES ('${A}', '${CUST_A}', 'visit_retry', '2026-10-31T10:00:00+05:30', '${notes}')
  ON CONFLICT (seller_id, client_visit_id) DO UPDATE SET notes = EXCLUDED.notes
  RETURNING id`
const first = await as(A, upsert('first'))
const second = await as(A, upsert('second'))
ok('upsert replay returns the same row id', first.rows?.[0]?.id && first.rows[0].id === second.rows?.[0]?.id,
  JSON.stringify([first, second]))
r = await as(A, `SELECT count(*)::int AS n, max(notes) AS notes FROM field_visits WHERE client_visit_id = 'visit_retry'`)
ok('upsert replay leaves exactly one row (latest values)', r.rows?.[0]?.n === 1 && r.rows[0].notes === 'second', JSON.stringify(r))

r = await as(A, `INSERT INTO field_visits (customer_id, client_visit_id) VALUES ('${CUST_A}', 'visit_retry')`)
ok('plain duplicate insert rejected (23505)', r.code === '23505', JSON.stringify(r))

r = await as(A, `INSERT INTO field_visits (client_visit_id, check_in_lat) VALUES ('visit_badlat', 123)`)
ok('out-of-range latitude rejected', !!r.error, JSON.stringify(r))

// ---------------- anon ----------------
r = await as(null, `SELECT count(*) FROM field_visits`, 'anon')
ok('anon cannot read field_visits', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(null, `INSERT INTO field_visits (seller_id, client_visit_id) VALUES ('${A}', 'anon_visit')`, 'anon')
ok('anon cannot insert field_visits', /permission denied/.test(r.error || ''), JSON.stringify(r))
r = await as(null, `SELECT count(*) FROM visit_photos`, 'anon')
ok('anon cannot read visit_photos', /permission denied/.test(r.error || ''), JSON.stringify(r))

// ---------------- visit_photos ----------------
r = await as(A, `INSERT INTO visit_photos (visit_id, storage_path, content_type, size_bytes, client_photo_id)
                 VALUES ('${visitA}', '${A}/${visitA}/p1.jpg', 'image/jpeg', 1000, 'photo_1') RETURNING seller_id`)
ok('seller attaches a photo to own visit', r.rows?.[0]?.seller_id === A, JSON.stringify(r))

r = await as(A, `INSERT INTO visit_photos (visit_id, storage_path, content_type, client_photo_id)
                 VALUES ('${visitA}', '${A}/${visitA}/p2.jpg', 'image/jpeg', 'photo_1')`)
ok('client_photo_id is idempotent (duplicate rejected)', r.code === '23505', JSON.stringify(r))

r = await as(A, `INSERT INTO visit_photos (visit_id, storage_path) VALUES ('${visitA}', '${B}/${visitA}/p.jpg')`)
ok("photo path outside own folder rejected", r.code === '42501', JSON.stringify(r))

r = await as(B, `INSERT INTO visit_photos (visit_id, storage_path) VALUES ('${visitA}', '${B}/${visitA}/p.jpg')`)
ok("cannot attach a photo to another seller's visit", r.code === '42501', JSON.stringify(r))

r = await as(A, `INSERT INTO visit_photos (visit_id, storage_path, content_type) VALUES ('${visitA}', '${A}/${visitA}/p.gif', 'image/gif')`)
ok('non-image content type rejected', !!r.error, JSON.stringify(r))

r = await as(B, `SELECT count(*)::int AS n FROM visit_photos`)
ok("other seller cannot read A's photos", one(r) === 0, JSON.stringify(r))

r = await as(A, `SELECT has_function_privilege('authenticated', 'erp_guard_field_visit_tenancy()', 'EXECUTE') AS x`)
ok('guard trigger function not callable by authenticated', one(r) === false, JSON.stringify(r))

// Cascade: deleting the visit removes its photos.
r = await as(A, `DELETE FROM field_visits WHERE id = '${visitA}' RETURNING id`)
ok('seller deletes own visit', r.rows?.length === 1, JSON.stringify(r))
r = await asPostgres(`SELECT count(*)::int AS n FROM visit_photos WHERE visit_id = '${visitA}'`)
ok('photos cascade with the visit', one(r) === 0, JSON.stringify(r))

// ---------------- storage branch ----------------
ok('storage schema absent: migration skipped storage', one(await asPostgres(`SELECT to_regclass('storage.buckets') IS NULL`)) === true)

// Minimal stand-in for Supabase Storage, then re-apply the migration (it must be idempotent).
r = await asPostgres(`
  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false,
                                file_size_limit bigint, allowed_mime_types text[]);
  CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                                bucket_id text REFERENCES storage.buckets(id), name text, owner uuid DEFAULT auth.uid());
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  GRANT USAGE ON SCHEMA storage TO anon, authenticated;
  GRANT ALL ON storage.objects TO anon, authenticated;
  GRANT SELECT ON storage.buckets TO anon, authenticated;
  INSERT INTO storage.buckets (id, name) VALUES ('other', 'other');
`)
ok('storage stub created', !r.error, r.error)
r = await asPostgres(fs.readFileSync(MIGRATION, 'utf8'))
ok('migration re-applies cleanly with storage present', !r.error, r.error)
r = await asPostgres(`SELECT public, file_size_limit, allowed_mime_types::text AS m FROM storage.buckets WHERE id = 'visit-photos'`)
ok('private visit-photos bucket created with limits',
  r.rows?.[0]?.public === false && Number(r.rows[0].file_size_limit) === 5242880 && /image\/webp/.test(r.rows[0].m || ''),
  JSON.stringify(r))

r = await as(A, `INSERT INTO storage.objects (bucket_id, name) VALUES ('visit-photos', '${A}/v/1.jpg') RETURNING id`)
ok('authenticated user uploads under own prefix', r.rows?.length === 1, JSON.stringify(r))
r = await as(A, `INSERT INTO storage.objects (bucket_id, name) VALUES ('visit-photos', '${B}/v/1.jpg')`)
ok("cannot upload under another user's prefix", /row-level security/.test(r.error || ''), JSON.stringify(r))
r = await as(A, `INSERT INTO storage.objects (bucket_id, name) VALUES ('other', '${A}/v/1.jpg')`)
ok('policy does not open other buckets', /row-level security/.test(r.error || ''), JSON.stringify(r))
r = await as(B, `SELECT count(*)::int AS n FROM storage.objects WHERE bucket_id = 'visit-photos'`)
ok("other user cannot list A's objects", one(r) === 0, JSON.stringify(r))
r = await as(A, `SELECT count(*)::int AS n FROM storage.objects WHERE bucket_id = 'visit-photos'`)
ok('owner can read own objects', one(r) === 1, JSON.stringify(r))
r = await as(null, `INSERT INTO storage.objects (bucket_id, name) VALUES ('visit-photos', '${A}/v/2.jpg')`, 'anon')
ok('anon cannot upload', /row-level security/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
