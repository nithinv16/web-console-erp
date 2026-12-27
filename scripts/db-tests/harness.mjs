// Applies the stub shared schema + every dated migration (in order) to a fresh PGlite,
// optionally followed by extra files given on the command line. Exits non-zero on failure.
import { PGlite } from '@electric-sql/pglite'
import fs from 'fs'
import path from 'path'

const REPO = new URL('../..', import.meta.url).pathname
const MIG = path.join(REPO, 'supabase/migrations')

export async function buildDb({ extra = [], quiet = true } = {}) {
  const db = new PGlite()
  const notices = []
  db.onNotification?.(() => {})
  const run = async (label, sql) => {
    try {
      await db.exec(sql)
      if (!quiet) console.log('ok  ', label)
    } catch (e) {
      throw new Error(`${label}: ${e.message}${e.where ? '\n  where: ' + e.where : ''}`)
    }
  }
  await run('stub', fs.readFileSync(new URL('./stub_shared_schema.sql', import.meta.url), 'utf8'))
  // 2026 onwards (older migrations are covered by the stub schema).
  const files = fs.readdirSync(MIG).filter(f => /^(202[6-9]|20[3-9]\d)\d+_.*\.sql$/.test(f)).sort()
  for (const f of files) await run(f, fs.readFileSync(path.join(MIG, f), 'utf8'))
  for (const f of extra) await run(path.basename(f), fs.readFileSync(f, 'utf8'))
  return db
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildDb({ extra: process.argv.slice(2), quiet: false })
    .then(() => console.log('ALL MIGRATIONS APPLIED'))
    .catch(e => { console.error('FAILED', e.message); process.exit(1) })
}
