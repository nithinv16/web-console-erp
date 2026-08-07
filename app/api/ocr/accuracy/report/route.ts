// @ts-nocheck
/**
 * API Route: Generate accuracy report
 * 
 * GET /api/ocr/accuracy/report - Generate and return accuracy report
 * POST /api/ocr/accuracy/report - Generate and save accuracy report
 * 
 * Task: 21.11 - Add accuracy metrics
 * Requirements: 22.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { accuracyMetricsService } from '@/lib/services/ocr/accuracy-metrics';
import { createClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const format = searchParams.get('format') || 'json';

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'startDate and endDate are required' },
        { status: 400 }
      );
    }

    const report = await accuracyMetricsService.generateAccuracyReport(
      new Date(startDate),
      new Date(endDate)
    );

    // Return CSV format if requested
    if (format === 'csv') {
      const csv = await accuracyMetricsService.exportReportToCSV(report);
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="ocr-accuracy-report-${startDate}-${endDate}.csv"`,
        },
      });
    }

    return NextResponse.json(report);
  } catch (error) {
    console.error('Error generating accuracy report:', error);
    return NextResponse.json(
      { error: 'Failed to generate accuracy report' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const body = await request.json();
    const { startDate, endDate, reportType = 'overall' } = body;

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'startDate and endDate are required' },
        { status: 400 }
      );
    }

    // Generate report
    const report = await accuracyMetricsService.generateAccuracyReport(
      new Date(startDate),
      new Date(endDate)
    );

    // Get current user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Save report to database
    const { data: savedReport, error } = await supabase
      .from('accuracy_reports')
      .insert({
        report_type: reportType,
        period_start: startDate,
        period_end: endDate,
        report_data: report,
        generated_by: user.id,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      message: 'Report generated and saved successfully',
      reportId: savedReport.id,
      report,
    });
  } catch (error) {
    console.error('Error saving accuracy report:', error);
    return NextResponse.json(
      { error: 'Failed to save accuracy report' },
      { status: 500 }
    );
  }
}
