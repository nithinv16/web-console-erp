/**
 * Encryption in Transit Verification
 * 
 * Utilities to verify and enforce HTTPS/TLS encryption for data in transit
 * 
 * Requirements: 17.2
 */

import { NextRequest, NextResponse } from 'next/server';

/**
 * Check if request is using HTTPS
 */
export function isSecureConnection(req: NextRequest): boolean {
  // Check protocol
  const protocol = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol;
  
  if (protocol === 'https:') {
    return true;
  }

  // Allow localhost in development
  if (process.env.NODE_ENV === 'development') {
    const host = req.headers.get('host') || '';
    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      return true;
    }
  }

  return false;
}

/**
 * Middleware to enforce HTTPS
 */
export function enforceHTTPS(req: NextRequest): NextResponse | null {
  if (!isSecureConnection(req)) {
    // Redirect to HTTPS
    const url = req.nextUrl.clone();
    url.protocol = 'https:';
    
    return NextResponse.redirect(url, {
      status: 301, // Permanent redirect
      headers: {
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
      }
    });
  }

  return null;
}

/**
 * Get security headers for responses
 */
export function getSecurityHeaders(): Record<string, string> {
  return {
    // Enforce HTTPS
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    
    // Prevent MIME type sniffing
    'X-Content-Type-Options': 'nosniff',
    
    // Enable XSS protection
    'X-XSS-Protection': '1; mode=block',
    
    // Control framing
    'X-Frame-Options': 'SAMEORIGIN',
    
    // Referrer policy
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    
    // Permissions policy
    'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  };
}

/**
 * Add security headers to response
 */
export function addSecurityHeaders(response: NextResponse): NextResponse {
  const headers = getSecurityHeaders();
  
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });

  return response;
}

/**
 * Verify TLS version (for API clients)
 */
export function getMinimumTLSVersion(): string {
  return 'TLSv1.2';
}

/**
 * Check if TLS version is acceptable
 */
export function isTLSVersionAcceptable(version: string): boolean {
  const acceptable = ['TLSv1.2', 'TLSv1.3'];
  return acceptable.includes(version);
}

/**
 * Get recommended cipher suites
 */
export function getRecommendedCipherSuites(): string[] {
  return [
    'TLS_AES_128_GCM_SHA256',
    'TLS_AES_256_GCM_SHA384',
    'TLS_CHACHA20_POLY1305_SHA256',
    'ECDHE-RSA-AES128-GCM-SHA256',
    'ECDHE-RSA-AES256-GCM-SHA384',
  ];
}

/**
 * Validate API request security
 */
export interface SecurityValidationResult {
  isSecure: boolean;
  issues: string[];
  warnings: string[];
}

export function validateRequestSecurity(req: NextRequest): SecurityValidationResult {
  const issues: string[] = [];
  const warnings: string[] = [];

  // Check HTTPS
  if (!isSecureConnection(req)) {
    issues.push('Request is not using HTTPS');
  }

  // Check for security headers
  const hasHSTS = req.headers.has('strict-transport-security');
  if (!hasHSTS && process.env.NODE_ENV === 'production') {
    warnings.push('HSTS header not present');
  }

  // Check content type for POST/PUT requests
  const method = req.method;
  if (['POST', 'PUT', 'PATCH'].includes(method)) {
    const contentType = req.headers.get('content-type');
    if (!contentType) {
      warnings.push('Content-Type header missing');
    }
  }

  // Check for authentication
  const hasAuth = req.headers.has('authorization') || req.headers.has('x-api-key');
  if (!hasAuth && !req.nextUrl.pathname.includes('/auth/')) {
    warnings.push('No authentication header present');
  }

  return {
    isSecure: issues.length === 0,
    issues,
    warnings
  };
}

/**
 * Log security validation results
 */
export function logSecurityValidation(
  req: NextRequest,
  validation: SecurityValidationResult
): void {
  if (!validation.isSecure) {
    console.error('Security validation failed:', {
      url: req.nextUrl.pathname,
      method: req.method,
      issues: validation.issues,
      timestamp: new Date().toISOString()
    });
  }

  if (validation.warnings.length > 0) {
    console.warn('Security warnings:', {
      url: req.nextUrl.pathname,
      method: req.method,
      warnings: validation.warnings,
      timestamp: new Date().toISOString()
    });
  }
}

/**
 * Create secure cookie options
 */
export interface SecureCookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'strict' | 'lax' | 'none';
  maxAge?: number;
  path?: string;
}

export function getSecureCookieOptions(maxAge?: number): SecureCookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: maxAge || 3600, // 1 hour default
    path: '/'
  };
}
