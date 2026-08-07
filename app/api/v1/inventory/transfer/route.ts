// @ts-nocheck
/**
 * Inventory Transfer API Endpoint
 * 
 * POST endpoint to transfer inventory between warehouses
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { InventoryService } from '@/lib/services/inventory'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * POST /api/v1/inventory/transfer
 * Transfer inventory between warehouses
 */
export async function POST(request: NextRequest) {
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
        { error: error.message, code: error.code, details: error.details },
        { status: statusCode }
      )
    }

    return NextResponse.json(
      { error: 'Internal server error', code: ErrorCode.INTERNAL_ERROR },
      { status: 500 }
    )
  }
}
