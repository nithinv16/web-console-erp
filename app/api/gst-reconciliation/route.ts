/**
 * GST Reconciliation API Route
 *
 * Reconciles the GSTR-2A/2B the seller uploaded (POST /api/gst-reconciliation/gstr-upload)
 * against their purchase invoices. The tenant is always the authenticated seller; a
 * companyId in the request is accepted only when it is the caller's own id (403 otherwise).
 *
 * Task: 22.5 - Implement GST reconciliation
 * Requirements: 23.5
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';
import {
  gstReconciliationService,
  reconcileGST,
  type GSTRType,
} from '@/lib/services/reconciliation/gst-reconciliation';

const TAX_PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-01$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only the numeric tuning knobs may be overridden by the caller. */
const CONFIG_KEYS = [
  'autoMatchThreshold',
  'reviewThreshold',
  'amountTolerance',
  'amountTolerancePercent',
  'dateTolerance',
  'itcThresholdForAlert',
] as const;

function forbiddenCompany() {
  return NextResponse.json(
    { error: 'Requested company does not belong to the current user', code: 'AUTHORIZATION_ERROR' },
    { status: 403 }
  );
}

function sanitizeConfig(config: unknown): Record<string, number> | undefined {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return undefined;
  const out: Record<string, number> = {};
  for (const key of CONFIG_KEYS) {
    const value = (config as Record<string, unknown>)[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e9) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * POST /api/gst-reconciliation
 * Body: { taxPeriod: 'YYYY-MM-01', gstrType?: 'GSTR2A' | 'GSTR2B' (default GSTR2B), companyId?, config? }
 */
export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { userId } = auth.context;

  let body: Record<string, any>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json({ error: 'JSON object body required', code: 'VALIDATION_ERROR' }, { status: 400 });
    }
    body = parsed;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, { status: 400 });
  }

  const { companyId, taxPeriod, gstrType = 'GSTR2B', config } = body;
  if (companyId && companyId !== userId) return forbiddenCompany();

  if (typeof taxPeriod !== 'string' || !TAX_PERIOD_PATTERN.test(taxPeriod)) {
    return NextResponse.json(
      { error: 'Tax period is required (format: YYYY-MM-01)', code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }
  if (!['GSTR2A', 'GSTR2B'].includes(gstrType)) {
    return NextResponse.json(
      { error: 'Invalid GSTR type. Use GSTR2A or GSTR2B', code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  try {
    const result = await reconcileGST(userId, taxPeriod, gstrType as GSTRType, sanitizeConfig(config));

    // Saving the history row is best effort: the reconciliation itself is the answer.
    let resultId: string | null = null;
    try {
      resultId = await gstReconciliationService.saveReconciliationResult(result);
    } catch (saveError) {
      console.warn('[gst-reconciliation] could not save the result:', (saveError as Error)?.message);
    }

    return NextResponse.json({
      success: true,
      resultId,
      summary: result.summary,
      itcAnalysis: result.itcAnalysis,
      processingTimeMs: result.processingTimeMs,
      counts: {
        matched: result.matched.length,
        mismatches: result.mismatches.length,
        unmatchedGSTR: result.unmatchedGSTR.length,
        unmatchedPurchases: result.unmatchedPurchases.length,
      },
      alerts: result.itcAnalysis.alerts,
    });
  } catch (error) {
    // NOT_CONFIGURED (503) carries "upload the GSTR-2A/2B JSON" for the user.
    return apiErrorResponse(error, 'Failed to perform GST reconciliation', 'gst-reconciliation POST');
  }
}

/**
 * GET /api/gst-reconciliation[?taxPeriod=YYYY-MM-01][&resultId=uuid]
 * The caller's reconciliation history, or one result.
 */
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, userId } = auth.context;

  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get('companyId');
  if (companyId && companyId !== userId) return forbiddenCompany();
  const taxPeriod = searchParams.get('taxPeriod');
  const resultId = searchParams.get('resultId');

  try {
    if (resultId) {
      if (!UUID_PATTERN.test(resultId)) {
        return NextResponse.json({ error: 'Reconciliation result not found' }, { status: 404 });
      }
      const { data, error } = await supabase
        .from('gst_reconciliation_results')
        .select('*')
        .eq('id', resultId)
        .eq('company_id', userId)
        .maybeSingle();
      if (error || !data) {
        return NextResponse.json({ error: 'Reconciliation result not found' }, { status: 404 });
      }
      return NextResponse.json({ success: true, result: data });
    }

    let query = supabase
      .from('gst_reconciliation_results')
      .select('id, tax_period, gstr_type, summary, created_at')
      .eq('company_id', userId)
      .order('created_at', { ascending: false });

    if (taxPeriod) {
      if (!TAX_PERIOD_PATTERN.test(taxPeriod)) {
        return NextResponse.json({ error: 'taxPeriod must be YYYY-MM-01', code: 'VALIDATION_ERROR' }, { status: 400 });
      }
      query = query.eq('tax_period', taxPeriod);
    }

    const { data, error } = await query.limit(50);
    if (error) throw error;

    return NextResponse.json({ success: true, results: data || [], count: data?.length || 0 });
  } catch (error) {
    console.error('Error fetching reconciliation results:', error);
    return NextResponse.json({ error: 'Failed to fetch reconciliation results' }, { status: 500 });
  }
}
