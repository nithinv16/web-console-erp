jest.mock('@/lib/supabase', () => ({ createClient: jest.fn() }));

import { groupLines, groupsToCsv, totalsOf, type ProfitLine } from '../profit';

const line = (p: Partial<ProfitLine>): ProfitLine => ({
  item_id: Math.random().toString(36), invoice_id: 'i1', invoice_number: 'INV-1', invoice_date: '2026-12-10', is_return: false,
  sale_invoice_id: 'i1', sale_invoice_number: 'INV-1', customer_id: 'c1', customer_name: 'Shop A', product_id: 'tea',
  product_name: 'Tea', description: 'Tea', scheme_id: null, is_free: false, quantity: 1, net_revenue: 0, unit_cost: 60, cost: 60,
  cost_status: 'recorded', supplier_share: 0, batches: null, ...p,
});

describe('totalsOf', () => {
  it('F14.1: 10 at ₹100 and 1 free at ₹60 cost -> ₹340, 34%, supplier share apart', () => {
    const t = totalsOf([
      line({ quantity: 10, net_revenue: 1000, cost: 600, scheme_id: 's' }),
      line({ quantity: 1, net_revenue: 0, cost: 60, is_free: true, scheme_id: 's', supplier_share: 30 }),
    ]);
    expect(t).toMatchObject({ revenue: 1000, cost: 600, free_cost: 60, profit: 340, margin: 34, supplier_share: 30, unknown_lines: 0 });
  });
  it('F14.3: a restocked return reverses revenue and original cost', () => {
    const t = totalsOf([
      line({ quantity: 2, net_revenue: 200, cost: 120 }),
      line({ quantity: -1, net_revenue: -100, cost: -60, is_return: true, invoice_number: 'CN-1' }),
    ]);
    expect(t).toMatchObject({ revenue: 100, cost: 60, profit: 40, margin: 40 });
  });
  it('unknown cost is counted apart and kept out of the margin', () => {
    const t = totalsOf([line({ net_revenue: 100, cost: 60 }), line({ net_revenue: 500, cost: null, unit_cost: null, cost_status: 'unknown' })]);
    expect(t).toMatchObject({ revenue: 600, known_revenue: 100, profit: 40, margin: 40, unknown_lines: 1, unknown_revenue: 500 });
  });
  it('no margin when nothing has a known cost', () => {
    expect(totalsOf([line({ net_revenue: 100, cost: null, cost_status: 'unknown' })]).margin).toBeNull();
  });
});

describe('groupLines', () => {
  const rows = [
    line({ net_revenue: 100, cost: 60 }),
    line({ invoice_id: 'cn1', invoice_number: 'CN-1', is_return: true, quantity: -1, net_revenue: -100, cost: -60 }),
    line({ invoice_id: 'i2', sale_invoice_id: 'i2', sale_invoice_number: 'INV-2', customer_id: 'c2', customer_name: 'Shop B', product_id: 'soap', product_name: 'Soap', net_revenue: 50, cost: 20, batches: 'L1' }),
  ];
  it('a return counts under the bill it reverses', () => {
    const g = groupLines(rows, 'bill');
    expect(g.map((x) => [x.label, x.revenue, x.profit])).toEqual([['INV-1', 0, 0], ['INV-2', 50, 30]]);
    expect(g[0].invoice_id).toBe('i1');
  });
  it('by product, buyer and batch', () => {
    expect(groupLines(rows, 'product').map((x) => x.label)).toEqual(['Tea', 'Soap']);
    expect(groupLines(rows, 'buyer').map((x) => x.label)).toEqual(['Shop A', 'Shop B']);
    expect(groupLines(rows, 'batch').map((x) => x.label)).toEqual(['Tea · no batch', 'Soap · L1']);
  });
  it('the CSV has the same groups and figures', () => {
    const csv = groupsToCsv(groupLines(rows, 'bill'), 'bill').split('\n');
    expect(csv[0]).toMatch(/^Bill,Net sales,Cost of goods/);
    expect(csv[2]).toBe('INV-2 (Shop B),50,20,0,30,60,0,0,0');
  });
});
