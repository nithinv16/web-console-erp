import { KeyValueStore } from '../local-store';
import { MAX_HELD_CARTS, discardHeldCart, holdCart, listHeldCarts, restoreHeldCart, takeHeldCart } from '../held-carts';
import { enqueuePrint, listPrintJobs, markPending, markPrinted, pendingPrintJobs, recordPrintAttempt } from '../print-queue';
import { createScanGate, looksLikeBarcode, parseCounterInput, unitsForScan } from '../scan';
import {
  basketFromInvoiceItems, compareBasket, decide, linesToAdd, needsReview, pendingCount, readyToApply, unavailableReason,
} from '../repeat';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
  };
}

const scope = { sellerId: 'S1', deviceId: 'AB23', cashierId: 'U1' };
const tea = { productId: 'tea', productName: 'Tea 100g', quantity: 13, rate: 10, unit: 'pcs' };

describe('held carts', () => {
  it('F12.1: holds a 13 piece cart, serves someone else, resumes it unchanged', () => {
    const store = memoryStore();
    const held = holdCart(scope, { customer: { id: 'C1', business_name: 'Ravi Stores' }, priceMode: 'auto', items: [tea], total: 130 }, store);
    expect(held.label).toBe('Ravi Stores');
    expect(listHeldCarts(scope, store)).toHaveLength(1);
    // Someone else's cart, held too.
    holdCart(scope, { customer: null, priceMode: 'auto', items: [{ ...tea, productId: 'soap', productName: 'Soap', quantity: 1 }], total: 30 }, store);
    const back = takeHeldCart(scope, held.id, store);
    expect(back?.lines).toEqual([{ productId: 'tea', productName: 'Tea 100g', quantity: 13, rate: 10, unit: 'pcs' }]);
    expect(back?.customer?.id).toBe('C1');
    expect(listHeldCarts(scope, store).map((h) => h.lines[0].productId)).toEqual(['soap']);
    // Taking twice (another tab) gives nothing the second time.
    expect(takeHeldCart(scope, held.id, store)).toBeNull();
  });

  it('keeps no payment and drops free offer lines; merges repeated lines', () => {
    const store = memoryStore();
    const held = holdCart(scope, {
      customer: null, priceMode: 'inclusive', total: 150,
      items: [tea, { ...tea, quantity: 2 }, { ...tea, productId: 'sachet', productName: 'Free sachet', rate: 0, quantity: 1, schemeRole: 'reward' }],
    }, store);
    expect(held.lines).toHaveLength(1);
    expect(held.lines[0].quantity).toBe(15);
    expect(JSON.stringify(held)).not.toMatch(/paid|payment|amount_paid/i);
  });

  it('isolates lists by seller, register and cashier', () => {
    const store = memoryStore();
    holdCart(scope, { customer: null, priceMode: 'auto', items: [tea], total: 130 }, store);
    expect(listHeldCarts({ ...scope, sellerId: 'S2' }, store)).toHaveLength(0);
    expect(listHeldCarts({ ...scope, deviceId: 'ZZ99' }, store)).toHaveLength(0);
    expect(listHeldCarts({ ...scope, cashierId: 'U2' }, store)).toHaveLength(0);
  });

  it('refuses an empty hold and caps the list', () => {
    const store = memoryStore();
    expect(() => holdCart(scope, { customer: null, priceMode: 'auto', items: [], total: 0 }, store)).toThrow(/nothing to hold/);
    for (let i = 0; i < MAX_HELD_CARTS; i++) holdCart(scope, { customer: null, priceMode: 'auto', items: [tea], total: 1 }, store);
    expect(() => holdCart(scope, { customer: null, priceMode: 'auto', items: [tea], total: 1 }, store)).toThrow(/already on hold/);
  });

  it('restores and discards', () => {
    const store = memoryStore();
    const held = holdCart(scope, { customer: null, priceMode: 'auto', items: [tea], total: 130 }, store);
    const taken = takeHeldCart(scope, held.id, store)!;
    restoreHeldCart(scope, taken, store);
    expect(listHeldCarts(scope, store)).toHaveLength(1);
    discardHeldCart(scope, held.id, store);
    expect(listHeldCarts(scope, store)).toHaveLength(0);
  });

  it('survives corrupt storage', () => {
    const store = memoryStore();
    store.setItem('dukaaon-pos-held:v1:S1:AB23:U1', '{not json');
    expect(listHeldCarts(scope, store)).toEqual([]);
  });
});

describe('print queue', () => {
  const invoice = { id: 'inv-1', invoice_number: 'INV/2627/000009', total_amount: 600 };

  it('F12.3: a failed print stays pending; the retry prints the same bill once', () => {
    const store = memoryStore();
    const job = enqueuePrint('S1', 'AB23', { invoice, customer: null, format: 'thermal' }, store);
    recordPrintAttempt('S1', 'AB23', job.id, false, undefined, store);
    let pending = pendingPrintJobs('S1', 'AB23', store);
    expect(pending).toHaveLength(1);
    expect(pending[0].lastError).toMatch(/did not open/);
    // Queueing the same bill again (double tap) does not add a second job.
    expect(enqueuePrint('S1', 'AB23', { invoice, customer: null, format: 'thermal' }, store).id).toBe(job.id);
    recordPrintAttempt('S1', 'AB23', job.id, true, undefined, store);
    markPrinted('S1', 'AB23', job.id, store);
    pending = pendingPrintJobs('S1', 'AB23', store);
    expect(pending).toHaveLength(0);
    const all = listPrintJobs('S1', 'AB23', store);
    expect(all).toHaveLength(1);
    expect(all[0].attempts).toBe(2);
    expect(all[0].invoice).toEqual(invoice);
    expect(markPending('S1', 'AB23', job.id, store)?.status).toBe('pending');
  });

  it('drops printed jobs after two days and keeps pending ones', () => {
    const store = memoryStore();
    const old = new Date('2026-01-01T10:00:00Z');
    const a = enqueuePrint('S1', 'AB23', { invoice, customer: null, format: 'a4' }, store, old);
    markPrinted('S1', 'AB23', a.id, store, old);
    enqueuePrint('S1', 'AB23', { invoice: { ...invoice, id: 'inv-2' }, customer: null, format: 'a4' }, store, old);
    enqueuePrint('S1', 'AB23', { invoice: { ...invoice, id: 'inv-3' }, customer: null, format: 'a4' }, store, new Date('2026-01-05T10:00:00Z'));
    expect(listPrintJobs('S1', 'AB23', store).map((j) => j.invoiceId)).toEqual(['inv-2', 'inv-3']);
  });

  it('is per seller and register', () => {
    const store = memoryStore();
    enqueuePrint('S1', 'AB23', { invoice, customer: null, format: 'a4' }, store);
    expect(pendingPrintJobs('S2', 'AB23', store)).toHaveLength(0);
    expect(pendingPrintJobs('S1', 'CD45', store)).toHaveLength(0);
  });
});

describe('scan input', () => {
  it('reads a quantity typed before the code or name', () => {
    expect(parseCounterInput('8901000000017')).toEqual({ quantity: null, term: '8901000000017' });
    expect(parseCounterInput('12*8901000000017')).toEqual({ quantity: 12, term: '8901000000017' });
    expect(parseCounterInput('3 x rice')).toEqual({ quantity: 3, term: 'rice' });
    expect(parseCounterInput('2×CASE-TEA-12')).toEqual({ quantity: 2, term: 'CASE-TEA-12' });
    expect(parseCounterInput('1.5 * sugar')).toEqual({ quantity: 1.5, term: 'sugar' });
    // A code with an X in it stays a code.
    expect(parseCounterInput('12X34')).toEqual({ quantity: null, term: '12X34' });
    expect(parseCounterInput('0*tea').quantity).toBeNull();
  });

  it('knows a barcode-shaped term', () => {
    expect(looksLikeBarcode('CASE-TEA-12')).toBe(true);
    expect(looksLikeBarcode('rice bag')).toBe(false);
    expect(looksLikeBarcode('ab')).toBe(false);
  });

  it('drops a duplicated scan event but accepts a deliberate second scan', () => {
    const accept = createScanGate(300);
    expect(accept('CASE-TEA-12', 1000)).toBe(true);
    expect(accept('CASE-TEA-12', 1040)).toBe(false); // the same scan delivered twice
    expect(accept('8901000000017', 1100)).toBe(true); // a different item
    expect(accept('8901000000017', 1900)).toBe(true); // scanned again on purpose
    expect(accept('8901000000017', 2000)).toBe(false);
  });

  it('F12.1: a 12 piece case then a single piece is 13 pieces', () => {
    expect(unitsForScan(12, null) + unitsForScan(1, null)).toBe(13);
    expect(unitsForScan(12, 2)).toBe(24);
    expect(unitsForScan(0, null)).toBe(1);
  });
});

describe('repeat a bill', () => {
  const items = [
    { product_id: 'tea', description: 'Tea 100g', quantity: 10, unit_price: 10 },
    { product_id: 'tea', description: 'Tea 100g', quantity: 2, unit_price: 10 },
    { product_id: 'oil', description: 'Oil 1L', quantity: 2, unit_price: 150 },
    { product_id: 'old', description: 'Old biscuit', quantity: 5, unit_price: 5 },
    { product_id: 'sachet', description: 'Free sachet', quantity: 1, unit_price: 0, scheme_role: 'reward' },
    { product_id: null, description: 'Delivery charge', quantity: 1, unit_price: 20 },
  ];
  const products = new Map([
    ['tea', { id: 'tea', name: 'Tea 100g', price: 10, tax_rate: 5, is_active: true, stock_available: 40 }],
    ['oil', { id: 'oil', name: 'Oil 1L', price: 165, tax_rate: 5, is_active: true }],
    ['old', { id: 'old', name: 'Old biscuit', price: 5, tax_rate: 18, is_active: false }],
    ['new', { id: 'new', name: 'New biscuit', price: 6, tax_rate: 18, is_active: true }],
  ]);
  const catalogue = (_: string, __: number, price: number) => price;

  it('builds the basket without offer lines, merging the same product', () => {
    const basket = basketFromInvoiceItems(items);
    expect(basket.map((b) => [b.key, b.quantity])).toEqual([['tea', 12], ['oil', 2], ['old', 5], ['typed-5', 1]]);
  });

  it('F12.2: a changed price and a discontinued item need an explicit decision', () => {
    let rows = compareBasket(basketFromInvoiceItems(items), products, catalogue);
    expect(rows.map((r) => [r.key, r.state, r.decision])).toEqual([
      ['tea', 'same', 'include'],
      ['oil', 'price_changed', 'pending'],
      ['old', 'unavailable', 'pending'],
      ['typed-5', 'unavailable', 'pending'],
    ]);
    expect(rows.find((r) => r.key === 'oil')?.currentRate).toBe(165);
    expect(rows.find((r) => r.key === 'old')?.reason).toMatch(/Discontinued/);
    expect(needsReview(rows)).toBe(true);
    expect(readyToApply(rows)).toBe(false);

    // An unavailable line cannot simply be included.
    rows = decide(rows, 'old', 'include');
    expect(rows.find((r) => r.key === 'old')?.decision).toBe('pending');

    // The cashier proposes a replacement, then rejects it: the line stays, left out.
    rows = decide(rows, 'old', 'replace', { product: products.get('new')!, rate: 6 });
    expect(linesToAdd(rows)).toContainEqual({ productId: 'new', quantity: 5 });
    rows = decide(rows, 'old', 'leave_out');
    rows = decide(rows, 'oil', 'include');
    rows = decide(rows, 'typed-5', 'leave_out');
    expect(pendingCount(rows)).toBe(0);
    expect(readyToApply(rows)).toBe(true);
    expect(rows).toHaveLength(4);
    expect(rows.find((r) => r.key === 'old')).toMatchObject({ decision: 'leave_out', replacement: null });
    expect(linesToAdd(rows)).toEqual([{ productId: 'tea', quantity: 12 }, { productId: 'oil', quantity: 2 }]);
  });

  it('prices with the rate the cart would charge today (price lists)', () => {
    const rows = compareBasket(basketFromInvoiceItems(items.slice(0, 2)), products, () => 9.5);
    expect(rows[0]).toMatchObject({ state: 'price_changed', currentRate: 9.5, originalRate: 10 });
  });

  it('does not accept an unavailable replacement', () => {
    const rows = compareBasket(basketFromInvoiceItems(items), products, catalogue);
    const after = decide(rows, 'old', 'replace', { product: products.get('old')!, rate: 5 });
    expect(after.find((r) => r.key === 'old')?.decision).toBe('pending');
  });

  it('explains why a product cannot be billed', () => {
    expect(unavailableReason(undefined)).toMatch(/No longer/);
    expect(unavailableReason({ id: 'x', name: 'x', tax_rate: null })).toMatch(/GST/);
    expect(unavailableReason({ id: 'x', name: 'x', tax_rate: 5, price_review_required: true })).toMatch(/not confirmed/);
    expect(unavailableReason({ id: 'x', name: 'x', tax_rate: 5, status: 'available' })).toBeNull();
  });
});
