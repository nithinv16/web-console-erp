// @ts-nocheck
/**
 * Product Detail API Endpoint
 * 
 * RESTful API for individual product operations
 * Supports GET (retrieve), PUT (update), DELETE (soft delete)
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { ProductService } from '@/lib/services/product'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/v1/products/:id
 * Get a single product by ID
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

    const productService = new ProductService(supabase)
    const product = await productService.getById((await params).id)

    if (!product || product.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Product not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    // Optionally include inventory data
    const includeInventory = request.nextUrl.searchParams.get('include_inventory') === 'true'
    let inventory = null

    if (includeInventory) {
      inventory = await productService.getProductInventory((await params).id)
    }

    return NextResponse.json({
      success: true,
      data: {
        ...product,
        inventory: inventory || undefined,
      },
    })
  } catch (error) {
    console.error('Product API Error:', error)
    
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
 * PUT /api/v1/products/:id
 * Update a product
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

    // Verify product belongs to user's company
    const productService = new ProductService(supabase)
    const existingProduct = await productService.getById((await params).id)

    if (!existingProduct || existingProduct.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Product not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    // Parse request body
    const body = await request.json()

    // Don't allow changing company_id
    delete body.company_id
    delete body.id
    delete body.created_at

    const product = await productService.updateProduct((await params).id, body)

    return NextResponse.json({
      success: true,
      data: product,
    })
  } catch (error) {
    console.error('Product API Error:', error)
    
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
 * DELETE /api/v1/products/:id
 * Soft delete a product (set status to discontinued)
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

    // Verify product belongs to user's company
    const productService = new ProductService(supabase)
    const existingProduct = await productService.getById((await params).id)

    if (!existingProduct || existingProduct.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Product not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    await productService.deleteProduct((await params).id)

    return NextResponse.json({
      success: true,
      message: 'Product discontinued successfully',
    })
  } catch (error) {
    console.error('Product API Error:', error)
    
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
