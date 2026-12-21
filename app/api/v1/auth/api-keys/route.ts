/**
 * API Keys Management Endpoint
 * 
 * Handles CRUD operations for API keys
 */

import { NextRequest, NextResponse } from 'next/server'
import { ApiKeyService } from '@/lib/services/api-key'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/v1/auth/api-keys
 * List all API keys for the authenticated user's company
 */
export async function GET(request: NextRequest) {
  try {
    // Authenticate request
    const authResult = await authenticateRequest(request, {
      requireAuth: true,
      requiredPermissions: ['api_keys:read'],
    })

    if (!authResult.success || !authResult.context) {
      return authResult.response!
    }

    const supabase = await createApiClient(request)
    const apiKeyService = new ApiKeyService(supabase)

    const apiKeys = await apiKeyService.listApiKeys(authResult.context.companyId)

    // Remove sensitive data before returning
    const sanitizedKeys = apiKeys.map(key => ({
      id: key.id,
      name: key.name,
      key_prefix: key.key_prefix,
      permissions: key.permissions,
      rate_limit: key.rate_limit,
      ip_whitelist: key.ip_whitelist,
      is_active: key.is_active,
      last_used_at: key.last_used_at,
      expires_at: key.expires_at,
      created_at: key.created_at,
      updated_at: key.updated_at,
    }))

    return NextResponse.json({
      success: true,
      data: sanitizedKeys,
    })
  } catch (error: any) {
    console.error('API Keys List Error:', error)
    return NextResponse.json(
      {
        error: publicErrorMessage(error, 'Failed to list API keys'),
        code: error.code || ErrorCode.INTERNAL_ERROR,
      },
      { status: 500 }
    )
  }
}

/**
 * POST /api/v1/auth/api-keys
 * Create a new API key
 */
export async function POST(request: NextRequest) {
  try {
    // Authenticate request
    const authResult = await authenticateRequest(request, {
      requireAuth: true,
      requiredPermissions: ['api_keys:write'],
    })

    if (!authResult.success || !authResult.context) {
      return authResult.response!
    }

    const body = await request.json()

    // Validate required fields
    if (!body.name || !body.permissions || !Array.isArray(body.permissions)) {
      return NextResponse.json(
        {
          error: 'Missing required fields: name, permissions',
          code: ErrorCode.VALIDATION_ERROR,
        },
        { status: 400 }
      )
    }

    const supabase = await createApiClient(request)
    const apiKeyService = new ApiKeyService(supabase)

    const result = await apiKeyService.generateApiKey(
      authResult.context.companyId,
      authResult.context.userId!,
      {
        name: body.name,
        permissions: body.permissions,
        rate_limit: body.rate_limit,
        ip_whitelist: body.ip_whitelist,
        expires_at: body.expires_at,
      }
    )

    return NextResponse.json(
      {
        success: true,
        data: {
          id: result.apiKey.id,
          name: result.apiKey.name,
          key: result.plainKey, // Only returned once!
          key_prefix: result.apiKey.key_prefix,
          permissions: result.apiKey.permissions,
          rate_limit: result.apiKey.rate_limit,
          ip_whitelist: result.apiKey.ip_whitelist,
          expires_at: result.apiKey.expires_at,
        },
        message: 'API key created successfully. Save the key securely - it will not be shown again.',
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error('API Key Creation Error:', error)
    return NextResponse.json(
      {
        error: publicErrorMessage(error, 'Failed to create API key'),
        code: error.code || ErrorCode.INTERNAL_ERROR,
      },
      { status: 500 }
    )
  }
}
