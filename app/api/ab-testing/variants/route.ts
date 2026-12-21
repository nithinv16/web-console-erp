/**
 * A/B Testing Variants API
 * 
 * POST - Create a new variant
 */

import { NextRequest, NextResponse } from 'next/server';
import { VariantManager } from '@/lib/services/ab-testing-framework';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createRouteHandlerClient({ cookies: () => cookieStore } as any);
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    if (!body.experiment_id || !body.name || !body.type || !body.pricing_config) {
      return NextResponse.json(
        { error: 'experiment_id, name, type, and pricing_config are required' },
        { status: 400 }
      );
    }

    const variant = await VariantManager.createVariant({
      experiment_id: body.experiment_id,
      name: body.name,
      type: body.type,
      description: body.description,
      pricing_config: body.pricing_config,
    });

    return NextResponse.json({ variant }, { status: 201 });
  } catch (error) {
    console.error('Error creating variant:', error);
    return NextResponse.json(
      { error: 'Failed to create variant' },
      { status: 500 }
    );
  }
}
