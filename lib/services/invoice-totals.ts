/**
 * Invoice line and total computation.
 *
 * MUST MIRROR `erp_create_invoice` in
 * supabase/migrations/20260916000002_erp_create_invoice.sql, section 2g/2i.
 *
 * The server is authoritative — it recomputes every figure and its CHECK constraints
 * reject an inconsistent GST split. This module exists because an invoice raised
 * offline has to be PRINTED and handed to a customer before the server has ever seen
 * it, so the device must arrive at the same numbers on its own.
 *
 * If you change the rounding order, the CGST/SGST halving, or the round-off rule here,
 * change the plpgsql in the same commit. A divergence shows up as an offline invoice
 * whose printed total does not match the synced record, which is the worst kind of bug
 * to find later: the paper is already in the customer's hands.
 *
 * Rounding order, and why it matters:
 *   gross    = round2(quantity * unit_price)
 *   discount = round2(gross * discount_percentage / 100)
 *   net      = gross - discount
 *
 *   tax-EXCLUSIVE (default):
 *     taxable = net
 *     tax     = round2(taxable * tax_rate / 100)
 *
 *   tax-INCLUSIVE (net already contains the tax, e.g. MRP pricing):
 *     taxable = round2(net * 100 / (100 + tax_rate))
 *     tax     = net - taxable        <- by subtraction, never a second round
 *
 *   intrastate: sgst = round2(tax / 2); cgst = tax - sgst
 *   interstate: igst = tax
 *   total    = round(sum(taxable) + sum(all tax), 0), round_off = total - unrounded
 *
 * In the inclusive case `tax` is derived by subtraction so that taxable + tax equals the
 * quoted price to the paisa. Rounding both independently would let a 118 shelf price bill
 * as 117.99 or 118.01, which a customer will notice and query.
 *
 * Rounding at each step rather than once at the end is what makes the stored line
 * amounts add up to the stored header totals exactly. Halving the tax and giving the
 * odd paisa to CGST keeps cgst + sgst === tax, which the
 * invoices_gst_split_exclusive / invoice_items_gst_split_exclusive constraints and any
 * GSTR-1 reconciliation both depend on.
 */

/**
 * A line as supplied by the UI, before tax is applied.
 *
 * `product_id` may be null for a SERVICE line — professional fees, freight, labour, an
 * ad-hoc charge. Those have no catalogue row and no inventory, so they must carry an
 * explicit `description` and `tax_rate`, and they move no stock. `invoice_items.product_id`
 * is nullable for exactly this reason.
 */
export interface InvoiceLineInput {
  /** Null for a service or ad-hoc charge line. */
  product_id?: string | null;
  quantity: number;
  unit_price: number;
  description?: string | null;
  discount_percentage?: number | null;
  /** Explicit rate. Omit for a goods line to let the server read products.tax_rate. */
  tax_rate?: number | null;
  hsn_code?: string | null;
  unit?: string | null;
  /**
   * TRUE when `unit_price` already contains the GST — typical MRP pricing. The tax is
   * then back-calculated out of the price rather than added on top, so the customer pays
   * exactly the quoted figure. Omit to inherit `products.tax_inclusive`.
   */
  tax_inclusive?: boolean | null;
  /** Where the rate came from. 'hsn_cache' marks a rate resolved offline. */
  tax_rate_source?: 'product' | 'hsn' | 'hsn_cache' | 'manual' | null;
  /** Trade offer this line belongs to (20261225000001): a paid 'qualifying' line or a free 'reward' line. */
  scheme_id?: string | null;
  scheme_role?: 'qualifying' | 'reward' | null;
  /** The batch to sell from (products that track batches, 20261227000001). Omit for earliest expiry first. */
  batch_number?: string | null;
}
/** A line with every derived amount filled in. */
export interface ComputedInvoiceLine extends InvoiceLineInput {
  sort_order: number;
  gross_amount: number;
  discount_amount: number;
  taxable_amount: number;
  effective_tax_rate: number;
  tax_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_amount: number;
}

export interface InvoiceTotals {
  lines: ComputedInvoiceLine[];
  /** Sum of line gross amounts, before discount. Stored as invoices.subtotal. */
  subtotal: number;
  discount_amount: number;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  tax_amount: number;
  /** Difference to the nearest rupee. Can be negative. */
  round_off: number;
  /** Payable amount, rounded to the rupee. */
  total_amount: number;
}

/**
 * Round to two decimals (paise).
 *
 * Scaling and rounding rather than toFixed, because toFixed returns a string and
 * re-parsing it is slower and no more accurate. The epsilon nudge compensates for
 * binary representations that land a hair below the midpoint — without it,
 * round2(1.005) yields 1.00 because 1.005 is actually stored as 1.00499999999999989.
 *
 * Postgres ROUND on numeric is half-away-from-zero; Math.round is half-up. They differ
 * only for negative midpoints, and every value here (quantity, price, tax) is
 * non-negative, so the two agree. The one signed value, round_off, is derived by
 * subtraction rather than rounded.
 */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Compute every line amount and the header totals.
 *
 * `isInterstate` must be the same decision the server makes. The server derives it
 * from the seller's GSTIN state versus the place of supply and IGNORES a caller value
 * unless p_is_interstate is passed explicitly, so this is for display and for the
 * offline optimistic copy — not an input the server trusts.
 *
 * Throws when a line has no resolvable tax rate, matching the server's refusal to
 * guess. `resolveTaxRate` is where an offline caller injects a rate from its local HSN
 * cache; online, omit it and let the server read products.tax_rate.
 */
export function computeInvoiceTotals(
  lines: InvoiceLineInput[],
  isInterstate: boolean,
  resolveTaxRate?: (line: InvoiceLineInput) => number | null | undefined
): InvoiceTotals {
  if (!lines || lines.length === 0) {
    throw new Error('An invoice needs at least one line');
  }

  const computed: ComputedInvoiceLine[] = [];

  let subtotal = 0;
  let discountTotal = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  lines.forEach((line, index) => {
    const quantity = Number(line.quantity ?? 0);
    const unitPrice = Number(line.unit_price ?? 0);
    const discountPct = Number(line.discount_percentage ?? 0);

    if (!(quantity > 0)) {
      throw new Error(`Line ${index + 1}: quantity must be greater than 0`);
    }
    if (unitPrice < 0) {
      throw new Error(`Line ${index + 1}: unit price cannot be negative`);
    }

    // Mirrors the server's refusal to guess. A service line has no catalogue row to fall
    // back on, so the message names that specifically rather than pointing at a product.
    const isService = !line.product_id;

    if (isService && !line.description?.trim()) {
      throw new Error(`Line ${index + 1}: a line with no product must carry a description`);
    }

    const resolved = line.tax_rate ?? resolveTaxRate?.(line);
    if (resolved === null || resolved === undefined) {
      throw new Error(
        isService
          ? `Line ${index + 1}: a service line must carry an explicit tax rate.`
          : `Line ${index + 1}: no tax rate. Set the product tax rate or supply one on the line.`
      );
    }
    const taxRate = Number(resolved);
    if (taxRate < 0) {
      throw new Error(`Line ${index + 1}: tax rate cannot be negative`);
    }

    const gross = round2(quantity * unitPrice);
    const discount = round2((gross * discountPct) / 100);
    const net = round2(gross - discount);

    let taxable: number;
    let tax: number;

    if (line.tax_inclusive && taxRate > 0) {
      // The price already contains the tax, so extract it rather than adding it. Deriving
      // `tax` by subtraction (not a second round) guarantees taxable + tax equals the
      // quoted price to the paisa, so the customer is charged the shelf figure exactly.
      taxable = round2((net * 100) / (100 + taxRate));
      tax = round2(net - taxable);
    } else {
      taxable = net;
      tax = round2((taxable * taxRate) / 100);
    }

    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (isInterstate) {
      igst = tax;
    } else {
      // Halve, then give the odd paisa to CGST so cgst + sgst === tax exactly.
      sgst = round2(tax / 2);
      cgst = round2(tax - sgst);
    }

    computed.push({
      ...line,
      sort_order: index + 1,
      gross_amount: gross,
      discount_amount: discount,
      taxable_amount: taxable,
      effective_tax_rate: taxRate,
      tax_amount: tax,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: igst,
      total_amount: round2(taxable + tax),
    });

    // Accumulates the TAXABLE value, matching erp_create_invoice. Summing the inclusive
    // gross here instead would make subtotal + tax disagree with the invoice's own total
    // on any tax-inclusive line.
    subtotal = round2(subtotal + taxable);
    discountTotal = round2(discountTotal + discount);
    taxableTotal = round2(taxableTotal + taxable);
    cgstTotal = round2(cgstTotal + cgst);
    sgstTotal = round2(sgstTotal + sgst);
    igstTotal = round2(igstTotal + igst);
  });

  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);
  const grand = round2(taxableTotal + taxTotal);
  const rounded = Math.round(grand);

  return {
    lines: computed,
    subtotal,
    discount_amount: discountTotal,
    taxable_amount: taxableTotal,
    cgst_amount: cgstTotal,
    sgst_amount: sgstTotal,
    igst_amount: igstTotal,
    tax_amount: taxTotal,
    round_off: round2(rounded - grand),
    total_amount: rounded,
  };
}

/**
 * Decide interstate from two GST state codes.
 *
 * Mirrors the server: FALSE whenever either side is unknown, because an unregistered
 * seller has no state to compare against and guessing interstate would put IGST on a
 * bill that should carry none.
 */
export function isInterstateSupply(
  sellerStateCode?: string | null,
  placeOfSupply?: string | null
): boolean {
  if (!sellerStateCode || !placeOfSupply) return false;
  return sellerStateCode !== placeOfSupply;
}

/** Two-digit GST state code from a GSTIN, or null if it is absent or malformed. */
export function stateCodeFromGstin(gstin?: string | null): string | null {
  if (!gstin) return null;
  const trimmed = gstin.trim();
  return /^[0-9]{2}/.test(trimmed) ? trimmed.slice(0, 2) : null;
}

/* ------------------------------------------------------------------ *
 * Credit notes (preview only; erp_create_credit_note is authoritative)
 * ------------------------------------------------------------------ */

/** Units sold by weight, volume or length, where a fractional quantity is normal. */
const FRACTIONAL_UNITS = new Set([
  'kg', 'kgs', 'kilogram', 'kilograms', 'g', 'gm', 'gms', 'gram', 'grams', 'mg',
  'quintal', 'qtl', 'ton', 'tonne', 'tonnes', 'mt',
  'l', 'lt', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters', 'ml',
  'm', 'mtr', 'mtrs', 'meter', 'meters', 'metre', 'metres', 'cm', 'ft', 'feet', 'sqft', 'sqm',
]);

/**
 * Whether a quantity input for this line may take decimals: weight/volume/length units,
 * or any line that was itself invoiced in a fractional quantity.
 */
export function allowsFractionalQuantity(unit?: string | null, invoicedQuantity?: number | null): boolean {
  const normalised = String(unit ?? '').trim().toLowerCase().replace(/\.$/, '');
  if (FRACTIONAL_UNITS.has(normalised)) return true;
  const q = Number(invoicedQuantity ?? 0);
  return Number.isFinite(q) && Math.abs(q - Math.round(q)) > 1e-9;
}

export interface CreditableLine {
  /** Invoiced quantity of the original line. */
  quantity: number;
  /** What the customer was charged for the original line (invoice_items.total_amount). */
  total_amount: number;
  /** Already credited on earlier, non-cancelled credit notes (positive numbers). */
  credited_quantity?: number;
  credited_amount?: number;
}

/**
 * The credit a quantity of this line will produce, exactly as erp_create_credit_note
 * computes it: crediting everything that remains takes the remainder (so nothing is left
 * behind to the paisa); a partial quantity prorates the line's charged total.
 * Returns 0 for a quantity outside (0, remaining].
 */
export function prorateCreditAmount(line: CreditableLine, quantity: number): number {
  const invoiced = Number(line.quantity) || 0;
  const total = Number(line.total_amount) || 0;
  const creditedQty = Number(line.credited_quantity ?? 0) || 0;
  const creditedAmt = Number(line.credited_amount ?? 0) || 0;
  const remaining = Math.round((invoiced - creditedQty) * 1000) / 1000;
  const qty = Math.round((Number(quantity) || 0) * 1000) / 1000;

  if (invoiced <= 0 || qty <= 0 || qty > remaining) return 0;
  if (qty === remaining) return round2(total - creditedAmt);
  return round2(total * (qty / invoiced));
}
