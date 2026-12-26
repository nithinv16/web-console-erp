jest.mock('@/lib/supabase', () => ({ createClient: jest.fn() }));

import { daysOverdue, mapClaimRow, splitDecision } from '../claims';

describe('mapClaimRow', () => {
  it('works out what is still to recover and what awaits a reply (F05.1 numbers)', () => {
    const c = mapClaimRow({
      status: 'disputed', requested_amount: '500', approved_amount: '400', disputed_amount: '100', rejected_amount: '0',
      recovered_amount: '250', written_off_amount: '0', supplier: { name: 'Tea Co' },
    });
    expect(c.to_recover).toBe(150);
    expect(c.undecided).toBe(0);
    expect(c.supplier_name).toBe('Tea Co');
  });
  it('a draft has nothing awaiting a reply', () => {
    expect(mapClaimRow({ status: 'draft', requested_amount: 100 }).undecided).toBe(0);
    expect(mapClaimRow({ status: 'submitted', requested_amount: 100, approved_amount: 30 }).undecided).toBe(70);
  });
});

describe('splitDecision', () => {
  const lines = [{ id: 'a', requested_amount: 300 }, { id: 'b', requested_amount: 200 }];
  it('fills approved, then disputed, then rejected, oldest line first', () => {
    expect(splitDecision(lines, 400, 100, 0)).toEqual([
      { line_id: 'a', approved: 300, disputed: 0, rejected: 0 },
      { line_id: 'b', approved: 100, disputed: 100, rejected: 0 },
    ]);
  });
  it('leaves the rest undecided', () => {
    expect(splitDecision(lines, 100, 0, 50)).toEqual([
      { line_id: 'a', approved: 100, disputed: 0, rejected: 50 },
      { line_id: 'b', approved: 0, disputed: 0, rejected: 0 },
    ]);
  });
  it('refuses more than was claimed', () => {
    expect(() => splitDecision(lines, 400, 100, 1)).toThrow(/more than the ₹500/);
  });
});

describe('daysOverdue', () => {
  it('counts days past the deadline for open claims only', () => {
    expect(daysOverdue({ deadline: '2026-12-20', status: 'submitted' }, '2026-12-26')).toBe(6);
    expect(daysOverdue({ deadline: '2026-12-30', status: 'submitted' }, '2026-12-26')).toBeNull();
    expect(daysOverdue({ deadline: '2026-12-20', status: 'settled' }, '2026-12-26')).toBeNull();
    expect(daysOverdue({ deadline: null, status: 'approved' }, '2026-12-26')).toBeNull();
  });
});
