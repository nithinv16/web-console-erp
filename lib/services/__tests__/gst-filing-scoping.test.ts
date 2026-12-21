/** @jest-environment node */

/**
 * gst-filing.ts: tenant scoping of the return workflow, GSTR-1 classification, and the
 * GSTR-2A/2B source (uploaded gstr_cache rows).
 */

type Call = { table: string; ops: Array<[string, unknown[]]> };
const calls: Call[] = [];
let responses: Record<string, { data: any; error: any }> = {};

function builder(table: string) {
  const call: Call = { table, ops: [] };
  calls.push(call);
  const proxy: any = new Proxy(
    {},
    {
      get(_t, prop: string) {
        if (prop === 'then') {
          const res = responses[table] ?? { data: null, error: null };
          return (resolve: (v: unknown) => void) => resolve(res);
        }
        return (...args: unknown[]) => {
          call.ops.push([prop, args]);
          return proxy;
        };
      },
    }
  );
  return proxy;
}

jest.mock('@/lib/supabase', () => ({
  createClient: () => ({ from: (table: string) => builder(table) }),
}));

import { GSTFilingService } from '../gst-filing';

const SELLER = '11111111-1111-4111-8111-111111111111';
const service = new GSTFilingService() as any;

beforeEach(() => {
  calls.length = 0;
  responses = {};
});

function opsOf(table: string) {
  return calls.filter((c) => c.table === table).flatMap((c) => c.ops);
}

describe('GSTR-1 classification', () => {
  const base = { status: 'sent', invoice_items: [], customers: null, reverses_invoice_id: null };
  const invoices = [
    { ...base, invoice_number: 'INV/2627/000001', supply_segment: 'b2b', buyer_gstin: '29ABCDE1234F1Z5', place_of_supply: '29', total_amount: 1180, taxable_amount: 1000, cgst_amount: 90, sgst_amount: 90 },
    { ...base, invoice_number: 'INV/2627/000002', supply_segment: 'b2c', place_of_supply: '27', total_amount: 150000, taxable_amount: 127118.64, igst_amount: 22881.36 },
    { ...base, invoice_number: 'INV/2627/000003', supply_segment: 'b2c', place_of_supply: '29', total_amount: 300000, taxable_amount: 254237.29, cgst_amount: 22881.36, sgst_amount: 22881.35 },
    { ...base, invoice_number: 'AB12/2627/00001', supply_segment: 'b2c', place_of_supply: '27', total_amount: 5000, taxable_amount: 4237.29, igst_amount: 762.71 },
  ];

  it('splits B2B, B2CL (inter-state > 1 lakh) and B2CS', () => {
    expect(service.prepareGSTR1B2BEntries(invoices).map((e: any) => e.invoice_number)).toEqual(['INV/2627/000001']);
    expect(service.prepareGSTR1B2CLEntries(invoices, '29')).toEqual([
      expect.objectContaining({ place_of_supply: '27', invoice_value: 150000 }),
    ]);
    const b2cs = service.prepareGSTR1B2CSEntries(invoices, '29');
    expect(b2cs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ place_of_supply: '29', supply_type: 'INTRA' }),
        expect.objectContaining({ place_of_supply: '27', supply_type: 'INTER', igst_amount: 762.71 }),
      ])
    );
    expect(b2cs).toHaveLength(2);
  });

  it('summarises documents including cancelled invoices and credit notes', () => {
    const summary = service.prepareGSTR1DocumentSummary([
      ...invoices,
      { invoice_number: 'INV/2627/000005', status: 'cancelled' },
      { invoice_number: 'CN/2627/000001', status: 'sent', reverses_invoice_id: 'x' },
    ]);
    expect(summary).toMatchObject({ total_invoices: 4, total_cancelled_invoices: 1, total_credit_notes: 1 });
  });
});

describe('fetchGSTR2A', () => {
  it('prefers the uploaded GSTR-2B and maps notes', async () => {
    responses.gstr_cache = {
      data: [
        { gstr_type: 'GSTR2A', entries: [] },
        {
          gstr_type: 'GSTR2B',
          entries: [
            { supplierGstin: '27AAACR5055K1Z7', invoiceNumber: 'RT/1', invoiceDate: '2027-03-31', invoiceValue: 118, itcAvailable: true, items: [{ taxableValue: 100, taxRate: 18, igstAmount: 18, cgstAmount: 0, sgstAmount: 0, cessAmount: 0 }], documentType: 'invoice' },
            { supplierGstin: '27AAACR5055K1Z7', invoiceNumber: 'CN/9', invoiceDate: '2027-03-31', invoiceValue: -59, items: [{ taxableValue: -50, taxRate: 18, igstAmount: -9, cgstAmount: 0, sgstAmount: 0, cessAmount: 0 }], documentType: 'credit_note' },
          ],
        },
      ],
      error: null,
    };
    responses.seller_details = { data: { gst_number: '29ABCDE1234F1Z5', business_name: 'Shop' }, error: null };

    const data = await service.fetchGSTR2A(SELLER, '2027-03-01');
    expect(data.gstin).toBe('29ABCDE1234F1Z5');
    expect(data.b2b).toHaveLength(1);
    expect(data.b2b[0]).toMatchObject({ supplier_gstin: '27AAACR5055K1Z7', invoice_value: 118 });
    expect(data.cdn[0]).toMatchObject({ note_type: 'C', note_value: 59 });
    expect(data.cdn[0].items[0].igst_amount).toBe(9);
    expect(opsOf('gstr_cache')).toEqual(
      expect.arrayContaining([['eq', ['company_id', SELLER]], ['eq', ['tax_period', '2027-03-01']]])
    );
  });

  it('throws NOT_CONFIGURED with upload instructions when nothing was uploaded', async () => {
    responses.gstr_cache = { data: [], error: null };
    await expect(service.fetchGSTR2A(SELLER, '2027-03-01')).rejects.toMatchObject({
      code: 'NOT_CONFIGURED',
      message: expect.stringMatching(/gst\.gov\.in/),
    });
  });
});

describe('return workflow scoping', () => {
  it('recordManualFiling accepts an approved return and scopes to the owner', async () => {
    responses.gst_returns = { data: { id: 'r1', company_id: SELLER, status: 'approved', acknowledgement_number: null }, error: null };
    await service.recordManualFiling('r1', 'AA2903270123456', '2025-04-10', SELLER);
    const ops = opsOf('gst_returns');
    expect(ops).toEqual(expect.arrayContaining([
      ['eq', ['company_id', SELLER]],
      ['in', ['status', ['filed', 'approved']]],
      ['update', [expect.objectContaining({ status: 'filed', acknowledgement_number: 'AA2903270123456' })]],
    ]));
  });

  it('recordManualFiling refuses a draft', async () => {
    responses.gst_returns = { data: { id: 'r1', company_id: SELLER, status: 'draft' }, error: null };
    await expect(service.recordManualFiling('r1', 'AA2903270123456', '2025-04-10', SELLER)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      message: expect.stringMatching(/approved/),
    });
  });

  it('approveReturn keeps status filed, requires under_review, and blocks self-approval', async () => {
    responses.gst_returns = { data: { id: 'r1', status: 'filed' }, error: null };
    await service.approveReturn('r1', 'ca-1', 'ok');
    const ops = opsOf('gst_returns');
    expect(ops).toEqual(expect.arrayContaining([
      ['update', [expect.objectContaining({ status: 'filed' })]],
      ['eq', ['ca_id', 'ca-1']],
      ['neq', ['company_id', 'ca-1']],
      ['eq', ['status', 'under_review']],
    ]));
  });

  it('getReturnById scopes to the owner when asked', async () => {
    responses.gst_returns = { data: null, error: null };
    await expect(service.getReturnById('r1', { companyId: SELLER })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(opsOf('gst_returns')).toEqual(expect.arrayContaining([['eq', ['company_id', SELLER]]]));
  });
});
