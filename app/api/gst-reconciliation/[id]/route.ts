/**
 * GST Reconciliation Detail API Route
 * 
 * Provides detailed reconciliation results including matched, mismatched,
 * and unmatched entries.
 * 
 * Task: 22.5 - Implement GST reconciliation
 * Requirements: 23.5
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { createClient as createSessionClient } from '@/lib/supabase';

const supabase = createSessionClient();

/**
 * GET /api/gst-reconciliation/[id]
 * 
 * Get detailed reconciliation result by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    // Tenant = the authenticated seller; a companyId in the URL must be the caller's own.
    const requestedCompanyId = searchParams.get('companyId');
    if (requestedCompanyId && requestedCompanyId !== auth.context.userId) {
      return NextResponse.json(
        { error: 'Requested company does not belong to the current user', code: 'AUTHORIZATION_ERROR' },
        { status: 403 }
      );
    }
    const companyId = auth.context.userId;

    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('gst_reconciliation_results')
      .select('*')
      .eq('id', id)
      .eq('company_id', companyId)
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: 'Reconciliation result not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      result: data,
    });
  } catch (error) {
    console.error('Error fetching reconciliation detail:', error);

    return NextResponse.json(
      { 
        error: 'Failed to fetch reconciliation detail',
        details: undefined
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/gst-reconciliation/[id]
 * 
 * Delete a reconciliation result
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    // Tenant = the authenticated seller; a companyId in the URL must be the caller's own.
    const requestedCompanyId = searchParams.get('companyId');
    if (requestedCompanyId && requestedCompanyId !== auth.context.userId) {
      return NextResponse.json(
        { error: 'Requested company does not belong to the current user', code: 'AUTHORIZATION_ERROR' },
        { status: 403 }
      );
    }
    const companyId = auth.context.userId;

    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      );
    }

    const { error } = await supabase
      .from('gst_reconciliation_results')
      .delete()
      .eq('id', id)
      .eq('company_id', companyId);

    if (error) {
      throw error;
    }

    return NextResponse.json({
      success: true,
      message: 'Reconciliation result deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting reconciliation result:', error);
    return NextResponse.json(
      { 
        error: 'Failed to delete reconciliation result',
        details: undefined
      },
      { status: 500 }
    );
  }
}
