/**
 * Subscription Metrics API
 * GET /api/subscriptions/metrics - Get subscription metrics
 * Requirements: 18.6
 */

import { NextRequest, NextResponse } from 'next/server';
import { subscriptionMetricsService } from '@/lib/services/subscription-metrics';
import { createClient } from '@/lib/supabase';
import { subMonths, startOfMonth, endOfMonth } from 'date-fns';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    
    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get user's company
    const { data: userCompany } = await supabase
      .from('user_companies')
      .select('company_id')
      .eq('user_id', user.id)
      .single();

    if (!userCompany) {
      return NextResponse.json(
        { error: 'Company not found' },
        { status: 404 }
      );
    }

    const companyId = (userCompany as any).company_id;
    const searchParams = request.nextUrl.searchParams;
    const type = searchParams.get('type') || 'current';
    const months = parseInt(searchParams.get('months') || '12');

    switch (type) {
      case 'current': {
        // Get current metrics
        const metrics = await subscriptionMetricsService.calculateDailyMetrics(companyId);
        return NextResponse.json(metrics);
      }

      case 'trend': {
        // Get MRR trend
        const trend = await subscriptionMetricsService.getMRRTrend(companyId, months);
        return NextResponse.json(trend);
      }

      case 'range': {
        // Get metrics for date range
        const startDate = searchParams.get('start_date');
        const endDate = searchParams.get('end_date');

        if (!startDate || !endDate) {
          return NextResponse.json(
            { error: 'start_date and end_date are required' },
            { status: 400 }
          );
        }

        const metrics = await subscriptionMetricsService.getMetrics(
          companyId,
          new Date(startDate),
          new Date(endDate)
        );
        return NextResponse.json(metrics);
      }

      case 'breakdown': {
        // Get MRR breakdown for current month
        const month = searchParams.get('month') 
          ? new Date(searchParams.get('month')!)
          : new Date();
        
        const breakdown = await subscriptionMetricsService.calculateMRRBreakdown(companyId, month);
        return NextResponse.json(breakdown);
      }

      case 'churn': {
        // Get churn analysis
        const period = searchParams.get('period') || 'month';
        const endDate = new Date();
        const startDate = period === 'month' 
          ? startOfMonth(endDate)
          : subMonths(endDate, 3);

        const churnAnalysis = await subscriptionMetricsService.analyzeChurn(
          companyId,
          startDate,
          endDate
        );
        return NextResponse.json(churnAnalysis);
      }

      case 'clv': {
        // Get customer lifetime values
        const clvs = await subscriptionMetricsService.calculateCustomerLifetimeValues(companyId);
        return NextResponse.json(clvs);
      }

      case 'cohort': {
        // Get cohort analysis
        const cohortMonth = searchParams.get('cohort_month')
          ? new Date(searchParams.get('cohort_month')!)
          : subMonths(new Date(), 6);

        const cohortAnalysis = await subscriptionMetricsService.getCohortAnalysis(
          companyId,
          cohortMonth
        );
        return NextResponse.json(cohortAnalysis);
      }

      default:
        return NextResponse.json(
          { error: 'Invalid type parameter' },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('Error fetching subscription metrics:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to fetch metrics') },
      { status: 500 }
    );
  }
}
