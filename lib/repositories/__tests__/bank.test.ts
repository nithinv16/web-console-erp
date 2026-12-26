jest.mock('@/lib/supabase', () => ({ createClient: jest.fn() }));

import { balanceOf, keyOf } from '../bank';

describe('balanceOf (bank = books - bank charge)', () => {
  it('a ₹980 deposit for a ₹1000 receipt can balance with a ₹20 charge', () => {
    expect(balanceOf(980, 1000)).toEqual({ difference: -20, feeToBalance: 20 });
  });
  it('a ₹1020 debit for a ₹1000 payment can balance with a ₹20 charge', () => {
    expect(balanceOf(-1020, -1000)).toEqual({ difference: -20, feeToBalance: 20 });
  });
  it('equal amounts need no charge', () => {
    expect(balanceOf(650, 650)).toEqual({ difference: 0, feeToBalance: 0 });
  });
  it('more in the bank than in the books is not a charge', () => {
    expect(balanceOf(1000, 980)).toEqual({ difference: 20, feeToBalance: null });
  });
  it('keys book entries by type and id', () => {
    expect(keyOf({ book_type: 'payment', book_id: 'x' })).toBe('payment:x');
  });
});
