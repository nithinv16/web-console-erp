/**
 * State-wise Tax Liability Report API
 * 
 * GET /api/tax/state-liability-report - Generate state-wise tax liability report
 * 
 * Query Parameters:
 * - start_date: Start date (YYYY-MM-DD)
 * - end_date: End date (YYYY-MM-DD)
 * - company_id: Optional company ID filter
 * - transaction_type: Optional filter (sales/purchases/both)
 * - group_by: Optional grouping (state/month/state_and_month)
 * - include_transaction_details: Optional boolean
 * - format: Optional export format (json/csv)
 */

import { NextRequest, NextResponse } from 'next/server';
import { stateTaxLiabilityReportsService } from '@/lib/services/state-tax-liability-reports';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;

    // Extract query parameters
    const start_date = searchParams.get('start_date');
    const end_date = searchParams.get('end_date');
    const company_id = searchParams.get('company_id') || undefined;
    const transaction_type = searchParams.get('transaction_type') as 'sales' | 'purchases' | 'both' | undefined;
    const group_by = searchParams.get('group_by') as 'state' | 'month' | 'state_and_month' | undefined;
    const include_transaction_details = searchParams.get('include_transaction_details') === 'true';
    const format = searchParams.get('format') || 'json';

    // Validate required parameters
    if (!start_date || !end_date) {
      return NextResponse.json(
        {
          error: 'Missing required parameters',
          message: 'start_date and end_date are required'
        },
        { status: 400 }
      );
    }

    // Generate report
    const report = await stateTaxLiabilityReportsService.generateReport({
      start_date,
      end_date,
      company_id,
      transaction_type,
      group_by,
      include_transaction_details
    });

    // Return in requested format
    if (format === 'csv') {
      const csv = stateTaxLiabilityReportsService.exportToCSV(report);
      
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="state-tax-liability-${start_date}-to-${end_date}.csv"`
        }
      });
    }

    // Default JSON response
    return NextResponse.json(report, { status: 200 });

  } catch (error) {
    console.error('Error generating state tax liability report:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        {
          error: error.code,
          message: publicErrorMessage(error, 'Request failed')
        },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      {
        error: ErrorCode.INTERNAL_ERROR,
        message: 'Failed to generate state tax liability report',
        details: undefined
      },
      { status: 500 }
    );
  }
}
