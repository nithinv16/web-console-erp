import {
  DEVICE_ID_ALPHABET,
  DEVICE_ID_KEY,
  deviceSeriesKey,
  financialYearLabel,
  formatDeviceInvoiceNumber,
  generateDeviceId,
  getDeviceId,
  invoiceNumberToFileName,
  isCreditNoteNumber,
  isValidDeviceId,
  parseInvoiceNumber,
} from '../invoice-numbering';

describe('financialYearLabel (mirrors SQL erp_financial_year_label)', () => {
  it.each([
    ['2026-10-31', '2627'],
    ['2027-03-31', '2627'],
    ['2027-04-01', '2728'],
    ['2026-04-01', '2627'],
    ['2026-03-31', '2526'],
    ['2026-01-01', '2526'],
    ['1999-04-01', '9900'],
    ['2000-03-31', '9900'],
    ['2099-12-31', '9900'],
    ['2000-04-01', '0001'],
  ])('%s -> %s', (date, label) => {
    expect(financialYearLabel(date)).toBe(label);
  });

  it('uses the date digits, not the local timezone', () => {
    // A full ISO timestamp late on 31 March UTC is still 31 March for the label.
    expect(financialYearLabel('2027-03-31T23:59:59.000Z')).toBe('2627');
    expect(financialYearLabel('2027-04-01T00:00:00+05:30')).toBe('2728');
  });

  it('rejects malformed dates', () => {
    expect(() => financialYearLabel('31/03/2027')).toThrow();
    expect(() => financialYearLabel('2027-13-01')).toThrow();
    expect(() => financialYearLabel('')).toThrow();
  });
});

describe('formatDeviceInvoiceNumber', () => {
  it('produces <DEVICE>/<FY>/<NNNNN> within 16 characters', () => {
    const n = formatDeviceInvoiceNumber('AB12', '2627', 42);
    expect(n).toBe('AB12/2627/00042');
    expect(n.length).toBeLessThanOrEqual(16);
    // The regex erp_create_invoice applies for p_device_id = 'AB12'.
    expect(n).toMatch(/^AB12\/[0-9]{4}\/[0-9]{5,6}$/);
  });

  it('grows to six digits and refuses to exceed 16 characters', () => {
    expect(formatDeviceInvoiceNumber('AB12', '2627', 123456)).toBe('AB12/2627/123456');
    expect(() => formatDeviceInvoiceNumber('AB12', '2627', 1234567)).toThrow(/exhausted/);
  });

  it('rejects bad inputs', () => {
    expect(() => formatDeviceInvoiceNumber('SRV', '2627', 1)).toThrow();
    expect(() => formatDeviceInvoiceNumber('AB12', '26', 1)).toThrow();
    expect(() => formatDeviceInvoiceNumber('AB12', '2627', 0)).toThrow();
  });

  it('keys counters per seller, device and FY', () => {
    expect(deviceSeriesKey('p', 'seller-1', 'AB12', '2627')).toBe('p:seller-1:AB12:FY2627');
  });
});

describe('device ids', () => {
  it('generates 4 chars from an alphabet without I/O/0/1', () => {
    expect(DEVICE_ID_ALPHABET).not.toMatch(/[IO01]/);
    for (let i = 0; i < 500; i += 1) {
      const id = generateDeviceId();
      expect(id).toMatch(/^[A-Z0-9]{4}$/);
      expect(id).not.toMatch(/[IO01]/);
      expect(isValidDeviceId(id)).toBe(true);
    }
  });

  it('never generates a CN-prefixed id', () => {
    // 'C' then 'N' then anything: the generator must retry.
    const seq = ['C', 'N', 'A', 'B', 'D', 'E', 'F', 'G'].map(
      (ch) => DEVICE_ID_ALPHABET.indexOf(ch) / DEVICE_ID_ALPHABET.length
    );
    let i = 0;
    const id = generateDeviceId(() => seq[i++ % seq.length]);
    expect(id).toBe('DEFG');
  });

  it('validates shape', () => {
    expect(isValidDeviceId('AB12')).toBe(true);
    expect(isValidDeviceId('SRV')).toBe(false);
    expect(isValidDeviceId('ab12')).toBe(false);
    expect(isValidDeviceId('AB123')).toBe(false);
    expect(isValidDeviceId('CN12')).toBe(false);
    expect(isValidDeviceId(null)).toBe(false);
  });

  it('persists one id and replaces an invalid stored one', () => {
    window.localStorage.removeItem(DEVICE_ID_KEY);
    const first = getDeviceId();
    expect(isValidDeviceId(first)).toBe(true);
    expect(getDeviceId()).toBe(first);

    window.localStorage.setItem(DEVICE_ID_KEY, 'device-7');
    const replaced = getDeviceId();
    expect(isValidDeviceId(replaced)).toBe(true);
    expect(window.localStorage.getItem(DEVICE_ID_KEY)).toBe(replaced);

    window.localStorage.setItem(DEVICE_ID_KEY, 'ZZ99');
    expect(getDeviceId()).toBe('ZZ99');
  });
});

describe('parseInvoiceNumber', () => {
  it('recognises every series', () => {
    expect(parseInvoiceNumber('INV/2627/000123')).toMatchObject({
      kind: 'invoice', series: 'INV', fy: '2627', counter: 123,
    });
    expect(parseInvoiceNumber('CN/2627/000007')).toMatchObject({
      kind: 'credit_note', series: 'CN', fy: '2627', counter: 7,
    });
    expect(parseInvoiceNumber('AB12/2627/00042')).toMatchObject({
      kind: 'device_invoice', device: 'AB12', fy: '2627', counter: 42,
    });
    expect(parseInvoiceNumber('INV-AB12-20270331-0001')).toMatchObject({
      kind: 'legacy_device', device: 'AB12', fy: '2627', counter: 1,
    });
    expect(parseInvoiceNumber('Bill 17').kind).toBe('other');
  });

  it('detects credit notes and builds file names', () => {
    expect(isCreditNoteNumber('CN/2627/000007')).toBe(true);
    expect(isCreditNoteNumber('INV/2627/000007')).toBe(false);
    expect(invoiceNumberToFileName('INV/2627/000123')).toBe('INV-2627-000123');
    expect(invoiceNumberToFileName('')).toBe('invoice');
  });
});
