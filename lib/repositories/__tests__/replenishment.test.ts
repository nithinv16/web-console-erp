const rpcMock = jest.fn();
const inMock = jest.fn();
jest.mock('@/lib/supabase', () => ({
  createClient: () => ({
    rpc: rpcMock,
    from: () => ({ select: () => ({ eq: () => ({ in: inMock }) }) }),
  }),
}));
import { approveProposals, describeApproval, orderProgress, toProposal } from '../replenishment';

describe('toProposal', () => {
  it('orders the buyer\'s edit when there is one, else the suggestion (F06.1 numbers)', () => {
    const base = { status: 'open', kind: 'purchase', target: '60.000', usable: '12.000', inbound: '8.000', shortage: '40.000', proposed_quantity: '48.000', product: { name: 'Rice' }, supplier: { name: 'Rice Mills' } };
    const p = toProposal(base);
    expect([p.target, p.usable, p.inbound, p.shortage, p.quantity]).toEqual([60, 12, 8, 40, 48]);
    expect(p.supplier_name).toBe('Rice Mills');
    expect(toProposal({ ...base, final_quantity: '30' }).quantity).toBe(30);
    expect(toProposal({ ...base, target: null, daily_demand: null }).target).toBeNull();
  });
});

describe('orderProgress', () => {
  it('F06.2: 48 ordered, 24 received, 24 cancelled leaves nothing due', async () => {
    inMock.mockResolvedValueOnce({
      data: [
        { id: 'po1', po_number: 'PO/2627/0001', status: 'received', items: [{ product_id: 'rice', quantity: 48, received_quantity: 24, cancelled_quantity: 24 }] },
        { id: 'po2', po_number: 'PO/2627/0002', status: 'cancelled', items: [{ product_id: 'oil', quantity: 10, received_quantity: 0, cancelled_quantity: 0 }] },
        { id: 'po3', po_number: 'PO/2627/0003', status: 'partially_received', items: [{ product_id: 'dal', quantity: 10, received_quantity: 4, cancelled_quantity: 0 }] },
      ],
      error: null,
    });
    const m = await orderProgress('s', ['po1', 'po2', 'po3']);
    expect(m.get('po1')?.get('rice')).toEqual({ po_number: 'PO/2627/0001', status: 'received', ordered: 48, received: 24, cancelled: 24, open: 0 });
    expect(m.get('po2')?.get('oil')?.open).toBe(0);
    expect(m.get('po3')?.get('dal')?.open).toBe(6);
  });
  it('makes no call for no orders', async () => {
    inMock.mockClear();
    expect((await orderProgress('s', [])).size).toBe(0);
    expect(inMock).not.toHaveBeenCalled();
  });
});

describe('commands', () => {
  it('strips the REPLEN_ prefix from errors', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'REPLEN_NOT_APPROVED: approve Rice first (it is open)' } });
    await expect(approveProposals('s', ['p'])).rejects.toThrow(/^approve Rice first/);
  });
  it('explains each approval result', () => {
    expect(describeApproval({ proposal_id: 'p', result: 'approved', quantity: 48 }, 'Rice')).toBe('Rice: approved for 48');
    expect(describeApproval({ proposal_id: 'p', result: 'changed', why: 'Recalculated: now 12 (was 24)' }, 'Rice')).toMatch(/numbers changed \(Recalculated: now 12/);
    expect(describeApproval({ proposal_id: 'p', result: 'not_needed', why: 'No longer needed: usable 63' }, 'Rice')).toMatch(/no longer needed\. No longer needed/);
  });
});
