// @ts-nocheck
/**
 * GSTIN Validation API Route
 * 
 * POST /api/invoices/b2b/validate-gstin - Validate GSTIN format and check with GST portal
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (!body.gstin) {
      return NextResponse.json(
        { error: 'gstin is required' },
        { status: 400 }
      );
    }

    const validation = await b2bInvoiceWorkflowService.validateGSTINRealTime(body.gstin);

    return NextResponse.json(validation);
  } catch (error) {
    console.error('Error validating GSTIN:', error);

    return NextResponse.json(
      { error: 'Failed to validate GSTIN' },
      { status: 500 }
    );
  }
}
