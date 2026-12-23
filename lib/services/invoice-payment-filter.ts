/**
 * Payment-status filter for the invoice list, applied in the database query.
 *
 * The list is paged on the server, so the filter has to be part of the query: filtering
 * the fetched page in the browser hid matches that sat on later pages, and the count
 * ignored the filter. The rules mirror paymentStatusOf() below, which the list uses to
 * label each row:
 *
 *   credit note (reverses_invoice_id set)  -> no payment status, never matches
 *   paid     balance_amount <= 0            (balance = total - paid - credited)
 *   partial  balance > 0 and something paid or credited
 *   overdue  nothing paid or credited, status 'sent', due date (else invoice date) before today
 *   pending  nothing paid or credited and not overdue
 */

export type InvoicePaymentStatus = 'paid' | 'partial' | 'overdue' | 'pending'

/** The subset of the PostgREST filter builder this module needs. */
interface FilterBuilder<T> {
  is(column: string, value: null): T
  lte(column: string, value: number): T
  gt(column: string, value: number): T
  eq(column: string, value: string | number): T
  or(filters: string): T
}

export function applyPaymentStatusFilter<T extends FilterBuilder<T>>(
  query: T,
  status: string | null | undefined,
  today: string
): T {
  if (!status) return query
  let q = query.is('reverses_invoice_id', null)
  const nothingPaid = (b: T) => b.eq('paid_amount', 0).eq('credited_amount', 0)
  const pastDue = `due_date.lt.${today},and(due_date.is.null,invoice_date.lt.${today})`
  switch (status) {
    case 'paid':
      return q.lte('balance_amount', 0)
    case 'partial':
      return q.gt('balance_amount', 0).or('paid_amount.gt.0,credited_amount.gt.0')
    case 'overdue':
      q = nothingPaid(q).gt('balance_amount', 0).eq('status', 'sent')
      return q.or(pastDue)
    case 'pending':
      q = nothingPaid(q).gt('balance_amount', 0)
      // Not overdue: not 'sent', or not yet past its due date.
      return q.or(
        `status.neq.sent,due_date.gte.${today},and(due_date.is.null,invoice_date.gte.${today})`
      )
    default:
      return q
  }
}

/** Label one invoice row with the same rules the query filter uses. */
export function paymentStatusOf(
  invoice: {
    total_amount?: number | null
    paid_amount?: number | null
    credited_amount?: number | null
    status?: string | null
    due_date?: string | null
    invoice_date?: string | null
    reverses_invoice_id?: string | null
  },
  today: string
): InvoicePaymentStatus | undefined {
  if (invoice.reverses_invoice_id) return undefined
  const total = Number(invoice.total_amount || 0)
  const settled = Number(invoice.paid_amount || 0) + Number(invoice.credited_amount || 0)
  if (settled >= total) return 'paid'
  if (settled > 0) return 'partial'
  const due = invoice.due_date || invoice.invoice_date
  if (invoice.status === 'sent' && due && due < today) return 'overdue'
  return 'pending'
}
