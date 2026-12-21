// @ts-nocheck
/**
 * Inventory API Endpoint
 * 
 * RESTful API for inventory management
 * Supports GET (query inventory levels)
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { InventoryService } from '@/lib/services/inventory'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/v1/inventory
 * Query inventory levels across warehouses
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
    const warehouseId = searchParams.get('warehouse_id')
    const productId = searchParams.get('product_id')

    if (!warehouseId && !productId) {
      return NextResponse.json(
        { 
          error: 'Either warehouse_id or product_id must be provided',
          code: ErrorCode.VALIDATION_ERROR 
        },
        { status: 400 }
      )
    }

    const inventoryService = new InventoryService(supabase)

    // Get inventory by warehouse or product
    const filters: any = {}
    if (warehouseId) {
      filters.warehouse_id = warehouseId
    }
    if (productId) {
      filters.product_id = productId
    }

    const inventory = await inventoryService.getInventoryBalances(
      profile.company_id,
      filters
    )

    return NextResponse.json({
      success: true,
      data: inventory,
    })

    return NextResponse.json(
      { error: 'Invalid request', code: ErrorCode.VALIDATION_ERROR },
      { status: 400 }
    )
  } catch (error) {
    console.error('Inventory API Error:', error)
    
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
