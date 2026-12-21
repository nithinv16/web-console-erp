/** @jest-environment node */

import {
  GstrParseError,
  parseGstrJson,
  portalDateToIso,
  returnPeriodToTaxPeriod,
} from '../gstr-json-parser';

const RECIPIENT = '29ABCDE1234F1Z5';
const SUPPLIER = '27AAACR5055K1Z7';

const gstr2a = {
  gstin: RECIPIENT,
  fp: '102026',
  b2b: [
    {
      ctin: SUPPLIER,
      cfs: 'Y',
      fldtr1: '11-11-2026',
      inv: [
        {
          inum: 'S/2627/0042',
          idt: '05-10-2026',
          val: 1180,
          pos: '29',
          rchrg: 'N',
          inv_typ: 'R',
          itms: [{ num: 1801, itm_det: { txval: 1000, rt: 18, iamt: 180, camt: 0, samt: 0, csamt: 0 } }],
        },
      ],
    },
  ],
  cdn: [
    {
      ctin: SUPPLIER,
      cfs: 'N',
      nt: [
        {
          ntty: 'C',
          nt_num: 'CN-7',
          nt_dt: '20-10-2026',
          val: 118,
          pos: '29',
          rchrg: 'N',
          itms: [{ num: 1, itm_det: { txval: 100, rt: 18, iamt: 18, camt: 0, samt: 0, csamt: 0 } }],
        },
      ],
    },
  ],
};

const gstr2b = {
  chksum: 'x',
  data: {
    gstin: RECIPIENT,
    rtnprd: '032027',
    version: '1.0',
    gendt: '14-04-2027',
    docdata: {
      b2b: [
        {
          ctin: SUPPLIER,
          trdnm: 'Reliance Traders',
          supfildt: '11-04-2027',
          supprd: '032027',
          inv: [
            {
              inum: 'RT/882',
              typ: 'R',
              dt: '31-03-2027',
              val: 2100,
              pos: '29',
              rev: 'N',
              itcavl: 'Y',
              rsn: '',
              items: [
                { num: 1, rt: 5, txval: 1000, igst: 0, cgst: 25, sgst: 25, cess: 0 },
                { num: 2, rt: 12, txval: 937.5, igst: 0, cgst: 56.25, sgst: 56.25, cess: 0 },
              ],
            },
            {
              inum: 'RT/883',
              dt: '31-03-2027',
              val: 590,
              pos: '29',
              rev: 'Y',
              itcavl: 'N',
              rsn: 'P',
              items: [{ rt: 18, txval: 500, igst: 0, cgst: 45, sgst: 45, cess: 0 }],
            },
          ],
        },
      ],
      cdnr: [
        {
          ctin: SUPPLIER,
          trdnm: 'Reliance Traders',
          nt: [
            {
              ntnum: 'DN/3',
              typ: 'D',
              dt: '15-03-2027',
              val: 59,
              pos: '29',
              rev: 'N',
              itcavl: 'Y',
              items: [{ rt: 18, txval: 50, igst: 9, cgst: 0, sgst: 0, cess: 0 }],
            },
          ],
        },
      ],
    },
  },
};

describe('parseGstrJson', () => {
  it('maps a GSTR-2A download to GSTR2Entry', () => {
    const parsed = parseGstrJson(gstr2a);
    expect(parsed.gstrType).toBe('GSTR2A');
    expect(parsed.gstin).toBe(RECIPIENT);
    expect(parsed.returnPeriod).toBe('102026');
    expect(parsed.taxPeriod).toBe('2026-10-01');
    expect(parsed.counts).toEqual({ invoices: 1, creditNotes: 1, debitNotes: 0 });

    const [invoice, note] = parsed.entries;
    expect(invoice).toMatchObject({
      supplierGstin: SUPPLIER,
      invoiceNumber: 'S/2627/0042',
      invoiceDate: '2026-10-05',
      invoiceValue: 1180,
      taxableValue: 1000,
      placeOfSupply: '29',
      reverseCharge: false,
      itcAvailable: true,
      filingStatus: 'filed',
      filingDate: '2026-11-11',
      returnPeriod: '102026',
      documentType: 'invoice',
    });
    expect(invoice.items).toEqual([
      { hsnCode: '', taxableValue: 1000, taxRate: 18, igstAmount: 180, cgstAmount: 0, sgstAmount: 0, cessAmount: 0 },
    ]);

    // Credit notes reduce ITC: negative values.
    expect(note).toMatchObject({
      documentType: 'credit_note',
      invoiceNumber: 'CN-7',
      invoiceDate: '2026-10-20',
      invoiceValue: -118,
      taxableValue: -100,
      filingStatus: 'pending',
    });
    expect(note.items[0].igstAmount).toBe(-18);
  });

  it('maps a GSTR-2B download (data.docdata) to GSTR2Entry', () => {
    const parsed = parseGstrJson(gstr2b);
    expect(parsed.gstrType).toBe('GSTR2B');
    expect(parsed.taxPeriod).toBe('2027-03-01');
    expect(parsed.counts).toEqual({ invoices: 2, creditNotes: 0, debitNotes: 1 });

    const [first, second, debit] = parsed.entries;
    expect(first).toMatchObject({
      supplierName: 'Reliance Traders',
      invoiceNumber: 'RT/882',
      invoiceDate: '2027-03-31',
      invoiceValue: 2100,
      taxableValue: 1937.5,
      itcAvailable: true,
      filingStatus: 'filed',
      filingDate: '2027-04-11',
    });
    expect(first.items.map((i) => i.cgstAmount)).toEqual([25, 56.25]);
    expect(second).toMatchObject({ reverseCharge: true, itcAvailable: false, reasonForIneligibility: 'P' });
    expect(debit).toMatchObject({ documentType: 'debit_note', invoiceNumber: 'DN/3', invoiceValue: 59 });
    expect(debit.items[0].igstAmount).toBe(9);
    expect(new Set(parsed.entries.map((e) => e.id)).size).toBe(3);
  });

  it('accepts a 2B file without the "data" wrapper', () => {
    expect(parseGstrJson(gstr2b.data).gstrType).toBe('GSTR2B');
  });

  it('rejects files of the wrong kind when one is expected', () => {
    expect(() => parseGstrJson(gstr2a, 'GSTR2B')).toThrow(/GSTR-2A file, not GSTR-2B/);
  });

  it.each([
    ['not an object', [1, 2]],
    ['unrelated JSON', { hello: 'world' }],
    ['GSTR-1 style', { gstin: RECIPIENT, fp: '102026', b2cs: [] }],
    ['GSTR-1 with b2b', { gstin: RECIPIENT, fp: '102026', gt: 0, cur_gt: 0, b2b: gstr2a.b2b, hsn: {} }],
    ['bad period', { ...gstr2a, fp: '132026' }],
    ['bad recipient GSTIN', { ...gstr2a, gstin: 'X' }],
    ['bad supplier GSTIN', { ...gstr2a, b2b: [{ ctin: 'nope', inv: [] }] }],
    ['inv not an array', { ...gstr2a, b2b: [{ ctin: SUPPLIER, inv: {} }] }],
    ['note of unknown type', { ...gstr2a, cdn: [{ ctin: SUPPLIER, nt: [{ ntty: 'X', nt_num: '1' }] }] }],
    ['invoice without number', { ...gstr2a, b2b: [{ ctin: SUPPLIER, inv: [{ idt: '01-10-2026' }] }] }],
  ])('rejects %s', (_label, input) => {
    expect(() => parseGstrJson(input)).toThrow(GstrParseError);
  });
});

describe('helpers', () => {
  it('converts portal dates and periods', () => {
    expect(portalDateToIso('05-04-2026')).toBe('2026-04-05');
    expect(portalDateToIso('2026-04-05')).toBe('2026-04-05');
    expect(portalDateToIso('5 Apr 2026')).toBe('');
    expect(returnPeriodToTaxPeriod('042026')).toBe('2026-04-01');
    expect(() => returnPeriodToTaxPeriod('2026-04')).toThrow(GstrParseError);
  });
});
