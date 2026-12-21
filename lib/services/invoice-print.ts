/**
 * Offline invoice printing.
 *
 * Builds a SELF-CONTAINED HTML document — inline CSS, no external fonts, no images, no
 * network — and prints it from a detached window. That is what makes it work offline.
 *
 * WHY NOT THE SERVER PDF GENERATOR
 *
 * lib/services/pdf/invoice-pdf-generator.ts is the real generator, but it cannot be used
 * here for three independent reasons:
 *
 *   1. It imports `pdfkit`, and lib/services/pdf/fonts.ts reads TTF files off disk with
 *      `fs`. Neither runs in a browser.
 *   2. It is reached through /api/invoices/[id]/pdf, and next.config.js caches
 *      /(api|oi-api)/* as NetworkOnly by design — an authenticated multi-tenant response
 *      must never be replayed from cache. So the route is unreachable offline.
 *   3. That route reads the invoice back from Postgres, which an offline invoice is not
 *      in yet.
 *
 * WHY NOT THE EXISTING TEMPLATE COMPONENTS
 *
 * components/invoices/B2CInvoiceTemplate.tsx and B2BInvoiceTemplate.tsx are unused by
 * anything, typed against `B2CInvoiceDetails` from the pre-migration schema, and built
 * from MUI components whose print rendering depends on emotion styles being present in
 * the print document. The B2C one also omits HSN codes, which a tax invoice must carry
 * per line.
 *
 * WHY A SEPARATE WINDOW RATHER THAN @media print
 *
 * Printing the current document means fighting the app's own layout and the two global
 * `@media print` blocks in app/globals.css. A detached document owns its `@page` size
 * and margins outright, which is the only way to get a predictable 80mm thermal receipt.
 * app/erp/accounting/invoices/page.tsx already prints this way (lines 394 and 464).
 *
 * SECURITY
 *
 * Every interpolated value goes through esc(). Business names, addresses and notes are
 * user-controlled, and this builds an HTML document — unescaped input would be script
 * injection into the print window.
 */

import type { CachedInvoice } from '@/lib/repositories/invoices-repository';

export type InvoicePrintFormat = 'a4' | 'thermal';

export interface PrintSeller {
  business_name?: string | null;
  gst_number?: string | null;
  phone?: string | null;
  email?: string | null;
  /** seller_details.address is jsonb; a plain string is accepted too. */
  address?: Record<string, any> | string | null;
}

export interface PrintCustomer {
  business_name?: string | null;
  phone_number?: string | null;
  gst_number?: string | null;
  state_code?: string | null;
  address?: Record<string, any> | string | null;
}

/**
 * Escape for HTML text and quoted attribute contexts.
 *
 * Exported so every page that builds print HTML from stored data (customer names,
 * addresses, notes, line descriptions — all user-controlled) escapes it the same way
 * before it reaches document.write.
 */
export function esc(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const money = (value: unknown): string =>
  Number(value ?? 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** Quantities print without forced decimals: "2" not "2.000", but "1.5" stays "1.5". */
const qty = (value: unknown): string => {
  const n = Number(value ?? 0);
  return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(3)));
};

const formatDate = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

/**
 * Flatten an address that may arrive as jsonb, a JSON string, or plain text.
 *
 * The same three shapes lib/services/pdf/invoice-pdf-generator.ts handles: seller_details
 * stores an object, warehouses store plain text, and some rows hold a JSON string.
 */
function formatAddress(address?: Record<string, any> | string | null): string {
  if (!address) return '';

  if (typeof address === 'string') {
    const trimmed = address.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object') return formatAddress(parsed);
      } catch {
        // Not JSON after all; treat as a single line.
      }
    }
    return trimmed;
  }

  return [
    address.street ?? address.line1 ?? address.address_line1,
    address.line2 ?? address.address_line2,
    address.city,
    address.state,
    address.pincode ?? address.zip ?? address.postal_code,
  ]
    .filter((part) => part !== null && part !== undefined && String(part).trim() !== '')
    .join(', ');
}

/**
 * A tax invoice must show HSN, taxable value and the tax split per line; a receipt does
 * not. `is_interstate` decides whether that split is IGST or CGST+SGST — read off the
 * invoice itself rather than recomputed, so a reprint always matches what was issued.
 */
function lineRowsA4(invoice: CachedInvoice): string {
  if (!invoice.lines || invoice.lines.length === 0) {
    return `<tr><td colspan="9" class="muted center">Line detail is not available for this invoice.</td></tr>`;
  }

  return invoice.lines
    .map((line, index) => {
      const taxCells = invoice.is_interstate
        ? `<td class="r">${esc(line.effective_tax_rate)}%</td><td class="r">${money(line.igst_amount)}</td>`
        : `<td class="r">${money(line.cgst_amount)}</td><td class="r">${money(line.sgst_amount)}</td>`;

      return `<tr>
        <td class="c">${index + 1}</td>
        <td>${esc(line.description ?? '')}</td>
        <td class="c">${esc(line.hsn_code ?? '')}</td>
        <td class="r">${qty(line.quantity)}${line.unit ? ' ' + esc(line.unit) : ''}</td>
        <td class="r">${money(line.unit_price)}</td>
        <td class="r">${line.discount_amount ? money(line.discount_amount) : '-'}</td>
        <td class="r">${money(line.taxable_amount)}</td>
        ${taxCells}
        <td class="r b">${money(line.total_amount)}</td>
      </tr>`;
    })
    .join('');
}

function lineRowsThermal(invoice: CachedInvoice): string {
  if (!invoice.lines || invoice.lines.length === 0) return '';

  return invoice.lines
    .map(
      (line) => `<tr>
        <td colspan="3" class="name">${esc(line.description ?? '')}</td>
      </tr>
      <tr>
        <td>${qty(line.quantity)}${line.unit ? ' ' + esc(line.unit) : ''} x ${money(line.unit_price)}</td>
        <td class="r">${esc(line.effective_tax_rate)}%</td>
        <td class="r">${money(line.total_amount)}</td>
      </tr>`
    )
    .join('');
}

function taxSummaryRows(invoice: CachedInvoice): string {
  const rows: string[] = [
    `<tr><td>Taxable value</td><td class="r">${money(invoice.taxable_amount)}</td></tr>`,
  ];

  if (invoice.is_interstate) {
    rows.push(`<tr><td>IGST</td><td class="r">${money(invoice.igst_amount)}</td></tr>`);
  } else {
    rows.push(`<tr><td>CGST</td><td class="r">${money(invoice.cgst_amount)}</td></tr>`);
    rows.push(`<tr><td>SGST</td><td class="r">${money(invoice.sgst_amount)}</td></tr>`);
  }

  if (Number(invoice.round_off ?? 0) !== 0) {
    rows.push(`<tr><td>Round off</td><td class="r">${money(invoice.round_off)}</td></tr>`);
  }

  return rows.join('');
}

const A4_CSS = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
         font-size: 11px; color: #000; margin: 0; }
  h1 { font-size: 16px; margin: 0 0 2px; }
  .title { text-align: center; font-size: 13px; font-weight: 700;
           letter-spacing: 1px; margin: 0 0 10px; }
  .head { display: flex; justify-content: space-between; gap: 16px;
          border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 8px; }
  .parties { display: flex; gap: 16px; margin-bottom: 10px; }
  .party { flex: 1; border: 1px solid #999; padding: 6px 8px; }
  .party h3 { font-size: 10px; text-transform: uppercase; margin: 0 0 3px; color: #444; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #999; padding: 4px 5px; vertical-align: top; }
  th { background: #f0f0f0; font-size: 10px; text-align: left; }
  .r { text-align: right; }
  .c { text-align: center; }
  .b { font-weight: 700; }
  .muted { color: #666; }
  .center { text-align: center; }
  .totals { width: 46%; margin-left: auto; margin-top: 8px; }
  .grand td { font-size: 13px; font-weight: 700; background: #f0f0f0; }
  .foot { margin-top: 14px; display: flex; justify-content: space-between;
          gap: 16px; font-size: 10px; }
  .sign { margin-top: 34px; border-top: 1px solid #000; padding-top: 3px;
          width: 160px; text-align: center; }
  .note { margin-top: 8px; font-size: 10px; color: #444; }
`;

const THERMAL_CSS = `
  /* 80mm roll. Height auto so the paper cuts at the end of the content. */
  @page { size: 80mm auto; margin: 3mm; }
  * { box-sizing: border-box; }
  body { font-family: "Courier New", monospace; font-size: 11px; color: #000;
         margin: 0; width: 74mm; }
  .center { text-align: center; }
  .r { text-align: right; }
  .b { font-weight: 700; }
  h1 { font-size: 13px; margin: 0 0 2px; text-align: center; }
  .sub { text-align: center; font-size: 10px; margin-bottom: 4px; }
  hr { border: none; border-top: 1px dashed #000; margin: 5px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 1px 0; vertical-align: top; }
  .name { font-weight: 700; padding-top: 3px; }
  .grand { font-size: 13px; font-weight: 700; }
  .foot { text-align: center; font-size: 10px; margin-top: 6px; }
`;

function buildA4(
  invoice: CachedInvoice,
  seller: PrintSeller,
  customer: PrintCustomer | null
): string {
  const sellerAddress = formatAddress(seller.address);
  const customerAddress = formatAddress(customer?.address);

  // Without a seller GSTIN this is not a tax invoice. erp_create_invoice refuses to put
  // GST on such a bill, so labelling it "TAX INVOICE" would be a false declaration.
  const isTaxInvoice = Boolean(seller.gst_number);

  const taxHeaders = invoice.is_interstate
    ? '<th class="r">IGST %</th><th class="r">IGST</th>'
    : '<th class="r">CGST</th><th class="r">SGST</th>';

  return `
  <div class="head">
    <div>
      <h1>${esc(seller.business_name ?? 'Business')}</h1>
      ${sellerAddress ? `<div>${esc(sellerAddress)}</div>` : ''}
      ${seller.phone ? `<div>Phone: ${esc(seller.phone)}</div>` : ''}
      ${seller.gst_number ? `<div class="b">GSTIN: ${esc(seller.gst_number)}</div>` : ''}
    </div>
    <div class="r">
      <div><span class="muted">Invoice No</span> <span class="b">${esc(invoice.invoice_number)}</span></div>
      <div><span class="muted">Date</span> ${esc(formatDate(invoice.invoice_date))}</div>
      ${invoice.place_of_supply ? `<div><span class="muted">Place of supply</span> ${esc(invoice.place_of_supply)}</div>` : ''}
      <div><span class="muted">Supply</span> ${esc((invoice.supply_segment ?? '').toUpperCase())}</div>
    </div>
  </div>

  <div class="title">${isTaxInvoice ? 'TAX INVOICE' : 'BILL OF SUPPLY'}</div>

  <div class="parties">
    <div class="party">
      <h3>Billed to</h3>
      <div class="b">${esc(customer?.business_name ?? 'Cash / Walk-in customer')}</div>
      ${customer?.phone_number ? `<div>Phone: ${esc(customer.phone_number)}</div>` : ''}
      ${customerAddress ? `<div>${esc(customerAddress)}</div>` : ''}
      ${customer?.gst_number ? `<div>GSTIN: ${esc(customer.gst_number)}</div>` : ''}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="c">#</th>
        <th>Description</th>
        <th class="c">HSN</th>
        <th class="r">Qty</th>
        <th class="r">Rate</th>
        <th class="r">Disc</th>
        <th class="r">Taxable</th>
        ${taxHeaders}
        <th class="r">Amount</th>
      </tr>
    </thead>
    <tbody>${lineRowsA4(invoice)}</tbody>
  </table>

  <table class="totals">
    ${taxSummaryRows(invoice)}
    <tr class="grand"><td>Total</td><td class="r">${money(invoice.total_amount)}</td></tr>
    ${
      Number(invoice.paid_amount ?? 0) > 0
        ? `<tr><td>Paid</td><td class="r">${money(invoice.paid_amount)}</td></tr>
           <tr><td>Balance</td><td class="r">${money(
             Number(invoice.total_amount ?? 0) - Number(invoice.paid_amount ?? 0)
           )}</td></tr>`
        : ''
    }
  </table>

  <div class="foot">
    <div>
      <div class="muted">Status: ${esc(invoice.status)}</div>
      ${invoice.device_id ? `<div class="muted">Counter: ${esc(invoice.device_id)}</div>` : ''}
    </div>
    <div>
      <div class="r muted">For ${esc(seller.business_name ?? '')}</div>
      <div class="sign">Authorised signatory</div>
    </div>
  </div>

  ${
    !isTaxInvoice
      ? `<div class="note">No GST charged: the supplier is not registered under GST.</div>`
      : ''
  }`;
}

function buildThermal(
  invoice: CachedInvoice,
  seller: PrintSeller,
  customer: PrintCustomer | null
): string {
  return `
  <h1>${esc(seller.business_name ?? 'Business')}</h1>
  ${seller.gst_number ? `<div class="sub">GSTIN: ${esc(seller.gst_number)}</div>` : ''}
  ${seller.phone ? `<div class="sub">Ph: ${esc(seller.phone)}</div>` : ''}
  <hr />
  <table>
    <tr><td>Bill</td><td class="r b">${esc(invoice.invoice_number)}</td></tr>
    <tr><td>Date</td><td class="r">${esc(formatDate(invoice.invoice_date))}</td></tr>
    ${
      customer?.business_name
        ? `<tr><td>Customer</td><td class="r">${esc(customer.business_name)}</td></tr>`
        : ''
    }
  </table>
  <hr />
  <table>${lineRowsThermal(invoice)}</table>
  <hr />
  <table>
    ${taxSummaryRows(invoice)}
    <tr class="grand"><td>TOTAL</td><td class="r">${money(invoice.total_amount)}</td></tr>
    ${
      Number(invoice.paid_amount ?? 0) > 0
        ? `<tr><td>Paid</td><td class="r">${money(invoice.paid_amount)}</td></tr>`
        : ''
    }
  </table>
  <hr />
  <div class="foot">Thank you, please visit again</div>`;
}

/**
 * A complete, standalone HTML document for this invoice.
 *
 * Exported separately from printInvoice so it can be asserted on in tests without a
 * browser, and reused if you later want to email or archive the same markup.
 */
export function buildInvoiceHtml(
  invoice: CachedInvoice,
  seller: PrintSeller,
  customer: PrintCustomer | null = null,
  format: InvoicePrintFormat = 'a4'
): string {
  const body =
    format === 'thermal'
      ? buildThermal(invoice, seller, customer)
      : buildA4(invoice, seller, customer);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(invoice.invoice_number)}</title>
<style>${format === 'thermal' ? THERMAL_CSS : A4_CSS}</style>
</head>
<body>${body}</body>
</html>`;
}

/**
 * Open the invoice in a detached window and trigger the print dialog.
 *
 * Uses document.write into about:blank rather than a blob or data URL: those are treated
 * as a separate origin in some browsers, which blocks the scripted print() call.
 *
 * Returns false when the window could not be opened, which in practice means a popup
 * blocker. Callers should surface that rather than leaving the operator wondering why
 * nothing printed.
 */
export function printInvoice(
  invoice: CachedInvoice,
  seller: PrintSeller,
  customer: PrintCustomer | null = null,
  format: InvoicePrintFormat = 'a4'
): boolean {
  if (typeof window === 'undefined') return false;

  const width = format === 'thermal' ? 380 : 900;
  const win = window.open('', '_blank', `width=${width},height=700`);
  if (!win) return false;

  win.document.write(buildInvoiceHtml(invoice, seller, customer, format));
  win.document.close();

  // Wait for layout before printing, otherwise Safari and some Chrome versions print a
  // blank page. focus() first so the dialog is not raised behind the app window.
  win.onload = () => {
    win.focus();
    win.print();
  };

  // onload can have fired already for a synchronously written document, so schedule a
  // fallback. print() twice is harmless — the second call is a no-op while the dialog
  // is open.
  setTimeout(() => {
    try {
      win.focus();
      win.print();
    } catch {
      // Window closed by the operator before the timer ran.
    }
  }, 250);

  return true;
}
