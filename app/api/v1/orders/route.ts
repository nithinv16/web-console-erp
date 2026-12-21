// @ts-nocheck
/**
 * Sales Orders API Endpoint
 * 
 * RESTful API for sales order management
 * Supports GET (list), POST (create)
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { SalesOrderService } from '@/lib/services/sales-order'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/v1/orders
 * List sales orders with filtering and pagination
 */
export async function GET(request: NextRequest) {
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

    // Parse query parameters
    const searchParams = request.nextUrl.searchParams
    const filters = {
      customer_id: searchParams.get('customer_id') || undefined,
      warehouse_id: searchParams.get('warehouse_id') || undefined,
      status: searchParams.get('status') as any || undefined,
      payment_status: searchParams.get('payment_status') as any || undefined,
      start_date: searchParams.get('start_date') || undefined,
      end_date: searchParams.get('end_date') || undefined,
      search: searchParams.get('search') || undefined,
    }

    const options = {
      limit: searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 50,
      offset: searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : 0,
    }

    const salesOrderService = new SalesOrderService(supabase)
    const result = await salesOrderService.getSalesOrders(profile.company_id, filters, options)

    return NextResponse.json({
      success: true,
      data: result.orders,
      pagination: {
        total: result.total,
        limit: options.limit,
        offset: options.offset,
      },
    })
  } catch (error) {
    console.error('Orders API Error:', error)
    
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
 * POST /api/v1/orders
 * Create a new sales order
 */
export async function POST(request: NextRequest) {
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

    // Parse request body
    const body = await request.json()

    // Validate required fields
    if (!body.customer_id || !body.warehouse_id || !body.items || body.items.length === 0) {
      return NextResponse.json(
        { 
          error: 'Missing required fields: customer_id, warehouse_id, items',
          code: ErrorCode.VALIDATION_ERROR 
        },
        { status: 400 }
      )
    }

    // Validate items
    for (const item of body.items) {
      if (!item.product_id || !item.quantity || !item.unit_price || item.tax_rate === undefined) {
        return NextResponse.json(
          { 
            error: 'Each item must have: product_id, quantity, unit_price, tax_rate',
            code: ErrorCode.VALIDATION_ERROR 
          },
          { status: 400 }
        )
      }
    }

    const salesOrderService = new SalesOrderService(supabase)
    const order = await salesOrderService.createSalesOrder(
      profile.company_id,
      {
        customer_id: body.customer_id,
        warehouse_id: body.warehouse_id,
        order_date: body.order_date || new Date().toISOString(),
        delivery_date: body.delivery_date,
        shipping_address: body.shipping_address,
        items: body.items,
        notes: body.notes,
      },
      session.user.id
    )

    return NextResponse.json({
      success: true,
      data: order,
    }, { status: 201 })
  } catch (error) {
    console.error('Orders API Error:', error)
    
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
