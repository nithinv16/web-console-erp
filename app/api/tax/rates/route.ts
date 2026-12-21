/**
 * Tax Rates API Routes
 * 
 * Handles CRUD operations for HSN tax rates with bulk update support
 * 
 * Requirements: 3.8
 */

import { NextRequest, NextResponse } from 'next/server';
import { taxRateManager } from '@/lib/services/tax-rate-manager';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/tax/rates
 * Search and list tax rates
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    
    const params = {
      search: searchParams.get('search') || undefined,
      hsn_code: searchParams.get('hsn_code') || undefined,
      effective_date: searchParams.get('effective_date') || undefined,
      is_active: searchParams.get('is_active') === 'true' ? true : 
                 searchParams.get('is_active') === 'false' ? false : undefined,
      limit: searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : 50,
      offset: searchParams.get('offset') ? parseInt(searchParams.get('offset')!) : 0,
    };

    const result = await taxRateManager.searchRates(params);

    return NextResponse.json({
      success: true,
      data: result.rates,
      pagination: {
        total: result.total,
        limit: params.limit,
        offset: params.offset,
      },
    });
  } catch (error) {
    console.error('Error fetching tax rates:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to fetch tax rates' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/tax/rates
 * Create a new tax rate
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.hsn_code || !body.effective_from) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'HSN code and effective_from date are required'
      );
    }

    const rate = await taxRateManager.createRate({
      hsn_code: body.hsn_code,
      description: body.description,
      cgst_rate: body.cgst_rate || 0,
      sgst_rate: body.sgst_rate || 0,
      igst_rate: body.igst_rate || 0,
      cess_rate: body.cess_rate || 0,
      effective_from: body.effective_from,
    });

    return NextResponse.json({
      success: true,
      data: rate,
      message: 'Tax rate created successfully',
    }, { status: 201 });
  } catch (error) {
    console.error('Error creating tax rate:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to create tax rate' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/tax/rates
 * Update tax rate (creates new version with effective date)
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();

    if (!body.hsn_code || !body.effective_from) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'HSN code and effective_from date are required'
      );
    }

    const rate = await taxRateManager.updateRate(body.hsn_code, {
      hsn_code: body.hsn_code,
      description: body.description,
      cgst_rate: body.cgst_rate,
      sgst_rate: body.sgst_rate,
      igst_rate: body.igst_rate,
      cess_rate: body.cess_rate,
      effective_from: body.effective_from,
    });

    return NextResponse.json({
      success: true,
      data: rate,
      message: 'Tax rate updated successfully',
    });
  } catch (error) {
    console.error('Error updating tax rate:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to update tax rate' },
      { status: 500 }
    );
  }
}
