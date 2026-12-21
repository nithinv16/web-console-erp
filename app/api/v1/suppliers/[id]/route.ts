// @ts-nocheck
/**
 * Supplier Detail API Endpoint
 * 
 * RESTful API for individual supplier operations
 * Supports GET (retrieve), PUT (update), DELETE (soft delete)
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { SupplierService } from '@/lib/services/supplier'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/v1/suppliers/:id
 * Get a single supplier by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const supplierService = new SupplierService(supabase, 'suppliers')
    const supplier = await supplierService.getSupplierById((await params).id)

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
      performance = await supplierService.getSupplierPerformance((await params).id)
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
 * PUT /api/v1/suppliers/:id
 * Update a supplier
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    // Verify supplier belongs to user's company
    const supplierService = new SupplierService(supabase, 'suppliers')
    const existingSupplier = await supplierService.getSupplierById((await params).id)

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

    const supplier = await supplierService.updateSupplier((await params).id, body)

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

/**
 * DELETE /api/v1/suppliers/:id
 * Soft delete a supplier (set status to inactive)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    // Verify supplier belongs to user's company
    const supplierService = new SupplierService(supabase, 'suppliers')
    const existingSupplier = await supplierService.getSupplierById((await params).id)

    if (!existingSupplier || existingSupplier.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Supplier not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    await supplierService.deleteSupplier((await params).id)

    return NextResponse.json({
      success: true,
      message: 'Supplier deactivated successfully',
    })
  } catch (error) {
    console.error('Supplier API Error:', error)
    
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
