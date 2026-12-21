import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import { createClient as createSupabaseJsClient } from '@supabase/supabase-js'
import { Database } from '../types/database'
import { bindAuthToRequest, createRequestAwareFetch } from './supabase/request-session'

/**
 * The client type as the factory actually produces it.
 *
 * Deliberately NOT `SupabaseClient<Database>`. Supplying only the first type
 * argument leaves supabase-js to fill in its `Schema` parameter from defaults, and
 * because this project's hand-written `Database` tables have no `Relationships`
 * key they do not satisfy postgrest-js's `GenericSchema`. The fallback collapses
 * `Schema['Functions'][FnName]['Args']` to `never`, which makes every typed
 * `.rpc(name, args)` call fail with "argument is not assignable to parameter of
 * type 'never'". Deriving the type from the factory keeps the full inference.
 */
export type BrowserSupabaseClient = ReturnType<typeof createClientComponentClient<Database>>

// Singleton instance to prevent multiple GoTrueClient instances
// This is critical to avoid the "Multiple GoTrueClient instances detected" warning
let supabaseInstance: BrowserSupabaseClient | null = null

/**
 * Shared Supabase client.
 *
 * BROWSER: the auth-helpers cookie client, holding the signed-in session.
 *
 * SERVER: a session-less supabase-js client whose requests carry the CURRENT request's
 * access token, resolved per query from Next's request-scoped cookies / Authorization
 * header (lib/supabase/request-session.ts). Before this, the browser client was used on
 * the server too, where it has no cookies, so every server query ran as the anonymous
 * role. The instance holds no session (persistSession: false), so sharing it across
 * concurrent requests is safe: identity travels only on each outgoing request.
 *
 * Outside a request (cron jobs without cookies, scripts) the server client is anonymous,
 * as before. Prefer `requireUser()` / `createRouteClient()` in new route handlers.
 */
let serverInstance: BrowserSupabaseClient | null = null

function createServerSessionClient(): BrowserSupabaseClient {
  const client = createSupabaseJsClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'missing-anon-key',
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: createRequestAwareFetch() },
    }
  )
  return bindAuthToRequest(client) as unknown as BrowserSupabaseClient
}

export const createClient = () => {
  if (typeof window === 'undefined') {
    if (!serverInstance) serverInstance = createServerSessionClient()
    return serverInstance
  }

  if (supabaseInstance) {
    return supabaseInstance
  }

  supabaseInstance = createClientComponentClient<Database>()
  return supabaseInstance
}

// Export singleton instance for backward compatibility
// This ensures existing code that imports { supabase } continues to work
// Using a getter to ensure it's only created when accessed, not at module load time
export const supabase = (() => {
  // Return the singleton instance, creating it if needed
  return createClient()
})()

// Helper function for authenticated requests
export const authenticatedRequest = async (requestFn: Function) => {
  try {
    const supabase = createClient()
    const { data: { session }, error } = await supabase.auth.getSession()
    
    if (error) {
      console.error('Error getting session:', error)
      throw error
    }
    
    if (!session) {
      throw new Error('No active session found')
    }
    
    return await requestFn()
  } catch (error) {
    console.error('Error in authenticated request:', error)
    throw error
  }
}

// Validate connection
export const validateConnection = async (): Promise<{
  success: boolean
  message: string
  serverTime?: string
}> => {
  try {
    const supabase = createClient()
    const startTime = Date.now()
    
    const { data, error } = await supabase
      .from('profiles')
      .select('id')
      .limit(1)
      .maybeSingle()
    
    if (error && error.code !== '42P01') {
      return {
        success: false,
        message: `Database error: ${error.message}`
      }
    }
    
    const pingTime = Date.now() - startTime
    return {
      success: true,
      message: `Successfully connected to Supabase (${pingTime}ms)`,
      serverTime: new Date().toISOString()
    }
  } catch (error: any) {
    return {
      success: false,
      message: `Connection error: ${error.message}`
    }
  }
}