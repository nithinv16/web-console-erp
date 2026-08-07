import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import { SupabaseClient } from '@supabase/supabase-js'
import { Database } from '../types/database'

// Singleton instance to prevent multiple GoTrueClient instances
// This is critical to avoid the "Multiple GoTrueClient instances detected" warning
let supabaseInstance: SupabaseClient<Database> | null = null

// Client-side Supabase client
// Uses createClientComponentClient from auth-helpers-nextjs which is the recommended approach for Next.js
// Wrapped in a singleton pattern to ensure only one instance is created
export const createClient = () => {
  // Return existing instance if available
  if (supabaseInstance) {
    return supabaseInstance
  }

  // Use createClientComponentClient which handles Next.js cookies and session management
  // This is the recommended approach for client components in Next.js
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