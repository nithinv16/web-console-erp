// @ts-nocheck
/**
 * Start A/B Experiment API
 */

import { NextRequest, NextResponse } from 'next/server';
import { ABTestingService } from '@/lib/services/ab-testing-framework';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createRouteHandlerClient({ cookies });
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const experiment = await ABTestingService.startExperiment(params.id);

    return NextResponse.json({ 
      experiment,
      message: 'Experiment started successfully'
    });
  } catch (error) {
    console.error('Error starting experiment:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to start experiment' },
      { status: 500 }
    );
  }
}
