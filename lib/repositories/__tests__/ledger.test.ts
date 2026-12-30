const rpcMock = jest.fn();
jest.mock('@/lib/supabase', () => ({ createClient: () => ({ rpc: rpcMock }) }));
import { EXCEPTION_LABEL, POSTING_MATRIX, closePeriod, reconcile, sourceLink, startBooks } from '../ledger';

describe('ledger repository', () => {
  it('reads the reconciliation as numbers (F15.1 figures)', async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        from: '2026-11-01', to: '2026-11-30', total_debit: '158.00', total_credit: '158.00', blocking_open: '0',
        trial_balance: [{ account_id: 'a', code: '1100', name: 'Trade receivables', type: 'asset', role: 'receivables', opening: '0', debit: '118', credit: '40', closing: '78' }],
        exceptions: [{ id: 'x', kind: 'bank_difference', amount: '1.00', blocking: true, explainable: true, status: 'open' }],
        periods: [{ period: '2026-11-01', status: 'open' }],
      },
      error: null,
    });
    const r = await reconcile('s', '2026-11-01', '2026-11-30');
    expect(r.trial_balance[0]).toMatchObject({ debit: 118, credit: 40, closing: 78 });
    expect(r.total_debit).toBe(158);
    expect(r.exceptions[0].amount).toBe(1);
  });
  it('strips the GL_ prefix from refusals', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'GL_NOT_RECONCILED: 2 exception(s) must be fixed or explained before closing' } });
    await expect(closePeriod('s', '2026-11-01')).rejects.toThrow(/^2 exception/);
  });
  it('links postings to their documents', () => {
    expect(sourceLink('invoice', 'INV/2627/000001')).toBe('/erp/accounting/invoices?search=INV%2F2627%2F000001');
    expect(sourceLink('bank_statement')).toBe('/erp/accounting/bank');
    expect(sourceLink('manual')).toBeNull();
  });
  it('labels every exception the database raises and documents every source', () => {
    for (const k of ['missing_posting', 'posting_repaired', 'unbalanced_source', 'changed_after_close', 'missing_cost', 'balance_drift',
      'order_not_billed', 'bank_difference', 'bank_unreconciled', 'rep_shortage_open', 'mapping_not_reviewed', 'receivables_mismatch', 'inventory_value', 'source_missing',
      'payables_mismatch', 'posting_error']) {
      expect(EXCEPTION_LABEL[k]).toBeTruthy();
    }
    expect(POSTING_MATRIX.map((m) => m.source)).toEqual(expect.arrayContaining(['Sales bill', 'Payment received', 'Expense', 'Stock sold (bill or app order)',
      'Expense paid later', 'Cash matched to the bank', 'Salary paid']));
    expect(sourceLink('payroll')).toBe('/erp/hr/payroll');
    expect(sourceLink('product')).toBe('/erp/inventory/products');
  });
  it('keeps reconciling while a long history is brought in, reporting what is left', async () => {
    rpcMock.mockReset();
    rpcMock
      .mockResolvedValueOnce({ data: { syncing: true, sync: { posted: 5000, more: 7000 } }, error: null })
      .mockResolvedValueOnce({ data: { syncing: true, sync: { posted: 5000, more: 2000 } }, error: null })
      .mockResolvedValueOnce({ data: { from: '2026-11-01', to: '2026-11-30', total_debit: '1', total_credit: '1', blocking_open: 0, trial_balance: [], exceptions: [], periods: [] }, error: null });
    const left: number[] = [];
    const r = await reconcile('s', '2026-11-01', '2026-11-30', (n) => left.push(n));
    expect(left).toEqual([7000, 2000]);
    expect(r.total_debit).toBe(1);
    expect(rpcMock).toHaveBeenCalledTimes(3);
  });
  it('starts the books from a month', async () => {
    rpcMock.mockReset();
    rpcMock.mockResolvedValueOnce({ data: { books_start: '2026-11-01', months_closed: 2, opening_stock: 80 }, error: null });
    await expect(startBooks('s', '2026-11-01', 'Moving to DukaaOn')).resolves.toEqual({ books_start: '2026-11-01', months_closed: 2, opening_stock: 80 });
    expect(rpcMock).toHaveBeenCalledWith('erp_gl_start_books', { p_seller_id: 's', p_month: '2026-11-01', p_reason: 'Moving to DukaaOn' });
  });
});
