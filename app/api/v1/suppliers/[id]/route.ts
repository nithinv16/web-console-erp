// @ts-nocheck
/**
 * Supplier Detail API Endpoint
 * 
 * RESTful API for individual supplier operations
 * Supports GET (retrieve), PUT (update), DELETE (soft delete)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { SupplierService } from '@/lib/services/supplier'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * GET /api/v1/suppliers/:id
 * Get a single supplier by ID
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

    const supplierService = new SupplierService(supabase, 'suppliers')
    const supplier = await supplierService.getSupplierById(params.id)

    if (!supplier || supplier.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Supplier not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    // Optionally include performance metrics
    const includePerformance = request.nextUrl.searchParams.get('include_performance') === 'true'
    let performance = null

    if (includePerformance) {
      performance = await supplierService.getSupplierPerformance(params.id)
    }

    return NextResponse.json({
      success: true,
      data: {
        ...supplier,
        performance: performance || undefined,
      },
    })
  } catch (error) {
    console.error('Supplier API Error:', error)
    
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
 * PUT /api/v1/suppliers/:id
 * Update a supplier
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

    // Verify supplier belongs to user's company
    const supplierService = new SupplierService(supabase, 'suppliers')
    const existingSupplier = await supplierService.getSupplierById(params.id)

    if (!existingSupplier || existingSupplier.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Supplier not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    // Parse request body
    const body = await request.json()

    // Don't allow changing company_id
    delete body.company_id
    delete body.id
    delete body.created_at

    const supplier = await supplierService.updateSupplier(params.id, body)

    return NextResponse.json({
      success: true,
      data: supplier,
    })
  } catch (error) {
    console.error('Supplier API Error:', error)
    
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
 * DELETE /api/v1/suppliers/:id
 * Soft delete a supplier (set status to inactive)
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

    // Verify supplier belongs to user's company
    const supplierService = new SupplierService(supabase, 'suppliers')
    const existingSupplier = await supplierService.getSupplierById(params.id)

    if (!existingSupplier || existingSupplier.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Supplier not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    await supplierService.deleteSupplier(params.id)

    return NextResponse.json({
      success: true,
      message: 'Supplier deactivated successfully',
    })
  } catch (error) {
    console.error('Supplier API Error:', error)
    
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
