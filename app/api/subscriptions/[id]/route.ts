/**
 * API Route: Subscription Details
 * Get, update, or cancel a specific subscription
 * Requirements: 18.1, 18.7
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { subscriptionBillingService } from '@/lib/services/subscription-billing';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = createClient();
    const { id } = await params;

    const { data, error } = await supabase
      .from('customer_subscriptions')
      .select(`
        *,
        plan:subscription_plans(*),
        customer:customers(*),
        invoices:subscription_invoices(*)
      `)
      .eq('id', id)
      .single();

    if (error) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: 404 }
      );
    }

    return NextResponse.json({ subscription: data });
  } catch (error) {
    console.error('Error fetching subscription:', error);
    return NextResponse.json(
      { error: 'Failed to fetch subscription' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = createClient();
    const { id } = await params;
    const body = await request.json();

    const {
      status,
      auto_renew,
      payment_method_id,
      metadata
    } = body;

    const updates: any = {};

    if (status !== undefined) updates.status = status;
    if (auto_renew !== undefined) updates.auto_renew = auto_renew;
    if (payment_method_id !== undefined) updates.payment_method_id = payment_method_id;
    if (metadata !== undefined) updates.metadata = metadata;

    const { data, error } = await supabase
      .from('customer_subscriptions')
      .update(updates)
      .eq('id', id)
      .select(`
        *,
        plan:subscription_plans(*),
        customer:customers(*)
      `)
      .single();

    if (error) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      subscription: data
    });
  } catch (error) {
    console.error('Error updating subscription:', error);
    return NextResponse.json(
      { error: 'Failed to update subscription' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = createClient();
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const reason = searchParams.get('reason') || 'Customer requested cancellation';

    // Get subscription details
    const { data: subscription, error: fetchError } = await supabase
      .from('customer_subscriptions')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !subscription) {
      return NextResponse.json(
        { error: 'Subscription not found' },
        { status: 404 }
      );
    }

    // Record cancellation
    await supabase
      .from('subscription_changes')
      .insert({
        subscription_id: id,
        change_type: 'cancellation',
        old_plan_id: subscription.plan_id,
        effective_date: new Date().toISOString().split('T')[0],
        reason
      });

    // Update subscription status
    const { data, error } = await supabase
      .from('customer_subscriptions')
      .update({
        status: 'cancelled',
        end_date: new Date().toISOString().split('T')[0],
        auto_renew: false
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Subscription cancelled successfully',
      subscription: data
    });
  } catch (error) {
    console.error('Error cancelling subscription:', error);
    return NextResponse.json(
      { error: 'Failed to cancel subscription' },
      { status: 500 }
    );
  }
}
