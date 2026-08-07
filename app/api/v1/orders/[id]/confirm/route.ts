// @ts-nocheck
/**
 * Sales Order Confirmation API Endpoint
 * 
 * POST endpoint to confirm a sales order (reserve inventory)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { SalesOrderService } from '@/lib/services/sales-order'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * POST /api/v1/orders/:id/confirm
 * Confirm a sales order and reserve inventory
 */
export async function POST(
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
    const order = await salesOrderService.confirmSalesOrder(
      profile.company_id,
      params.id,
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
