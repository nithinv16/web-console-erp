/**
 * GET /api/invoices/[id]/pdf?paper=a4|a5|thermal80|thermal58&inline=1
 *
 * The stored bill as a PDF, rendered with the design version it was issued under
 * (lib/services/invoice-render). Same render model as browser printing, so a PDF, a
 * reprint and a share always show the same figures. Generating a PDF creates nothing:
 * no invoice, payment or stock movement.
 *
 * Runs under the caller's own RLS identity and checks ownership explicitly (404 for a
 * bill that is not the caller's). Unreachable offline by design: offline bills print
 * from the browser.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { loadBillModel } from '@/lib/services/invoice-render/load';
import { renderInvoicePdf } from '@/lib/services/invoice-render/pdf';
import type { Paper } from '@/lib/services/invoice-render/design';

const PAPERS: Paper[] = ['a4', 'a5', 'thermal80', 'thermal58'];

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const { supabase, userId } = auth.context;
    const invoiceId = (await params).id;
    if (!/^[0-9a-f-]{36}$/i.test(invoiceId)) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    const paperParam = request.nextUrl.searchParams.get('paper') as Paper | null;
    const paper = paperParam && PAPERS.includes(paperParam) ? paperParam : null;

    const bill = await loadBillModel(supabase, userId, invoiceId, paper);
    if (!bill) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });

    const pdf = await renderInvoicePdf(bill.model);
    const safeNumber = String(bill.invoiceNumber || invoiceId).replace(/[^A-Za-z0-9._-]/g, '_');
    const inline = request.nextUrl.searchParams.get('inline') === '1';
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${safeNumber}.pdf"`,
        'Content-Length': pdf.length.toString(),
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Error generating invoice PDF:', error);
    return NextResponse.json({ error: 'Failed to generate invoice PDF' }, { status: 500 });
  }
}
