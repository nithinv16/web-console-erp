// @ts-nocheck
/**
 * Invoice PDF Download API
 * 
 * Generates and downloads invoice PDFs server-side
 * GET /api/invoices/[id]/download?template=modern
 */

import { NextRequest, NextResponse } from 'next/server'
import { InvoicePDFGenerator } from '@/lib/services/pdf/invoice-pdf-generator'
import { requireUser } from '@/lib/api/route-guard'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const invoiceId = (await params).id
    const searchParams = request.nextUrl.searchParams
    const template = (searchParams.get('template') as 'modern' | 'classic' | 'minimal') || 'modern'

    if (!invoiceId) {
      return NextResponse.json(
        { error: 'Invoice ID is required' },
        { status: 400 }
      )
    }

    // Authenticate and resolve the caller's verified company memberships.
    const auth = await requireCompanyContext()
    if (!auth.ok) return auth.response

    const { supabase, companyIds } = auth.context

    // Fetch invoice data with related information
    const { data: invoiceData, error: invoiceError } = await supabase
      .from('invoices')
      .select(`
        *,
        customer:customers(*),
        invoice_items(*),
        company:companies(*)
      `)
      .eq('id', invoiceId)
      .single()

    if (invoiceError || !invoiceData) {
      return NextResponse.json(
        { error: 'Invoice not found' },
        { status: 404 }
      )
    }

    // Authorize: the invoice must belong to a company the caller is a member of.
    // Checking only that the company row exists (previous behaviour) authorized nothing.
    if (!invoiceData.company_id || !companyIds.includes(invoiceData.company_id)) {
      return NextResponse.json(
        { error: 'Invoice not found' },
        { status: 404 }
      )
    }

    // Generate PDF
    const pdfBuffer = await InvoicePDFGenerator.generatePDF(invoiceData, {
      template,
      includeWatermark: invoiceData.status === 'draft',
    })

    // Return PDF as download
    const invoiceNumber = invoiceData.invoice_number || invoiceId
    const fileName = `Invoice_${invoiceNumber}_${new Date().toISOString().split('T')[0]}.pdf`

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    })
  } catch (error) {
    console.error('Error generating invoice PDF:', error)
    return NextResponse.json(
      { error: 'Failed to generate PDF', details: undefined },
      { status: 500 }
    )
  }
}

