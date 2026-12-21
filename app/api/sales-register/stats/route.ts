/**
 * Sales Register Statistics API Route
 * GET /api/sales-register/stats
 */

import { NextRequest, NextResponse } from 'next/server';
import { salesRegisterService } from '@/lib/services/sales-register';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');
    const fromDate = searchParams.get('from_date');
    const toDate = searchParams.get('to_date');

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    if (!fromDate || !toDate) {
      return NextResponse.json(
        { error: 'from_date and to_date are required' },
        { status: 400 }
      );
    }

    const stats = await salesRegisterService.getSalesRegisterStats(
      companyId,
      fromDate,
      toDate
    );

    return NextResponse.json({
      success: true,
      data: stats,
      period: {
        from: fromDate,
        to: toDate,
      },
    });
  } catch (error) {
    console.error('Error in sales register stats API:', error);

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
