import { evaluateSchemes, nearMessage, rewardLines, schemeLineTags, type SchemeDef } from '../evaluate';

const prices: Record<string, number> = { tea: 100, soap: 40, sachet: 2, oil: 200 };
const catalogue = (id: string) => prices[id] ?? 0;
const name = (id: string) => ({ tea: 'Tea', soap: 'Soap', sachet: 'Shampoo sachet', oil: 'Oil' } as Record<string, string>)[id] ?? id;
const scheme = (over: Partial<SchemeDef>): SchemeDef => ({
  id: over.id ?? 's1', name: over.name ?? 'Offer', kind: 'free_goods', buy_quantity: null, free_quantity: null,
  reward_product_id: null, min_amount: null, discount_percent: null, max_redemptions: null, used: 0, product_ids: [], ...over,
});
const b10g1 = scheme({ id: 'b10g1', name: 'Tea 10+1', buy_quantity: 10, free_quantity: 1, product_ids: ['tea'] });

describe('evaluateSchemes', () => {
  it('buy 10 get 1: 9, 10 and 20 paid units (F03.1)', () => {
    const at = (q: number) => evaluateSchemes([{ key: 'a', product_id: 'tea', quantity: q, unit_price: 100 }], [b10g1], catalogue);
    expect(at(9).applied).toHaveLength(0);
    expect(at(9).near[0].missing).toEqual({ kind: 'units', amount: 1, productId: 'tea' });
    expect(at(10).applied[0].rewards).toEqual([{ product_id: 'tea', quantity: 1 }]);
    expect(at(20).applied[0].rewards).toEqual([{ product_id: 'tea', quantity: 2 }]);
    expect(at(20).applied[0].benefit).toBe(200);
  });

  it('a reward product adds up the listed products', () => {
    const s = scheme({ id: 'soap', name: 'Soap sachet', buy_quantity: 10, free_quantity: 1, reward_product_id: 'sachet', product_ids: ['soap', 'oil'] });
    const r = evaluateSchemes([
      { key: 'a', product_id: 'soap', quantity: 6, unit_price: 40 },
      { key: 'b', product_id: 'oil', quantity: 4, unit_price: 200 },
    ], [s], catalogue);
    expect(r.applied[0].rewards).toEqual([{ product_id: 'sachet', quantity: 1 }]);
    expect(r.applied[0].lineKeys).toEqual(['a', 'b']);
  });

  it('5% off from ₹1,000 (F03.2): ₹999 does not qualify, ₹1,000 does', () => {
    const s = scheme({ id: 'd', name: '5% over 1000', kind: 'discount', discount_percent: 5, min_amount: 1000 });
    const below = evaluateSchemes([{ key: 'a', product_id: 'tea', quantity: 9.99, unit_price: 100 }], [s], catalogue);
    expect(below.applied).toHaveLength(0);
    expect(below.near[0].missing).toEqual({ kind: 'value', amount: 1 });
    const at = evaluateSchemes([{ key: 'a', product_id: 'tea', quantity: 10, unit_price: 100 }], [s], catalogue);
    expect(at.applied[0]).toMatchObject({ discountPercent: 5, benefit: 50, lineKeys: ['a'] });
  });

  it('one offer per line: the bigger benefit wins, the other offer gets the rest', () => {
    const disc = scheme({ id: 'd', name: '10% tea', kind: 'discount', discount_percent: 10, product_ids: ['tea', 'soap'] });
    const r = evaluateSchemes([
      { key: 'a', product_id: 'tea', quantity: 10, unit_price: 100 },
      { key: 'b', product_id: 'soap', quantity: 5, unit_price: 40 },
    ], [b10g1, disc], catalogue);
    // 10+1 on Tea = ₹100; 10% on Tea+Soap = ₹120: the discount takes both lines.
    expect(r.applied.map((a) => a.scheme.id)).toEqual(['d']);
    const r2 = evaluateSchemes([
      { key: 'a', product_id: 'tea', quantity: 20, unit_price: 100 },
      { key: 'b', product_id: 'soap', quantity: 5, unit_price: 40 },
    ], [b10g1, scheme({ ...disc, discount_percent: 5 })], catalogue);
    // 10+1 x2 on Tea = ₹200 beats 5% of ₹2,200 = ₹110; Soap then gets 5%.
    expect(r2.applied.map((a) => [a.scheme.id, a.lineKeys])).toEqual([['b10g1', ['a']], ['d', ['b']]]);
  });

  it('free lines and zero-price lines never qualify', () => {
    const r = evaluateSchemes([
      { key: 'a', product_id: 'tea', quantity: 9, unit_price: 100 },
      { key: 'f', product_id: 'tea', quantity: 1, unit_price: 0 },
    ], [b10g1], catalogue);
    expect(r.applied).toHaveLength(0);
  });

  it('a declined or used-up offer is not applied', () => {
    const line = [{ key: 'a', product_id: 'tea', quantity: 10, unit_price: 100 }];
    expect(evaluateSchemes(line, [b10g1], catalogue, { declined: new Set(['b10g1']) }).applied).toHaveLength(0);
    const capped = evaluateSchemes(line, [{ ...b10g1, max_redemptions: 1, used: 1 }], catalogue);
    expect(capped.applied).toHaveLength(0);
    expect(capped.capped.map((s) => s.id)).toEqual(['b10g1']);
  });

  it('builds the bill tags, free lines and messages', () => {
    const r = evaluateSchemes([{ key: 'a', product_id: 'tea', quantity: 10, unit_price: 100 }], [b10g1], catalogue);
    expect(schemeLineTags(r).get('a')).toEqual({ scheme_id: 'b10g1', discount_percentage: null });
    expect(rewardLines(r, name)).toEqual([{ product_id: 'tea', quantity: 1, unit_price: 0, discount_percentage: 0, scheme_id: 'b10g1', scheme_role: 'reward', description: 'Tea (free: Tea 10+1)' }]);
    const near = evaluateSchemes([{ key: 'a', product_id: 'tea', quantity: 7, unit_price: 100 }], [b10g1], catalogue).near[0];
    expect(nearMessage(near, name)).toBe('Add 3 more Tea for 1 Tea free (Tea 10+1)');
  });
});
