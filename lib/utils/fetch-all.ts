/**
 * Read every row of a Supabase/PostgREST query, 1,000 at a time.
 *
 * PostgREST returns at most `max-rows` (1,000 on this project) per request, silently.
 * A seller with 5,000 products saw only the first 1,000 (or the first 2,000 where a
 * page asked for `.limit(2000)`). `build` must return a NEW query each call, with a
 * stable `.order(...)` so pages do not overlap or skip rows.
 */
export async function fetchAllRows<T = any>(
  build: () => any,
  pageSize = 1000,
  maxRows = 100_000
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await build().range(from, from + pageSize - 1)
    if (error) throw error
    rows.push(...((data || []) as T[]))
    if (!data || data.length < pageSize) break
  }
  return rows
}
