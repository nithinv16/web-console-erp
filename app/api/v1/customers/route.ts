// @ts-nocheck
/**
 * Customers API Endpoint
 * 
 * RESTful API for customer management
 * Supports GET (list), POST (create)
 */

import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, createApiClient } from '@/lib/middleware/api-auth'
import { CustomerService } from '@/lib/services/customer'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/v1/customers
 * List customers with filtering and pagination
 */
export async function GET(request: NextRequest) {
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

    // Parse query parameters
    const searchParams = request.nextUrl.searchParams
    const filters = {
      company_id: profile.company_id,
      status: searchParams.get('status') as any || undefined,
      customer_type: searchParams.get('customer_type') as any || undefined,
      sales_rep_id: searchParams.get('sales_rep_id') || undefined,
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

    const customerService = new CustomerService()
    const customers = await customerService.getCustomers(profile.company_id, filters)

    return NextResponse.json({
      success: true,
      data: customers,
      pagination: {
        total: customers.length,
        limit: options.limit,
        offset: options.offset,
      },
    })
  } catch (error) {
    console.error('Customers API Error:', error)
    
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
 * POST /api/v1/customers
 * Create a new customer
 */
export async function POST(request: NextRequest) {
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

    const customerService = new CustomerService()
    const customer = await customerService.createCustomer({
      ...body,
      company_id: profile.company_id,
    })

    return NextResponse.json({
      success: true,
      data: customer,
    }, { status: 201 })
  } catch (error) {
    console.error('Customers API Error:', error)
    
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
