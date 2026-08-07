// @ts-nocheck
/**
 * Inventory API Endpoint
 * 
 * RESTful API for inventory management
 * Supports GET (query inventory levels)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { InventoryService } from '@/lib/services/inventory'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * GET /api/v1/inventory
 * Query inventory levels across warehouses
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = createServerClient()
    
    // Verify authentication
    const { data: { session }, error: authError } = await supabase.auth.getSession()
    if (authError || !session) {
      return NextResponse.json(
        { error: 'Unauthorized', code: ErrorCode.AUTHENTICATION_ERROR },
        { status: 401 }
      )
    }

    // Get user's company_id
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('id', session.user.id)
      .single()

    if (!profile?.company_id) {
      return NextResponse.json(
        { error: 'Company not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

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
        { error: error.message, code: error.code, details: error.details },
        { status: error.code === ErrorCode.NOT_FOUND ? 404 : 400 }
      )
    }

    return NextResponse.json(
      { error: 'Internal server error', code: ErrorCode.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
