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

    const searchParams = request.nextUrl.searchParams;
    const entityType = searchParams.get('entity_type');
    const status = searchParams.get('status');
    const limit = parseInt(searchParams.get('limit') || '100');
    const offset = parseInt(searchParams.get('offset') || '0');

    // Build query
    let query = supabase
      .from('migration_staging_data')
      .select('*', { count: 'exact' })
      .eq('project_id', (await params).id);

    if (entityType) {
      query = query.eq('entity_type', entityType);
    }

    if (status) {
      query = query.eq('status', status);
    }

    query = query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    const { data: stagingData, error, count } = await query;

    if (error) {
      console.error('Error fetching staging data:', error);
      return NextResponse.json({ error: publicErrorMessage(error, 'Request failed') }, { status: 500 });
    }

    return NextResponse.json({
      data: stagingData,
      total: count,
      limit,
      offset,
    });
  } catch (error) {
    console.error('Error in GET /api/migration/projects/[id]/staging:', error);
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
    const { entity_type, source_id, source_data } = body;

    if (!entity_type || !source_data) {
      return NextResponse.json(
        { error: 'entity_type and source_data are required' },
        { status: 400 }
      );
    }

    // Insert staging data
    const { data: stagingData, error } = await supabase
      .from('migration_staging_data')
      .insert({
        project_id: (await params).id,
        entity_type,
        source_id,
        source_data,
        status: 'pending',
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating staging data:', error);
      return NextResponse.json({ error: publicErrorMessage(error, 'Request failed') }, { status: 500 });
    }

    // Update project stats
    await supabase.rpc('update_migration_stats', { p_project_id: (await params).id });

    return NextResponse.json(stagingData, { status: 201 });
  } catch (error) {
    console.error('Error in POST /api/migration/projects/[id]/staging:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
