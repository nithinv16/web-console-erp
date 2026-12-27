/**
 * HTML renderer for the render model: browser print (A4, A5, thermal 80/58 mm), the
 * design preview and "Save as PDF" from the print dialog. Long names wrap, amounts never
 * wrap or clip, and the table header repeats on every printed page.
 */
import { esc } from '@/lib/services/invoice-print';
import { isRoll } from './design';
import { dateText, money, qtyText, type RenderModel } from './model';

const FONT_STACK = "'Noto Sans', 'Noto Sans Malayalam', 'Noto Sans Devanagari', 'Noto Sans Tamil', 'Nirmala UI', 'Segoe UI', Roboto, Arial, sans-serif";

function css(m: RenderModel): string {
  const roll = isRoll(m.paper);
  const base = { a4: 11, a5: 9.5, thermal80: 11, thermal58: 9.5 }[m.paper];
  const scale = { small: 0.9, normal: 1, large: 1.12 }[m.design.font_scale];
  const fs = Math.round(base * scale * 10) / 10;
  const page = { a4: 'A4', a5: 'A5', thermal80: '80mm auto', thermal58: '58mm auto' }[m.paper];
  const margin = roll ? '3mm' : m.paper === 'a5' ? '8mm' : '12mm';
  const width = m.paper === 'thermal80' ? '74mm' : m.paper === 'thermal58' ? '52mm' : 'auto';
  const a = m.design.accent;
  return `
  @page { size: ${page}; margin: ${margin}; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: ${FONT_STACK}; font-size: ${fs}px; color: #111; line-height: 1.35; width: ${width}; margin: 0 auto;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  @media screen { body { padding: ${roll ? '6px' : '16px'}; ${roll ? '' : 'max-width: 210mm;'} } }
  .r { text-align: right; } .c { text-align: center; } .b { font-weight: 700; } .muted { color: #555; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .head { display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; padding: ${roll ? '0' : '10px 12px'};
          ${!roll && m.design.header_style === 'band' ? `background: ${a}; color: #fff;` : `border-bottom: 2px solid ${a};`} }
  .head .muted { color: ${!roll && m.design.header_style === 'band' ? 'rgba(255,255,255,.85)' : '#555'}; }
  .head h1 { margin: 0 0 2px; font-size: ${Math.round(fs * (roll ? 1.35 : 1.7))}px; }
  .logo { max-height: ${roll ? 34 : 56}px; max-width: ${roll ? 120 : 160}px; object-fit: contain; ${!roll && m.design.header_style === 'band' ? 'background:#fff;padding:3px;border-radius:3px;' : ''} }
  .title { text-align: center; font-weight: 700; letter-spacing: .04em; margin: 8px 0; font-size: ${Math.round(fs * 1.15)}px; color: ${roll ? '#111' : a}; }
  .meta { display: grid; grid-template-columns: ${roll ? '1fr' : '1fr 1fr'}; gap: 8px; margin-bottom: 8px; }
  .box { border: 1px solid #ddd; border-radius: 4px; padding: 6px 8px; }
  .box h3 { margin: 0 0 3px; font-size: ${fs}px; color: ${a}; text-transform: uppercase; letter-spacing: .03em; }
  table.lines { width: 100%; border-collapse: collapse; }
  table.lines thead { display: table-header-group; }
  table.lines th { background: ${roll ? 'transparent' : a}; color: ${roll ? '#111' : '#fff'}; font-weight: 700; padding: 4px 5px; text-align: left; ${roll ? 'border-bottom: 1px dashed #000;' : ''} }
  table.lines td { padding: 4px 5px; border-bottom: 1px solid #e5e5e5; vertical-align: top; }
  table.lines tr { page-break-inside: avoid; break-inside: avoid; }
  td.desc { word-break: break-word; overflow-wrap: anywhere; }
  .sub { font-size: ${Math.round(fs * 0.85 * 10) / 10}px; color: #555; }
  .totals { margin-top: 8px; display: flex; justify-content: flex-end; }
  .totals table { border-collapse: collapse; min-width: ${roll ? '100%' : '46%'}; }
  .totals td { padding: 2px 5px; }
  .grand td { border-top: 2px solid ${roll ? '#000' : a}; font-weight: 700; font-size: ${Math.round(fs * 1.15)}px; padding-top: 4px; }
  .taxsum { width: 100%; border-collapse: collapse; margin-top: 8px; }
  .taxsum th, .taxsum td { border: 1px solid #ddd; padding: 3px 5px; }
  .taxsum th { background: #f4f4f4; }
  .words { margin-top: 6px; }
  .foot { display: grid; grid-template-columns: ${roll ? '1fr' : '1fr 1fr'}; gap: 10px; margin-top: 12px; page-break-inside: avoid; break-inside: avoid; }
  .sign { margin-top: 34px; border-top: 1px solid #999; padding-top: 3px; text-align: center; }
  .note { margin-top: 8px; font-size: ${Math.round(fs * 0.9 * 10) / 10}px; color: #555; }
  hr.dash { border: none; border-top: 1px dashed #000; margin: 5px 0; }
  pre.wrap { white-space: pre-wrap; font: inherit; margin: 0; }
  `;
}

function headerHtml(m: RenderModel): string {
  const L = m.labels;
  const logo = m.design.show.logo && m.design.logo ? `<img class="logo" src="${esc(m.design.logo)}" alt="" />` : '';
  const seller = `
    <div>
      <h1>${esc(m.seller.name || 'Business')}</h1>
      ${m.seller.address ? `<div class="muted">${esc(m.seller.address)}</div>` : ''}
      ${m.seller.phone ? `<div class="muted">${esc(L.phone)}: ${esc(m.seller.phone)}</div>` : ''}
      ${m.seller.gstin ? `<div class="b">GSTIN: ${esc(m.seller.gstin)}</div>` : ''}
    </div>`;
  const docBlock = `
    <div class="r">
      <div><span class="muted">${esc(m.numberLabel)}</span> <span class="b">${esc(m.doc.number)}</span></div>
      <div><span class="muted">${esc(L.date)}</span> ${esc(dateText(m.doc.date))}</div>
      ${m.doc.due_date ? `<div><span class="muted">${esc(L.dueDate)}</span> ${esc(dateText(m.doc.due_date))}</div>` : ''}
      ${m.doc.place_of_supply ? `<div><span class="muted">${esc(L.placeOfSupply)}</span> ${esc(m.doc.place_of_supply)}</div>` : ''}
      ${m.doc.original_number ? `<div><span class="muted">${esc(L.againstInvoice)}</span> ${esc(m.doc.original_number)}</div>` : ''}
    </div>`;
  const left = m.design.logo_position === 'left' ? `<div style="display:flex;gap:10px;align-items:flex-start">${logo}${seller}</div>` : seller;
  const right = m.design.logo_position === 'right' ? `<div style="display:flex;gap:10px;align-items:flex-start">${docBlock}${logo}</div>` : docBlock;
  return `<div class="head">${left}${right}</div>`;
}

function buyerHtml(m: RenderModel): string {
  const L = m.labels;
  const b = m.buyer;
  return `<div class="box"><h3>${esc(L.billedTo)}</h3>
    <div class="b">${esc(b.name || L.walkIn)}</div>
    ${b.phone ? `<div>${esc(L.phone)}: ${esc(b.phone)}</div>` : ''}
    ${m.design.show.customer_address && b.address ? `<div>${esc(b.address)}</div>` : ''}
    ${m.design.show.customer_gstin && b.gstin ? `<div>GSTIN: ${esc(b.gstin)}</div>` : ''}
  </div>`;
}

function linesA4(m: RenderModel): string {
  const L = m.labels;
  const c = m.columns;
  const taxHead = c.lineTax ? (m.doc.is_interstate ? '<th class="num">IGST</th>' : '<th class="num">CGST</th><th class="num">SGST</th>') : '';
  const rows = m.lines.map((l, i) => `
    <tr>
      <td class="c">${i + 1}</td>
      <td class="desc">${esc(l.description)}${l.free ? ' <span class="sub">(free)</span>' : ''}${c.batch && l.batch ? `<div class="sub">${esc(L.batch)} ${esc(l.batch)}</div>` : ''}</td>
      ${c.hsn ? `<td class="c">${esc(l.hsn || '')}</td>` : ''}
      <td class="num">${esc(qtyText(l.quantity))}${l.unit ? ` <span class="sub">${esc(l.unit)}</span>` : ''}</td>
      <td class="num">${money(l.rate)}</td>
      ${c.discount ? `<td class="num">${l.discount_amount ? money(l.discount_amount) : ''}</td>` : ''}
      <td class="num">${money(l.taxable)}</td>
      ${c.lineTax ? (m.doc.is_interstate
    ? `<td class="num">${money(l.igst)}<div class="sub">${l.tax_rate}%</div></td>`
    : `<td class="num">${money(l.cgst)}<div class="sub">${l.tax_rate / 2}%</div></td><td class="num">${money(l.sgst)}<div class="sub">${l.tax_rate / 2}%</div></td>`) : ''}
      <td class="num b">${money(l.total)}</td>
    </tr>`).join('');
  return `<table class="lines"><thead><tr>
      <th class="c">#</th><th>${esc(L.item)}</th>${c.hsn ? '<th class="c">HSN</th>' : ''}<th class="num">${esc(L.qty)}</th>
      <th class="num">${esc(L.rate)}</th>${c.discount ? `<th class="num">${esc(L.discount)}</th>` : ''}<th class="num">${esc(L.taxable)}</th>${taxHead}
      <th class="num">${esc(L.amount)}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function linesRoll(m: RenderModel): string {
  const L = m.labels;
  const rows = m.lines.map((l) => `
    <tr><td colspan="3" class="desc b">${esc(l.description)}${l.free ? ' (free)' : ''}${m.columns.hsn && l.hsn ? ` <span class="sub">HSN ${esc(l.hsn)}</span>` : ''}</td></tr>
    <tr><td>${esc(qtyText(l.quantity))} × ${money(l.rate)}${l.discount_amount && m.columns.discount ? ` <span class="sub">-${money(l.discount_amount)}</span>` : ''}</td>
        <td class="sub">${m.isTaxInvoice ? `GST ${l.tax_rate}%` : ''}</td><td class="num b">${money(l.total)}</td></tr>`).join('');
  return `<hr class="dash" /><table class="lines" style="border:none"><thead><tr><th>${esc(L.item)}</th><th></th><th class="num">${esc(L.amount)}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function totalsHtml(m: RenderModel): string {
  const L = m.labels;
  const T = m.doc.totals;
  const ab = (n: number) => Math.abs(Number(n) || 0);
  const rows: string[] = [`<tr><td>${esc(L.taxable)}</td><td class="num">${money(ab(T.taxable))}</td></tr>`];
  if (m.isTaxInvoice) {
    if (ab(T.igst)) rows.push(`<tr><td>IGST</td><td class="num">${money(ab(T.igst))}</td></tr>`);
    if (ab(T.cgst)) rows.push(`<tr><td>CGST</td><td class="num">${money(ab(T.cgst))}</td></tr>`);
    if (ab(T.sgst)) rows.push(`<tr><td>SGST</td><td class="num">${money(ab(T.sgst))}</td></tr>`);
    if (ab(T.cess)) rows.push(`<tr><td>Cess</td><td class="num">${money(ab(T.cess))}</td></tr>`);
  }
  if (ab(T.round_off) >= 0.005) rows.push(`<tr><td>${esc(L.roundOff)}</td><td class="num">${T.round_off < 0 && m.doc.kind === 'invoice' ? '−' : ''}${money(ab(T.round_off))}</td></tr>`);
  rows.push(`<tr class="grand"><td>${esc(L.total)}</td><td class="num">${money(ab(T.total))}</td></tr>`);
  if (m.design.show.balance && m.doc.kind === 'invoice' && ab(T.paid) > 0) {
    rows.push(`<tr><td>${esc(L.paid)}</td><td class="num">${money(ab(T.paid))}</td></tr>`);
    rows.push(`<tr><td class="b">${esc(L.balance)}</td><td class="num b">${money(m.balance)}</td></tr>`);
  }
  return `<div class="totals"><table>${rows.join('')}</table></div>`;
}

function taxSummaryHtml(m: RenderModel): string {
  if (!m.isTaxInvoice || isRoll(m.paper) || m.taxRows.length === 0) return '';
  const inter = m.doc.is_interstate;
  return `<table class="taxsum"><thead><tr><th>${esc(m.labels.taxSummary)}</th><th class="num">${esc(m.labels.taxable)}</th>
    ${inter ? '<th class="num">IGST</th>' : '<th class="num">CGST</th><th class="num">SGST</th>'}</tr></thead><tbody>
    ${m.taxRows.map((t) => `<tr><td>GST ${t.rate}%</td><td class="num">${money(t.taxable)}</td>${inter ? `<td class="num">${money(t.igst)}</td>` : `<td class="num">${money(t.cgst)}</td><td class="num">${money(t.sgst)}</td>`}</tr>`).join('')}
  </tbody></table>`;
}

function footHtml(m: RenderModel): string {
  const L = m.labels;
  const pay = m.payment.length ? `<div class="box"><h3>${esc(L.bankDetails)}</h3>${m.payment.map((p) => `<div>${esc(p.label)}: <span class="b">${esc(p.value)}</span></div>`).join('')}</div>` : '';
  const terms = m.terms ? `<div class="box"><h3>${esc(L.terms)}</h3><pre class="wrap">${esc(m.terms)}</pre></div>` : '';
  const notes = m.design.show.notes && m.doc.notes ? `<div class="note">${esc(L.notes)}: ${esc(m.doc.notes)}</div>` : '';
  const sign = m.design.show.signature && !isRoll(m.paper)
    ? `<div><div class="r muted">${esc(L.forSeller(m.seller.name || ''))}</div><div class="sign">${esc(L.signatory)}</div></div>` : '';
  return `${m.amountInWords ? `<div class="words"><span class="muted">${esc(L.amountInWords)}:</span> <span class="b">${esc(m.amountInWords)}</span></div>` : ''}
    <div class="foot">${pay || terms ? `<div style="display:flex;flex-direction:column;gap:8px">${pay}${terms}</div>` : '<div></div>'}${sign}</div>
    ${notes}
    ${!m.isTaxInvoice && m.doc.kind === 'invoice' ? `<div class="note">${esc(L.notRegistered)}</div>` : ''}
    ${m.footer ? `<div class="note c">${esc(m.footer)}</div>` : isRoll(m.paper) ? `<div class="note c">${esc(L.thankYou)}</div>` : ''}
    ${m.doc.device_id ? `<div class="note">Counter ${esc(m.doc.device_id)}</div>` : ''}`;
}

/** The bill body (no <html>), for an iframe preview or a full document. */
export function renderInvoiceBody(m: RenderModel): string {
  const title = `<div class="title">${esc(m.title)}${m.titleEn ? ` / ${esc(m.titleEn)}` : ''}</div>`;
  if (isRoll(m.paper)) {
    return `${headerHtml(m)}${title}${buyerHtml(m)}${linesRoll(m)}<hr class="dash" />${totalsHtml(m)}<hr class="dash" />${footHtml(m)}`;
  }
  return `${headerHtml(m)}${title}<div class="meta">${buyerHtml(m)}</div>${linesA4(m)}${totalsHtml(m)}${taxSummaryHtml(m)}${footHtml(m)}`;
}

export function renderInvoiceHtml(m: RenderModel, opts: { autoPrint?: boolean } = {}): string {
  return `<!DOCTYPE html><html lang="${m.design.language}"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(m.doc.number)}</title><style>${css(m)}</style></head>
<body>${renderInvoiceBody(m)}${opts.autoPrint ? '<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},150)}</script>' : ''}</body></html>`;
}

/** Open a bill in a new window and print it. Returns false when a pop-up blocker stopped it. */
export function printRenderModel(m: RenderModel): boolean {
  if (typeof window === 'undefined') return false;
  const win = window.open('', '_blank', `width=${isRoll(m.paper) ? 380 : 900},height=760`);
  if (!win) return false;
  win.document.write(renderInvoiceHtml(m, { autoPrint: true }));
  win.document.close();
  return true;
}
