/**
 * API Route: Share Invoice via WhatsApp
 * 
 * POST /api/invoices/[id]/share-whatsapp
 * 
 * Sends invoice PDF to customer via WhatsApp with optional payment link
 * 
 * Requirements: 15.2
 */

import { NextRequest, NextResponse } from 'next/server';
import { invoiceSharing } from '@/lib/services/whatsapp/invoice-sharing';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const limited = await enforceRateLimit('whatsapp-send', auth.context.userId, { capacity: 30 });
    if (limited) return limited;
    // Request-scoped client (RLS as the caller) and an explicit seller scope.
    const { supabase, userId } = auth.context;
    const invoiceId = (await params).id;

    // Get request body
    const body = await request.json();
    const { phoneNumber, includePaymentLink = true, language = 'en' } = body;

    // Validate invoice exists
    const { data: invoice, error: invoiceError } = await supabase
      .from('invoices')
      .select('id, customer_id, invoice_number, total_amount')
      .eq('id', invoiceId)
      .single();

    if (invoiceError || !invoice) {
      return NextResponse.json(
        { error: 'Invoice not found' },
        { status: 404 }
      );
    }

    // Get customer phone if not provided
    let phone = phoneNumber;
    if (!phone) {
      const { data: customer } = await supabase
        .from('customers')
        .select('phone')
        .eq('id', invoice.customer_id)
        .single();

      if (!customer?.phone) {
        return NextResponse.json(
          { error: 'Customer phone number not found' },
          { status: 400 }
        );
      }

      phone = customer.phone_number;
    }

    // Share invoice
    const result = await invoiceSharing.shareInvoice({
      invoiceId,
      customerId: invoice.customer_id,
      phoneNumber: phone,
      includePaymentLink,
      language,
    });

    if (!result.success) {
      console.error('Invoice WhatsApp share failed:', result.error);
      return NextResponse.json(
        { error: 'Failed to share invoice', code: 'PROVIDER_ERROR' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      messageId: result.messageId,
      deliveryStatus: result.deliveryStatus,
      message: 'Invoice shared successfully via WhatsApp',
    });
  } catch (error) {
    console.error('Error in share-whatsapp route:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/invoices/[id]/share-whatsapp
 * 
 * Get sharing history for an invoice
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const invoiceId = (await params).id;

    const history = await invoiceSharing.getSharingHistory(invoiceId);

    return NextResponse.json({
      success: true,
      history,
    });
  } catch (error) {
    console.error('Error fetching sharing history:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
