// @ts-nocheck
/**
 * Inventory Transfer API Endpoint
 * 
 * POST endpoint to transfer inventory between warehouses
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { InventoryService } from '@/lib/services/inventory'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * POST /api/v1/inventory/transfer
 * Transfer inventory between warehouses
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
    if (!body.product_id || !body.from_warehouse_id || !body.to_warehouse_id || !body.quantity) {
      return NextResponse.json(
        { 
          error: 'Missing required fields: product_id, from_warehouse_id, to_warehouse_id, quantity',
          code: ErrorCode.VALIDATION_ERROR 
        },
        { status: 400 }
      )
    }

    if (body.from_warehouse_id === body.to_warehouse_id) {
      return NextResponse.json(
        { 
          error: 'Source and destination warehouses must be different',
          code: ErrorCode.VALIDATION_ERROR 
        },
        { status: 400 }
      )
    }

    if (body.quantity <= 0) {
      return NextResponse.json(
        { 
          error: 'Quantity must be greater than zero',
          code: ErrorCode.VALIDATION_ERROR 
        },
        { status: 400 }
      )
    }

    const inventoryService = new InventoryService(supabase)
    const result = await inventoryService.recordStockTransfer(
      profile.company_id,
      {
        product_id: body.product_id,
        from_warehouse_id: body.from_warehouse_id,
        to_warehouse_id: body.to_warehouse_id,
        quantity: body.quantity,
        notes: body.notes,
        batch_number: body.batch_number,
        serial_number: body.serial_number,
        expiry_date: body.expiry_date,
      },
      session.user.id
    )

    return NextResponse.json({
      success: true,
      data: result,
      message: 'Inventory transferred successfully',
    }, { status: 201 })
  } catch (error) {
    console.error('Inventory Transfer API Error:', error)
    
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
