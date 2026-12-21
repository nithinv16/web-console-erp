/**
 * B2B Invoice API Routes
 * 
 * POST /api/invoices/b2b - Create B2B invoice
 * GET /api/invoices/b2b - Get all B2B invoices
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';
import { requireCompanyAccess } from '@/lib/api/route-guard';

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

    if (!body.customer_gstin) {
      return NextResponse.json(
        { error: 'customer_gstin is required for B2B invoices' },
        { status: 400 }
      );
    }

    if (!body.place_of_supply) {
      return NextResponse.json(
        { error: 'place_of_supply is required for B2B invoices' },
        { status: 400 }
      );
    }

    if (!body.items || !Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json(
        { error: 'items array is required and must not be empty' },
        { status: 400 }
      );
    }

    // company_id must be the caller's own seller id; the route client carries the
    // session invoiceService.createInvoice requires on the server.
    const auth = await requireCompanyAccess(body.company_id);
    if (!auth.ok) return auth.response;

    // Create B2B invoice
    const invoice = await b2bInvoiceWorkflowService.createB2BInvoice(
      { ...body, company_id: auth.context.companyId, created_by: auth.context.userId },
      auth.context.supabase
    );

    return NextResponse.json(invoice, { status: 201 });
  } catch (error) {
    console.error('Error creating B2B invoice:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: error.code === ErrorCode.VALIDATION_ERROR ? 400 : 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to create B2B invoice' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');
    const overdueOnly = searchParams.get('overdue_only') === 'true';

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    if (overdueOnly) {
      const invoices = await b2bInvoiceWorkflowService.getOverdueInvoices(companyId);
      return NextResponse.json(invoices);
    }

    // For now, return empty array - would need to implement getAll method
    return NextResponse.json([]);
  } catch (error) {
    console.error('Error fetching B2B invoices:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to fetch B2B invoices' },
      { status: 500 }
    );
  }
}
