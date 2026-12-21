/**
 * B2C Invoice API Routes
 * 
 * Handles B2C invoice creation and management
 * Requirements: 2.3, 2.7
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';
import { requireCompanyAccess } from '@/lib/api/route-guard';

/**
 * POST /api/invoices/b2c
 * Create a new B2C invoice
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.company_id) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    if (!body.customer_id) {
      return NextResponse.json(
        { error: 'customer_id is required' },
        { status: 400 }
      );
    }

    if (!body.invoice_date) {
      return NextResponse.json(
        { error: 'invoice_date is required' },
        { status: 400 }
      );
    }

    if (!body.items || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: 'items array is required and must not be empty' },
        { status: 400 }
      );
    }

    if (!body.created_by) {
      return NextResponse.json(
        { error: 'created_by is required' },
        { status: 400 }
      );
    }

    // company_id must be the caller's own seller id; the route client carries the
    // session that invoiceService.createInvoice / erp_record_payment require.
    const auth = await requireCompanyAccess(body.company_id);
    if (!auth.ok) return auth.response;

    // Create B2C invoice
    const invoice = await b2cInvoiceWorkflowService.createB2CInvoice({
      company_id: auth.context.companyId,
      invoice_type: 'sales',
      customer_id: body.customer_id,
      invoice_date: body.invoice_date,
      due_date: body.due_date,
      items: body.items,
      notes: body.notes,
      payment_terms: body.payment_terms,
      created_by: auth.context.userId,
      customer_gstin: body.customer_gstin,
      payment_method: body.payment_method,
      payment_amount: body.payment_amount,
      payment_reference: body.payment_reference,
    }, auth.context.supabase);

    return NextResponse.json(invoice, { status: 201 });
  } catch (error) {
    console.error('Error creating B2C invoice:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.code === ErrorCode.VALIDATION_ERROR ? 400 : 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to create B2C invoice' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/invoices/b2c
 * Get all B2C invoices with optional filters
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    const filters = {
      status: searchParams.get('status') || undefined,
      from_date: searchParams.get('from_date') || undefined,
      to_date: searchParams.get('to_date') || undefined,
      payment_method: searchParams.get('payment_method') || undefined,
    };

    const invoices = await b2cInvoiceWorkflowService.getB2CInvoices(companyId, filters);

    return NextResponse.json(invoices);
  } catch (error) {
    console.error('Error fetching B2C invoices:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to fetch B2C invoices' },
      { status: 500 }
    );
  }
}
