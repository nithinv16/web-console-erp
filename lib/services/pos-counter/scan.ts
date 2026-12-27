/**
 * Counter input (F12.1): what the cashier typed or the scanner sent.
 *
 *   "8901000000017"      one scan
 *   "12*8901000000017"   quantity first: 12 of whatever the code or name means
 *   "3 x rice"           the same with a name search
 *   "2×CASE-TEA-12"      2 cases (24 pieces when the case code adds 12)
 *
 * A scanner is a keyboard that types the code and presses Enter. Some scanners (and some
 * key handlers) deliver the same scan twice within a few milliseconds; a cashier scanning
 * the same item again deliberately takes far longer. The scan gate drops a repeat of the
 * same code inside a short window and accepts it after.
 */

/** The shape the server accepts for a barcode (product_barcodes CHECK). */
export const BARCODE_PATTERN = /^[0-9A-Za-z-]{3,40}$/;

export const MAX_COUNTER_QUANTITY = 100000;

export interface ParsedCounterInput {
  /** Quantity typed before the code or name, or null for "one scan". */
  quantity: number | null;
  term: string;
}

export function parseCounterInput(raw: string): ParsedCounterInput {
  const text = String(raw ?? '').trim();
  // "*" or "×" directly, or a lone "x" with spaces around it: "12X34" stays a code.
  const m = text.match(/^(\d+(?:\.\d+)?)\s*(?:\*|×|\s[xX]\s)\s*(.+)$/);
  if (m) {
    const qty = Number(m[1]);
    if (qty > 0 && qty <= MAX_COUNTER_QUANTITY) return { quantity: qty, term: m[2].trim() };
  }
  return { quantity: null, term: text };
}

export function looksLikeBarcode(term: string): boolean {
  return BARCODE_PATTERN.test(term.trim());
}

/** Window inside which the same code is treated as one scan delivered twice. */
export const DUPLICATE_SCAN_MS = 300;

export function createScanGate(windowMs: number = DUPLICATE_SCAN_MS) {
  let lastCode = '';
  let lastAt = -Infinity;
  /** True when this scan should be used; false for a duplicated event of the last one. */
  return function accept(code: string, now: number = Date.now()): boolean {
    const c = code.trim();
    if (c === lastCode && now - lastAt < windowMs) return false;
    lastCode = c;
    lastAt = now;
    return true;
  };
}

/** A pack code adds its units for each scan; a typed quantity multiplies the packs. */
export function unitsForScan(packUnits: number, typedQuantity: number | null): number {
  const units = Number(packUnits) > 0 ? Number(packUnits) : 1;
  const times = typedQuantity && typedQuantity > 0 ? typedQuantity : 1;
  return Math.round(units * times * 1000) / 1000;
}
