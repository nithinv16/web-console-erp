/**
 * Invoice PDF Generation API
 * 
 * GET /api/erp/invoices/[id]/pdf - Generate PDF for invoice
 */

import { NextRequest, NextResponse } from 'next/server';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import type { Database } from '@/types/database';

interface RouteParams {
    params: Promise<{ id: string }>;
}

// GET - Generate PDF
export async function GET(request: NextRequest, { params }: RouteParams) {
    try {
        const cookieStore = await cookies();
        const supabase = createRouteHandlerClient<Database>({ cookies: () => cookieStore } as any);

        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = await params;

        // Fetch invoice with all details
        const { data: invoice, error } = await supabase
            .from('invoices')
            .select(`
        *,
        customers:customer_id(
          id, name, address, phone, email, gst_number
        ),
        invoice_items(
          id, description, hsn_code, quantity, unit, unit_price,
          discount_percent, discount_amount, taxable_amount,
          tax_rate, cgst_amount, sgst_amount, igst_amount, total_amount,
          sort_order
        )
      `)
            .eq('id', id)
            .single();

        if (error || !invoice) {
            return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
        }

        // Verify access
        const { data: profile } = await supabase
            .from('profiles')
            .select('company_id')
            .eq('id', user.id)
            .single();

        const companyId = profile?.company_id || user.id;
        if (invoice.company_id !== companyId) {
            return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }

        // Fetch company details
        const { data: company } = await supabase
            .from('companies')
            .select('*')
            .eq('id', companyId)
            .single();

        // Sort items by sort_order
        const items = (invoice.invoice_items || []).sort((a: any, b: any) =>
            (a.sort_order || 0) - (b.sort_order || 0)
        );

        // Generate PDF data structure
        const pdfData = {
            invoice: {
                id: invoice.id,
                invoice_number: invoice.invoice_number,
                invoice_type: invoice.invoice_type,
                invoice_date: invoice.invoice_date,
                due_date: invoice.due_date,
                status: invoice.status,
                subtotal: invoice.subtotal,
                discount_amount: invoice.discount_amount,
                cgst_amount: invoice.cgst_amount,
                sgst_amount: invoice.sgst_amount,
                igst_amount: invoice.igst_amount,
                tax_amount: invoice.tax_amount,
                round_off: invoice.round_off,
                total_amount: invoice.total_amount,
                paid_amount: invoice.paid_amount,
                balance_due: invoice.balance_due,
                payment_terms: invoice.payment_terms,
                notes: invoice.notes,
                terms_conditions: invoice.terms_conditions,
                billing_address: invoice.billing_address,
                shipping_address: invoice.shipping_address,
                place_of_supply: invoice.place_of_supply,
                e_invoice_irn: invoice.e_invoice_irn,
                e_invoice_ack_number: invoice.e_invoice_ack_number,
                e_waybill_number: invoice.e_waybill_number,
            },
            customer: invoice.customers ? {
                name: (invoice.customers as any).name,
                address: (invoice.customers as any).address,
                phone: (invoice.customers as any).phone,
                email: (invoice.customers as any).email,
                gst_number: (invoice.customers as any).gst_number,
            } : null,
            company: company ? {
                name: company.name,
                address: company.address,
                phone: company.phone,
                email: company.email,
                gst_number: company.gst_number,
                pan_number: company.pan_number,
                logo_url: company.logo_url,
                bank_name: company.bank_name,
                bank_account_number: company.bank_account_number,
                bank_ifsc: company.bank_ifsc,
            } : null,
            items: items.map((item: any) => ({
                description: item.description,
                hsn_code: item.hsn_code,
                quantity: item.quantity,
                unit: item.unit,
                unit_price: item.unit_price,
                discount_percent: item.discount_percent,
                discount_amount: item.discount_amount,
                taxable_amount: item.taxable_amount,
                tax_rate: item.tax_rate,
                cgst_amount: item.cgst_amount,
                sgst_amount: item.sgst_amount,
                igst_amount: item.igst_amount,
                total_amount: item.total_amount,
            })),
        };

        // For now, return the PDF data as JSON
        // In production, you would use a PDF library like @react-pdf/renderer or puppeteer
        // to generate the actual PDF file

        // Get format from query params
        const format = request.nextUrl.searchParams.get('format') || 'json';

        if (format === 'json') {
            return NextResponse.json({
                success: true,
                pdf_data: pdfData,
                message: 'PDF data ready. Integration with PDF generation service pending.',
            });
        }

        // For 'pdf' format, return a placeholder
        // TODO: Implement actual PDF generation
        return NextResponse.json({
            success: true,
            message: 'PDF generation will be available soon. Use format=json for invoice data.',
            download_url: null,
        });

    } catch (error) {
        console.error('Error generating PDF:', error);
        return NextResponse.json(
            { error: 'Failed to generate PDF' },
            { status: 500 }
        );
    }
}
