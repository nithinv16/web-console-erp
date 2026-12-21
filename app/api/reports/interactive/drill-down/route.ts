import { NextRequest, NextResponse } from 'next/server';
import { interactiveDashboardService } from '@/lib/services/reports/interactive-dashboard';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { level, filters, dateRange } = body;

    let data;

    switch (level) {
      case 0:
        // Overview level
        data = await interactiveDashboardService.getOverviewData({
          level,
          filters,
          dateRange,
        });
        break;

      case 1:
        // Category level
        data = await interactiveDashboardService.getCategoryData({
          level,
          filters,
          dateRange,
        });
        break;

      case 2:
        // Product level
        data = await interactiveDashboardService.getProductData({
          level,
          filters,
          dateRange,
        });
        break;

      case 3:
        // Transaction details
        if (filters.transactionId) {
          data = await interactiveDashboardService.getTransactionDetails(
            filters.transactionId
          );
        } else {
          return NextResponse.json(
            { error: 'Transaction ID required for level 3' },
            { status: 400 }
          );
        }
        break;

      default:
        return NextResponse.json(
          { error: 'Invalid drill-down level' },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: true,
      level,
      data,
    });
  } catch (error: any) {
    console.error('Drill-down error:', error);
    return NextResponse.json(
      {
        success: false,
        error: publicErrorMessage(error, 'Failed to fetch drill-down data')
      },
      { status: 500 }
    );
  }
}
