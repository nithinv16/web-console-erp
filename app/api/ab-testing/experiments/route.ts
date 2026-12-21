/**
 * A/B Testing Experiments API
 * 
 * GET - List all experiments
 * POST - Create a new experiment
 */

import { NextRequest, NextResponse } from 'next/server';
import { ABTestingService } from '@/lib/services/ab-testing-framework';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';

export async function GET(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: () => cookieStore } as any);
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get user's company
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('id', user.id)
      .single();

    if (!profile?.company_id) {
      return NextResponse.json({ error: 'Company not found' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') as any;

    const experiments = await ABTestingService.getExperiments(
      profile.company_id,
      status || undefined
    );

    return NextResponse.json({ experiments });
  } catch (error) {
    console.error('Error fetching experiments:', error);
    return NextResponse.json(
      { error: 'Failed to fetch experiments' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: () => cookieStore } as any);
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get user's company
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('id', user.id)
      .single();

    if (!profile?.company_id) {
      return NextResponse.json({ error: 'Company not found' }, { status: 404 });
    }

    const body = await request.json();

    const experiment = await ABTestingService.createExperiment({
      company_id: profile.company_id,
      name: body.name,
      description: body.description,
      hypothesis: body.hypothesis,
      allocation_method: body.allocation_method,
      allocation_percentage: body.allocation_percentage,
      target_sample_size: body.target_sample_size,
      primary_metric: body.primary_metric,
      secondary_metrics: body.secondary_metrics,
      minimum_detectable_effect: body.minimum_detectable_effect,
      confidence_level: body.confidence_level,
      start_date: body.start_date,
      end_date: body.end_date,
      created_by: user.id,
    });

    return NextResponse.json({ experiment }, { status: 201 });
  } catch (error) {
    console.error('Error creating experiment:', error);
    return NextResponse.json(
      { error: 'Failed to create experiment' },
      { status: 500 }
    );
  }
}
