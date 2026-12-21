/**
 * Migration project detail API
 *
 * GET / PATCH / DELETE /api/migration/projects/[id]
 *
 * Ownership: a project belongs to the caller when `company_id = auth.uid()` (seller-scoped
 * tenant) or `created_by = auth.uid()`. This is checked in the query itself, in addition
 * to RLS, so another tenant's id answers 404. PATCH accepts only status /
 * source_metadata / migration_config (no body spread).
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';

type Params = { params: Promise<{ id: string }> };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** migration_projects.status CHECK values (sql/data_migration_system.sql). */
const PROJECT_STATUSES = new Set([
  'draft', 'uploading', 'staging', 'mapping', 'validating',
  'sandbox', 'approved', 'loading', 'completed', 'failed', 'rolled_back',
]);

const MAX_JSON_FIELD_BYTES = 64 * 1024;

function notFound() {
  return NextResponse.json({ error: 'Project not found' }, { status: 404 });
}

function badRequest(message: string) {
  return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 });
}

/** PostgREST filter restricting rows to the caller. userId is a server-verified UUID. */
function ownerFilter(userId: string): string {
  return `company_id.eq.${userId},created_by.eq.${userId}`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const { supabase, userId } = auth.context;

    const { id } = await params;
    if (!UUID_PATTERN.test(id)) return notFound();

    const { data: project, error } = await supabase
      .from('migration_projects')
      .select('*')
      .eq('id', id)
      .or(ownerFilter(userId))
      .maybeSingle();

    if (error) {
      console.error('Error fetching project:', error);
      return NextResponse.json({ error: 'Failed to fetch project' }, { status: 500 });
    }
    if (!project) return notFound();

    return NextResponse.json(project);
  } catch (error) {
    console.error('Error in GET /api/migration/projects/[id]:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const { supabase, userId } = auth.context;

    const { id } = await params;
    if (!UUID_PATTERN.test(id)) return notFound();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return badRequest('Invalid JSON body');
    }
    if (!isPlainObject(body)) return badRequest('JSON object body required');

    const updates: Record<string, unknown> = {};

    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !PROJECT_STATUSES.has(body.status)) {
        return badRequest('Invalid status');
      }
      updates.status = body.status;
    }
    for (const field of ['source_metadata', 'migration_config'] as const) {
      if (body[field] === undefined) continue;
      if (!isPlainObject(body[field])) return badRequest(`${field} must be an object`);
      if (JSON.stringify(body[field]).length > MAX_JSON_FIELD_BYTES) {
        return badRequest(`${field} is too large`);
      }
      updates[field] = body[field];
    }

    if (Object.keys(updates).length === 0) {
      return badRequest('No updatable fields provided (status, source_metadata, migration_config)');
    }

    const { data: project, error } = await supabase
      .from('migration_projects')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .or(ownerFilter(userId))
      .select()
      .maybeSingle();

    if (error) {
      console.error('Error updating project:', error);
      return NextResponse.json({ error: 'Failed to update project' }, { status: 500 });
    }
    if (!project) return notFound();

    const { error: auditError } = await supabase.from('migration_audit_log').insert({
      project_id: id,
      action_type: 'upload',
      user_id: userId,
      old_value: {},
      new_value: updates,
      notes: 'Project updated',
    });
    if (auditError) {
      console.error('Error writing migration audit log:', auditError);
    }

    return NextResponse.json(project);
  } catch (error) {
    console.error('Error in PATCH /api/migration/projects/[id]:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const { supabase, userId } = auth.context;

    const { id } = await params;
    if (!UUID_PATTERN.test(id)) return notFound();

    // Delete project (cascade handles related records). `.select('id')` tells us whether
    // a row the caller owns was actually removed.
    const { data: deleted, error } = await supabase
      .from('migration_projects')
      .delete()
      .eq('id', id)
      .or(ownerFilter(userId))
      .select('id');

    if (error) {
      console.error('Error deleting project:', error);
      return NextResponse.json({ error: 'Failed to delete project' }, { status: 500 });
    }
    if (!deleted || deleted.length === 0) return notFound();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in DELETE /api/migration/projects/[id]:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
