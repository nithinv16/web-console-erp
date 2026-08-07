// @ts-nocheck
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
import { createClient } from '@/lib/supabase';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const invoiceId = params.id;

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

      phone = customer.phone;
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
      return NextResponse.json(
        { error: result.error || 'Failed to share invoice' },
        { status: 500 }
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
  { params }: { params: { id: string } }
) {
  try {
    const invoiceId = params.id;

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
