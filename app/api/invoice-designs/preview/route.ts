/**
 * POST /api/invoice-designs/preview  { settings, paper, sample: 'short' | 'long', credit?: boolean }
 *
 * A PDF of a SAMPLE bill with the given (unsaved) design, so the seller sees exactly what
 * the PDF renderer makes before publishing. Nothing is written: no invoice, no design.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { addressText, buildRenderModel, sampleDoc } from '@/lib/services/invoice-render/model';
import { renderInvoicePdf } from '@/lib/services/invoice-render/pdf';
import type { Paper } from '@/lib/services/invoice-render/design';

const PAPERS: Paper[] = ['a4', 'a5', 'thermal80', 'thermal58'];

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const { supabase, userId } = auth.context;
    let body: any;
    try { body = await request.json(); } catch { return NextResponse.json({ error: 'JSON body required' }, { status: 400 }); }
    const paper: Paper = PAPERS.includes(body?.paper) ? body.paper : 'a4';
    if (JSON.stringify(body?.settings ?? {}).length > 400000) return NextResponse.json({ error: 'The design is too large' }, { status: 400 });
    const [{ data: seller }, { data: cs }] = await Promise.all([
      supabase.from('seller_details').select('business_name, gst_number, address, location_address').eq('user_id', userId).maybeSingle(),
      (supabase as any).from('company_settings').select('contact_phone, bank_name, bank_account, bank_ifsc, upi_id, invoice_terms, invoice_footer').eq('seller_id', userId).maybeSingle(),
    ]);
    const s: any = seller || {};
    const c: any = cs || {};
    const model = buildRenderModel({
      doc: sampleDoc({ longNames: body?.sample === 'long' ? 60 : 6, credit: !!body?.credit }),
      seller: { name: s.business_name || 'Your business', gstin: s.gst_number || null, phone: c.contact_phone || null, address: addressText(s.address) ?? addressText(s.location_address) },
      buyer: { name: 'Sample Stores', phone: '9000000011', gstin: '32AAAAA0000A1Z5', address: 'Market Road, Kochi' },
      settings: body?.settings ?? {},
      paper,
      fallbackPayment: { bank_name: c.bank_name || '', account_number: c.bank_account || '', ifsc: c.bank_ifsc || '', upi_id: c.upi_id || '', terms: c.invoice_terms || '', footer: c.invoice_footer || '' },
    });
    const pdf = await renderInvoicePdf(model);
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="design-preview.pdf"', 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('Design preview failed:', error);
    return NextResponse.json({ error: 'The preview could not be made' }, { status: 500 });
  }
}
