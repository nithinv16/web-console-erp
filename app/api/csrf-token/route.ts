// @ts-nocheck
/**
 * CSRF Token API Route
 * 
 * Provides CSRF tokens to clients
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSecurityService } from '@/lib/services/security'

export async function GET(request: NextRequest) {
  try {
    const security = getSecurityService()

    // Check if token already exists in cookie
    const existingToken = request.cookies.get(security.getCsrfCookieName())?.value

    let token: string

    if (existingToken && security.verifyCsrfToken(existingToken)) {
      // Use existing valid token
      token = existingToken
    } else {
      // Generate new token
      token = security.generateCsrfToken()
    }

    // Create response with token
    const response = NextResponse.json({
      token,
      cookieName: security.getCsrfCookieName(),
      headerName: security.getCsrfHeaderName(),
    })

    // Set token in cookie
    response.cookies.set(security.getCsrfCookieName(), token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 60 * 60 * 24, // 24 hours
      path: '/',
    })

    return response
  } catch (error) {
    console.error('Error generating CSRF token:', error)
    return NextResponse.json(
      { error: 'Failed to generate CSRF token' },
      { status: 500 }
    )
  }
}
