/**
 * A/B Testing Experiment Detail API
 *
 * GET    - Get experiment details
 * PATCH  - Update descriptive / design fields (whitelisted; status changes go through
 *          the start / rollout endpoints)
 * DELETE - Cancel the experiment (soft delete)
 *
 * Ownership: `company_id = auth.uid()` (seller-scoped tenant) or `created_by = auth.uid()`,
 * enforced in every query with the request-scoped client, on top of RLS. The previous
 * PATCH passed the whole body to `.update({ ...updates })` (mass assignment of
 * company_id, created_by, status, ...) and no handler checked ownership.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';

type Params = { params: Promise<{ id: string }> };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PRIMARY_METRICS = new Set(['revenue', 'margin', 'conversion', 'volume', 'aov']);
const ALLOCATION_METHODS = new Set(['random', 'customer_segment', 'geographic', 'time_based']);

function notFound() {
  return NextResponse.json({ error: 'Experiment not found' }, { status: 404 });
}

function badRequest(message: string) {
  return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 });
}

function ownerFilter(userId: string): string {
  return `company_id.eq.${userId},created_by.eq.${userId}`;
}

function text(value: unknown, max: number, nullable: boolean): string | null | undefined {
  if (value === null && nullable) return null;
  if (typeof value !== 'string' || value.length > max) return undefined;
  return value;
}

function numberIn(value: unknown, min: number, max: number, integer = false): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) return undefined;
  if (integer && !Number.isInteger(value)) return undefined;
  return value;
}

/** Validate PATCH fields against the ab_experiments columns and CHECK constraints. */
function buildUpdates(body: Record<string, unknown>): { ok: true; updates: Record<string, unknown> } | { ok: false; message: string } {
  const updates: Record<string, unknown> = {};
  const rules: Record<string, (v: unknown) => unknown> = {
    name: v => text(v, 200, false),
    description: v => text(v, 2000, true),
    hypothesis: v => text(v, 2000, false),
    end_date: v => (v === null ? null : typeof v === 'string' && DATE_PATTERN.test(v) ? v : undefined),
    allocation_method: v => (typeof v === 'string' && ALLOCATION_METHODS.has(v) ? v : undefined),
    allocation_percentage: v => numberIn(v, 1, 99, true),
    target_sample_size: v => numberIn(v, 1, 10_000_000, true),
    primary_metric: v => (typeof v === 'string' && PRIMARY_METRICS.has(v) ? v : undefined),
    secondary_metrics: v =>
      Array.isArray(v) && v.length <= 5 && v.every(m => typeof m === 'string' && PRIMARY_METRICS.has(m)) ? v : undefined,
    minimum_detectable_effect: v => numberIn(v, 0.01, 999.99),
    confidence_level: v => numberIn(v, 0.8, 0.99),
  };

  for (const key of Object.keys(body)) {
    const rule = rules[key];
    if (!rule) return { ok: false, message: `Field not updatable: ${key}` };
    const value = rule(body[key]);
    if (value === undefined) return { ok: false, message: `Invalid value for ${key}` };
    updates[key] = value;
  }
  if (Object.keys(updates).length === 0) return { ok: false, message: 'No updatable fields provided' };
  return { ok: true, updates };
}

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const { supabase, userId } = auth.context;

    const { id } = await params;
    if (!UUID_PATTERN.test(id)) return notFound();

    const { data: experiment, error } = await supabase
      .from('ab_experiments')
      .select('*')
      .eq('id', id)
      .or(ownerFilter(userId))
      .maybeSingle();

    if (error) {
      console.error('Error fetching experiment:', error);
      return NextResponse.json({ error: 'Failed to fetch experiment' }, { status: 500 });
    }
    if (!experiment) return notFound();

    return NextResponse.json({ experiment });
  } catch (error) {
    console.error('Error fetching experiment:', error);
    return NextResponse.json({ error: 'Failed to fetch experiment' }, { status: 500 });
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
    if (!body || typeof body !== 'object' || Array.isArray(body)) return badRequest('JSON object body required');

    const built = buildUpdates(body as Record<string, unknown>);
    if (!built.ok) return badRequest(built.message);

    const { data: experiment, error } = await supabase
      .from('ab_experiments')
      .update({ ...built.updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .or(ownerFilter(userId))
      .select()
      .maybeSingle();

    if (error) {
      console.error('Error updating experiment:', error);
      return NextResponse.json({ error: 'Failed to update experiment' }, { status: 500 });
    }
    if (!experiment) return notFound();

    return NextResponse.json({ experiment });
  } catch (error) {
    console.error('Error updating experiment:', error);
    return NextResponse.json({ error: 'Failed to update experiment' }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const { supabase, userId } = auth.context;

    const { id } = await params;
    if (!UUID_PATTERN.test(id)) return notFound();

    // Cancel the experiment instead of deleting (same effect as ABTestingService.cancelExperiment).
    const { data: cancelled, error } = await supabase
      .from('ab_experiments')
      .update({
        status: 'cancelled',
        end_date: new Date().toISOString().split('T')[0],
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .or(ownerFilter(userId))
      .select('id')
      .maybeSingle();

    if (error) {
      console.error('Error cancelling experiment:', error);
      return NextResponse.json({ error: 'Failed to delete experiment' }, { status: 500 });
    }
    if (!cancelled) return notFound();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting experiment:', error);
    return NextResponse.json({ error: 'Failed to delete experiment' }, { status: 500 });
  }
}
