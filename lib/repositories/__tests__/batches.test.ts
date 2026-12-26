jest.mock('@/lib/supabase', () => ({ createClient: jest.fn() }));

import { daysBetween, expiryBand, isLotSaleable, mapLotRow, todayIst } from '../batches';

describe('todayIst (the database decides saleability on the India date)', () => {
  it('is still the previous day in UTC before 05:30 IST', () => {
    expect(todayIst(new Date('2026-12-26T18:29:00Z'))).toBe('2026-12-26');
    expect(todayIst(new Date('2026-12-26T18:30:00Z'))).toBe('2026-12-27');
  });
});

describe('isLotSaleable (mirrors SQL erp_lot_is_saleable)', () => {
  const today = '2026-12-26';
  it.each([
    ['active, no expiry', 'active', null, null, true],
    ['active, expires today', 'active', '2026-12-26', null, true],
    ['active, expired yesterday', 'active', '2026-12-25', null, false],
    ['2 days left, stop selling 2 days before', 'active', '2026-12-28', 2, true],
    ['1 day left, stop selling 2 days before', 'active', '2026-12-27', 2, false],
    ['on hold', 'quarantined', '2027-12-31', null, false],
    ['recalled', 'recalled', null, null, false],
  ] as const)('%s', (_label, status, expiry, sellBy, expected) => {
    expect(isLotSaleable(status, expiry, sellBy, today)).toBe(expected);
  });
});

describe('expiryBand (90 / 60 / 30 / 7-day alerts)', () => {
  it.each([
    [null, null], [-1, 'expired'], [0, '7'], [7, '7'], [8, '30'], [30, '30'], [31, '60'], [60, '60'], [61, '90'], [90, '90'], [91, null],
  ] as const)('%s days left -> %s', (days, band) => {
    expect(expiryBand(days)).toBe(band);
  });
  it('daysBetween counts calendar days', () => {
    expect(daysBetween('2026-12-26', '2027-01-02')).toBe(7);
    expect(daysBetween('2026-12-26', '2026-12-25')).toBe(-1);
  });
});

describe('mapLotRow', () => {
  it('adds up warehouse balances, drops empty ones, and works out days left and saleability', () => {
    const lot = mapLotRow({
      id: 'l1', product_id: 'p1', lot_number: 'L1', expiry_date: '2027-01-05', mfg_date: null, mrp: '12.50',
      status: 'active', status_reason: null, received_at: '2026-12-01T00:00:00Z',
      product: { name: 'Biscuits', unit: 'pcs', sell_by_days: 10 },
      balances: [
        { warehouse_id: 'w1', quantity: '4.000', warehouse: { name: 'Main' } },
        { warehouse_id: 'w2', quantity: '0', warehouse: { name: 'Branch' } },
        { warehouse_id: 'w3', quantity: '2.5', warehouse: { name: 'Godown' } },
      ],
    }, '2026-12-26');
    expect(lot.quantity).toBe(6.5);
    expect(lot.balances.map((b) => b.warehouse)).toEqual(['Main', 'Godown']);
    expect(lot.days_left).toBe(10);
    expect(lot.saleable).toBe(true);
    expect(lot.mrp).toBe(12.5);
  });
});
