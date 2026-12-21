/** Id validation shared by the mobile API (pure; no Next.js / Supabase imports). */

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value)
}

/** Ids generated on the device (`visit_1730000000_abc`, `ORD-...`): printable, no separators PostgREST treats specially. */
export const CLIENT_ID_RE = /^[A-Za-z0-9_.:-]{1,128}$/

export function isClientId(value: unknown): value is string {
  return typeof value === 'string' && CLIENT_ID_RE.test(value)
}
