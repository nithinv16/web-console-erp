import { orderOffers } from '../order-offers';
import type { SchemeDef } from '../evaluate';

const scheme = (over: Partial<SchemeDef>): SchemeDef => ({
  id: 's', name: 'Offer', kind: 'free_goods', buy_quantity: null, free_quantity: null, reward_product_id: null,
  min_amount: null, discount_percent: null, max_redemptions: null, used: 0, product_ids: [], ...over,
});
const tea = scheme({ id: 't1', name: 'Tea 10+1', buy_quantity: 10, free_quantity: 1, product_ids: ['tea'] });
const soap = scheme({ id: 'd1', name: 'Soap 5%', kind: 'discount', discount_percent: 5, product_ids: ['soap'] });
const price: Record<string, number> = { tea: 100, soap: 40 };
const names: Record<string, string> = { tea: 'Tea', soap: 'Soap' };
const catalogue = (id: string) => price[id] ?? 0;
const name = (id: string) => names[id] ?? 'Item';

describe('offers on a bill raised from a sales order', () => {
  const items = [
    { id: 'i1', product_id: 'tea', quantity: '10', unit_price: '100', discount_percentage: 0 },
    { id: 'i2', product_id: 'soap', quantity: 5, unit_price: 40, discount_percentage: null },
    { id: 'i3', product_id: null, quantity: 1, unit_price: 50 },
  ];

  it('tags the order lines and adds the free goods, in the shape the database takes', () => {
    const { offers, result } = orderOffers(items, [tea, soap], catalogue, name);
    expect(result.applied.map((a) => a.scheme.id).sort()).toEqual(['d1', 't1']);
    expect(offers.lines).toEqual(expect.arrayContaining([
      { item_id: 'i1', scheme_id: 't1', discount_percentage: null },
      { item_id: 'i2', scheme_id: 'd1', discount_percentage: 5 },
    ]));
    expect(offers.lines).toHaveLength(2);
    expect(offers.rewards).toEqual([{ product_id: 'tea', quantity: 1, scheme_id: 't1', description: 'Tea (free: Tea 10+1)' }]);
  });

  it('skips a line discounted on the order, and an offer the seller turned off', () => {
    const discounted = items.map((i) => (i.id === 'i2' ? { ...i, discount_percentage: 2 } : i));
    expect(orderOffers(discounted, [tea, soap], catalogue, name).offers.lines.map((l) => l.item_id)).toEqual(['i1']);
    const off = orderOffers(items, [tea, soap], catalogue, name, new Set(['t1'])).offers;
    expect(off.rewards).toEqual([]);
    expect(off.lines.map((l) => l.scheme_id)).toEqual(['d1']);
  });

  it('gives nothing when the order does not qualify', () => {
    const { offers, result } = orderOffers([{ id: 'i1', product_id: 'tea', quantity: 7, unit_price: 100 }], [tea], catalogue, name);
    expect(offers).toEqual({ lines: [], rewards: [] });
    expect(result.near).toHaveLength(1);
  });
});
