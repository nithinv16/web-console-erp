import { KeyValueStore } from '@/lib/services/pos-counter/local-store';
import { dismissQueued, enqueueVisit, flushVisits, listQueued, pendingCount } from '../visit-queue';
import { creditRefusal, rateFor, toRepDay } from '@/lib/repositories/field-team';

jest.mock('@/lib/supabase', () => ({ createClient: jest.fn() }));

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); } };
}

const visit = (id: string, at = '2026-12-29T05:00:00Z') => ({ client_visit_id: id, stop_id: 'stop-1', check_in_at: at, outcome: 'order' });

describe('visit queue', () => {
  it('F10.1: a visit sent twice after a dropped connection is one visit', async () => {
    const store = memoryStore();
    enqueueVisit('S', 'P', visit('P-1'), 'Shop One', store);
    enqueueVisit('S', 'P', { ...visit('P-1'), check_out_at: '2026-12-29T05:10:00Z' }, 'Shop One', store);
    expect(listQueued('S', 'P', store)).toHaveLength(1);
    const send = jest.fn()
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockResolvedValueOnce({ visit_id: 'v1' });
    let rows = await flushVisits('S', 'P', send, store);
    expect(rows[0]).toMatchObject({ state: 'pending', attempts: 1, message: 'Not sent yet: no connection' });
    rows = await flushVisits('S', 'P', send, store);
    expect(rows[0]).toMatchObject({ state: 'sent', visitId: 'v1', attempts: 2 });
    // The same id both times, with the later check-out.
    expect(send.mock.calls[0][0].client_visit_id).toBe('P-1');
    expect(send.mock.calls[1][0]).toEqual(send.mock.calls[0][0]);
    expect(send.mock.calls[1][0].check_out_at).toBe('2026-12-29T05:10:00Z');
    expect(pendingCount(rows)).toBe(0);
  });

  it('F10.3: a conflict is kept with the office message; a refusal is not retried', async () => {
    const store = memoryStore();
    enqueueVisit('S', 'P', visit('P-2', '2026-12-29T05:00:00Z'), 'Shop Three', store);
    enqueueVisit('S', 'P', visit('P-3', '2026-12-29T06:00:00Z'), 'Shop Five', store);
    const send = jest.fn()
      .mockResolvedValueOnce({ conflict: true, conflict_id: 'k1', message: 'This shop was given to Qadir', status: 'open' })
      .mockRejectedValueOnce(new Error('No location: say where you are'));
    const rows = await flushVisits('S', 'P', send, store);
    expect(rows.find((r) => r.payload.client_visit_id === 'P-2')).toMatchObject({ state: 'conflict', conflictId: 'k1', message: 'This shop was given to Qadir' });
    expect(rows.find((r) => r.payload.client_visit_id === 'P-3')).toMatchObject({ state: 'failed', message: 'No location: say where you are' });
    await flushVisits('S', 'P', send, store);
    expect(send).toHaveBeenCalledTimes(2);
    dismissQueued('S', 'P', 'P-2', store);
    expect(listQueued('S', 'P', store).map((r) => r.payload.client_visit_id)).toEqual(['P-3']);
  });

  it('stops at the first network failure, keeping order', async () => {
    const store = memoryStore();
    enqueueVisit('S', 'P', visit('b', '2026-12-29T06:00:00Z'), 'B', store);
    enqueueVisit('S', 'P', visit('a', '2026-12-29T05:00:00Z'), 'A', store);
    const send = jest.fn().mockRejectedValue(new Error('network error'));
    await flushVisits('S', 'P', send, store);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].client_visit_id).toBe('a');
  });

  it('a deadlock is retried, not dropped', async () => {
    const store = memoryStore();
    enqueueVisit('S', 'P', visit('d'), 'D', store);
    const send = jest.fn().mockRejectedValueOnce(Object.assign(new Error('deadlock detected'), { code: '40P01' })).mockResolvedValueOnce({ visit_id: 'v' });
    expect((await flushVisits('S', 'P', send, store))[0].state).toBe('pending');
    expect((await flushVisits('S', 'P', send, store))[0].state).toBe('sent');
  });

  it('is per seller and rep', () => {
    const store = memoryStore();
    enqueueVisit('S', 'P', visit('x'), 'X', store);
    expect(listQueued('S', 'Q', store)).toHaveLength(0);
    expect(listQueued('S2', 'P', store)).toHaveLength(0);
  });
});

describe('toRepDay', () => {
  it('reads the amounts as numbers and keeps an unlimited credit as null', () => {
    const d = toRepDay({
      member: { id: 'm', name: 'P', role: 'rep' }, date: '2026-12-29', location_mode: 'ask',
      route: { id: 'r', status: 'planned', collection_target: '1000.00' },
      stops: [{ stop_id: 's', credit: { amount_due: '500.00', overdue: 0, available: null, credit_limit: null } }],
    });
    expect(d.route?.collection_target).toBe(1000);
    expect(d.stops[0].credit).toMatchObject({ amount_due: 500, available: null });
    expect(d.stops[0].visits).toEqual([]);
  });
});

describe('rep order helpers', () => {
  it('shows the rate the server will charge (slabs)', () => {
    const p = { price: 45, slabs: [{ min_quantity: 20, price: 42 }, { min_quantity: 50, price: 40 }] };
    expect(rateFor(p, 1)).toBe(45);
    expect(rateFor(p, 19)).toBe(45);
    expect(rateFor(p, 20)).toBe(42);
    expect(rateFor(p, 60)).toBe(40);
    expect(rateFor({ price: 50, slabs: [] }, 10)).toBe(50);
  });
  it('recognises a credit refusal', () => {
    expect(creditRefusal('CREDIT_LIMIT: Shop Three would owe Rs 300.00 against a credit limit of Rs 100.00')).toMatch(/^Shop Three would owe/);
    expect(creditRefusal('Every quantity must be above zero')).toBeNull();
  });
});
