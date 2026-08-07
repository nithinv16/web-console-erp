// @ts-nocheck
/**
 * Invoice PDF Download API
 * 
 * Generates and downloads invoice PDFs server-side
 * GET /api/invoices/[id]/download?template=modern
 */

import { NextRequest, NextResponse } from 'next/server'
import { InvoicePDFGenerator } from '@/lib/services/pdf/invoice-pdf-generator'
import { createServerClient } from '@/lib/api/client'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const invoiceId = params.id
    const searchParams = request.nextUrl.searchParams
    const template = (searchParams.get('template') as 'modern' | 'classic' | 'minimal') || 'modern'

    if (!invoiceId) {
      return NextResponse.json(
        { error: 'Invoice ID is required' },
        { status: 400 }
      )
    }

    // Get authenticated user
    const supabase = createServerClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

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

    // Verify user has access to this invoice (check company_id)
    const { data: companyData } = await supabase
      .from('companies')
      .select('id')
      .eq('id', invoiceData.company_id)
      .single()

    if (!companyData) {
      return NextResponse.json(
        { error: 'Access denied' },
        { status: 403 }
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
      { error: 'Failed to generate PDF', details: (error as Error).message },
      { status: 500 }
    )
  }
}

