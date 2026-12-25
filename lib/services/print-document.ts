/**
 * Printable view for quotations and purchase orders (browser print / Save as PDF).
 * Every value is HTML-escaped: names, descriptions and notes are user input.
 */
const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const money = (n: unknown) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export interface PrintableDocument {
  title: string; // "Quotation" / "Purchase Order"
  number: string;
  date: string;
  extraDates?: Array<[string, string | null | undefined]>;
  seller: { name?: string | null; gstin?: string | null; address?: string | null; phone?: string | null };
  partyLabel: string; // "Bill to" / "Supplier"
  party: { name?: string | null; phone?: string | null; gstin?: string | null } | null;
  lines: Array<{ description: string; quantity: number; unit?: string | null; unit_price: number; discount_percentage?: number; tax_rate?: number; total_amount: number }>;
  totals: { subtotal?: number; discount?: number; tax?: number; total: number };
  notes?: string | null;
  terms?: string | null;
  footer?: string | null;
}

export function printDocument(doc: PrintableDocument): boolean {
  const rows = doc.lines
    .map(
      (l, i) => `<tr><td>${i + 1}</td><td>${esc(l.description)}</td><td class="r">${esc(l.quantity)} ${esc(l.unit || '')}</td>
        <td class="r">${money(l.unit_price)}</td><td class="r">${esc(l.discount_percentage || 0)}%</td>
        <td class="r">${esc(l.tax_rate || 0)}%</td><td class="r">${money(l.total_amount)}</td></tr>`
    )
    .join('');
  const dates = [[ 'Date', doc.date ], ...(doc.extraDates || [])]
    .filter(([, v]) => v)
    .map(([k, v]) => `<div>${esc(k)}: <b>${esc(v)}</b></div>`)
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(doc.title)} ${esc(doc.number)}</title>
<style>body{font-family:system-ui,sans-serif;margin:32px;color:#111}h1{margin:0 0 4px;font-size:22px}
table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}th,td{border:1px solid #ccc;padding:6px}
th{background:#f4f4f4;text-align:left}.r{text-align:right}.top{display:flex;justify-content:space-between;gap:24px}
.muted{color:#555;font-size:13px}.tot{margin-top:12px;text-align:right;font-size:14px}.tot b{font-size:16px}
@media print{button{display:none}}</style></head><body>
<div class="top"><div><h1>${esc(doc.seller.name || '')}</h1>
<div class="muted">${esc(doc.seller.address || '')}</div>
${doc.seller.gstin ? `<div class="muted">GSTIN: ${esc(doc.seller.gstin)}</div>` : ''}
${doc.seller.phone ? `<div class="muted">Phone: ${esc(doc.seller.phone)}</div>` : ''}</div>
<div style="text-align:right"><h1>${esc(doc.title)}</h1><div>No: <b>${esc(doc.number)}</b></div>${dates}</div></div>
<div style="margin-top:16px"><div class="muted">${esc(doc.partyLabel)}</div><b>${esc(doc.party?.name || '—')}</b>
${doc.party?.phone ? `<div class="muted">${esc(doc.party.phone)}</div>` : ''}
${doc.party?.gstin ? `<div class="muted">GSTIN: ${esc(doc.party.gstin)}</div>` : ''}</div>
<table><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Disc</th><th class="r">GST</th><th class="r">Amount</th></tr></thead>
<tbody>${rows}</tbody></table>
<div class="tot">${doc.totals.subtotal != null ? `<div>Subtotal: ${money(doc.totals.subtotal)}</div>` : ''}
${doc.totals.discount ? `<div>Discount: ${money(doc.totals.discount)}</div>` : ''}
${doc.totals.tax != null ? `<div>GST: ${money(doc.totals.tax)}</div>` : ''}<div>Total: <b>${money(doc.totals.total)}</b></div></div>
${doc.notes ? `<p class="muted"><b>Notes:</b> ${esc(doc.notes)}</p>` : ''}
${doc.terms ? `<p class="muted"><b>Terms:</b> ${esc(doc.terms)}</p>` : ''}
${doc.footer ? `<p class="muted">${esc(doc.footer)}</p>` : ''}
<button onclick="window.print()">Print</button></body></html>`;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  return true;
}

/** A payment receipt (browser print / Save as PDF). */
export function printReceipt(r: {
  number: string; date: string; amount: number; method: string; reference?: string | null;
  invoiceNumber?: string | null; partyName?: string | null;
  seller: { name?: string | null; gstin?: string | null; address?: string | null; phone?: string | null };
  /** One receipt across several bills: what went to each and what is still due on it. */
  allocations?: { invoiceNumber: string; amount: number; balanceAfter?: number | null }[];
  /** Printed when the receipt was reversed (e.g. a bounced cheque). */
  reversed?: string | null;
}): boolean {
  const parts = r.allocations && r.allocations.length
    ? `<h3 style="margin-top:20px">Applied to</h3><table><tr><td><b>Invoice</b></td><td class="r">Paid</td><td class="r">Still due</td></tr>${
        r.allocations.map((a) => `<tr><td>${esc(a.invoiceNumber)}</td><td class="r">${money(a.amount)}</td><td class="r">${a.balanceAfter == null ? '' : money(a.balanceAfter)}</td></tr>`).join('')}</table>`
    : '';
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(r.number)}</title>
<style>body{font-family:system-ui,sans-serif;margin:32px;color:#111;max-width:640px}h1{margin:0 0 4px;font-size:22px}
.muted{color:#555;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:20px;font-size:14px}
td{border-bottom:1px solid #ddd;padding:8px 4px}td.r{text-align:right;font-weight:600}.amt{font-size:22px}
@media print{button{display:none}}</style></head><body>
<h1>${esc(r.seller.name || '')}</h1><div class="muted">${esc(r.seller.address || '')}</div>
${r.seller.gstin ? `<div class="muted">GSTIN: ${esc(r.seller.gstin)}</div>` : ''}
${r.seller.phone ? `<div class="muted">Phone: ${esc(r.seller.phone)}</div>` : ''}
<h2 style="margin-top:24px">Payment receipt</h2>
<table>
<tr><td>Receipt no.</td><td class="r">${esc(r.number)}</td></tr>
<tr><td>Date</td><td class="r">${esc(r.date)}</td></tr>
<tr><td>Received from</td><td class="r">${esc(r.partyName || 'Walk-in customer')}</td></tr>
${r.invoiceNumber ? `<tr><td>Against invoice</td><td class="r">${esc(r.invoiceNumber)}</td></tr>` : ''}
<tr><td>Mode</td><td class="r">${esc(r.method)}${r.reference ? ` · ${esc(r.reference)}` : ''}</td></tr>
<tr><td>Amount received</td><td class="r amt">${money(r.amount)}</td></tr>
</table>
${parts}
${r.reversed ? `<p style="color:#b00;font-weight:700;margin-top:16px">REVERSED: ${esc(r.reversed)}</p>` : ''}
<p class="muted" style="margin-top:32px">This is a computer-generated receipt.</p>
<button onclick="window.print()">Print</button></body></html>`;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  return true;
}

/** Seller block for printing, from AuthContext sellerDetails. */
export function sellerBlock(sellerDetails: any, phone?: string | null) {
  const a = sellerDetails?.address;
  const address =
    a && typeof a === 'object'
      ? [a.street, a.city, a.state, a.pincode].map((x: unknown) => String(x ?? '').trim()).filter(Boolean).join(', ')
      : (typeof a === 'string' ? a : sellerDetails?.location_address) || '';
  return { name: sellerDetails?.business_name, gstin: sellerDetails?.gst_number, address, phone };
}

/**
 * Today's date as YYYY-MM-DD in the user's local time zone. toISOString() is UTC, which
 * in India is still "yesterday" until 05:30, so forms defaulted to the wrong date.
 */
export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
