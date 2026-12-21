/**
 * GST document numbering shared by the invoice and sales-order repositories.
 *
 * CGST Rule 46(b): an invoice number is at most 16 characters and runs as a consecutive
 * series unique per FINANCIAL YEAR. The server (supabase/migrations/
 * 20261031000002_gst_numbering_and_conversion.sql) issues:
 *
 *   online invoice   INV/2627/000123
 *   credit note      CN/2627/000007
 *   offline invoice  AB12/2627/00042   (per-device series, allocated here)
 *
 * Bills printed offline before that upgrade carry the legacy INV-<DEV>-YYYYMMDD-NNNN shape
 * and still sync, so anything that parses a number must accept all of these.
 */

/** Alphabet for device ids: no I/O/0/1, so an id is never misread on a printed bill. */
export const DEVICE_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Mirrors erp_create_invoice (exactly four of [A-Z0-9]). Stricter on one point: an id that
 * STARTS with a server series prefix (INV, CN) is refused too, so `CN12/2627/00001` can
 * never be mistaken for a credit note by a person reading the bill.
 */
const DEVICE_ID_RE = /^[A-Z0-9]{4}$/;
const RESERVED_PREFIXES = ['INV', 'CN'];

/** Width of the counter in an offline number; the server accepts 5 or 6 digits. */
export const DEVICE_SERIES_WIDTH = 5;

export function isValidDeviceId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    DEVICE_ID_RE.test(id) &&
    !RESERVED_PREFIXES.some((prefix) => id.startsWith(prefix))
  );
}

/** A fresh device id. `random` is injectable for tests. */
export function generateDeviceId(random: () => number = Math.random): string {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let id = '';
    for (let i = 0; i < 4; i += 1) {
      const index = Math.min(
        DEVICE_ID_ALPHABET.length - 1,
        Math.max(0, Math.floor(random() * DEVICE_ID_ALPHABET.length))
      );
      id += DEVICE_ID_ALPHABET.charAt(index);
    }
    if (isValidDeviceId(id)) return id;
  }
  // Only reachable with a degenerate `random`; still a valid id.
  return 'DV' + DEVICE_ID_ALPHABET.charAt(0) + DEVICE_ID_ALPHABET.charAt(1);
}

/**
 * Indian financial year label for an invoice date, exactly like SQL
 * erp_financial_year_label: two-digit start year + two-digit end year (Apr–Mar).
 * 2026-10-31 → '2627', 2027-03-31 → '2627', 2027-04-01 → '2728'.
 *
 * Reads the YYYY-MM-DD digits directly. Going through `new Date()` would apply the local
 * timezone and could move 1 April into the previous financial year.
 */
export function financialYearLabel(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateIso ?? '').trim());
  if (!match) {
    throw new Error(`Invoice date must be YYYY-MM-DD, got ${JSON.stringify(dateIso)}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error(`Invoice date has an invalid month: ${dateIso}`);
  }
  const start = month >= 4 ? year : year - 1;
  const yy = (n: number) => String(((n % 100) + 100) % 100).padStart(2, '0');
  return yy(start) + yy(start + 1);
}

export const DEVICE_ID_KEY = 'dukaaon-device-id';

/** Used outside a browser, where there is no offline series to allocate. */
const SERVER_DEVICE_ID = 'SRVR';

let ephemeralDeviceId: string | null = null;

/**
 * Stable short identifier for this installation, always exactly four of [A-Z0-9].
 *
 * It appears in every offline invoice number a customer reads. Persisted in localStorage:
 * clearing site data starts a new series, which is safe — a new device id gets its own
 * sequence and cannot collide with numbers already issued. A stored value that does not
 * have the required shape (older builds, manual edits) is replaced, for the same reason.
 */
export function getDeviceId(): string {
  if (typeof window === 'undefined') return SERVER_DEVICE_ID;

  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }

  if (!storage) {
    // Storage disabled: keep one id for this page's lifetime at least.
    ephemeralDeviceId = isValidDeviceId(ephemeralDeviceId) ? ephemeralDeviceId : generateDeviceId();
    return ephemeralDeviceId;
  }

  const stored = storage.getItem(DEVICE_ID_KEY);
  if (isValidDeviceId(stored)) return stored;
  if (isValidDeviceId(ephemeralDeviceId)) return ephemeralDeviceId;

  const id = generateDeviceId();
  try {
    storage.setItem(DEVICE_ID_KEY, id);
  } catch {
    ephemeralDeviceId = id;
  }
  return id;
}

/** `<DEVICE>/<FY>/<NNNNN>`, the shape erp_create_invoice accepts for offline bills. */
export function formatDeviceInvoiceNumber(device: string, fy: string, counter: number): string {
  if (!isValidDeviceId(device)) throw new Error(`Invalid device id ${device}`);
  if (!/^\d{4}$/.test(fy)) throw new Error(`Invalid financial year label ${fy}`);
  if (!Number.isInteger(counter) || counter < 1) {
    throw new Error(`Invalid invoice counter ${counter}`);
  }
  const number = `${device}/${fy}/${String(counter).padStart(DEVICE_SERIES_WIDTH, '0')}`;
  if (number.length > 16) {
    // 999,999 bills from one device in one year. The server would reject it too.
    throw new Error(`Offline invoice series for ${device} is exhausted for FY ${fy}`);
  }
  return number;
}

/** localStorage key of the per-seller, per-device, per-FY offline counter. */
export function deviceSeriesKey(prefix: string, sellerId: string, device: string, fy: string): string {
  return `${prefix}:${sellerId}:${device}:FY${fy}`;
}

/* ------------------------------------------------------------------ *
 * Parsing
 * ------------------------------------------------------------------ */

export type InvoiceNumberKind =
  | 'invoice'          // INV/2627/000123
  | 'credit_note'      // CN/2627/000007
  | 'device_invoice'   // AB12/2627/00042
  | 'legacy_device'    // INV-AB12-20261031-0001
  | 'other';           // anything else (imports, pre-GST-series data)

export interface ParsedInvoiceNumber {
  kind: InvoiceNumberKind;
  /** 'INV', 'CN' or the device id. Null for 'other'. */
  series: string | null;
  /** Financial year label; for legacy numbers, derived from the embedded date. */
  fy: string | null;
  device: string | null;
  counter: number | null;
}

const GST_NUMBER_RE = /^([A-Z0-9]{1,4})\/(\d{4})\/(\d{1,12})$/;
const LEGACY_DEVICE_RE = /^INV-([A-Z0-9]{2,8})-(\d{4})(\d{2})(\d{2})-(\d{1,12})$/;

export function parseInvoiceNumber(value: string | null | undefined): ParsedInvoiceNumber {
  const text = String(value ?? '').trim();

  const gst = GST_NUMBER_RE.exec(text);
  if (gst) {
    const [, series, fy, digits] = gst;
    const kind: InvoiceNumberKind =
      series === 'INV' ? 'invoice' : series === 'CN' ? 'credit_note' : 'device_invoice';
    return {
      kind,
      series,
      fy,
      device: kind === 'device_invoice' ? series : null,
      counter: Number(digits),
    };
  }

  const legacy = LEGACY_DEVICE_RE.exec(text);
  if (legacy) {
    const [, device, y, m, d, digits] = legacy;
    let fy: string | null = null;
    try {
      fy = financialYearLabel(`${y}-${m}-${d}`);
    } catch {
      fy = null;
    }
    return { kind: 'legacy_device', series: device, fy, device, counter: Number(digits) };
  }

  return { kind: 'other', series: null, fy: null, device: null, counter: null };
}

/** True for a credit-note number (CN/…); the invoice row's reverses_invoice_id is authoritative. */
export function isCreditNoteNumber(value: string | null | undefined): boolean {
  return parseInvoiceNumber(value).kind === 'credit_note';
}

/** A safe file name for a document number: `INV/2627/000123` → `INV-2627-000123`. */
export function invoiceNumberToFileName(value: string | null | undefined, fallback = 'invoice'): string {
  const text = String(value ?? '').trim();
  if (!text) return fallback;
  return text.replace(/[\/\\]+/g, '-').replace(/[^A-Za-z0-9._-]/g, '_');
}
