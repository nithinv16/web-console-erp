// @ts-nocheck
/**
 * Customer Detail API Endpoint
 * 
 * RESTful API for individual customer operations
 * Supports GET (retrieve), PUT (update), DELETE (soft delete)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { CustomerService } from '@/lib/services/customer'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * GET /api/v1/customers/:id
 * Get a single customer by ID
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

    const customerService = new CustomerService()
    const customer = await customerService.getCustomerById(params.id)

    if (!customer || customer.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Customer not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    // Optionally include statistics
    const includeStats = request.nextUrl.searchParams.get('include_stats') === 'true'
    let stats = null

    if (includeStats) {
      // Get customer credit status as stats
      stats = await customerService.getCustomerCreditStatus(params.id)
    }

    return NextResponse.json({
      success: true,
      data: {
        ...customer,
        stats: stats || undefined,
      },
    })
  } catch (error) {
    console.error('Customer API Error:', error)
    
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
 * PUT /api/v1/customers/:id
 * Update a customer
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

    // Verify customer belongs to user's company
    const customerService = new CustomerService()
    const existingCustomer = await customerService.getCustomerById(params.id)

    if (!existingCustomer || existingCustomer.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Customer not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    // Parse request body
    const body = await request.json()

    // Don't allow changing company_id
    delete body.company_id
    delete body.id
    delete body.created_at

    const customer = await customerService.updateCustomer(params.id, body)

    return NextResponse.json({
      success: true,
      data: customer,
    })
  } catch (error) {
    console.error('Customer API Error:', error)
    
    if (error instanceof ApiError) {
      const statusCode = 
        error.code === ErrorCode.CONFLICT ? 409 :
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

/**
 * DELETE /api/v1/customers/:id
 * Soft delete a customer (set status to inactive)
 */
export async function DELETE(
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

    // Verify customer belongs to user's company
    const customerService = new CustomerService()
    const existingCustomer = await customerService.getCustomerById(params.id)

    if (!existingCustomer || existingCustomer.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Customer not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    await customerService.deleteCustomer(params.id)

    return NextResponse.json({
      success: true,
      message: 'Customer deactivated successfully',
    })
  } catch (error) {
    console.error('Customer API Error:', error)
    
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
