// @ts-nocheck
/**
 * API Route: Change Subscription Plan
 * Upgrade or downgrade subscription with prorated billing
 * Requirements: 18.7
 */

import { NextRequest, NextResponse } from 'next/server';
import { subscriptionBillingService } from '@/lib/services/subscription-billing';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json();

    const { new_plan_id, effective_date } = body;

    if (!new_plan_id) {
      return NextResponse.json(
        { error: 'new_plan_id is required' },
        { status: 400 }
      );
    }

    const effectiveDate = effective_date ? new Date(effective_date) : new Date();

    const change = await subscriptionBillingService.changeSubscriptionPlan(
      id,
      new_plan_id,
      effectiveDate
    );

    return NextResponse.json({
      success: true,
      message: 'Subscription plan changed successfully',
      change
    });
  } catch (error) {
    console.error('Error changing subscription plan:', error);
    return NextResponse.json(
      {
        error: 'Failed to change subscription plan',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
