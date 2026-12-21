/**
 * Server-side Supabase client
 * 
 * This file can only be imported in Server Components, API routes, or server actions.
 * It uses next/headers which is not available in client components.
 */

import { createServerComponentClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { Database } from '@/types/database'

/**
 * Create a server-side Supabase client
 * Used in Server Components, API routes, and server actions
 */
export const createClient = async () => {
  // Next.js 15: `cookies()` is async and must be awaited before use.
  const cookieStore = await cookies()
  return createServerComponentClient<Database>({ cookies: () => cookieStore } as any)
}

/**
 * Helper function for server-side authenticated requests
 */
export const serverAuthenticatedRequest = async (requestFn: (supabase: Awaited<ReturnType<typeof createClient>>) => Promise<any>) => {
  try {
    const supabase = await createClient()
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

