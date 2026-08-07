// @ts-nocheck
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
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

/**
 * GET /api/gst-reconciliation/[id]
 * 
 * Get detailed reconciliation result by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get('companyId');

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
        details: error instanceof Error ? error.message : 'Unknown error'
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
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get('companyId');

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
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
