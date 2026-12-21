/**
 * B2C Invoice Receipt API Routes
 * 
 * Handles receipt generation for B2C invoices
 * Requirements: 2.7
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/invoices/b2c/[id]/receipt
 * Generate and retrieve receipt for B2C invoice
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const receipt = await b2cInvoiceWorkflowService.generateReceipt((await params).id);

    return NextResponse.json(receipt);
  } catch (error) {
    console.error('Error generating receipt:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.message.includes('not found') ? 404 : 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to generate receipt' },
      { status: 500 }
    );
  }
}
