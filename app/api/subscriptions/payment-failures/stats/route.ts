// @ts-nocheck
/**
 * API Route: Payment Failure Statistics
 * GET /api/subscriptions/payment-failures/stats
 * 
 * Get payment failure statistics for a company
 * 
 * Requirements: 18.5
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { subscriptionPaymentFailureHandler } from '@/lib/services/subscription-payment-failure-handler';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get query parameters
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    // Verify user has access to company
    const { data: userCompany, error: companyError } = await supabase
      .from('user_companies')
      .select('*')
      .eq('user_id', user.id)
      .eq('company_id', companyId)
      .single();

    if (companyError || !userCompany) {
      return NextResponse.json(
        { error: 'Access denied to this company' },
        { status: 403 }
      );
    }

    // Default to last 30 days if dates not provided
    const end = endDate || new Date().toISOString().split('T')[0];
    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    // Get failure statistics
    const stats = await subscriptionPaymentFailureHandler.getFailureStats(
      companyId,
      start,
      end
    );

    return NextResponse.json({
      success: true,
      stats,
      period: {
        start_date: start,
        end_date: end
      }
    });
  } catch (error) {
    console.error('Error fetching payment failure stats:', error);
    return NextResponse.json(
      {
        error: 'Failed to fetch payment failure statistics',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
