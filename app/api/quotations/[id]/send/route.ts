/**
 * Quotation Send API
 *
 * POST /api/quotations/[id]/send
 *
 * Emails an ERP quotation (public.quotations, seller-scoped) to the customer's email
 * address and only then marks it 'sent'. Responses:
 *  - 200 { success: true, recipient }
 *  - 400 VALIDATION_ERROR  customer has no email / quotation not in draft or sent state
 *  - 404 NOT_FOUND         not the caller's quotation
 *  - 503 NOT_CONFIGURED    no email provider configured
 *
 * Reads and the status update run on the caller's own session, so RLS limits them to
 * quotations where seller_id = the caller. The explicit seller_id filters repeat that.
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/api/route-guard'
import { enforceRateLimit } from '@/lib/middleware/rate-limit'
import { sendEmail } from '@/lib/services/email-sender'
import { escapeHtml } from '@/lib/utils/sanitization'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { UUID_PATTERN } from '@/app/api/erp/invoices/_lib/command-errors'

interface RouteParams {
  params: Promise<{ id: string }>
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function fail(status: number, code: string, error: string) {
  return NextResponse.json({ error, code }, { status })
}

const money = (n: unknown) =>
  `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function buildEmail(q: any, sellerName: string | null) {
  const customerName: string = q.customer?.business_name || 'Customer'
  const lines = [...(q.items || [])]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((item: any) => ({
      name: String(item.product?.name || item.description || 'Item'),
      quantity: Number(item.quantity || 0),
      unit: item.unit ? String(item.unit) : '',
      rate: item.unit_price,
      total: item.total_amount,
    }))
  const from = sellerName ? ` from ${sellerName}` : ''
  const subject = `Quotation ${q.quotation_number}${from}`
  const text = [
    `Dear ${customerName},`,
    '',
    `Please find our quotation ${q.quotation_number} dated ${q.quotation_date}, valid until ${q.valid_until}.`,
    '',
    ...lines.map(l => `- ${l.name}: ${l.quantity}${l.unit ? ` ${l.unit}` : ''} x ${money(l.rate)} = ${money(l.total)}`),
    '',
    `Subtotal: ${money(q.subtotal)}`,
    `Discount: ${money(q.discount_amount)}`,
    `Tax: ${money(q.tax_amount)}`,
    `Total: ${money(q.total_amount)}`,
    ...(q.terms_conditions ? ['', 'Terms and conditions:', q.terms_conditions] : []),
    ...(sellerName ? ['', sellerName] : []),
  ].join('\n')
  const rows = lines
    .map(
      l =>
        `<tr><td>${escapeHtml(l.name)}</td><td align="right">${l.quantity}${l.unit ? ` ${escapeHtml(l.unit)}` : ''}</td>` +
        `<td align="right">${money(l.rate)}</td><td align="right">${money(l.total)}</td></tr>`
    )
    .join('')
  const html =
    `<p>Dear ${escapeHtml(customerName)},</p>` +
    `<p>Please find our quotation <strong>${escapeHtml(q.quotation_number)}</strong> dated ` +
    `${escapeHtml(String(q.quotation_date))}, valid until ${escapeHtml(String(q.valid_until))}.</p>` +
    `<table border="1" cellpadding="4" cellspacing="0"><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>` +
    `<tbody>${rows}</tbody></table>` +
    `<p>Subtotal: ${money(q.subtotal)}<br/>Discount: ${money(q.discount_amount)}<br/>` +
    `Tax: ${money(q.tax_amount)}<br/><strong>Total: ${money(q.total_amount)}</strong></p>` +
    (q.terms_conditions
      ? `<p><strong>Terms and conditions</strong><br/>${escapeHtml(q.terms_conditions)}</p>`
      : '') +
    (sellerName ? `<p>${escapeHtml(sellerName)}</p>` : '')
  return { subject, text, html }
}

export async function POST(_request: NextRequest, { params }: RouteParams) {
  const auth = await requireUser()
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await enforceRateLimit('quotation-send', userId, { capacity: 20, supabase })
  if (limited) return limited

  const { id } = await params
  if (!UUID_PATTERN.test(id)) return fail(404, 'NOT_FOUND', 'Quotation not found')

  try {
    const { data: quotation, error } = await supabase
      .from('quotations')
      .select(
        '*, customer:customers(business_name, email), items:quotation_items(description, unit, quantity, unit_price, total_amount, sort_order, product:products(name))'
      )
      .eq('id', id)
      .eq('seller_id', userId)
      .maybeSingle()
    if (error) throw error
    if (!quotation) return fail(404, 'NOT_FOUND', 'Quotation not found')

    if (quotation.status !== 'draft' && quotation.status !== 'sent') {
      return fail(400, 'VALIDATION_ERROR', 'Only draft or sent quotations can be sent')
    }
    const recipient = typeof quotation.customer?.email === 'string' ? quotation.customer.email.trim() : ''
    if (!EMAIL_RE.test(recipient)) {
      return fail(
        400,
        'VALIDATION_ERROR',
        'The customer has no valid email address. Add one to the customer before sending.'
      )
    }

    const { data: details } = await supabase
      .from('seller_details')
      .select('business_name')
      .eq('user_id', userId)
      .maybeSingle()
    const sellerName = (details as { business_name?: string } | null)?.business_name || null

    await sendEmail({ to: recipient, ...buildEmail(quotation, sellerName) })

    if (quotation.status === 'draft') {
      const { error: updateError } = await supabase
        .from('quotations')
        .update({ status: 'sent' })
        .eq('id', id)
        .eq('seller_id', userId)
      // The email has gone out; a failed status flip must not report the send as failed.
      if (updateError) console.error('[quotations/[id]/send] status update failed:', updateError.code)
    }
    return NextResponse.json({ success: true, recipient })
  } catch (error) {
    if (
      error instanceof ApiError &&
      (error.statusCode < 500 || error.code === ErrorCode.NOT_CONFIGURED)
    ) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode })
    }
    console.error('[quotations/[id]/send] failed:', (error as { code?: string })?.code || (error as Error)?.name)
    return NextResponse.json({ error: 'Failed to send quotation', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
