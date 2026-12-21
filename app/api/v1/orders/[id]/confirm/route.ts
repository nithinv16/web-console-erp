// @ts-nocheck
/**
 * Sales Order Confirmation API Endpoint
 * 
 * POST endpoint to confirm a sales order (reserve inventory)
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { SalesOrderService } from '@/lib/services/sales-order'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * POST /api/v1/orders/:id/confirm
 * Confirm a sales order and reserve inventory
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Seller-scoped auth (cookie session, Bearer token or API key) with the shared
    // permission and rate-limit checks. The tenant comes from the verified caller, never
    // from profiles.company_id (the deployed profiles table has no such column).
    const authResult = await authenticateRequest(request, {
      requireAuth: true,
      rateLimit: { maxRequests: 1000, windowMs: 3600000 },
    })
    if (!authResult.success || !authResult.context) {
      return authResult.response!
    }
    const supabase = await createApiClient(request)
    const profile = { company_id: authResult.context.companyId }
    const session = { user: { id: authResult.context.userId ?? authResult.context.companyId } }

    const salesOrderService = new SalesOrderService(supabase)
    const order = await salesOrderService.confirmSalesOrder(
      profile.company_id,
      (await params).id,
      session.user.id
    )

    return NextResponse.json({
      success: true,
      data: order,
      message: 'Sales order confirmed and inventory reserved',
    })
  } catch (error) {
    console.error('Order Confirmation API Error:', error)
    
    if (error instanceof ApiError) {
      const statusCode = 
        error.code === ErrorCode.VALIDATION_ERROR ? 400 :
        error.code === ErrorCode.NOT_FOUND ? 404 : 400

      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: statusCode }
      )
    }

    return NextResponse.json(
      { error: 'Internal server error', code: ErrorCode.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
