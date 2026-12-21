/**
 * API Client Configuration
 * 
 * Provides configured Supabase clients for both client-side and server-side usage
 * with enhanced error handling, logging, and type safety.
 */

import { createClient as createSupabaseClient } from '@/lib/supabase'
import { Database } from '@/types/database'
import { ApiError, ErrorCode } from '@/types/api'

/**
 * Create a client-side Supabase client
 * Used in Client Components and browser contexts
 * 
 * NOTE: This now uses the singleton from @/lib/supabase to prevent multiple GoTrueClient instances
 */
export const createClient = () => {
  return createSupabaseClient()
}

/**
 * Create a server-side Supabase client
 * 
 * NOTE: This function is not available in this file to avoid importing next/headers.
 * For API route handlers use `createRouteClient` from '@/lib/api/route-guard'
 * (or the guards `requireUser` / `requireCompanyContext` / `requireCompanyAccess`).
 * For server components use `createServerClient` from '@/lib/supabase-server'.
 *
 * This stub throws deliberately so that accidental server usage fails loudly at the
 * call site instead of silently authenticating against a browser client.
 */
export const createServerClient = () => {
  throw new Error(
    'createServerClient cannot be used from @/lib/api/client. ' +
    'Use createRouteClient/requireCompanyContext from @/lib/api/route-guard in API routes, ' +
    'or createServerClient from @/lib/supabase-server in server components.'
  )
}

/**
 * API Client wrapper with enhanced functionality
 */
export class ApiClient {
  private client: ReturnType<typeof createClient>
  private isServer: boolean

  constructor(isServer = false) {
    this.isServer = isServer
    // Always use client component client - server client should use server-client.ts
    this.client = createClient()
  }

  /**
   * Get the underlying Supabase client
   */
  getClient() {
    return this.client
  }

  /**
   * Execute an authenticated request
   */
  async authenticatedRequest<T>(
    requestFn: (client: ReturnType<typeof createClient>) => Promise<T>
  ): Promise<T> {
    try {
      const { data: { session }, error } = await this.client.auth.getSession()
      
      if (error) {
        throw this.createApiError(
          ErrorCode.AUTHENTICATION_ERROR,
          'Failed to get session',
          error
        )
      }
      
      if (!session) {
        throw this.createApiError(
          ErrorCode.AUTHENTICATION_ERROR,
          'No active session found'
        )
      }
      
      return await requestFn(this.client)
    } catch (error) {
      if (error instanceof Error && 'code' in error) {
        throw error
      }
      throw this.createApiError(
        ErrorCode.INTERNAL_ERROR,
        'Request failed',
        error
      )
    }
  }

  /**
   * Validate database connection
   */
  async validateConnection(): Promise<{
    success: boolean
    message: string
    latency?: number
    serverTime?: string
  }> {
    try {
      const startTime = Date.now()
      
      const { data, error } = await this.client
        .from('profiles')
        .select('id')
        .limit(1)
        .maybeSingle()
      
      const latency = Date.now() - startTime
      
      if (error && error.code !== '42P01') {
        return {
          success: false,
          message: `Database error: ${error.message}`,
          latency
        }
      }
      
      return {
        success: true,
        message: `Successfully connected to Supabase`,
        latency,
        serverTime: new Date().toISOString()
      }
    } catch (error: any) {
      return {
        success: false,
        message: `Connection error: ${error.message}`
      }
    }
  }

  /**
   * Create a standardized API error
   */
  private createApiError(
    code: ErrorCode,
    message: string,
    details?: any
  ): ApiError {
    return {
      code,
      message,
      details: details ? { original: details } : undefined,
      timestamp: new Date().toISOString()
    }
  }
}

/**
 * Singleton instances for convenience
 */
let clientInstance: ApiClient | null = null
let serverInstance: ApiClient | null = null

/**
 * Get or create client-side API client instance
 */
export const getApiClient = (): ApiClient => {
  if (!clientInstance) {
    clientInstance = new ApiClient(false)
  }
  return clientInstance
}

/**
 * Get or create server-side API client instance
 */
export const getServerApiClient = (): ApiClient => {
  if (!serverInstance) {
    serverInstance = new ApiClient(true)
  }
  return serverInstance
}

/**
 * Legacy compatibility exports
 */
export const authenticatedRequest = async <T>(
  requestFn: (client: ReturnType<typeof createClient>) => Promise<T>
): Promise<T> => {
  const client = getApiClient()
  return client.authenticatedRequest(requestFn)
}

export const validateConnection = async () => {
  const client = getApiClient()
  return client.validateConnection()
}
