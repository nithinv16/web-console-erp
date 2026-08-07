// @ts-nocheck
/**
 * B2C Invoice Payment API Routes
 * 
 * Handles instant payment recording for B2C invoices
 * Requirements: 2.7
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

/**
 * POST /api/invoices/b2c/[id]/payment
 * Record instant payment for B2C invoice
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.payment_method) {
      return NextResponse.json(
        { error: 'payment_method is required (cash, upi, or card)' },
        { status: 400 }
      );
    }

    if (!['cash', 'upi', 'card'].includes(body.payment_method)) {
      return NextResponse.json(
        { error: 'payment_method must be cash, upi, or card' },
        { status: 400 }
      );
    }

    if (!body.payment_amount || body.payment_amount <= 0) {
      return NextResponse.json(
        { error: 'payment_amount is required and must be greater than 0' },
        { status: 400 }
      );
    }

    if (!body.payment_date) {
      return NextResponse.json(
        { error: 'payment_date is required' },
        { status: 400 }
      );
    }

    if (!body.recorded_by) {
      return NextResponse.json(
        { error: 'recorded_by is required' },
        { status: 400 }
      );
    }

    // Record payment
    const paymentRecord = await b2cInvoiceWorkflowService.recordInstantPayment({
      invoice_id: params.id,
      payment_method: body.payment_method,
      payment_amount: body.payment_amount,
      payment_reference: body.payment_reference,
      payment_date: body.payment_date,
      recorded_by: body.recorded_by,
    });

    return NextResponse.json(paymentRecord, { status: 201 });
  } catch (error) {
    console.error('Error recording payment:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.code === ErrorCode.VALIDATION_ERROR ? 400 : 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to record payment' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/invoices/b2c/[id]/payment
 * Get payment records for B2C invoice
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const paymentRecords = await b2cInvoiceWorkflowService.getPaymentRecords(params.id);

    return NextResponse.json(paymentRecords);
  } catch (error) {
    console.error('Error fetching payment records:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to fetch payment records' },
      { status: 500 }
    );
  }
}
