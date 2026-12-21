// @ts-nocheck
/**
 * Sales Order Detail API Endpoint
 * 
 * RESTful API for individual sales order operations
 * Supports GET (retrieve), PUT (update)
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { SalesOrderService } from '@/lib/services/sales-order'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/v1/orders/:id
 * Get a single sales order by ID
 */
export async function GET(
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
    const order = await salesOrderService.getSalesOrderById(profile.company_id, (await params).id)

    if (!order) {
      return NextResponse.json(
        { error: 'Sales order not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      data: order,
    })
  } catch (error) {
    console.error('Order API Error:', error)
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.code === ErrorCode.NOT_FOUND ? 404 : 400 }
      )
    }

    return NextResponse.json(
      { error: 'Internal server error', code: ErrorCode.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/v1/orders/:id
 * Update a sales order
 */
export async function PUT(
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

    // Verify order belongs to user's company
    const salesOrderService = new SalesOrderService(supabase)
    const existingOrder = await salesOrderService.getSalesOrderById(profile.company_id, (await params).id)

    if (!existingOrder) {
      return NextResponse.json(
        { error: 'Sales order not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    // Parse request body
    const body = await request.json()

    const order = await salesOrderService.updateSalesOrder(
      profile.company_id,
      (await params).id,
      {
        delivery_date: body.delivery_date,
        status: body.status,
        payment_status: body.payment_status,
        notes: body.notes,
      },
      session.user.id
    )

    return NextResponse.json({
      success: true,
      data: order,
    })
  } catch (error) {
    console.error('Order API Error:', error)
    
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
