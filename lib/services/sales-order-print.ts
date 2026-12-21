/**
 * Sales-order printing.
 *
 * Builds a SELF-CONTAINED A4 HTML document (inline CSS, no external fonts, images or
 * network) and prints it from a detached window, mirroring lib/services/invoice-print.ts.
 * A separate window is used rather than @media print so the document owns its own @page
 * size and margins instead of fighting the app layout and the global print CSS.
 *
 * A sales order is a PRE-INVOICE document: it shows an indicative order value, not a GST
 * tax invoice, so there is no CGST/SGST/IGST split here — the tax invoice raised later
 * from the order is the GST document.
 *
 * SECURITY: every interpolated value goes through esc() because this assembles an HTML
 * document from user-controlled data (business names, addresses, notes, line text).
 */

export interface PrintSalesOrderSeller {
  business_name?: string | null;
  gst_number?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: Record<string, any> | string | null;
}

/** The shape returned by fetchSalesOrderById: header + joined customer + sales_order_items. */
export interface PrintableSalesOrder {
  id: string;
  so_number?: string | null;
  reference_number?: string | null;
  status?: string | null;
  order_date?: string | null;
  delivery_date?: string | null;
  subtotal?: number | null;
  discount_amount?: number | null;
  tax_amount?: number | null;
  total_amount?: number | null;
  notes?: string | null;
  customer?: {
    business_name?: string | null;
    phone_number?: string | null;
    gst_number?: string | null;
    email?: string | null;
    address?: Record<string, any> | string | null;
  } | null;
  sales_order_items?: Array<{
    description?: string | null;
    hsn_code?: string | null;
    unit?: string | null;
    quantity?: number | null;
    unit_price?: number | null;
    discount_amount?: number | null;
    tax_rate?: number | null;
    tax_amount?: number | null;
    total_amount?: number | null;
    sort_order?: number | null;
  }> | null;
}

function esc(value: unknown): string {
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

function formatAddress(address?: Record<string, any> | string | null): string {
  if (!address) return '';
  if (typeof address === 'string') {
    const trimmed = address.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object') return formatAddress(parsed);
      } catch {
        /* not JSON */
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
    .filter((p) => p !== null && p !== undefined && String(p).trim() !== '')
    .join(', ');
}

const CSS = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
         font-size: 11px; color: #000; margin: 0; }
  h1 { font-size: 16px; margin: 0 0 2px; }
  .title { text-align: center; font-size: 13px; font-weight: 700;
           letter-spacing: 1px; margin: 0 0 10px; }
  .head { display: flex; justify-content: space-between; gap: 16px;
          border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 8px; }
  .meta { text-align: right; font-size: 10px; }
  .meta div { margin-bottom: 2px; }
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
  .note { margin-top: 10px; font-size: 10px; color: #444; white-space: pre-wrap; }
  .foot { margin-top: 16px; font-size: 10px; color: #444; }
  .sign { margin-top: 34px; border-top: 1px solid #000; padding-top: 3px;
          width: 160px; margin-left: auto; text-align: center; }
`;

function lineRows(order: PrintableSalesOrder): string {
  const items = (order.sales_order_items ?? [])
    .slice()
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));

  if (items.length === 0) {
    return `<tr><td colspan="8" class="muted center">No line items on this order.</td></tr>`;
  }

  return items
    .map(
      (line, index) => `<tr>
        <td class="c">${index + 1}</td>
        <td>${esc(line.description ?? '')}</td>
        <td class="c">${esc(line.hsn_code ?? '')}</td>
        <td class="r">${qty(line.quantity)}${line.unit ? ' ' + esc(line.unit) : ''}</td>
        <td class="r">${money(line.unit_price)}</td>
        <td class="r">${line.discount_amount ? money(line.discount_amount) : '-'}</td>
        <td class="r">${line.tax_amount ? money(line.tax_amount) : '-'}</td>
        <td class="r b">${money(line.total_amount)}</td>
      </tr>`
    )
    .join('');
}

/** Assemble the full HTML document for a sales order. */
export function buildSalesOrderHtml(
  order: PrintableSalesOrder,
  seller: PrintSalesOrderSeller
): string {
  const sellerAddress = formatAddress(seller.address);
  const customer = order.customer ?? null;
  const customerAddress = formatAddress(customer?.address);

  const totalsRows: string[] = [
    `<tr><td>Subtotal</td><td class="r">${money(order.subtotal)}</td></tr>`,
  ];
  if (Number(order.discount_amount ?? 0) !== 0) {
    totalsRows.push(`<tr><td>Discount</td><td class="r">${money(order.discount_amount)}</td></tr>`);
  }
  if (Number(order.tax_amount ?? 0) !== 0) {
    totalsRows.push(`<tr><td>Tax (indicative)</td><td class="r">${money(order.tax_amount)}</td></tr>`);
  }
  totalsRows.push(
    `<tr class="grand"><td>Total</td><td class="r">₹ ${money(order.total_amount)}</td></tr>`
  );

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Sales Order ${esc(order.so_number ?? '')}</title>
  <style>${CSS}</style>
</head>
<body>
  <div class="head">
    <div>
      <h1>${esc(seller.business_name ?? 'Sales Order')}</h1>
      ${sellerAddress ? `<div class="muted">${esc(sellerAddress)}</div>` : ''}
      ${seller.gst_number ? `<div class="muted">GSTIN: ${esc(seller.gst_number)}</div>` : ''}
      ${seller.phone ? `<div class="muted">${esc(seller.phone)}</div>` : ''}
    </div>
    <div class="meta">
      <div class="b">SALES ORDER</div>
      <div>No: ${esc(order.so_number ?? '')}</div>
      ${order.reference_number ? `<div>Ref: ${esc(order.reference_number)}</div>` : ''}
      <div>Date: ${esc(formatDate(order.order_date))}</div>
      ${order.delivery_date ? `<div>Delivery: ${esc(formatDate(order.delivery_date))}</div>` : ''}
      ${order.status ? `<div>Status: ${esc(order.status)}</div>` : ''}
    </div>
  </div>

  <div class="parties">
    <div class="party">
      <h3>Customer</h3>
      <div class="b">${esc(customer?.business_name ?? 'Walk-in customer')}</div>
      ${customer?.phone_number ? `<div>${esc(customer.phone_number)}</div>` : ''}
      ${customerAddress ? `<div>${esc(customerAddress)}</div>` : ''}
      ${customer?.gst_number ? `<div>GSTIN: ${esc(customer.gst_number)}</div>` : ''}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="c">#</th>
        <th>Item</th>
        <th class="c">HSN</th>
        <th class="r">Qty</th>
        <th class="r">Rate</th>
        <th class="r">Disc</th>
        <th class="r">Tax</th>
        <th class="r">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${lineRows(order)}
    </tbody>
  </table>

  <table class="totals">
    ${totalsRows.join('')}
  </table>

  ${order.notes ? `<div class="note"><b>Notes:</b>\n${esc(order.notes)}</div>` : ''}

  <div class="foot">
    This is a sales order, not a tax invoice. Amounts are indicative; GST is charged on the tax invoice.
  </div>
  <div class="sign">Authorised signatory</div>

  <script>
    window.onload = function () {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`;
}

/**
 * Open the sales order in a detached window and trigger the print dialog.
 *
 * document.write into about:blank (not a blob/data URL) so the scripted print() call is
 * not blocked as cross-origin. Returns false if the popup was blocked.
 */
export function printSalesOrder(
  order: PrintableSalesOrder,
  seller: PrintSalesOrderSeller
): boolean {
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return false;

  win.document.write(buildSalesOrderHtml(order, seller));
  win.document.close();
  return true;
}
