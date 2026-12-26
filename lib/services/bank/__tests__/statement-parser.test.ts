import {
  buildRows, findHeaderRow, guessColumns, guessDateOrder, parseBankDate, parseCsv, parseMoney,
} from '../statement-parser';

describe('parseCsv', () => {
  it('handles quotes, doubled quotes, commas and newlines inside quotes', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,"two\nlines",3\n')).toEqual([['a', 'b, c', 'say "hi"'], ['1', 'two\nlines', '3']]);
  });
  it('detects ; and tab separated files and drops empty lines', () => {
    expect(parseCsv('Date;Amount\n01/12/2026;100\n\n')).toEqual([['Date', 'Amount'], ['01/12/2026', '100']]);
    expect(parseCsv('Date\tAmount\n01/12/2026\t100')).toEqual([['Date', 'Amount'], ['01/12/2026', '100']]);
  });
});

describe('parseMoney', () => {
  it.each([
    ['1,23,456.78', 123456.78, null], ['(500.00)', -500, null], ['-500', -500, null], ['500.00 Dr', 500, 'dr'],
    ['₹ 1,000', 1000, null], ['250 CR', 250, 'cr'], ['', 0, null], ['-', 0, null],
  ] as const)('%s', (raw, value, drCr) => {
    expect(parseMoney(raw)).toEqual({ value, drCr });
  });
  it('refuses text', () => {
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('12.3.4')).toBeNull();
  });
});

describe('parseBankDate', () => {
  it.each([
    ['05/12/2026', 'dmy', '2026-12-05'], ['05-12-26', 'dmy', '2026-12-05'], ['12/05/2026', 'mdy', '2026-12-05'],
    ['05-Dec-2026', 'dmy', '2026-12-05'], ['5 Sept 2026', 'dmy', '2026-09-05'], ['2026-12-05', 'dmy', '2026-12-05'],
    ['05/12/2026 10:31:00', 'dmy', '2026-12-05'], ['31/02/2026', 'dmy', null], ['', 'dmy', null], ['Opening', 'dmy', null],
  ] as const)('%s (%s) -> %s', (raw, order, want) => {
    expect(parseBankDate(raw, order)).toBe(want);
  });
  it('guesses day-first unless a month-first value proves otherwise', () => {
    expect(guessDateOrder(['01/02/2026', '25/02/2026'])).toBe('dmy');
    expect(guessDateOrder(['02/25/2026'])).toBe('mdy');
  });
});

describe('a typical Indian bank export', () => {
  const csv = [
    'Account Statement,,,,,,',
    'Account No: XXXX4321,,,,,,',
    ',,,,,,',
    'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
    '10/12/26,NEFT CR-SHOP A AND B,UTR650,10/12/26,,650.00,"5,650.00"',
    '11/12/26,CHQ PAID-TEA CO,CHQ1001,11/12/26,100.00,,"5,550.00"',
    '12/12/26,UPI SETTLEMENT,,12/12/26,,980.00,"6,530.00"',
    'xx/12/26,BROKEN ROW,,,,10.00,',
    ',,,,,,',
    'Opening Balance,,,,,,"5,000.00"',
  ].join('\n');
  const table = parseCsv(csv);
  const header = findHeaderRow(table);
  const map = guessColumns(table[header]);

  it('finds the header row below the account details', () => {
    expect(header).toBe(3);
  });
  it('maps date (not value date), narration, reference, withdrawal, deposit and balance', () => {
    expect(map).toEqual({ date: 0, description: 1, reference: 2, debit: 4, credit: 5, amount: null, drCr: null, balance: 6 });
  });
  it('builds signed rows, lists the unreadable one, and works out opening and closing', () => {
    const res = buildRows(table, header, map, guessDateOrder(table.map((r) => r[0])));
    expect(res.rows.map((r) => [r.date, r.amount, r.reference])).toEqual([
      ['2026-12-10', 650, 'UTR650'], ['2026-12-11', -100, 'CHQ1001'], ['2026-12-12', 980, null],
    ]);
    expect(res.rejected).toHaveLength(1);
    expect(res.rejected[0].reason).toMatch(/date "xx\/12\/26"/);
    expect(res.opening).toBe(5000);
    expect(res.closing).toBe(6530);
    expect(res.balanceBreaks).toEqual([]);
  });
  it('flags a row whose balance does not follow', () => {
    const t = parseCsv(csv.replace('"5,550.00"', '"5,551.00"'));
    const res = buildRows(t, header, map, 'dmy');
    expect(res.balanceBreaks).toEqual([6, 7]);
  });
});

describe('one amount column with Dr/Cr', () => {
  it('signs money out negative', () => {
    const table = parseCsv('Txn Date,Description,Amount,Dr/Cr,Balance\n2026-12-01,Rent,"5,000.00",DR,1000\n2026-12-02,Sale,200,CR,1200');
    const map = guessColumns(table[0]);
    expect(map.amount).toBe(2);
    expect(map.drCr).toBe(3);
    const res = buildRows(table, 0, map, 'dmy');
    expect(res.rows.map((r) => r.amount)).toEqual([-5000, 200]);
  });
  it('puts newest-first statements in date order', () => {
    const table = parseCsv('Date,Description,Amount,Balance\n02/12/2026,B,-50,950\n01/12/2026,A,100,1000');
    const res = buildRows(table, 0, guessColumns(table[0]), 'dmy');
    expect(res.rows.map((r) => r.description)).toEqual(['A', 'B']);
    expect(res.opening).toBe(900);
    expect(res.closing).toBe(950);
  });
});
