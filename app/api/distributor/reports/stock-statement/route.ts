// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
import { distributorReportsService } from '@/lib/services/distributor-reports';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const distributor_id = searchParams.get('distributor_id');
    const as_of_date = searchParams.get('as_of_date') || new Date().toISOString().split('T')[0];
    const warehouse_id = searchParams.get('warehouse_id') || undefined;

    if (!distributor_id) {
      return NextResponse.json(
        { error: 'distributor_id is required' },
        { status: 400 }
      );
    }

    const report = await distributorReportsService.generateStockStatement(
      distributor_id,
      as_of_date,
      warehouse_id
    );

    return NextResponse.json(report);
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || 'Failed to generate stock statement' },
      { status: 500 }
    );
  }
}
