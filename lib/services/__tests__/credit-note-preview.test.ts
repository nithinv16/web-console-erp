/** @jest-environment node */

import { allowsFractionalQuantity, prorateCreditAmount } from '../invoice-totals';

describe('prorateCreditAmount (mirrors erp_create_credit_note)', () => {
  const line = { quantity: 3, total_amount: 200 };

  it('prorates a partial quantity from the charged total', () => {
    expect(prorateCreditAmount(line, 1)).toBe(66.67);
  });

  it('takes the exact remainder for the last units', () => {
    const afterOne = { ...line, credited_quantity: 1, credited_amount: 66.67 };
    expect(prorateCreditAmount(afterOne, 2)).toBe(133.33);
    expect(prorateCreditAmount(line, 3)).toBe(200);
  });

  it('returns 0 outside (0, remaining]', () => {
    expect(prorateCreditAmount(line, 0)).toBe(0);
    expect(prorateCreditAmount({ ...line, credited_quantity: 2, credited_amount: 133.33 }, 2)).toBe(0);
  });

  it('handles weights', () => {
    expect(prorateCreditAmount({ quantity: 2.5, total_amount: 105 }, 0.75)).toBe(31.5);
    expect(allowsFractionalQuantity('kg', 2)).toBe(true);
    expect(allowsFractionalQuantity('Ltr.', 1)).toBe(true);
    expect(allowsFractionalQuantity('pcs', 2)).toBe(false);
    expect(allowsFractionalQuantity('pcs', 2.5)).toBe(true);
  });
});
