/**
 * Regression tests for the December 2026 readiness audit findings:
 *  - invoice payment-status filter applied in the query (counted and paged correctly)
 *  - profit cost independent of warehouse row order
 *  - stock take counted against physical (on-hand) stock, not available stock
 */
import { applyPaymentStatusFilter, paymentStatusOf } from '../invoice-payment-filter'
import { weightedAverageCosts } from '../inventory-cost'
import { setProductStock } from '../stock-ledger'

/* ------------------------------------------------------------------ *
 * A tiny PostgREST filter evaluator: records the filters a query builder receives
 * and applies them to in-memory rows, so the server-side filter can be checked against
 * the per-row labelling (paymentStatusOf) on the same data.
 * ------------------------------------------------------------------ */
type Row = Record<string, any>
type Pred = (r: Row) => boolean

function cmp(col: string, op: string, raw: string): Pred {
  return (r) => {
    const v = r[col]
    if (op === 'is') return raw === 'null' ? v == null : String(v) === raw
    if (v == null) return false
    const num = Number(raw)
    const a = Number.isNaN(num) ? String(v) : Number(v)
    const b = Number.isNaN(num) ? raw : num
    switch (op) {
      case 'eq': return a === b
      case 'neq': return a !== b
      case 'lt': return a < b
      case 'lte': return a <= b
      case 'gt': return a > b
      case 'gte': return a >= b
      default: throw new Error(`op ${op}`)
    }
  }
}

/** Split on commas that are not inside parentheses. */
function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0, cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue }
    cur += ch
  }
  if (cur) out.push(cur)
  return out
}

function parseCond(s: string): Pred {
  if (s.startsWith('and(')) {
    const parts = splitTop(s.slice(4, -1)).map(parseCond)
    return (r) => parts.every((p) => p(r))
  }
  const [col, op, ...rest] = s.split('.')
  return cmp(col, op, rest.join('.'))
}

class FakeQuery {
  preds: Pred[] = []
  is(c: string, v: null) { this.preds.push(cmp(c, 'is', String(v))); return this }
  lte(c: string, v: number) { this.preds.push(cmp(c, 'lte', String(v))); return this }
  gt(c: string, v: number) { this.preds.push(cmp(c, 'gt', String(v))); return this }
  eq(c: string, v: string | number) { this.preds.push(cmp(c, 'eq', String(v))); return this }
  or(f: string) { const parts = splitTop(f).map(parseCond); this.preds.push((r) => parts.some((p) => p(r))); return this }
  run(rows: Row[]) { return rows.filter((r) => this.preds.every((p) => p(r))) }
}

const TODAY = '2026-12-22'
function inv(n: number, patch: Partial<Row> = {}): Row {
  const r: Row = {
    id: `inv-${n}`, invoice_number: `INV/${n}`, total_amount: 118, paid_amount: 0, credited_amount: 0,
    status: 'sent', due_date: '2027-01-21', invoice_date: '2026-12-22', reverses_invoice_id: null,
    created_at: `2026-12-${String(n).padStart(2, '0')}T10:00:00Z`, ...patch,
  }
  r.balance_amount = r.total_amount - r.paid_amount - r.credited_amount
  return r
}

describe('invoice payment-status filter', () => {
  const rows: Row[] = [
    inv(1, { paid_amount: 118, status: 'paid' }),                 // paid (oldest)
    ...Array.from({ length: 10 }, (_, i) => inv(i + 2)),         // pending
    inv(20, { paid_amount: 40, status: 'partial' }),              // partial
    inv(21, { due_date: '2026-12-01' }),                          // overdue
    inv(22, { due_date: null, invoice_date: '2026-12-01', status: 'draft' }), // draft: pending
    inv(23, { credited_amount: 118 }),                            // fully credited: paid
    inv(24, { total_amount: -118, reverses_invoice_id: 'inv-23' }), // credit note: never matches
  ]

  it.each(['paid', 'partial', 'overdue', 'pending'])('query filter %s matches the row labels', (status) => {
    const q = applyPaymentStatusFilter(new FakeQuery(), status, TODAY)
    const viaQuery = q.run(rows).map((r) => r.id).sort()
    const viaLabel = rows.filter((r) => paymentStatusOf(r, TODAY) === status).map((r) => r.id).sort()
    expect(viaQuery).toEqual(viaLabel)
    expect(viaQuery.length).toBeGreaterThan(0)
  })

  it('finds the only paid invoice on page one even when it is the oldest of 11', () => {
    const eleven = [inv(1, { paid_amount: 118 }), ...Array.from({ length: 10 }, (_, i) => inv(i + 2))]
    const matches = applyPaymentStatusFilter(new FakeQuery(), 'paid', TODAY).run(eleven)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
    const pageOne = matches.slice(0, 10)
    expect(matches).toHaveLength(1) // the count
    expect(pageOne.map((r) => r.id)).toEqual(['inv-1'])
  })

  it('no filter leaves the query unchanged', () => {
    const q = new FakeQuery()
    expect(applyPaymentStatusFilter(q, '', TODAY).preds).toHaveLength(0)
  })

  it('credit notes have no payment status', () => {
    expect(paymentStatusOf(rows[rows.length - 1], TODAY)).toBeUndefined()
  })
})

describe('weightedAverageCosts', () => {
  const a = { product_id: 'p', average_cost: 60, quantity: 10 }
  const b = { product_id: 'p', average_cost: 80, quantity: 10 }

  it('does not depend on warehouse row order', () => {
    expect(weightedAverageCosts([a, b]).get('p')).toBe(70)
    expect(weightedAverageCosts([b, a]).get('p')).toBe(70)
  })

  it('weights by quantity', () => {
    expect(weightedAverageCosts([a, { ...b, quantity: 30 }]).get('p')).toBe(75)
  })

  it('uses the plain mean when no row has stock left', () => {
    expect(weightedAverageCosts([{ ...a, quantity: 0 }, { ...b, quantity: 0 }]).get('p')).toBe(70)
  })

  it('leaves out products with no positive cost', () => {
    expect(weightedAverageCosts([{ product_id: 'q', average_cost: 0, quantity: 5 }]).has('q')).toBe(false)
  })

  it('gives the same profit for both row orders (₹100 sale of one unit)', () => {
    const profit = (rows: typeof a[]) => 100 - 1 * (weightedAverageCosts(rows).get('p') as number)
    expect(profit([a, b])).toBe(profit([b, a]))
  })
})

describe('setProductStock basis', () => {
  function fakeClient(rows: Row[]) {
    const calls: { fn: string; args?: Record<string, unknown> }[] = []
    const builder: any = {
      select: () => builder,
      eq: () => builder,
      then: (resolve: (v: unknown) => void) => resolve({ data: rows, error: null }),
    }
    return {
      calls,
      client: {
        from: () => builder,
        rpc: (fn: string, args?: Record<string, unknown>) => {
          calls.push({ fn, args })
          return Promise.resolve({ data: fn === 'erp_ensure_default_warehouse' ? 'wh-1' : null, error: null })
        },
      },
    }
  }
  // 46 on the shelf, 3 of them reserved -> 43 available.
  const ledger = [{ quantity: 46, reserved_quantity: 3, available_quantity: 43 }]

  it('a stock take of 46 against 46 on hand posts nothing', async () => {
    const { client, calls } = fakeClient(ledger)
    const res = await setProductStock(client, 's', 'p', 46, 'Stock take', { basis: 'on_hand' })
    expect(res.delta).toBe(0)
    expect(calls.find((c) => c.fn === 'erp_apply_stock_movement')).toBeUndefined()
  })

  it('a stock take of 44 posts an out movement of 2', async () => {
    const { client, calls } = fakeClient(ledger)
    const res = await setProductStock(client, 's', 'p', 44, 'Stock take', { basis: 'on_hand' })
    expect(res.delta).toBe(-2)
    const move = calls.find((c) => c.fn === 'erp_apply_stock_movement')
    expect(move?.args).toMatchObject({ p_transaction_type: 'out', p_quantity: 2 })
  })

  it('rejects a count below the reserved units', async () => {
    const { client } = fakeClient(ledger)
    await expect(setProductStock(client, 's', 'p', 2, 'Stock take', { basis: 'on_hand' })).rejects.toThrow(/reserved/)
  })

  it('the default (available) basis is unchanged for product screens', async () => {
    const { client } = fakeClient(ledger)
    const res = await setProductStock(client, 's', 'p', 46, 'Edit')
    expect(res.delta).toBe(3)
  })
})

/* ------------------------------------------------------------------ *
 * Second audit (24 Dec 2026)
 * ------------------------------------------------------------------ */
import { computeInvoiceTotals } from '../invoice-totals'
import { recordedUnitCosts } from '../inventory-cost'

jest.mock('@/lib/supabase', () => ({ createClient: jest.fn() }))

describe('mixed GST-inclusive bill (tea ₹118 incl. + coffee ₹100 excl. at 18%)', () => {
  const lines = [
    { product_id: 'tea', description: 'Tea', quantity: 1, unit_price: 118, tax_rate: 18, tax_inclusive: true },
    { product_id: 'coffee', description: 'Coffee', quantity: 1, unit_price: 100, tax_rate: 18, tax_inclusive: false },
  ]
  it('totals ₹236 when each line keeps its own setting', () => {
    const t = computeInvoiceTotals(lines, false)
    expect(t.total_amount).toBe(236)
    expect(t.taxable_amount).toBe(200)
    expect(t.tax_amount).toBe(36)
  })
  it('a single bill-wide setting gives the wrong ₹218 (the bug)', () => {
    const t = computeInvoiceTotals(lines.map((l) => ({ ...l, tax_inclusive: true })), false)
    expect(t.total_amount).toBe(218)
  })
})

describe('POS sends the price setting the cart was shown with', () => {
  it('every line carries an explicit tax_inclusive (no null for the server or the offline copy)', async () => {
    const { POSInterfaceService } = await import('../pos-interface')
    const svc: any = new POSInterfaceService()
    const cart = { items: [
      { productId: 'tea', productName: 'Tea', quantity: 1, rate: 118, discount: 0, taxRate: 18, taxInclusive: true },
      { productId: 'coffee', productName: 'Coffee', quantity: 1, rate: 100, discount: 0, taxRate: 18, taxInclusive: false },
    ] }
    const lines = svc.toLines(cart, {})
    expect(lines.map((l: any) => l.tax_inclusive)).toEqual([true, false])
    expect(computeInvoiceTotals(lines, false).total_amount).toBe(236)
    // An explicit bill override still wins.
    expect(svc.toLines(cart, { priceMode: 'exclusive' }).map((l: any) => l.tax_inclusive)).toEqual([false, false])
  })
})

describe('recordedUnitCosts', () => {
  it('keys cost at sale by sale reference and product, quantity-weighted', () => {
    const m = recordedUnitCosts([
      { reference_id: 'inv1', product_id: 'p', quantity: 2, unit_cost: 60 },
      { reference_id: 'inv1', product_id: 'p', quantity: 2, unit_cost: 80 },
      { reference_id: 'inv2', product_id: 'p', quantity: 1, unit_cost: null },
    ])
    expect(m.get('inv1|p')).toBe(70)
    expect(m.has('inv2|p')).toBe(false)
  })
})
