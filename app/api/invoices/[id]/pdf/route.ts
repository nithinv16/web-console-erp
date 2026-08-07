// @ts-nocheck
/**
 * Invoice PDF Generation API Route
 * 
 * Generates PDF for both B2B and B2C invoices
 * 
 * Requirements: 2.2, 2.3, 2.8
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';
import { b2cInvoiceWorkflowService } from '@/lib/services/b2c-invoice-workflow';
import { invoicePDFGenerator } from '@/lib/services/invoice-pdf-generator';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const invoiceId = params.id;

    // Get base invoice to determine type
    const { data: invoice, error: invoiceError } = await supabase
      .from('invoices')
      .select('*, customer:customers(*), supplier:suppliers(*)')
      .eq('id', invoiceId)
      .single();

    if (invoiceError || !invoice) {
      return NextResponse.json(
        { error: 'Invoice not found' },
        { status: 404 }
      );
    }

    // Get company details
    const { data: company, error: companyError } = await supabase
      .from('companies')
      .select('*')
      .eq('id', invoice.company_id)
      .single();

    if (companyError || !company) {
      return NextResponse.json(
        { error: 'Company not found' },
        { status: 404 }
      );
    }

    // Check if it's B2B or B2C
    const { data: b2bMetadata } = await supabase
      .from('b2b_invoice_metadata')
      .select('*')
      .eq('invoice_id', invoiceId)
      .single();

    const { data: b2cMetadata } = await supabase
      .from('b2c_invoice_metadata')
      .select('*')
      .eq('invoice_id', invoiceId)
      .single();

    let pdfBuffer: Buffer;
    let fileName: string;

    if (b2bMetadata) {
      // Generate B2B invoice PDF
      const b2bInvoice = await b2bInvoiceWorkflowService.getB2BInvoiceDetails(invoiceId);
      if (!b2bInvoice) {
        return NextResponse.json(
          { error: 'B2B invoice details not found' },
          { status: 404 }
        );
      }

      const companyDetails = {
        name: company.name,
        address: company.address,
        phone: company.phone,
        email: company.email,
        gst_number: company.gst_number,
        logo_url: company.logo_url,
        bank_name: company.bank_name,
        bank_account: company.bank_account,
        bank_ifsc: company.bank_ifsc,
      };

      const customerDetails = {
        name: invoice.customer?.name || '',
        address: invoice.customer?.address,
        phone: invoice.customer?.phone,
        email: invoice.customer?.email,
        gst_number: invoice.customer?.gst_number,
      };

      pdfBuffer = await invoicePDFGenerator.generateB2BInvoicePDF(
        b2bInvoice,
        companyDetails,
        customerDetails
      );

      fileName = invoicePDFGenerator.getInvoiceFileName(invoice.invoice_number, 'B2B');
    } else if (b2cMetadata) {
      // Generate B2C invoice PDF
      const b2cInvoice = await b2cInvoiceWorkflowService.getB2CInvoiceDetails(invoiceId);
      if (!b2cInvoice) {
        return NextResponse.json(
          { error: 'B2C invoice details not found' },
          { status: 404 }
        );
      }

      const companyDetails = {
        name: company.name,
        address: company.address,
        phone: company.phone,
        email: company.email,
        logo_url: company.logo_url,
      };

      const customerDetails = {
        name: invoice.customer?.name || 'Walk-in Customer',
        phone: invoice.customer?.phone,
      };

      pdfBuffer = await invoicePDFGenerator.generateB2CInvoicePDF(
        b2cInvoice,
        companyDetails,
        customerDetails
      );

      fileName = invoicePDFGenerator.getInvoiceFileName(invoice.invoice_number, 'B2C');
    } else {
      return NextResponse.json(
        { error: 'Invoice type not determined' },
        { status: 400 }
      );
    }

    // Return PDF as response
    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': invoicePDFGenerator.getPDFMimeType(),
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    });
  } catch (error) {
    console.error('Error generating invoice PDF:', error);
    return NextResponse.json(
      { error: 'Failed to generate invoice PDF', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
