/**
 * Per-request Supabase identity for server code that does not hold a request-scoped client.
 *
 * WHY
 *   About 40 services build a module-level `createClient(URL, ANON_KEY)` and ~150 server
 *   modules import the browser singleton from `@/lib/supabase`. On the server neither has
 *   the caller's session, so every query ran as the anonymous role: RLS returned zero
 *   rows, writes were refused, and every erp_* command raised 28000. Routes that were
 *   meant to act for the signed-in seller silently acted for nobody.
 *
 * HOW
 *   A query resolves the CURRENT request's access token at the moment it is sent, from
 *   Next.js's request-scoped `cookies()` / `headers()` (backed by AsyncLocalStorage, so
 *   concurrent requests never see each other's token). The process-wide client therefore
 *   stays safe to share: it holds no session of its own (persistSession: false), and the
 *   token travels only on the outgoing request.
 *
 *   Order: an `Authorization: Bearer <jwt>` header on the incoming request (validated by
 *   middleware and again by PostgREST), else the auth-helpers session cookie (refreshed if
 *   expired). Outside a request (cron without cookies, scripts, build) there is no token and
 *   the anon key is used, exactly as before.
 *
 * Server-only in effect: in the browser every function here returns null immediately.
 */

type CookieStore = { get(name: string): { value: string } | undefined; getAll(): any[] }

const tokenCache = new WeakMap<object, Promise<string | null>>()

const BEARER_RE = /^Bearer\s+([A-Za-z0-9._~+/=-]+)$/i

function anonKey(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
}

async function loadRequestScope(): Promise<{ cookies: CookieStore; headers: Headers } | null> {
  if (typeof window !== 'undefined') return null
  try {
    const mod = await import('next/headers')
    // Both throw outside a request scope (cron without a request, module init, scripts).
    const [cookies, headers] = await Promise.all([mod.cookies(), mod.headers()])
    return { cookies: cookies as unknown as CookieStore, headers: headers as unknown as Headers }
  } catch {
    return null
  }
}

async function resolveToken(scope: { cookies: CookieStore; headers: Headers }): Promise<string | null> {
  const bearer = BEARER_RE.exec(scope.headers.get('authorization') || '')?.[1]
  if (bearer && bearer !== anonKey()) return bearer

  try {
    const { createRouteHandlerClient } = await import('@supabase/auth-helpers-nextjs')
    const client = createRouteHandlerClient({ cookies: () => scope.cookies } as any)
    const { data } = await client.auth.getSession()
    return data?.session?.access_token ?? null
  } catch (error) {
    // A refresh can try to write cookies where Next forbids it (Server Components).
    // Treat that as "no usable session" rather than failing the query.
    if (process.env.NODE_ENV === 'development') {
      console.warn('[supabase] could not resolve the request session:', (error as Error)?.message)
    }
    return null
  }
}

/**
 * The signed-in caller's access token for the request being served, or null.
 * Memoised per request.
 */
export async function getRequestAccessToken(): Promise<string | null> {
  const scope = await loadRequestScope()
  if (!scope) return null

  const key = scope.cookies as unknown as object
  let pending = tokenCache.get(key)
  if (!pending) {
    pending = resolveToken(scope)
    tokenCache.set(key, pending)
  }
  return pending
}

/**
 * fetch for supabase-js on the server: swap the anon bearer that supabase-js attaches when
 * it has no session for the caller's token. Requests that already carry a user JWT (e.g.
 * GoTrue's /user with an explicit token) are left untouched.
 */
export function createRequestAwareFetch(baseFetch: typeof fetch = fetch): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers)
    const current = headers.get('authorization')
    const anon = anonKey()
    if (!current || (anon && current === `Bearer ${anon}`)) {
      const token = await getRequestAccessToken()
      if (token) headers.set('authorization', `Bearer ${token}`)
    }
    return baseFetch(input, { ...init, headers })
  }) as typeof fetch
}

/**
 * Make `auth.getUser()` / `auth.getSession()` on a session-less server client answer for
 * the request's caller. Services call these to learn the user id; without this they got
 * "Auth session missing" on the server.
 */
export function bindAuthToRequest<T extends { auth: any }>(client: T): T {
  if (typeof window !== 'undefined') return client
  const auth = client.auth
  const originalGetUser = auth.getUser.bind(auth)
  const originalGetSession = auth.getSession.bind(auth)

  auth.getUser = async (jwt?: string) => {
    if (jwt) return originalGetUser(jwt)
    const token = await getRequestAccessToken()
    return token ? originalGetUser(token) : originalGetUser()
  }

  auth.getSession = async () => {
    const token = await getRequestAccessToken()
    if (!token) return originalGetSession()
    const { data, error } = await originalGetUser(token)
    if (error || !data?.user) return { data: { session: null }, error }
    return {
      data: {
        session: {
          access_token: token,
          token_type: 'bearer',
          user: data.user,
          // Not available server-side; callers only read the token and user.
          refresh_token: '',
          expires_in: 0,
          expires_at: 0,
        },
      },
      error: null,
    }
  }

  return client
}
