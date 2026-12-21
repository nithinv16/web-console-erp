/**
 * What an API route may tell a client about an error.
 *
 * Only messages the application wrote for the user are passed through: an `ApiError`
 * (lib/utils/errors.ts) with a 4xx statusCode, e.g. ValidationError / NotFoundError /
 * BusinessRuleError. Database (PostgREST) errors, provider errors and anything with a
 * 5xx status get `fallback`, so column names, constraint names, SQL fragments and stack
 * traces stay in the server log. `details` is never sent.
 */
export function publicErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const candidate = error as { name?: unknown; message?: unknown; statusCode?: unknown }
    const status = typeof candidate.statusCode === 'number' ? candidate.statusCode : 0
    if (status >= 400 && status < 500 && typeof candidate.message === 'string' && candidate.message) {
      return candidate.message.slice(0, 300)
    }
  }
  return fallback
}
