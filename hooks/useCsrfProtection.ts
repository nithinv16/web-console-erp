/**
 * CSRF Protection Hook
 * 
 * Provides CSRF token management for React components
 */

import { useEffect, useState } from 'react'

export interface CsrfToken {
  token: string | null
  loading: boolean
  error: string | null
}

/**
 * Hook to manage CSRF token
 */
export function useCsrfProtection(): CsrfToken {
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchCsrfToken = async () => {
      try {
        setLoading(true)
        setError(null)

        // Try to get token from cookie first
        const cookieToken = document.cookie
          .split('; ')
          .find(row => row.startsWith('csrf-token='))
          ?.split('=')[1]
        
        if (cookieToken) {
          setToken(cookieToken)
          setLoading(false)
          return
        }

        // If no cookie token, request one from the server
        const response = await fetch('/api/csrf-token', {
          method: 'GET',
          credentials: 'include',
        })

        if (!response.ok) {
          throw new Error('Failed to fetch CSRF token')
        }

        const data = await response.json()
        setToken(data.token)
      } catch (err) {
        console.error('Error fetching CSRF token:', err)
        setError(err instanceof Error ? err.message : 'Unknown error')
      } finally {
        setLoading(false)
      }
    }

    fetchCsrfToken()
  }, [])

  return { token, loading, error }
}

/**
 * Add CSRF token to request headers
 */
export function addCsrfHeader(
  headers: HeadersInit = {},
  token: string | null
): HeadersInit {
  if (!token) {
    return headers
  }

  const headersObj = headers instanceof Headers
    ? Object.fromEntries(headers.entries())
    : headers

  return {
    ...headersObj,
    'X-CSRF-Token': token,
  }
}

/**
 * Fetch with CSRF protection
 */
export async function fetchWithCsrf(
  url: string,
  options: RequestInit = {}
): Promise<Response> {
  // Get CSRF token from cookie
  const csrfToken = document.cookie
    .split('; ')
    .find(row => row.startsWith('csrf-token='))
    ?.split('=')[1]

  // Add CSRF token to headers for state-changing methods
  const method = options.method?.toUpperCase() || 'GET'
  const requiresCsrf = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)

  if (requiresCsrf && csrfToken) {
    options.headers = addCsrfHeader(options.headers, csrfToken)
  }

  // Include credentials to send cookies
  options.credentials = options.credentials || 'include'

  return fetch(url, options)
}

/**
 * Hook for making CSRF-protected API calls
 */
export function useCsrfFetch() {
  const { token, loading, error } = useCsrfProtection()

  const csrfFetch = async (
    url: string,
    options: RequestInit = {}
  ): Promise<Response> => {
    if (loading) {
      throw new Error('CSRF token is still loading')
    }

    if (error) {
      throw new Error(`CSRF token error: ${error}`)
    }

    // Add CSRF token to headers for state-changing methods
    const method = options.method?.toUpperCase() || 'GET'
    const requiresCsrf = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)

    if (requiresCsrf && token) {
      options.headers = addCsrfHeader(options.headers, token)
    }

    // Include credentials to send cookies
    options.credentials = options.credentials || 'include'

    return fetch(url, options)
  }

  return {
    csrfFetch,
    token,
    loading,
    error,
  }
}
