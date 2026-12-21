/**
 * GSTR-1 Summary API Route
 * GET /api/sales-register/gstr1-summary
 */

import { NextRequest, NextResponse } from 'next/server';
import { salesRegisterService } from '@/lib/services/sales-register';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');
    const taxPeriod = searchParams.get('tax_period'); // Format: YYYY-MM-01

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    if (!taxPeriod) {
      return NextResponse.json(
        { error: 'tax_period is required (format: YYYY-MM-01)' },
        { status: 400 }
      );
    }

    // Validate tax period format
    const dateRegex = /^\d{4}-\d{2}-01$/;
    if (!dateRegex.test(taxPeriod)) {
      return NextResponse.json(
        { error: 'Invalid tax_period format. Use YYYY-MM-01' },
        { status: 400 }
      );
    }

    const summary = await salesRegisterService.getGSTR1Summary(companyId, taxPeriod);

    return NextResponse.json({
      success: true,
      data: summary,
      tax_period: taxPeriod,
    });
  } catch (error) {
    console.error('Error in GSTR-1 summary API:', error);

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
