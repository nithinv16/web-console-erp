import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get reconciliation data
    const { data: reconciliation, error } = await supabase
      .from('migration_reconciliation')
      .select('*')
      .eq('project_id', (await params).id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching reconciliation:', error);
      return NextResponse.json({ error: publicErrorMessage(error, 'Request failed') }, { status: 500 });
    }

    return NextResponse.json(reconciliation);
  } catch (error) {
    console.error('Error in GET /api/migration/projects/[id]/reconciliation:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { recon_type, source_value, target_value, details = {} } = body;

    if (!recon_type || source_value === undefined || target_value === undefined) {
      return NextResponse.json(
        { error: 'recon_type, source_value, and target_value are required' },
        { status: 400 }
      );
    }

    // Calculate difference
    const difference = target_value - source_value;
    const difference_percentage = source_value !== 0 
      ? (difference / source_value) * 100 
      : 0;

    // Determine status
    const status = Math.abs(difference_percentage) < 1 ? 'matched' : 'variance';

    // Insert reconciliation record
    const { data: reconciliation, error } = await supabase
      .from('migration_reconciliation')
      .insert({
        project_id: (await params).id,
        recon_type,
        source_value,
        target_value,
        difference,
        difference_percentage,
        status,
        details,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating reconciliation:', error);
      return NextResponse.json({ error: publicErrorMessage(error, 'Request failed') }, { status: 500 });
    }

    return NextResponse.json(reconciliation, { status: 201 });
  } catch (error) {
    console.error('Error in POST /api/migration/projects/[id]/reconciliation:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
