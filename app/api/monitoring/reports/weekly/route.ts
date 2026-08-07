// @ts-nocheck
/**
 * Weekly Error Report API
 * 
 * Generate and retrieve weekly error reports
 * Requirements: 12.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { weeklyErrorReporter } from '@/lib/services/weekly-error-reporter';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { weekStart, weekEnd } = body;

    const startDate = weekStart ? new Date(weekStart) : undefined;
    const endDate = weekEnd ? new Date(weekEnd) : undefined;

    const report = await weeklyErrorReporter.generateReport(startDate, endDate);

    if (!report) {
      return NextResponse.json(
        { error: 'Failed to generate report' },
        { status: 500 }
      );
    }

    return NextResponse.json({ report });
  } catch (error) {
    console.error('Error generating weekly report:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const latest = searchParams.get('latest') === 'true';
    const limit = parseInt(searchParams.get('limit') || '10');

    if (latest) {
      const report = await weeklyErrorReporter.getLatestReport();
      return NextResponse.json({ report });
    }

    const reports = await weeklyErrorReporter.getAllReports(limit);
    return NextResponse.json({ reports });
  } catch (error) {
    console.error('Error fetching weekly reports:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
