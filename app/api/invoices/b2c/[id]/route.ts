/**
 * B2C Invoice Detail API Routes
 * 
 * Handles individual B2C invoice operations
 * Requirements: 2.3, 2.7
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/invoices/b2c/[id]
 * Get B2C invoice details by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const invoice = await b2cInvoiceWorkflowService.getB2CInvoiceDetails((await params).id);

    if (!invoice) {
      return NextResponse.json(
        { error: 'B2C invoice not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(invoice);
  } catch (error) {
    console.error('Error fetching B2C invoice:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to fetch B2C invoice' },
      { status: 500 }
    );
  }
}
