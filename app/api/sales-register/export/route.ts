/**
 * Sales Register Export API Route
 * GET /api/sales-register/export
 */

import { NextRequest, NextResponse } from 'next/server';
import { salesRegisterService } from '@/lib/services/sales-register';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');
    const registerType = (searchParams.get('type') || 'ALL') as 'B2B' | 'B2C' | 'ALL';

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
      supply_type: searchParams.get('supply_type') as 'INTRASTATE' | 'INTERSTATE' | undefined,
    };

    const csv = await salesRegisterService.exportSalesRegisterToCSV(
      companyId,
      filters,
      registerType
    );

    // Generate filename
    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `sales_register_${registerType.toLowerCase()}_${timestamp}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error('Error in sales register export API:', error);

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
