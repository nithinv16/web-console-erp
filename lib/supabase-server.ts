import { createServerComponentClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { Database } from '@/types/database'

/**
 * Server-side Supabase client.
 *
 * Next.js 15 made `cookies()` async, so it must be awaited and the resolved store
 * handed to the auth helper. Passing the `cookies` function itself produces
 * "cookies() should be awaited before using its value" and leaves auth cookies
 * unreliable to read.
 */
export const createServerClient = async () => {
  const cookieStore = await cookies()
  return createServerComponentClient<Database>({ cookies: () => cookieStore } as any)
}

// Helper function for server-side authenticated requests
export const serverAuthenticatedRequest = async (requestFn: Function) => {
  try {
    const supabase = await createServerClient()
    const { data: { session }, error } = await supabase.auth.getSession()
    
    if (error) {
      console.error('Error getting session:', error)
      throw error
    }
    
    if (!session) {
      throw new Error('No active session found')
    }
    
    return await requestFn(supabase)
  } catch (error) {
    console.error('Error in server authenticated request:', error)
    throw error
  }
}