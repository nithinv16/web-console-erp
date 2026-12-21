/**
 * API Route: Subscriptions
 * CRUD operations for customer subscriptions
 * Requirements: 18.1, 18.2
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { subscriptionBillingService } from '@/lib/services/subscription-billing';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    const { searchParams } = new URL(request.url);
    
    const customerId = searchParams.get('customer_id');
    const status = searchParams.get('status');
    const companyId = searchParams.get('company_id');

    let query = supabase
      .from('customer_subscriptions')
      .select(`
        *,
        plan:subscription_plans(*),
        customer:customers(*)
      `);

    if (customerId) {
      query = query.eq('customer_id', customerId);
    }

    if (status) {
      query = query.eq('status', status);
    }

    if (companyId) {
      query = query.eq('company_id', companyId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: 400 }
      );
    }

    return NextResponse.json({ subscriptions: data });
  } catch (error) {
    console.error('Error fetching subscriptions:', error);
    return NextResponse.json(
      { error: 'Failed to fetch subscriptions' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const body = await request.json();

    const {
      company_id,
      customer_id,
      plan_id,
      start_date,
      billing_day,
      auto_renew = true,
      payment_method_id,
      metadata = {}
    } = body;

    // Validate required fields
    if (!company_id || !customer_id || !plan_id || !start_date) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Get plan details
    const { data: plan, error: planError } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', plan_id)
      .single();

    if (planError || !plan) {
      return NextResponse.json(
        { error: 'Plan not found' },
        { status: 404 }
      );
    }

    // Calculate trial end date and next billing date
    const startDateObj = new Date(start_date);
    const trialEndDate = plan.trial_days > 0
      ? new Date(startDateObj.getTime() + plan.trial_days * 24 * 60 * 60 * 1000)
      : null;

    const nextBillingDate = trialEndDate || startDateObj;

    // Create subscription
    const { data: subscription, error: subError } = await supabase
      .from('customer_subscriptions')
      .insert({
        company_id,
        customer_id,
        plan_id,
        status: plan.trial_days > 0 ? 'trial' : 'active',
        start_date,
        trial_end_date: trialEndDate?.toISOString().split('T')[0],
        next_billing_date: nextBillingDate.toISOString().split('T')[0],
        billing_day,
        auto_renew,
        payment_method_id,
        metadata
      })
      .select(`
        *,
        plan:subscription_plans(*),
        customer:customers(*)
      `)
      .single();

    if (subError) {
      return NextResponse.json(
        { error: subError.message },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      subscription
    }, { status: 201 });
  } catch (error) {
    console.error('Error creating subscription:', error);
    return NextResponse.json(
      { error: 'Failed to create subscription' },
      { status: 500 }
    );
  }
}
