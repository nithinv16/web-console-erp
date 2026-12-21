/**
 * Individual API Key Management Endpoint
 * 
 * Handles operations on a specific API key
 */

import { NextRequest, NextResponse } from 'next/server'
import { ApiKeyService } from '@/lib/services/api-key'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * PUT /api/v1/auth/api-keys/:id
 * Update an API key
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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
    const supabase = await createApiClient(request)
    const apiKeyService = new ApiKeyService(supabase)

    const updatedKey = await apiKeyService.updateApiKey(
      (await params).id,
      authResult.context.companyId,
      {
        name: body.name,
        permissions: body.permissions,
        rate_limit: body.rate_limit,
        ip_whitelist: body.ip_whitelist,
      }
    )

    return NextResponse.json({
      success: true,
      data: {
        id: updatedKey.id,
        name: updatedKey.name,
        key_prefix: updatedKey.key_prefix,
        permissions: updatedKey.permissions,
        rate_limit: updatedKey.rate_limit,
        ip_whitelist: updatedKey.ip_whitelist,
        is_active: updatedKey.is_active,
        updated_at: updatedKey.updated_at,
      },
    })
  } catch (error: any) {
    console.error('API Key Update Error:', error)
    return NextResponse.json(
      {
        error: publicErrorMessage(error, 'Failed to update API key'),
        code: error.code || ErrorCode.INTERNAL_ERROR,
      },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/v1/auth/api-keys/:id
 * Revoke an API key
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Authenticate request
    const authResult = await authenticateRequest(request, {
      requireAuth: true,
      requiredPermissions: ['api_keys:write'],
    })

    if (!authResult.success || !authResult.context) {
      return authResult.response!
    }

    const supabase = await createApiClient(request)
    const apiKeyService = new ApiKeyService(supabase)

    await apiKeyService.revokeApiKey((await params).id, authResult.context.companyId)

    return NextResponse.json({
      success: true,
      message: 'API key revoked successfully',
    })
  } catch (error: any) {
    console.error('API Key Revocation Error:', error)
    return NextResponse.json(
      {
        error: publicErrorMessage(error, 'Failed to revoke API key'),
        code: error.code || ErrorCode.INTERNAL_ERROR,
      },
      { status: 500 }
    )
  }
}
