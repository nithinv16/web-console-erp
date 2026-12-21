/**
 * A/B Testing Event Tracking API
 * 
 * POST - Track an event (view, add_to_cart, purchase, conversion)
 */

import { NextRequest, NextResponse } from 'next/server';
import { EventTracker, AssignmentEngine } from '@/lib/services/ab-testing-framework';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: () => cookieStore } as any);
    const { data: { user } } = await supabase.auth.getUser();

    // Allow anonymous tracking for session-based experiments
    const body = await request.json();

    const {
      experiment_id,
      customer_id,
      session_id,
      event_type,
      event_data,
      revenue,
      quantity,
    } = body;

    if (!experiment_id || !event_type) {
      return NextResponse.json(
        { error: 'experiment_id and event_type are required' },
        { status: 400 }
      );
    }

    // Get or create assignment
    let assignment = await AssignmentEngine.getAssignment(
      experiment_id,
      customer_id,
      session_id
    );

    if (!assignment) {
      assignment = await AssignmentEngine.assignToVariant(
        experiment_id,
        customer_id,
        session_id
      );
    }

    if (!assignment) {
      return NextResponse.json(
        { error: 'Could not assign to experiment' },
        { status: 400 }
      );
    }

    const event = await EventTracker.trackEvent({
      experiment_id,
      variant_id: assignment.variant_id,
      assignment_id: assignment.id,
      event_type,
      event_data,
      revenue,
      quantity,
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    console.error('Error tracking event:', error);
    return NextResponse.json(
      { error: 'Failed to track event' },
      { status: 500 }
    );
  }
}
