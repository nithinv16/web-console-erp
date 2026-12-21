import { NextRequest, NextResponse } from 'next/server';
import { SchemeReportingService } from '@/lib/services/scheme-reporting';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/schemes/performance
 * Get scheme performance reports
 * 
 * Query parameters:
 * - company_id (required): Company ID
 * - scheme_id (optional): Specific scheme ID for detailed report
 * - customer_id (optional): Customer ID for customer-specific report
 * - period_start (required): Start date (YYYY-MM-DD)
 * - period_end (required): End date (YYYY-MM-DD)
 * - report_type (optional): 'summary' | 'detailed' | 'customer' | 'comparison' | 'trend' | 'top' | 'attention'
 * - scheme_ids (optional): Comma-separated scheme IDs for comparison
 * - limit (optional): Limit for top schemes (default: 10)
 * - sort_by (optional): 'revenue' | 'roi' | 'transactions' (for top schemes)
 * - group_by (optional): 'day' | 'week' | 'month' (for trend analysis)
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');
    const schemeId = searchParams.get('scheme_id');
    const customerId = searchParams.get('customer_id');
    const periodStart = searchParams.get('period_start');
    const periodEnd = searchParams.get('period_end');
    const reportType = searchParams.get('report_type') || 'summary';
    const schemeIdsParam = searchParams.get('scheme_ids');
    const limit = parseInt(searchParams.get('limit') || '10');
    const sortBy = (searchParams.get('sort_by') || 'revenue') as 'revenue' | 'roi' | 'transactions';
    const groupBy = (searchParams.get('group_by') || 'day') as 'day' | 'week' | 'month';

    // Validate required parameters
    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    if (!periodStart || !periodEnd) {
      return NextResponse.json(
        { error: 'period_start and period_end are required' },
        { status: 400 }
      );
    }

    // Validate date format
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(periodStart) || !dateRegex.test(periodEnd)) {
      return NextResponse.json(
        { error: 'Dates must be in YYYY-MM-DD format' },
        { status: 400 }
      );
    }

    // Validate date range
    if (new Date(periodEnd) < new Date(periodStart)) {
      return NextResponse.json(
        { error: 'period_end must be after period_start' },
        { status: 400 }
      );
    }

    let result;

    switch (reportType) {
      case 'detailed':
        // Detailed report for a specific scheme
        if (!schemeId) {
          return NextResponse.json(
            { error: 'scheme_id is required for detailed report' },
            { status: 400 }
          );
        }
        result = await SchemeReportingService.getSchemePerformanceReport(
          companyId,
          schemeId,
          periodStart,
          periodEnd
        );
        break;

      case 'customer':
        // Customer-specific scheme usage report
        if (!customerId) {
          return NextResponse.json(
            { error: 'customer_id is required for customer report' },
            { status: 400 }
          );
        }
        result = await SchemeReportingService.getCustomerSchemeUsageReport(
          companyId,
          customerId,
          periodStart,
          periodEnd
        );
        break;

      case 'profitability':
        // Profitability impact analysis for a specific scheme
        if (!schemeId) {
          return NextResponse.json(
            { error: 'scheme_id is required for profitability report' },
            { status: 400 }
          );
        }
        const costPercentage = parseFloat(searchParams.get('cost_percentage') || '70');
        result = await SchemeReportingService.getProfitabilityImpactReport(
          companyId,
          schemeId,
          periodStart,
          periodEnd,
          costPercentage
        );
        break;

      case 'comparison':
        // Compare multiple schemes
        if (!schemeIdsParam) {
          return NextResponse.json(
            { error: 'scheme_ids is required for comparison report' },
            { status: 400 }
          );
        }
        const schemeIds = schemeIdsParam.split(',').map(id => id.trim());
        if (schemeIds.length < 2) {
          return NextResponse.json(
            { error: 'At least 2 scheme IDs are required for comparison' },
            { status: 400 }
          );
        }
        result = await SchemeReportingService.getSchemeComparisonReport(
          companyId,
          schemeIds,
          periodStart,
          periodEnd
        );
        break;

      case 'trend':
        // Utilization trend for a specific scheme
        if (!schemeId) {
          return NextResponse.json(
            { error: 'scheme_id is required for trend report' },
            { status: 400 }
          );
        }
        result = await SchemeReportingService.getSchemeUtilizationTrend(
          companyId,
          schemeId,
          periodStart,
          periodEnd,
          groupBy
        );
        break;

      case 'top':
        // Top performing schemes
        result = await SchemeReportingService.getTopPerformingSchemes(
          companyId,
          periodStart,
          periodEnd,
          limit,
          sortBy
        );
        break;

      case 'attention':
        // Schemes requiring attention
        result = await SchemeReportingService.getSchemesRequiringAttention(
          companyId,
          periodStart,
          periodEnd
        );
        break;

      case 'summary':
      default:
        // Summary of all schemes
        result = await SchemeReportingService.getAllSchemesPerformanceSummary(
          companyId,
          periodStart,
          periodEnd
        );
        break;
    }

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Error generating scheme performance report:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to generate performance report') },
      { status: 500 }
    );
  }
}
