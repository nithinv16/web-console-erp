// Tests for 20261231000000_invoice_designs.sql: design drafts, immutable published
// versions, defaults per document and paper, the version a bill is issued with, and the
// share log.
// Run: node scripts/db-tests/invoice_designs.test.mjs
import { buildDb } from './harness.mjs'

const db = await buildDb({ extra: [] })
const S = '00000000-0000-0000-0000-00000000000a'
const S2 = '00000000-0000-0000-0000-00000000000b'
const R = '00000000-0000-0000-0000-0000000000cc'
const CA = '20000000-0000-0000-0000-00000000000a'
const TEA = '10000000-0000-0000-0000-00000000000a'

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name) } else { fail++; console.log('FAIL', name, extra) }
}
async function asOne(uid, sql) {
  await db.exec('RESET ROLE')
  await db.query(`SELECT set_config('request.jwt.claim.sub', $1, false), set_config('request.jwt.claim.role', 'authenticated', false),
                         set_config('request.jwt.claims', $2, false)`, [uid ?? '', JSON.stringify({ sub: uid, role: 'authenticated' })])
  await db.exec('SET ROLE authenticated')
  try { return { rows: (await db.query(sql)).rows } } catch (e) { return { error: e.message } } finally { await db.exec('RESET ROLE') }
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
const one = async (sql, uid = S) => { const r = await asOne(uid, sql); return r.error ? { error: r.error } : r.rows[0]?.r }
const save = (id, name, paper, settings, docType = 'invoice') =>
  one(`SELECT erp_save_invoice_design('${S}', ${id ? `'${id}'` : 'NULL'}, '${name}', '${docType}', '${paper}', '${j(settings)}') AS r`)
const publish = (id) => one(`SELECT erp_publish_invoice_design('${S}', '${id}') AS r`)
const bill = async (extra = '') => (await one(`SELECT erp_create_invoice(p_seller_id => '${S}', p_customer_id => '${CA}',
  p_lines => '${j([{ product_id: TEA, quantity: 1, unit_price: 100 }])}', p_request_id => 'inv-${++req}'${extra}) AS r`)).invoice_id
const designOf = async (inv) => (await pg(`SELECT design_version_id d, roll_design_version_id r FROM invoices WHERE id = '${inv}'`)).rows[0]

let r = await pg(`
  INSERT INTO auth.users (id, phone) VALUES ('${S}','9000000001'),('${S2}','9000000002'),('${R}','9000000003');
  INSERT INTO profiles (id, phone_number, role) VALUES ('${S}','9000000001','seller'),('${S2}','9000000002','seller'),('${R}','9000000003','retailer');
  INSERT INTO seller_details (user_id, business_name, owner_name, seller_type, status) VALUES ('${S}','A Traders','Asha','wholesaler','approved'),('${S2}','B Traders','Babu','wholesaler','approved');
  INSERT INTO customers (id, seller_id, business_name, phone_number) VALUES ('${CA}','${S}','Shop A','9000000011');
  INSERT INTO products (id, seller_id, name, price, tax_rate, unit) VALUES ('${TEA}','${S}','Tea',100,0,'pcs');
`)
ok('fixtures', !r.error, r.error)
await as(S, `SELECT erp_apply_stock_movement('${S}', '${TEA}', erp_ensure_default_warehouse('${S}'), 'in', 50, 60) AS r`)

// ---------------------------------------------------------------------------
// Settings are checked
// ---------------------------------------------------------------------------
r = await save(null, 'Bad', 'a4', { accent: 'red' })
ok('a colour that is not #RRGGBB is refused', /must look like/.test(r?.error || ''), JSON.stringify(r))
r = await save(null, 'Bad', 'a4', { logo: 'javascript:alert(1)' })
ok('a logo that is not an image data URL is refused', /PNG, JPEG or WebP/.test(r?.error || ''), JSON.stringify(r))
r = await save(null, 'Bad', 'a4', { language: 'fr' })
ok('an unsupported language is refused', /Language must be/.test(r?.error || ''), JSON.stringify(r))
r = await save(null, 'Design A', 'a4', { accent: '#1F4E79', language: 'ml', show: { hsn: true, totals: false, signature: 'yes' }, script: '<b>x</b>',
  logo: 'data:image/png;base64,iVBORw0KGgo=' })
const A = r?.design_id
ok('save design A as a draft', !!A, JSON.stringify(r))
r = await pg(`SELECT draft_settings s FROM invoice_designs WHERE id = '${A}'`)
const st = r.rows[0].s
ok('unknown keys are dropped; required parts (totals) cannot be switched off', !('script' in st) && !('totals' in (st.show || {})) && st.show.hsn === true && st.accent === '#1F4E79', JSON.stringify(st))
r = await save(null, ' design a ', 'a5', {})
ok('two designs with the same name are refused', /already have a design called/.test(r?.error || ''), JSON.stringify(r))

// ---------------------------------------------------------------------------
// F11.1: publish A, bill 1; switch to B, bill 2
// ---------------------------------------------------------------------------
const INV0 = await bill()
ok('a bill made before any design is published has none (built-in design)', (await designOf(INV0)).d == null)
r = await publish(A)
const A1 = r?.version_id
ok('publish A: version 1, and the default for A4 bills', r?.version === 1 && r.is_default === true, JSON.stringify(r))
const INV1 = await bill()
ok('bill 1 is issued with A v1', (await designOf(INV1)).d === A1)
r = await save(null, 'Design B', 'a4', { accent: '#7A1F1F', language: 'en' })
const B = r?.design_id
r = await one(`SELECT erp_set_default_invoice_design('${S}', '${B}') AS r`)
ok('an unpublished design cannot be the default', /Publish the design/.test(r?.error || ''), JSON.stringify(r))
r = await publish(B)
const B1 = r?.version_id
ok('publishing B does not take over the default by itself', r?.is_default === false, JSON.stringify(r))
await one(`SELECT erp_set_default_invoice_design('${S}', '${B}') AS r`)
const INV2 = await bill()
ok('F11.1: bill 2 uses B, bill 1 keeps A', (await designOf(INV2)).d === B1 && (await designOf(INV1)).d === A1)
r = await save(A, 'Design A', 'a4', { accent: '#000000' })
r = await publish(A)
ok('a changed A is published as version 2', r?.version === 2, JSON.stringify(r))
ok('...bill 1 still points at A v1', (await designOf(INV1)).d === A1)
r = await pg(`UPDATE invoices SET design_version_id = '${B1}' WHERE id = '${INV1}'`)
ok("a bill's design cannot be switched later", !r.error && (await designOf(INV1)).d === A1, JSON.stringify(r))
r = await pg(`UPDATE invoice_design_versions SET settings = '{}' WHERE id = '${A1}'`)
ok('a published version cannot be edited, even directly', /cannot be changed/.test(r.error || ''), JSON.stringify(r))
r = await publish(A)
ok('publishing without changes does nothing', r?.unchanged === true, JSON.stringify(r))
r = await one(`SELECT erp_restore_invoice_design('${S}', '${A}', '${A1}') AS r`)
r = await pg(`SELECT draft_settings->>'accent' a, has_unpublished h FROM invoice_designs WHERE id = '${A}'`)
ok('restore v1 into the draft', r.rows[0].a === '#1F4E79' && r.rows[0].h === true, JSON.stringify(r.rows))
r = await save(A, 'Design A', 'thermal80', {})
ok('a published design keeps its paper', /keeps its document type and paper/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_duplicate_invoice_design('${S}', '${B}', 'B thermal', 'thermal80') AS r`)
const BT = r?.design_id
r = await publish(BT)
ok('a thermal copy of B becomes the default for roll paper', r?.is_default === true, JSON.stringify(r))
const INV3 = await bill()
const d3 = await designOf(INV3)
ok('new bills carry both the page and the roll design', d3.d === B1 && d3.r === r.version_id, JSON.stringify(d3))
const ITEM3 = (await pg(`SELECT id FROM invoice_items WHERE invoice_id = '${INV3}'`)).rows[0].id
await as(S, `SELECT erp_create_credit_note('${S}', '${INV3}', '${j([{ invoice_item_id: ITEM3, quantity: 1 }])}', 'return') AS r`)
r = await pg(`SELECT design_version_id d FROM invoices WHERE reverses_invoice_id = '${INV3}'`)
ok('a credit note uses the invoice design when there is no credit-note design', r.rows[0].d === B1, JSON.stringify(r.rows))
r = await one(`SELECT erp_archive_invoice_design('${S}', '${B}') AS r`)
ok('the default design cannot be archived', /is a default/.test(r?.error || ''), JSON.stringify(r))
r = await one(`SELECT erp_archive_invoice_design('${S}', '${A}') AS r`)
ok('another design can', r?.archived === true, JSON.stringify(r))
ok('...and its bills keep their version', (await designOf(INV1)).d === A1)

// ---------------------------------------------------------------------------
// F11.3: share log; nothing else changes
// ---------------------------------------------------------------------------
const before = (await pg(`SELECT (SELECT count(*) FROM invoices) i, (SELECT count(*) FROM payments) p, (SELECT count(*) FROM inventory_transactions) t`)).rows[0]
const share = (status, extra = {}) => one(`SELECT erp_log_invoice_share('${S}', '${INV1}', 'whatsapp', '${status}', ${extra.to ? `'${extra.to}'` : 'NULL'},
  ${extra.err ? `'${extra.err}'` : 'NULL'}, 'a4', ${extra.of ? `'${extra.of}'` : 'NULL'}) AS r`)
r = await share('cancelled', { to: '9000000011' })
ok('a cancelled share is recorded as cancelled', !!r?.event_id, JSON.stringify(r))
r = await share('failed', { to: '12345' })
ok('a recipient that is not a mobile number is refused', /Indian mobile number/.test(r?.error || ''), JSON.stringify(r))
const F = (await share('failed', { to: '+91 90000 00011', err: 'network' }))?.event_id
r = await share('done', { to: '9000000011', of: F })
ok('a retry after a failure is linked to it', !!r?.event_id, JSON.stringify(r))
r = await pg(`SELECT id, status, recipient, attempt_of, design_version_id = '${A1}' v FROM invoice_share_events WHERE invoice_id = '${INV1}' ORDER BY status`)
const byStatus = Object.fromEntries(r.rows.map((x) => [x.status, x]))
ok('F11.3: three attempts on the original bill, the issued design recorded', r.rows.length === 3 && r.rows.every((x) => x.v)
  && byStatus.failed?.recipient === '+919000000011' && byStatus.done?.attempt_of === byStatus.failed?.id && !!byStatus.cancelled, JSON.stringify(r.rows))
const after = (await pg(`SELECT (SELECT count(*) FROM invoices) i, (SELECT count(*) FROM payments) p, (SELECT count(*) FROM inventory_transactions) t`)).rows[0]
ok('...no bill, payment or stock movement was created', JSON.stringify(before) === JSON.stringify(after), JSON.stringify({ before, after }))

// ---------------------------------------------------------------------------
// Isolation
// ---------------------------------------------------------------------------
r = await as(S2, `SELECT count(*) c FROM invoice_designs`)
ok('another seller sees no designs', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S2, `SELECT erp_publish_invoice_design('${S2}', '${B}') AS r`)
ok("another seller cannot publish this seller's design", /not found/.test(r.error || ''), JSON.stringify(r))
r = await as(S2, `SELECT erp_log_invoice_share('${S2}', '${INV1}', 'print', 'done') AS r`)
ok("another seller cannot log shares on this seller's bill", /not found/.test(r.error || ''), JSON.stringify(r))
r = await as(R, `SELECT count(*) c FROM invoice_design_versions`)
ok('a retailer reads nothing', n(r.rows?.[0]?.c) === 0, JSON.stringify(r))
r = await as(S, `UPDATE invoice_designs SET name = 'x'`)
ok('direct edits are refused', /permission denied/.test(r.error || ''), JSON.stringify(r))

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
