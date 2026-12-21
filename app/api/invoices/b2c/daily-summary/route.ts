/**
 * B2C Daily Sales Summary API Routes
 * 
 * Provides daily sales summary for B2C transactions
 * Useful for end-of-day reconciliation
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/invoices/b2c/daily-summary
 * Get daily sales summary for B2C transactions
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');
    const date = searchParams.get('date');

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    if (!date) {
      return NextResponse.json(
        { error: 'date is required (format: YYYY-MM-DD)' },
        { status: 400 }
      );
    }

    // Validate date format
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(date)) {
      return NextResponse.json(
        { error: 'Invalid date format. Use YYYY-MM-DD' },
        { status: 400 }
      );
    }

    const summary = await b2cInvoiceWorkflowService.getDailySalesSummary(companyId, date);

    return NextResponse.json(summary);
  } catch (error) {
    console.error('Error fetching daily sales summary:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to fetch daily sales summary' },
      { status: 500 }
    );
  }
}
