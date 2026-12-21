import { NextRequest, NextResponse } from 'next/server';
import { distributorReportsService } from '@/lib/services/distributor-reports';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const distributor_id = searchParams.get('distributor_id');
    const scheme_id = searchParams.get('scheme_id');
    const period_from = searchParams.get('period_from');
    const period_to = searchParams.get('period_to');

    if (!distributor_id || !scheme_id || !period_from || !period_to) {
      return NextResponse.json(
        { error: 'distributor_id, scheme_id, period_from, and period_to are required' },
        { status: 400 }
      );
    }

    const report = await distributorReportsService.generateSchemeClaimStatement(
      distributor_id,
      scheme_id,
      period_from,
      period_to
    );

    return NextResponse.json(report);
  } catch (error: any) {
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to generate scheme claim statement') },
      { status: 500 }
    );
  }
}
