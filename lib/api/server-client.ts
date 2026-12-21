/**
 * Server-side API Client Configuration
 * 
 * Provides server-side Supabase client functions.
 * This file can only be imported in Server Components, API routes, or server actions.
 */

'use server'

import { createServerComponentClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { Database } from '@/types/database'
import { ApiError, ErrorCode } from '@/types/api'

/**
 * Create a server-side Supabase client
 * Used in Server Components, API routes, and server actions
 */
export const createServerClient = async () => {
  // Next.js 15: `cookies()` is async and must be awaited before use.
  const cookieStore = await cookies()
  return createServerComponentClient<Database>({ cookies: () => cookieStore } as any)
}

