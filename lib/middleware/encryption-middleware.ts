/**
 * Encryption Middleware
 * 
 * Middleware to enforce encryption in transit and add security headers
 * 
 * Requirements: 17.2
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  isSecureConnection,
  addSecurityHeaders,
  validateRequestSecurity,
  logSecurityValidation
} from '@/lib/utils/encryption-in-transit';

/**
 * Encryption middleware configuration
 */
export interface EncryptionMiddlewareConfig {
  enforceHTTPS: boolean;
  addSecurityHeaders: boolean;
  logSecurityIssues: boolean;
  exemptPaths: string[];
}

const defaultConfig: EncryptionMiddlewareConfig = {
  enforceHTTPS: process.env.NODE_ENV === 'production',
  addSecurityHeaders: true,
  logSecurityIssues: true,
  exemptPaths: [
    '/api/health',
    '/api/status',
    '/_next',
    '/favicon.ico'
  ]
};

/**
 * Check if path is exempt from encryption checks
 */
function isExemptPath(pathname: string, exemptPaths: string[]): boolean {
  return exemptPaths.some(path => pathname.startsWith(path));
}

/**
 * Encryption middleware
 */
export function encryptionMiddleware(
  config: Partial<EncryptionMiddlewareConfig> = {}
) {
  const finalConfig = { ...defaultConfig, ...config };

  return async (req: NextRequest): Promise<NextResponse> => {
    const { pathname } = req.nextUrl;

    // Skip exempt paths
    if (isExemptPath(pathname, finalConfig.exemptPaths)) {
      return NextResponse.next();
    }

    // Enforce HTTPS in production
    if (finalConfig.enforceHTTPS && !isSecureConnection(req)) {
      // Redirect to HTTPS
      const url = req.nextUrl.clone();
      url.protocol = 'https:';
      
      const response = NextResponse.redirect(url, {
        status: 301,
        headers: {
          'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload'
        }
      });

      if (finalConfig.logSecurityIssues) {
        console.warn('HTTP request redirected to HTTPS:', {
          path: pathname,
          method: req.method,
          timestamp: new Date().toISOString()
        });
      }

      return response;
    }

    // Validate request security
    if (finalConfig.logSecurityIssues) {
      const validation = validateRequestSecurity(req);
      logSecurityValidation(req, validation);
    }

    // Continue with request
    const response = NextResponse.next();

    // Add security headers
    if (finalConfig.addSecurityHeaders) {
      addSecurityHeaders(response);
    }

    return response;
  };
}

/**
 * API-specific encryption middleware
 */
export function apiEncryptionMiddleware() {
  return async (req: NextRequest): Promise<NextResponse | null> => {
    // Only apply to API routes
    if (!req.nextUrl.pathname.startsWith('/api/')) {
      return null;
    }

    // Enforce HTTPS for API calls in production
    if (process.env.NODE_ENV === 'production' && !isSecureConnection(req)) {
      return NextResponse.json(
        {
          error: 'HTTPS required',
          message: 'API requests must use HTTPS'
        },
        { 
          status: 403,
          headers: {
            'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
          }
        }
      );
    }

    // Validate security
    const validation = validateRequestSecurity(req);
    
    if (!validation.isSecure) {
      console.error('API security validation failed:', {
        path: req.nextUrl.pathname,
        issues: validation.issues
      });

      return NextResponse.json(
        {
          error: 'Security validation failed',
          issues: validation.issues
        },
        { status: 403 }
      );
    }

    // Add security headers to response
    const response = NextResponse.next();
    addSecurityHeaders(response);

    return response;
  };
}

/**
 * Sensitive data middleware
 * Ensures sensitive endpoints have extra security
 */
export function sensitiveDataMiddleware(sensitivePatterns: string[] = []) {
  const defaultSensitivePatterns = [
    '/api/v1/auth',
    '/api/v1/users',
    '/api/v1/payroll',
    '/api/v1/finance',
    '/api/v1/banking'
  ];

  const allPatterns = [...defaultSensitivePatterns, ...sensitivePatterns];

  return async (req: NextRequest): Promise<NextResponse | null> => {
    const { pathname } = req.nextUrl;

    // Check if this is a sensitive endpoint
    const isSensitive = allPatterns.some(pattern => pathname.startsWith(pattern));

    if (!isSensitive) {
      return null;
    }

    // Enforce HTTPS
    if (!isSecureConnection(req)) {
      return NextResponse.json(
        {
          error: 'HTTPS required',
          message: 'Sensitive endpoints require HTTPS'
        },
        { status: 403 }
      );
    }

    // Require authentication
    const hasAuth = req.headers.has('authorization') || req.headers.has('x-api-key');
    if (!hasAuth) {
      return NextResponse.json(
        {
          error: 'Authentication required',
          message: 'Sensitive endpoints require authentication'
        },
        { status: 401 }
      );
    }

    // Log access to sensitive endpoint
    console.info('Sensitive endpoint accessed:', {
      path: pathname,
      method: req.method,
      timestamp: new Date().toISOString(),
      hasAuth: true
    });

    return null;
  };
}

/**
 * Content Security Policy middleware
 */
export function cspMiddleware() {
  return async (req: NextRequest): Promise<NextResponse> => {
    const response = NextResponse.next();

    // Set Content Security Policy
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://*.supabase.co",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'"
    ].join('; ');

    response.headers.set('Content-Security-Policy', csp);

    return response;
  };
}

/**
 * Rate limiting for encryption operations
 */
const encryptionRateLimits = new Map<string, { count: number; resetAt: number }>();

export function encryptionRateLimiter(maxRequests: number = 100, windowMs: number = 60000) {
  return async (req: NextRequest): Promise<NextResponse | null> => {
    const clientId = req.headers.get('x-forwarded-for') || 
                     req.headers.get('x-real-ip') || 
                     'unknown';

    const now = Date.now();
    const limit = encryptionRateLimits.get(clientId);

    if (!limit || now > limit.resetAt) {
      // Reset or create new limit
      encryptionRateLimits.set(clientId, {
        count: 1,
        resetAt: now + windowMs
      });
      return null;
    }

    if (limit.count >= maxRequests) {
      return NextResponse.json(
        {
          error: 'Rate limit exceeded',
          message: 'Too many encryption operations. Please try again later.'
        },
        { 
          status: 429,
          headers: {
            'Retry-After': Math.ceil((limit.resetAt - now) / 1000).toString()
          }
        }
      );
    }

    limit.count++;
    return null;
  };
}

/**
 * Cleanup rate limit cache periodically
 */
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    const entries = Array.from(encryptionRateLimits.entries());
    for (const [clientId, limit] of entries) {
      if (now > limit.resetAt) {
        encryptionRateLimits.delete(clientId);
      }
    }
  }, 60000); // Cleanup every minute
}
