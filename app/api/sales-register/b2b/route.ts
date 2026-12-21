/**
 * B2B Sales Register API Route
 * GET /api/sales-register/b2b
 */

import { NextRequest, NextResponse } from 'next/server';
import { salesRegisterService } from '@/lib/services/sales-register';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    const filters = {
      from_date: searchParams.get('from_date') || undefined,
      to_date: searchParams.get('to_date') || undefined,
      customer_id: searchParams.get('customer_id') || undefined,
      status: searchParams.get('status') || undefined,
      gstr1_classification: searchParams.get('gstr1_classification') || undefined,
      supply_type: searchParams.get('supply_type') as 'INTRASTATE' | 'INTERSTATE' | undefined,
      einvoice_required: searchParams.get('einvoice_required') === 'true' ? true : 
                         searchParams.get('einvoice_required') === 'false' ? false : undefined,
      ewaybill_required: searchParams.get('ewaybill_required') === 'true' ? true :
                         searchParams.get('ewaybill_required') === 'false' ? false : undefined,
    };

    const register = await salesRegisterService.getB2BSalesRegister(companyId, filters);

    return NextResponse.json({
      success: true,
      data: register,
      count: register.length,
    });
  } catch (error) {
    console.error('Error in B2B sales register API:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.code === ErrorCode.NOT_FOUND ? 404 : 400 }
      );
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
