/**
 * Invoice PDF Generation API Route
 *
 * Renders an invoice to a real PDF using the PDFKit generator in
 * `lib/services/pdf/invoice-pdf-generator`.
 *
 * WHAT WAS BROKEN
 *
 * 1. `requireCompanyContext()` could never resolve a company — `profiles` has no
 *    company_id column and `user_companies` does not exist — so it always returned
 *    forbidden() and this endpoint answered 403 for every caller. Fixed in
 *    lib/api/route-guard.ts, which now falls back to the seller model.
 *
 * 2. Ownership was checked with `companyIds.includes(invoice.company_id)`. `invoices` has
 *    no company_id column, so that value was always undefined and the check could never
 *    pass. The table is keyed on `seller_id`.
 *
 * 3. The company header was read `from('companies')`. That table is not created by any
 *    deployed migration. Seller identity lives in `seller_details`, which is also where
 *    the GSTIN comes from.
 *
 * OFFLINE NOTE
 *
 * This route is unreachable offline by design: next.config.js caches `/(api|oi-api)/*` as
 * NetworkOnly so an authenticated multi-tenant response is never replayed from cache, and
 * an invoice raised offline is not in Postgres yet. Offline printing goes through
 * `lib/services/invoice-print.ts`, which builds a self-contained HTML document in the
 * browser. This route exists for emailing and archival while online.
 */

import { NextRequest, NextResponse } from 'next/server';
import { InvoicePDFGenerator } from '@/lib/services/pdf/invoice-pdf-generator';
import { requireUser } from '@/lib/api/route-guard';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // SECURITY: this route previously used a module-level SERVICE ROLE client and looked
    // the invoice up by path id with no authentication and no tenant check, which exposed
    // every tenant's invoices (and customer PII) to anonymous callers. It now runs under
    // the caller's own RLS identity and verifies ownership explicitly.
    const auth = await requireUser();
    if (!auth.ok) return auth.response;

    const { supabase, userId } = auth.context;
    const invoiceId = (await params).id;

    // Scoped by seller_id in the query itself rather than filtered afterwards, so RLS and
    // this check agree and there is no window where a row is fetched then rejected.
    const { data: invoice, error: invoiceError } = await supabase
      .from('invoices')
      .select('*, customer:customers(*), supplier:suppliers(*), invoice_items(*)')
      .eq('id', invoiceId)
      .eq('seller_id', userId)
      .single();

    // 404 rather than 403 so the endpoint cannot be used to probe which invoice ids exist.
    if (invoiceError || !invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const { data: seller } = await supabase
      .from('seller_details')
      .select('business_name, owner_name, gst_number, address, location_address')
      .eq('user_id', userId)
      .maybeSingle();

    // The generator expects a `company` shape. seller_details is the equivalent here;
    // `address` is jsonb and the generator's parseAddress() already handles an object, a
    // JSON string, or plain text.
    const company = {
      name: seller?.business_name ?? 'Business',
      gst_number: seller?.gst_number ?? null,
      address: seller?.address ?? seller?.location_address ?? null,
    };

    const pdfBuffer = await InvoicePDFGenerator.generatePDF(
      { ...invoice, company },
      { template: 'modern', includeWatermark: invoice.status === 'draft' }
    );

    const safeNumber = String(invoice.invoice_number || invoiceId).replace(/[^A-Za-z0-9._-]/g, '_');
    const fileName = `Invoice_${safeNumber}.pdf`;

    // Uint8Array, not the raw Buffer: Node's Buffer is not assignable to BodyInit under
    // the Web Streams types Next uses. It is a view over the same memory, so there is no
    // copy. This only surfaced because `// @ts-nocheck` was removed from this file.
    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    });
  } catch (error) {
    console.error('Error generating invoice PDF:', error);
    return NextResponse.json(
      { error: 'Failed to generate invoice PDF' },
      { status: 500 }
    );
  }
}
