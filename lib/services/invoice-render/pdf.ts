/**
 * PDF renderer for the render model (server only). Same content as the HTML renderer:
 * A4 / A5 with page breaks and a repeated table header, thermal 80 / 58 mm as one long
 * page. Text is split into script runs so English, Malayalam, Hindi and Tamil in one
 * product name each get a font that has their glyphs (embedded Noto fonts).
 */
import PDFDocument from 'pdfkit';
import { registerPdfFonts } from '@/lib/services/pdf/fonts';
import { isRoll, type Paper } from './design';
import { dateText, money, qtyText, type RenderModel } from './model';
import fs from 'fs';
import path from 'path';

type Script = 'base' | 'ml' | 'hi' | 'ta';
const SCRIPT_FILES: Record<Exclude<Script, 'base'>, [string, string]> = {
  ml: ['NotoSansMalayalam-Regular.ttf', 'NotoSansMalayalam-Bold.ttf'],
  hi: ['NotoSansDevanagari-Regular.ttf', 'NotoSansDevanagari-Bold.ttf'],
  ta: ['NotoSansTamil-Regular.ttf', 'NotoSansTamil-Bold.ttf'],
};

function fontPath(file: string): string | null {
  for (const p of [path.join(process.cwd(), 'assets/fonts', file), path.join(process.cwd(), '.next/server/assets/fonts', file),
    path.join(__dirname, '../../../assets/fonts', file)]) {
    try { if (fs.existsSync(p)) return p; } catch { /* next */ }
  }
  return null;
}

/** Which script a character belongs to (null = neutral: spaces, digits, punctuation, joiners). */
function scriptOf(cp: number): Script | null {
  if (cp >= 0x0d00 && cp <= 0x0d7f) return 'ml';
  if ((cp >= 0x0900 && cp <= 0x097f) || (cp >= 0xa8e0 && cp <= 0xa8ff)) return 'hi';
  if (cp >= 0x0b80 && cp <= 0x0bff) return 'ta';
  if (cp === 0x200c || cp === 0x200d || cp === 0x20b9 || cp <= 0x40 || (cp >= 0x5b && cp <= 0x60) || (cp >= 0x7b && cp <= 0xbf) || (cp >= 0x2000 && cp <= 0x206f)) return null;
  return 'base';
}

/** Split text into runs of one script; neutral characters stay with the run before them. */
export function scriptRuns(text: string): { script: Script; text: string }[] {
  const runs: { script: Script; text: string }[] = [];
  for (const ch of Array.from(text)) {
    const s = scriptOf(ch.codePointAt(0) || 0);
    const last = runs[runs.length - 1];
    if (!last) runs.push({ script: s || 'base', text: ch });
    else if (s === null || s === last.script) last.text += ch;
    else runs.push({ script: s, text: ch });
  }
  // A leading neutral run takes the script of what follows it.
  if (runs.length > 1 && runs[0].script === 'base' && !/[A-Za-z\u00c0-\u024f]/.test(runs[0].text)) {
    runs[1].text = runs[0].text + runs[1].text;
    runs.shift();
  }
  return runs;
}

interface Fonts { regular: string; bold: string; script: Partial<Record<Script, [string, string]>> }

function registerFonts(doc: PDFKit.PDFDocument): Fonts {
  const base = registerPdfFonts(doc);
  const script: Fonts['script'] = {};
  for (const [s, [reg, bold]] of Object.entries(SCRIPT_FILES) as [Exclude<Script, 'base'>, [string, string]][]) {
    const pr = fontPath(reg);
    const pb = fontPath(bold);
    if (!pr) continue;
    try {
      doc.registerFont(`S-${s}`, pr);
      doc.registerFont(`S-${s}-b`, pb || pr);
      script[s] = [`S-${s}`, `S-${s}-b`];
    } catch { /* leave the script on the base font */ }
  }
  return { regular: base.regular, bold: base.bold, script };
}

const hex = (h: string) => h;

export interface PdfOptions { /** Page numbers "Page 1 of 2" on A4/A5. */ pageNumbers?: boolean }

const PAGE: Record<Paper, [number, number]> = {
  a4: [595.28, 841.89], a5: [419.53, 595.28], thermal80: [226.77, 0], thermal58: [164.41, 0],
};

export async function renderInvoicePdf(m: RenderModel, opts: PdfOptions = {}): Promise<Buffer> {
  if (isRoll(m.paper)) {
    // Measure first, then draw on one page of exactly that height.
    const height = (await layout(m, null)) as number;
    return layout(m, Math.max(200, Math.ceil(height + 12))) as Promise<Buffer>;
  }
  return layout(m, undefined, opts) as Promise<Buffer>;
}

/**
 * Lay the bill out. rollHeight null = measuring pass (returns the height used);
 * a number = thermal page of that height; undefined = paginated A4/A5.
 */
function layout(m: RenderModel, rollHeight: number | null | undefined, opts: PdfOptions = {}): Promise<number | Buffer> {
  const roll = isRoll(m.paper);
  const [pw, ph] = PAGE[m.paper];
  const margin = roll ? 8 : m.paper === 'a5' ? 22 : 34;
  const measuring = rollHeight === null;
  const doc = new PDFDocument({
    size: [pw, roll ? (measuring ? 20000 : (rollHeight as number)) : ph],
    margins: { top: margin, bottom: margin, left: margin, right: margin },
    bufferPages: !roll,
    info: { Title: m.doc.number },
  });
  const F = registerFonts(doc);
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });

  const scale = { small: 0.9, normal: 1, large: 1.12 }[m.design.font_scale];
  const fs0 = (roll ? (m.paper === 'thermal58' ? 7.2 : 8.2) : m.paper === 'a5' ? 7.4 : 8.6) * scale;
  const accent = hex(m.design.accent);
  const W = pw - margin * 2;
  const bottom = (roll ? 1e9 : ph) - margin;
  let y = margin;

  const fontFor = (s: Script, bold: boolean) => (s === 'base' ? (bold ? F.bold : F.regular) : (F.script[s]?.[bold ? 1 : 0] ?? (bold ? F.bold : F.regular)));
  const measure = (text: string, width: number, size = fs0, bold = false): number => {
    if (!text) return 0;
    if (text.includes('\n')) return text.split('\n').reduce((sum, part) => sum + (part ? measure(part, width, size, bold) : size * 1.2), 0);
    let h = 0;
    for (const r of scriptRuns(text)) { doc.font(fontFor(r.script, bold)).fontSize(size); h = Math.max(h, doc.heightOfString(text, { width })); }
    // Mixed-script lines can wrap a little differently than one-font measuring says.
    return scriptRuns(text).length > 1 ? h * 1.15 : h;
  };
  const write = (text: string, x: number, yy: number, width: number, o: { size?: number; bold?: boolean; align?: 'left' | 'right' | 'center'; color?: string } = {}): void => {
    if (!text) return;
    const size = o.size ?? fs0;
    if (text.includes('\n')) {
      let ly = yy;
      for (const part of text.split('\n')) {
        if (part) write(part, x, ly, width, o);
        ly += part ? measure(part, width, size, !!o.bold) : size * 1.2;
      }
      return;
    }
    doc.fillColor(o.color ?? '#111111');
    const runs = scriptRuns(text);
    if (runs.length === 1) {
      doc.font(fontFor(runs[0].script, !!o.bold)).fontSize(size).text(text, x, yy, { width, align: o.align ?? 'left', lineGap: 1 });
      return;
    }
    // Mixed scripts: PDFKit cannot align a line drawn in several fonts, so when the line
    // fits, measure each run and place the pieces; otherwise wrap left-aligned.
    const widths = runs.map((r) => doc.font(fontFor(r.script, !!o.bold)).fontSize(size).widthOfString(r.text));
    const total = widths.reduce((s, w) => s + w, 0);
    if (total <= width) {
      let cx = o.align === 'right' ? x + width - total : o.align === 'center' ? x + (width - total) / 2 : x;
      runs.forEach((r, i) => {
        doc.font(fontFor(r.script, !!o.bold)).fontSize(size).text(r.text, cx, yy, { lineBreak: false });
        cx += widths[i];
      });
      return;
    }
    runs.forEach((r, i) => {
      doc.font(fontFor(r.script, !!o.bold)).fontSize(size);
      if (i === 0) doc.text(r.text, x, yy, { width, align: 'left', continued: i < runs.length - 1, lineGap: 1 });
      else doc.text(r.text, { continued: i < runs.length - 1 });
    });
  };
  const L = m.labels;
  const ensure = (h: number, onBreak?: () => void) => {
    if (roll || y + h <= bottom) return;
    doc.addPage();
    y = margin;
    onBreak?.();
  };

  // ---------------------------------------------------------------- header
  const band = !roll && m.design.header_style === 'band';
  const headTop = y;
  let logoW = 0;
  const logoBuf = m.design.show.logo && m.design.logo && /^data:image\/(png|jpeg);base64,/.test(m.design.logo)
    ? Buffer.from(m.design.logo.split(',')[1], 'base64') : null;
  const sellerLines = [m.seller.address || '', m.seller.phone ? `${L.phone}: ${m.seller.phone}` : '', m.seller.gstin ? `GSTIN: ${m.seller.gstin}` : ''].filter(Boolean);
  const docLines = [`${m.numberLabel}: ${m.doc.number}`, `${L.date}: ${dateText(m.doc.date)}`,
    m.doc.due_date ? `${L.dueDate}: ${dateText(m.doc.due_date)}` : '', m.doc.place_of_supply ? `${L.placeOfSupply}: ${m.doc.place_of_supply}` : '',
    m.doc.original_number ? `${L.againstInvoice}: ${m.doc.original_number}` : ''].filter(Boolean);
  const pad = band ? 8 : 0;
  const colW = roll ? W : W * 0.58;
  const docW = roll ? W : W - colW - 8;
  if (logoBuf) logoW = roll ? 0 : 54;
  const nameSize = fs0 * (roll ? 1.45 : 1.8);
  const sellerH = measure(m.seller.name || 'Business', colW - logoW - pad * 2, nameSize, true) + sellerLines.reduce((s, t) => s + measure(t, colW - logoW - pad * 2), 0);
  const docH = docLines.reduce((s, t) => s + measure(t, docW - pad), 0);
  const headH = Math.max(sellerH, roll ? 0 : docH, logoBuf && !roll ? 50 : 0) + pad * 2 + (roll ? docH + 4 : 0) + (logoBuf && roll ? 34 : 0);
  if (!measuring) {
    if (band) doc.save().rect(margin, headTop, W, headH).fill(accent).restore();
    const textColor = band ? '#FFFFFF' : '#111111';
    let ly = headTop + pad;
    if (logoBuf) {
      try {
        if (roll) { doc.image(logoBuf, margin + W / 2 - 30, ly, { fit: [60, 30], align: 'center' }); ly += 34; }
        else doc.image(logoBuf, m.design.logo_position === 'right' ? margin + W - 50 - pad : margin + pad, ly, { fit: [50, 50] });
      } catch { /* an unreadable logo is skipped */ }
    }
    const sx = margin + pad + (logoBuf && !roll && m.design.logo_position === 'left' ? logoW : 0);
    const sw = colW - pad * 2 - (logoBuf && !roll ? logoW : 0);
    write(m.seller.name || 'Business', sx, ly, sw, { size: nameSize, bold: true, color: textColor, align: roll ? 'center' : 'left' });
    ly += measure(m.seller.name || 'Business', sw, nameSize, true);
    for (const t of sellerLines) { write(t, sx, ly, sw, { color: textColor, align: roll ? 'center' : 'left', bold: t.startsWith('GSTIN') }); ly += measure(t, sw); }
    let dy = roll ? ly + 4 : headTop + pad;
    const dx = roll ? margin : margin + colW + 8 - (logoBuf && m.design.logo_position === 'right' ? logoW : 0);
    for (const t of docLines) { write(t, dx, dy, docW - pad, { color: textColor, align: roll ? 'left' : 'right' }); dy += measure(t, docW - pad); }
  }
  y = headTop + headH + 6;
  if (!band && !roll && !measuring) { doc.save().moveTo(margin, y - 4).lineTo(margin + W, y - 4).lineWidth(1.5).stroke(accent).restore(); }

  // ---------------------------------------------------------------- title + buyer
  const title = `${m.title}${m.titleEn ? ` / ${m.titleEn}` : ''}`;
  if (!measuring) write(title, margin, y, W, { size: fs0 * 1.2, bold: true, align: 'center', color: roll ? '#111111' : accent });
  y += measure(title, W, fs0 * 1.2, true) + 4;
  const buyerLines = [m.buyer.name || L.walkIn, m.buyer.phone ? `${L.phone}: ${m.buyer.phone}` : '',
    m.design.show.customer_address && m.buyer.address ? m.buyer.address : '', m.design.show.customer_gstin && m.buyer.gstin ? `GSTIN: ${m.buyer.gstin}` : ''].filter(Boolean);
  const bw = roll ? W : W * 0.55;
  const bh = measure(L.billedTo, bw - 10, fs0, true) + buyerLines.reduce((s, t, i) => s + measure(t, bw - 10, fs0, i === 0), 0) + 8;
  if (!measuring) {
    if (!roll) doc.save().roundedRect(margin, y, bw, bh, 3).lineWidth(0.6).stroke('#CCCCCC').restore();
    let by = y + 4;
    write(L.billedTo, margin + 5, by, bw - 10, { bold: true, color: roll ? '#111111' : accent });
    by += measure(L.billedTo, bw - 10, fs0, true);
    buyerLines.forEach((t, i) => { write(t, margin + 5, by, bw - 10, { bold: i === 0 }); by += measure(t, bw - 10, fs0, i === 0); });
  }
  y += bh + 6;

  // ---------------------------------------------------------------- lines
  const c = m.columns;
  type Col = { key: string; label: string; w: number; align: 'left' | 'right' | 'center' };
  let cols: Col[];
  if (roll) {
    cols = [{ key: 'desc', label: L.item, w: W * 0.62, align: 'left' }, { key: 'total', label: L.amount, w: W * 0.38, align: 'right' }];
  } else {
    const numW = m.paper === 'a5' ? 44 : 56;
    cols = [{ key: 'no', label: '#', w: 16, align: 'center' }, { key: 'desc', label: L.item, w: 0, align: 'left' }];
    if (c.hsn) cols.push({ key: 'hsn', label: 'HSN', w: 36, align: 'center' });
    cols.push({ key: 'qty', label: L.qty, w: 38, align: 'right' }, { key: 'rate', label: L.rate, w: numW, align: 'right' });
    if (c.discount) cols.push({ key: 'disc', label: L.discount, w: numW - 8, align: 'right' });
    cols.push({ key: 'taxable', label: L.taxable, w: numW + 4, align: 'right' });
    if (c.lineTax) {
      if (m.doc.is_interstate) cols.push({ key: 'igst', label: 'IGST', w: numW, align: 'right' });
      else cols.push({ key: 'cgst', label: 'CGST', w: numW - 6, align: 'right' }, { key: 'sgst', label: 'SGST', w: numW - 6, align: 'right' });
    }
    cols.push({ key: 'total', label: L.amount, w: numW + 6, align: 'right' });
    const fixed = cols.reduce((s, x) => s + x.w, 0);
    cols[1].w = Math.max(90, W - fixed);
    // Very narrow papers: shrink numbers before squeezing names below 90pt.
    const over = cols.reduce((s, x) => s + x.w, 0) - W;
    if (over > 0) cols.filter((x) => x.align === 'right').forEach((x) => { x.w -= over / cols.filter((k) => k.align === 'right').length; });
  }
  const cellText = (l: RenderModel['lines'][number], key: string, i: number): string => {
    switch (key) {
      case 'no': return String(i + 1);
      case 'desc': return roll
        ? `${l.description}${l.free ? ' (free)' : ''}\n${qtyText(l.quantity)} × ${money(l.rate)}${m.isTaxInvoice ? `  GST ${l.tax_rate}%` : ''}`
        : `${l.description}${l.free ? ' (free)' : ''}${c.batch && l.batch ? `\n${L.batch} ${l.batch}` : ''}`;
      case 'hsn': return l.hsn || '';
      case 'qty': return `${qtyText(l.quantity)}${l.unit ? ` ${l.unit}` : ''}`;
      case 'rate': return money(l.rate);
      case 'disc': return l.discount_amount ? money(l.discount_amount) : '';
      case 'taxable': return money(l.taxable);
      case 'igst': return `${money(l.igst)}\n${l.tax_rate}%`;
      case 'cgst': return `${money(l.cgst)}\n${l.tax_rate / 2}%`;
      case 'sgst': return `${money(l.sgst)}\n${l.tax_rate / 2}%`;
      case 'total': return money(l.total);
      default: return '';
    }
  };
  const cellPad = 2.5;
  const headerRow = () => {
    const hh = Math.max(...cols.map((col) => measure(col.label, col.w - cellPad * 2, fs0, true))) + cellPad * 2;
    if (!measuring) {
      if (!roll) doc.save().rect(margin, y, W, hh).fill(accent).restore();
      let x = margin;
      for (const col of cols) { write(col.label, x + cellPad, y + cellPad, col.w - cellPad * 2, { bold: true, align: col.align, color: roll ? '#111111' : '#FFFFFF' }); x += col.w; }
      if (roll) doc.save().moveTo(margin, y + hh).lineTo(margin + W, y + hh).dash(2, { space: 2 }).stroke('#000000').undash().restore();
    }
    y += hh;
  };
  headerRow();
  m.lines.forEach((l, i) => {
    const texts = cols.map((col) => cellText(l, col.key, i));
    const rh = Math.max(...texts.map((t, k) => measure(t, cols[k].w - cellPad * 2, fs0, cols[k].key === 'total'))) + cellPad * 2;
    ensure(rh, headerRow);
    if (!measuring) {
      let x = margin;
      texts.forEach((t, k) => { write(t, x + cellPad, y + cellPad, cols[k].w - cellPad * 2, { align: cols[k].align, bold: cols[k].key === 'total' }); x += cols[k].w; });
      doc.save().moveTo(margin, y + rh).lineTo(margin + W, y + rh).lineWidth(0.4).stroke('#DDDDDD').restore();
    }
    y += rh;
  });

  // ---------------------------------------------------------------- totals
  const T = m.doc.totals;
  const ab = (n: number) => Math.abs(Number(n) || 0);
  const rows: [string, string, boolean][] = [[L.taxable, money(ab(T.taxable)), false]];
  if (m.isTaxInvoice) {
    if (ab(T.igst)) rows.push(['IGST', money(ab(T.igst)), false]);
    if (ab(T.cgst)) rows.push(['CGST', money(ab(T.cgst)), false]);
    if (ab(T.sgst)) rows.push(['SGST', money(ab(T.sgst)), false]);
    if (ab(T.cess)) rows.push(['Cess', money(ab(T.cess)), false]);
  }
  if (ab(T.round_off) >= 0.005) rows.push([L.roundOff, `${T.round_off < 0 && m.doc.kind === 'invoice' ? '−' : ''}${money(ab(T.round_off))}`, false]);
  rows.push([L.total, money(ab(T.total)), true]);
  if (m.design.show.balance && m.doc.kind === 'invoice' && ab(T.paid) > 0) { rows.push([L.paid, money(ab(T.paid)), false]); rows.push([L.balance, money(m.balance), true]); }
  const tw = roll ? W : Math.min(W * 0.46, 240);
  const tx = margin + W - tw;
  y += 6;
  for (const [k, v, strong] of rows) {
    const size = strong && k === L.total ? fs0 * 1.15 : fs0;
    const h = Math.max(measure(k, tw * 0.55, size, strong), measure(v, tw * 0.45, size, strong)) + 2;
    ensure(h);
    if (!measuring) {
      if (k === L.total) doc.save().moveTo(tx, y - 1).lineTo(tx + tw, y - 1).lineWidth(1.2).stroke(roll ? '#000000' : accent).restore();
      write(k, tx, y, tw * 0.55, { size, bold: strong });
      write(v, tx + tw * 0.55, y, tw * 0.45, { size, bold: strong, align: 'right' });
    }
    y += h;
  }

  // ---------------------------------------------------------------- tax summary (pages)
  if (m.isTaxInvoice && !roll && m.taxRows.length) {
    y += 6;
    const inter = m.doc.is_interstate;
    const tcols = inter ? [L.taxSummary, L.taxable, 'IGST'] : [L.taxSummary, L.taxable, 'CGST', 'SGST'];
    const cw = W / tcols.length;
    const rowH = fs0 + 6;
    ensure(rowH * (m.taxRows.length + 1));
    if (!measuring) {
      tcols.forEach((t, k) => write(t, margin + k * cw + 3, y + 3, cw - 6, { bold: true, align: k ? 'right' : 'left' }));
      doc.save().rect(margin, y, W, rowH * (m.taxRows.length + 1)).lineWidth(0.5).stroke('#CCCCCC').restore();
    }
    y += rowH;
    for (const t of m.taxRows) {
      const vals = inter ? [`GST ${t.rate}%`, money(t.taxable), money(t.igst)] : [`GST ${t.rate}%`, money(t.taxable), money(t.cgst), money(t.sgst)];
      if (!measuring) vals.forEach((v, k) => write(v, margin + k * cw + 3, y + 3, cw - 6, { align: k ? 'right' : 'left' }));
      y += rowH;
    }
  }

  // ---------------------------------------------------------------- words, payment, terms, signature
  const block = (label: string, body: string, width = W) => {
    if (!body) return;
    const h = measure(label, width, fs0, true) + measure(body, width) + 6;
    ensure(h);
    if (!measuring) {
      write(label, margin, y + 2, width, { bold: true, color: roll ? '#111111' : accent });
      write(body, margin, y + 2 + measure(label, width, fs0, true), width);
    }
    y += h;
  };
  y += 6;
  if (m.amountInWords) block(L.amountInWords, m.amountInWords);
  if (m.payment.length) block(L.bankDetails, m.payment.map((p) => `${p.label}: ${p.value}`).join('\n'), roll ? W : W * 0.6);
  if (m.terms) block(L.terms, m.terms, roll ? W : W * 0.6);
  if (m.design.show.notes && m.doc.notes) block(L.notes, m.doc.notes);
  if (!m.isTaxInvoice && m.doc.kind === 'invoice') block('', L.notRegistered);
  if (m.design.show.signature && !roll) {
    ensure(52);
    if (!measuring) {
      const sx = margin + W - 170;
      write(L.forSeller(m.seller.name || ''), sx, y + 4, 170, { align: 'right' });
      doc.save().moveTo(sx + 10, y + 40).lineTo(sx + 170, y + 40).lineWidth(0.6).stroke('#999999').restore();
      write(L.signatory, sx, y + 42, 170, { align: 'center' });
    }
    y += 56;
  }
  const footer = m.footer || (roll ? L.thankYou : '');
  if (footer) { const h = measure(footer, W) + 4; ensure(h); if (!measuring) write(footer, margin, y, W, { align: 'center', color: '#555555' }); y += h; }
  if (m.doc.device_id) { if (!measuring) write(`Counter ${m.doc.device_id}`, margin, y, W, { color: '#555555', size: fs0 * 0.9 }); y += fs0 + 2; }

  if (measuring) {
    doc.end();
    return done.then(() => y + margin);
  }
  if (!roll && opts.pageNumbers !== false) {
    const range = doc.bufferedPageRange();
    if (range.count > 1) {
      for (let p = 0; p < range.count; p++) {
        doc.switchToPage(range.start + p);
        // Write in the bottom margin without triggering an automatic page break.
        doc.page.margins.bottom = 0;
        write(`${L.page} ${p + 1} / ${range.count}`, margin, ph - margin + 6, W, { size: fs0 * 0.85, align: 'right', color: '#777777' });
      }
    }
  }
  doc.end();
  return done;
}
