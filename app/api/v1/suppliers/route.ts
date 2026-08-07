// @ts-nocheck
/**
 * Suppliers API Endpoint
 * 
 * RESTful API for supplier management
 * Supports GET (list), POST (create)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { SupplierService } from '@/lib/services/supplier'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * GET /api/v1/suppliers
 * List suppliers with filtering and pagination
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
    const filters = {
      company_id: profile.company_id,
      status: searchParams.get('status') as any || undefined,
      search: searchParams.get('search') || undefined,
    }

    const options = {
      limit: searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 50,
      offset: searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : 0,
      orderBy: searchParams.get('order_by') ? {
        column: searchParams.get('order_by')!,
        ascending: searchParams.get('order') !== 'desc',
      } : undefined,
    }

    const supplierService = new SupplierService(supabase, 'suppliers')
    const suppliers = await supplierService.getSuppliers(profile.company_id, filters)

    return NextResponse.json({
      success: true,
      data: suppliers,
      pagination: {
        total: suppliers.length,
        limit: options.limit,
        offset: options.offset,
      },
    })
  } catch (error) {
    console.error('Suppliers API Error:', error)
    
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
 * POST /api/v1/suppliers
 * Create a new supplier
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
    if (!body.name) {
      return NextResponse.json(
        { 
          error: 'Missing required field: name',
          code: ErrorCode.VALIDATION_ERROR 
        },
        { status: 400 }
      )
    }

    const supplierService = new SupplierService(supabase, 'suppliers')
    const supplier = await supplierService.createSupplier({
      ...body,
      company_id: profile.company_id,
    })

    return NextResponse.json({
      success: true,
      data: supplier,
    }, { status: 201 })
  } catch (error) {
    console.error('Suppliers API Error:', error)
    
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
