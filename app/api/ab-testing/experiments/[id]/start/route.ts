/**
 * Start A/B Experiment API
 */

import { NextRequest, NextResponse } from 'next/server';
import { ABTestingService } from '@/lib/services/ab-testing-framework';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: () => cookieStore } as any);
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const experiment = await ABTestingService.startExperiment((await params).id);

    return NextResponse.json({ 
      experiment,
      message: 'Experiment started successfully'
    });
  } catch (error) {
    console.error('Error starting experiment:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to start experiment') },
      { status: 500 }
    );
  }
}
