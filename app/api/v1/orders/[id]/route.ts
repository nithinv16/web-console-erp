// @ts-nocheck
/**
 * Sales Order Detail API Endpoint
 * 
 * RESTful API for individual sales order operations
 * Supports GET (retrieve), PUT (update)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { SalesOrderService } from '@/lib/services/sales-order'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * GET /api/v1/orders/:id
 * Get a single sales order by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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

    const salesOrderService = new SalesOrderService(supabase)
    const order = await salesOrderService.getSalesOrderById(profile.company_id, params.id)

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

/**
 * PUT /api/v1/orders/:id
 * Update a sales order
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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

    // Verify order belongs to user's company
    const salesOrderService = new SalesOrderService(supabase)
    const existingOrder = await salesOrderService.getSalesOrderById(profile.company_id, params.id)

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
      params.id,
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
