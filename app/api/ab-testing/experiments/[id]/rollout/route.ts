/**
 * A/B Experiment Rollout API
 */

import { NextRequest, NextResponse } from 'next/server';
import { ABRolloutManager } from '@/lib/services/ab-testing-framework';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';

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

    const body = await request.json();
    const { variant_id } = body;

    if (!variant_id) {
      return NextResponse.json(
        { error: 'variant_id is required' },
        { status: 400 }
      );
    }

    const result = await ABRolloutManager.rolloutWinningVariant(
      (await params).id,
      variant_id
    );

    if (!result.success) {
      return NextResponse.json({ error: result.message }, { status: 400 });
    }

    return NextResponse.json({ 
      success: true,
      message: result.message
    });
  } catch (error) {
    console.error('Error rolling out variant:', error);
    return NextResponse.json(
      { error: 'Failed to rollout variant' },
      { status: 500 }
    );
  }
}
