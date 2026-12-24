import { pickPrice, type PriceCandidate } from '../resolve';

// Same fixture as scripts/db-tests/price_lists.test.mjs: Tea at ₹118 in the catalogue.
const TEA = 'tea';
const own = (min: number, price: number, id = 'shopA'): PriceCandidate => ({ product_id: TEA, rank: 1, min_quantity: min, price, price_list_id: id, list_name: 'Shop A rates' });
const group = (min: number, price: number, id = 'east'): PriceCandidate => ({ product_id: TEA, rank: 2, min_quantity: min, price, price_list_id: id, list_name: 'East' });
const everyone = (min: number, price: number): PriceCandidate => ({ product_id: TEA, rank: 3, min_quantity: String(min), price: String(price), price_list_id: 'all', list_name: 'Bulk' });

describe('pickPrice (mirrors erp_effective_price)', () => {
  it('uses the catalogue price when no list applies', () => {
    const r = pickPrice([], TEA, 5, 118);
    expect(r).toMatchObject({ price: 118, source: 'catalogue', priceListId: null, nextSlab: null });
  });

  it("applies the customer's rate and its quantity slab", () => {
    const c = [own(1, 110), own(12, 105)];
    expect(pickPrice(c, TEA, 11, 118)).toMatchObject({ price: 110, source: 'customer', minQuantity: 1, nextSlab: { minQuantity: 12, price: 105 } });
    expect(pickPrice(c, TEA, 12, 118)).toMatchObject({ price: 105, minQuantity: 12, nextSlab: null });
  });

  it("the customer's own list beats its group, which beats everyone", () => {
    const c = [own(1, 110), group(1, 115), everyone(24, 100)];
    expect(pickPrice(c, TEA, 30, 118).price).toBe(110);
    expect(pickPrice([group(1, 115), everyone(24, 100)], TEA, 30, 118).price).toBe(115);
  });

  it('below a slab, the next rank (or the catalogue) applies', () => {
    expect(pickPrice([everyone(24, 100)], TEA, 23, 118)).toMatchObject({ price: 118, source: 'catalogue', nextSlab: { minQuantity: 24, price: 100 } });
    expect(pickPrice([everyone(24, 100)], TEA, 24, 118)).toMatchObject({ price: 100, source: 'everyone' });
    expect(pickPrice([own(12, 105), group(1, 115)], TEA, 5, 118)).toMatchObject({ price: 115, source: 'group', nextSlab: { minQuantity: 12, price: 105 } });
  });

  it('two lists at the same rank: the lower price wins', () => {
    expect(pickPrice([group(1, 115, 'east'), group(1, 112, 'gold')], TEA, 1, 118)).toMatchObject({ price: 112, priceListId: 'gold' });
  });

  it('does not offer a slab from a rank that would not apply', () => {
    const r = pickPrice([own(1, 110), everyone(24, 100)], TEA, 5, 118);
    expect(r.nextSlab).toBeNull();
  });

  it('ignores other products and treats a missing quantity as 1', () => {
    const c: PriceCandidate[] = [{ product_id: 'oil', rank: 1, min_quantity: 1, price: 1 }, own(1, 110)];
    expect(pickPrice(c, TEA, NaN, 118).price).toBe(110);
    expect(pickPrice(c, 'rice', 1, 40).price).toBe(40);
  });

  it('handles fractional quantities (kg)', () => {
    const c = [own(2.5, 38)];
    expect(pickPrice(c, TEA, 2.499, 40).price).toBe(40);
    expect(pickPrice(c, TEA, 2.5, 40).price).toBe(38);
  });
});
