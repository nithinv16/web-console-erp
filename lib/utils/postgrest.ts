/**
 * Helpers for composing PostgREST filter strings by hand.
 *
 * `.or('a.ilike.%x%,b.ilike.%x%')` is parsed by PostgREST: ',' separates conditions,
 * '(' / ')' group them and double quotes delimit values. A user search term
 * interpolated into that string unmodified can therefore add conditions of its own
 * (e.g. "x,is_system_account.eq.true"). Run every user-supplied value through
 * `escapeOrValue` before interpolating it into `.or()` / `.filter()` strings.
 *
 * Prefer the builder methods (`.eq()`, `.ilike()`, ...) where possible: they encode
 * the value for you.
 */

/** Maximum length kept from a user search term. */
export const MAX_FILTER_VALUE_LENGTH = 200

/**
 * Make a user value safe to embed in a PostgREST logic-tree filter string.
 *
 * Removes control characters and the characters that are structural in the filter
 * grammar (`,` `(` `)` `"` `'` `\`), trims, and bounds the length. Letters, digits,
 * spaces, '-', '.', '@', '/', '%' and '_' are kept so ordinary searches (names, phone
 * numbers, invoice numbers such as INV/2627/000123, emails) still work.
 */
export function escapeOrValue(value: unknown, maxLength: number = MAX_FILTER_VALUE_LENGTH): string {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[,()"'\\]/g, '')
    .trim()
    .slice(0, maxLength)
}

/**
 * Build `col1.ilike.%term%,col2.ilike.%term%` for `.or()` from a user search term.
 * Returns null when nothing searchable is left after escaping (skip the filter then).
 */
export function ilikeAnyOf(columns: readonly string[], term: unknown): string | null {
  const safe = escapeOrValue(term)
  if (!safe) return null
  return columns.map(column => `${column}.ilike.%${safe}%`).join(',')
}
