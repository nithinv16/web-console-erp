// @ts-nocheck
/**
 * Product Detail API Endpoint
 * 
 * RESTful API for individual product operations
 * Supports GET (retrieve), PUT (update), DELETE (soft delete)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/api/client'
import { ProductService } from '@/lib/services/product'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * GET /api/v1/products/:id
 * Get a single product by ID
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

    const productService = new ProductService(supabase)
    const product = await productService.getById(params.id)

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
      inventory = await productService.getProductInventory(params.id)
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
 * PUT /api/v1/products/:id
 * Update a product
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

    // Verify product belongs to user's company
    const productService = new ProductService(supabase)
    const existingProduct = await productService.getById(params.id)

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

    const product = await productService.updateProduct(params.id, body)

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
 * DELETE /api/v1/products/:id
 * Soft delete a product (set status to discontinued)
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

    // Verify product belongs to user's company
    const productService = new ProductService(supabase)
    const existingProduct = await productService.getById(params.id)

    if (!existingProduct || existingProduct.company_id !== profile.company_id) {
      return NextResponse.json(
        { error: 'Product not found', code: ErrorCode.NOT_FOUND },
        { status: 404 }
      )
    }

    await productService.deleteProduct(params.id)

    return NextResponse.json({
      success: true,
      message: 'Product discontinued successfully',
    })
  } catch (error) {
    console.error('Product API Error:', error)
    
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
