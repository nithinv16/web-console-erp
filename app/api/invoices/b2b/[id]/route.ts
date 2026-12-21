/**
 * B2B Invoice Detail API Routes
 * 
 * GET /api/invoices/b2b/[id] - Get B2B invoice details
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const invoice = await b2bInvoiceWorkflowService.getB2BInvoiceDetails((await params).id);

    if (!invoice) {
      return NextResponse.json(
        { error: 'B2B invoice not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(invoice);
  } catch (error) {
    console.error('Error fetching B2B invoice:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to fetch B2B invoice' },
      { status: 500 }
    );
  }
}
