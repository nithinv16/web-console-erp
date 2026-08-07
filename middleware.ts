/**
 * Next.js Middleware
 * 
 * Applies security measures and other middleware to all requests
 */

import { NextRequest, NextResponse } from 'next/server'
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs'
import { securityMiddleware } from '@/lib/middleware/security'
import { Database } from '@/types/database'

export async function middleware(request: NextRequest) {
  // Apply security middleware
  const response = securityMiddleware(request, {
    enforceHttps: process.env.NODE_ENV === 'production',
    enableCSP: true,
    enableHSTS: true,
    enableXFrameOptions: true,
    enableCSRF: true,
    // Note: X-XSS-Protection removed - deprecated header, CSP provides better protection
  })

  // Refresh Supabase session
  // This is crucial for keeping the user logged in and updating the auth cookie
  const supabase = createMiddlewareClient<Database>({ req: request, res: response })

  // This updates the session cookie if needed
  await supabase.auth.getSession()

  return response
}

// Configure which routes to apply middleware to
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
