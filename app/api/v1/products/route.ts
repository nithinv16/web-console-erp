/**
 * Products API Endpoint
 * 
 * RESTful API for product management
 * Supports GET (list), POST (create)
 * 
 * Authentication: Supports session, Bearer token, and API key
 * Rate Limit: 1000 requests per hour
 */

import { NextRequest, NextResponse } from 'next/server'
import { ProductService } from '@/lib/services/product'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/v1/products
 * List products with filtering and pagination
 */
export async function GET(request: NextRequest) {
  try {
    // Authenticate request with rate limiting
    const authResult = await authenticateRequest(request, {
      requireAuth: true,
      requiredPermissions: ['products:read'],
      rateLimit: {
        maxRequests: 1000,
        windowMs: 3600000, // 1 hour
      },
    })

    if (!authResult.success || !authResult.context) {
      return authResult.response!
    }

    const supabase = await createApiClient(request)
    const companyId = authResult.context.companyId

    // Parse query parameters
    const searchParams = request.nextUrl.searchParams
    const filters = {
      company_id: companyId,
      category_id: searchParams.get('category_id') || undefined,
      status: searchParams.get('status') as 'active' | 'inactive' | 'discontinued' || undefined,
      tracking_method: searchParams.get('tracking_method') as any || undefined,
      search: searchParams.get('search') || undefined,
      min_price: searchParams.get('min_price') ? parseFloat(searchParams.get('min_price')!) : undefined,
      max_price: searchParams.get('max_price') ? parseFloat(searchParams.get('max_price')!) : undefined,
      low_stock: searchParams.get('low_stock') === 'true' || undefined,
    }

    const options = {
      limit: searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 50,
      offset: searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : 0,
      orderBy: searchParams.get('order_by') ? {
        column: searchParams.get('order_by')!,
        ascending: searchParams.get('order') !== 'desc',
      } : undefined,
    }

    const productService = new ProductService(supabase)
    const result = await productService.getProducts(filters, options)

    return NextResponse.json({
      success: true,
      data: result.products,
      pagination: {
        total: result.total,
        limit: options.limit,
        offset: options.offset,
      },
    })
  } catch (error) {
    console.error('Products API Error:', error)
    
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
 * POST /api/v1/products
 * Create a new product
 */
export async function POST(request: NextRequest) {
  try {
    // Authenticate request with rate limiting
    const authResult = await authenticateRequest(request, {
      requireAuth: true,
      requiredPermissions: ['products:write'],
      rateLimit: {
        maxRequests: 500,
        windowMs: 3600000, // 1 hour
      },
    })

    if (!authResult.success || !authResult.context) {
      return authResult.response!
    }

    const supabase = await createApiClient(request)
    const companyId = authResult.context.companyId

    // Parse request body
    const body = await request.json()

    // Validate required fields
    if (!body.sku || !body.name || !body.unit_of_measure) {
      return NextResponse.json(
        { 
          error: 'Missing required fields: sku, name, unit_of_measure',
          code: ErrorCode.VALIDATION_ERROR 
        },
        { status: 400 }
      )
    }

    const productService = new ProductService(supabase)
    const product = await productService.createProduct({
      ...body,
      company_id: companyId,
    })

    return NextResponse.json({
      success: true,
      data: product,
    }, { status: 201 })
  } catch (error) {
    console.error('Products API Error:', error)
    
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
