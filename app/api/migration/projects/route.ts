import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get user's company
    const { data: userCompanies } = await supabase
      .from('user_companies')
      .select('company_id')
      .eq('user_id', user.id)
      .single();

    if (!userCompanies) {
      return NextResponse.json({ error: 'No company found' }, { status: 404 });
    }

    // Get migration projects
    const { data: projects, error } = await supabase
      .from('migration_projects')
      .select('*')
      .eq('company_id', userCompanies.company_id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching projects:', error);
      return NextResponse.json({ error: publicErrorMessage(error, 'Request failed') }, { status: 500 });
    }

    return NextResponse.json(projects);
  } catch (error) {
    console.error('Error in GET /api/migration/projects:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get user's company
    const { data: userCompanies } = await supabase
      .from('user_companies')
      .select('company_id')
      .eq('user_id', user.id)
      .single();

    if (!userCompanies) {
      return NextResponse.json({ error: 'No company found' }, { status: 404 });
    }

    const body = await request.json();
    const { name, source_system, migration_type = 'full', source_metadata = {} } = body;

    if (!name || !source_system) {
      return NextResponse.json(
        { error: 'Name and source_system are required' },
        { status: 400 }
      );
    }

    // Create migration project
    const { data: project, error } = await supabase
      .from('migration_projects')
      .insert({
        company_id: userCompanies.company_id,
        name,
        source_system,
        migration_type,
        source_metadata,
        status: 'draft',
        created_by: user.id,
      })
      .select()
      .single();

    if (error) {
      console.error('Error creating project:', error);
      return NextResponse.json({ error: publicErrorMessage(error, 'Request failed') }, { status: 500 });
    }

    // Create initial snapshot
    await supabase.from('migration_snapshots').insert({
      project_id: project.id,
      snapshot_type: 'pre_migration',
      snapshot_data: {},
      record_count: 0,
    });

    // Create audit log entry
    await supabase.from('migration_audit_log').insert({
      project_id: project.id,
      action_type: 'upload',
      user_id: user.id,
      notes: 'Migration project created',
    });

    return NextResponse.json(project, { status: 201 });
  } catch (error) {
    console.error('Error in POST /api/migration/projects:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
