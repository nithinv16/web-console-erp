// @ts-nocheck
/**
 * API Route: Reactivate Suspended Subscription
 * POST /api/subscriptions/[id]/reactivate
 * 
 * Reactivates a suspended subscription after payment method update
 * 
 * Requirements: 18.5
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { subscriptionPaymentFailureHandler } from '@/lib/services/subscription-payment-failure-handler';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const subscriptionId = params.id;

    // Verify user has access to this subscription
    const { data: subscriptionData, error: subError } = await supabase
      .from('customer_subscriptions')
      .select('company_id')
      .eq('id', subscriptionId)
      .single();

    if (subError || !subscriptionData) {
      return NextResponse.json(
        { error: 'Subscription not found' },
        { status: 404 }
      );
    }

    const companyId = (subscriptionData as any).company_id as string;

    // Verify user has access to company
    const { data: userCompany, error: companyError } = await supabase
      .from('user_companies')
      .select('*')
      .eq('user_id', user.id)
      .eq('company_id', companyId)
      .single();

    if (companyError || !userCompany) {
      return NextResponse.json(
        { error: 'Access denied to this subscription' },
        { status: 403 }
      );
    }

    // Reactivate subscription
    const result = await subscriptionPaymentFailureHandler.reactivateSubscription(
      subscriptionId
    );

    if (!result.success) {
      return NextResponse.json(
        { error: result.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: result.message
    });
  } catch (error) {
    console.error('Error reactivating subscription:', error);
    return NextResponse.json(
      {
        error: 'Failed to reactivate subscription',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
