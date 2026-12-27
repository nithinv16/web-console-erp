/**
 * One render model for every channel (print, PDF, share, preview). It only arranges the
 * STORED invoice: amounts come from the saved bill and are never recalculated, so a
 * reprint, a PDF and a preview of the same bill always show the same figures.
 */
import { amountInWords } from '@/lib/services/pdf/amount-in-words';
import { resolveDesign, type DesignSettings, type Paper } from './design';
import { labelsFor, type Labels } from './labels';

export interface DocLine {
  description: string;
  hsn: string | null;
  quantity: number;
  unit: string | null;
  rate: number;
  discount_amount: number;
  taxable: number;
  tax_rate: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  total: number;
  batch?: string | null;
  free?: boolean;
}

export interface DocInput {
  id: string;
  number: string;
  kind: 'invoice' | 'credit_note';
  date: string;
  due_date?: string | null;
  place_of_supply?: string | null;
  is_interstate: boolean;
  status?: string | null;
  notes?: string | null;
  original_number?: string | null;
  device_id?: string | null;
  lines: DocLine[];
  totals: { taxable: number; cgst: number; sgst: number; igst: number; cess: number; round_off: number; total: number; paid: number; credited: number };
}

export interface PartyInfo {
  name: string | null;
  phone?: string | null;
  gstin?: string | null;
  address?: string | null;
  email?: string | null;
}

export interface TaxRow { rate: number; taxable: number; cgst: number; sgst: number; igst: number; cess: number }

export interface RenderModel {
  paper: Paper;
  design: DesignSettings;
  labels: Labels;
  isTaxInvoice: boolean;
  title: string;
  /** English title shown next to a translated one. */
  titleEn: string | null;
  numberLabel: string;
  doc: DocInput;
  seller: PartyInfo;
  buyer: PartyInfo;
  lines: DocLine[];
  taxRows: TaxRow[];
  amountInWords: string;
  balance: number;
  payment: { label: string; value: string }[];
  terms: string;
  footer: string;
  /** Line columns to show (required columns are always on). */
  columns: { hsn: boolean; discount: boolean; lineTax: boolean; batch: boolean };
}

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const abs2 = (n: unknown) => Math.abs(r2(Number(n) || 0));

/** Addresses come as jsonb objects, JSON strings or plain text; plus codes are dropped. */
export function addressText(value: unknown): string | null {
  if (!value) return null;
  let v: any = value;
  if (typeof v === 'string') {
    const t = v.trim();
    if (t.startsWith('{')) { try { v = JSON.parse(t); } catch { return t || null; } } else return t.replace(/^\s*[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}\s*,?\s*/i, '') || null;
  }
  if (typeof v !== 'object') return null;
  const street = String(v.street ?? v.address ?? v.line1 ?? '').replace(/^\s*[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}\s*,?\s*/i, '');
  const parts = [street, v.line2, v.area, v.city, v.district, v.state, v.pincode ?? v.zip ?? v.postal_code].map((x) => (x == null ? '' : String(x).trim())).filter(Boolean);
  return parts.length ? Array.from(new Set(parts)).join(', ') : null;
}

export function buildRenderModel(input: {
  doc: DocInput;
  seller: PartyInfo;
  buyer: PartyInfo | null;
  /** Stored design version settings (null = built-in design). */
  settings: unknown;
  paper: Paper;
  /** Company settings payment details used when the design has none. */
  fallbackPayment?: Partial<{ bank_name: string; account_number: string; ifsc: string; upi_id: string; terms: string; footer: string }>;
}): RenderModel {
  const design = resolveDesign(input.settings);
  const L = labelsFor(design.language);
  const en = labelsFor('en');
  const isTaxInvoice = Boolean(input.seller.gstin);
  const credit = input.doc.kind === 'credit_note';
  const titleEnText = credit ? en.creditNote : isTaxInvoice ? en.taxInvoice : en.billOfSupply;
  const title = credit ? L.creditNote : isTaxInvoice ? L.taxInvoice : L.billOfSupply;
  // Credit notes are stored negative; a credit note shows positive figures under its title.
  const lines: DocLine[] = input.doc.lines.map((l) => ({
    ...l, quantity: Math.abs(Number(l.quantity) || 0), rate: abs2(l.rate), discount_amount: abs2(l.discount_amount), taxable: abs2(l.taxable),
    tax_rate: Number(l.tax_rate) || 0, cgst: abs2(l.cgst), sgst: abs2(l.sgst), igst: abs2(l.igst), cess: abs2(l.cess), total: abs2(l.total),
    description: String(l.description || '').trim() || '—',
  }));
  const taxMap = new Map<number, TaxRow>();
  for (const l of lines) {
    const t = taxMap.get(l.tax_rate) || { rate: l.tax_rate, taxable: 0, cgst: 0, sgst: 0, igst: 0, cess: 0 };
    t.taxable = r2(t.taxable + l.taxable); t.cgst = r2(t.cgst + l.cgst); t.sgst = r2(t.sgst + l.sgst); t.igst = r2(t.igst + l.igst); t.cess = r2(t.cess + l.cess);
    taxMap.set(l.tax_rate, t);
  }
  const T = input.doc.totals;
  const total = abs2(T.total);
  const balance = credit ? 0 : Math.max(0, r2(total - abs2(T.paid) - abs2(T.credited)));
  const pay = { ...design.payment };
  const fb = input.fallbackPayment || {};
  if (!pay.bank_name && !pay.account_number) { pay.bank_name = fb.bank_name || ''; pay.account_number = fb.account_number || ''; pay.ifsc = pay.ifsc || fb.ifsc || ''; }
  if (!pay.upi_id) pay.upi_id = fb.upi_id || '';
  const payment: { label: string; value: string }[] = [];
  if (design.show.bank_details && !credit) {
    if (pay.account_name) payment.push({ label: L.accountName, value: pay.account_name });
    if (pay.bank_name) payment.push({ label: L.bank, value: pay.bank_name });
    if (pay.account_number) payment.push({ label: L.accountNo, value: pay.account_number });
    if (pay.ifsc) payment.push({ label: 'IFSC', value: pay.ifsc });
  }
  if (design.show.upi && pay.upi_id && !credit) payment.push({ label: 'UPI', value: pay.upi_id });
  return {
    paper: input.paper,
    design,
    labels: L,
    isTaxInvoice,
    title,
    titleEn: design.language === 'en' ? null : titleEnText,
    numberLabel: credit ? L.creditNoteNo : L.invoiceNo,
    doc: input.doc,
    seller: input.seller,
    buyer: input.buyer?.name ? input.buyer : { name: L.walkIn },
    lines,
    taxRows: Array.from(taxMap.values()).sort((a, b) => a.rate - b.rate),
    amountInWords: design.show.amount_in_words ? amountInWords(total) : '',
    balance,
    payment,
    terms: design.show.terms ? (design.terms_text || fb.terms || '').trim() : '',
    footer: design.show.footer ? (design.footer_text || fb.footer || '').trim() : '',
    columns: {
      hsn: design.show.hsn,
      discount: design.show.discount && lines.some((l) => l.discount_amount > 0),
      lineTax: design.show.line_tax && isTaxInvoice,
      batch: design.show.batch && lines.some((l) => !!l.batch),
    },
  };
}

/** A stored invoice (invoices row with invoice_items) as render input. */
export function docFromRows(inv: any, items: any[], extra: { original_number?: string | null; batches?: Record<string, string> } = {}): DocInput {
  const isInter = Number(inv.igst_amount || 0) !== 0;
  return {
    id: inv.id, number: inv.invoice_number, kind: inv.reverses_invoice_id ? 'credit_note' : 'invoice', date: inv.invoice_date,
    due_date: inv.reverses_invoice_id ? null : inv.due_date, place_of_supply: inv.place_of_supply, is_interstate: isInter,
    status: inv.status, notes: inv.notes, original_number: extra.original_number ?? null, device_id: inv.device_id ?? null,
    lines: [...items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((it) => ({
      description: it.description, hsn: it.hsn_code ?? null, quantity: Number(it.quantity) || 0, unit: it.unit ?? null,
      rate: Number(it.unit_price) || 0, discount_amount: Number(it.discount_amount) || 0,
      taxable: Number(it.taxable_amount ?? (Number(it.total_amount) - Number(it.tax_amount || 0))) || 0, tax_rate: Number(it.tax_rate) || 0,
      cgst: Number(it.cgst_amount) || 0, sgst: Number(it.sgst_amount) || 0, igst: Number(it.igst_amount) || 0, cess: Number(it.cess_amount) || 0,
      total: Number(it.total_amount) || 0, batch: extra.batches?.[it.product_id] ?? null, free: it.scheme_role === 'reward',
    })),
    totals: {
      taxable: Number(inv.taxable_amount) || 0, cgst: Number(inv.cgst_amount) || 0, sgst: Number(inv.sgst_amount) || 0,
      igst: Number(inv.igst_amount) || 0, cess: Number(inv.cess_amount) || 0, round_off: Number(inv.round_off) || 0,
      total: Number(inv.total_amount) || 0, paid: Number(inv.paid_amount) || 0, credited: Number(inv.credited_amount) || 0,
    },
  };
}

/** A bill as the counter holds it (also before it reaches the server). */
export function docFromCached(inv: any): DocInput {
  return {
    id: inv.id, number: inv.invoice_number, kind: 'invoice', date: inv.invoice_date, place_of_supply: inv.place_of_supply,
    is_interstate: !!inv.is_interstate, status: inv.status, device_id: inv.device_id ?? null,
    lines: (inv.lines || []).map((l: any) => ({
      description: l.description, hsn: l.hsn_code ?? null, quantity: Number(l.quantity) || 0, unit: l.unit ?? null,
      rate: Number(l.unit_price) || 0, discount_amount: Number(l.discount_amount) || 0, taxable: Number(l.taxable_amount) || 0,
      tax_rate: Number(l.tax_rate) || 0, cgst: Number(l.cgst_amount) || 0, sgst: Number(l.sgst_amount) || 0, igst: Number(l.igst_amount) || 0,
      cess: Number(l.cess_amount) || 0, total: Number(l.total_amount) || 0, free: l.scheme_role === 'reward',
    })),
    totals: {
      taxable: Number(inv.taxable_amount) || 0, cgst: Number(inv.cgst_amount) || 0, sgst: Number(inv.sgst_amount) || 0,
      igst: Number(inv.igst_amount) || 0, cess: 0, round_off: Number(inv.round_off) || 0, total: Number(inv.total_amount) || 0,
      paid: Number(inv.paid_amount) || 0, credited: 0,
    },
  };
}

export const money = (n: number) => `₹${(Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const qtyText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, '').replace(/\.$/, ''));
export function dateText(d: string | null | undefined): string {
  if (!d) return '';
  const [y, m, day] = d.slice(0, 10).split('-');
  return y && m && day ? `${day}/${m}/${y}` : d;
}

/** A synthetic bill for design previews (never saved). */
export function sampleDoc(opts: { longNames?: number; credit?: boolean } = {}): DocInput {
  const names = ['Aashirvaad Iodised Salt 1 kg', 'വെളിച്ചെണ്ണ (Coconut oil) 1 L', 'Tata Tea Premium 500 g pouch with extra long description to show wrapping on the bill',
    'शक्कर (Sugar) 5 kg', 'தேங்காய் எண்ணெய் 500 ml', 'Surf Excel Easy Wash 1 kg'];
  const count = opts.longNames ?? 4;
  const lines: DocLine[] = [];
  for (let i = 0; i < count; i++) {
    const rate = [15, 210, 145, 220, 120, 132][i % 6];
    const taxRate = [0, 5, 5, 0, 18, 18][i % 6];
    const qty = (i % 3) + 1;
    const gross = rate * qty;
    const disc = i % 4 === 1 ? r2(gross * 0.05) : 0;
    const total = r2(gross - disc);
    const taxable = r2(total / (1 + taxRate / 100));
    const tax = r2(total - taxable);
    lines.push({
      description: `${names[i % names.length]}${count > 6 ? ` #${i + 1}` : ''}`, hsn: ['2501', '1513', '0902', '1701', '1513', '3402'][i % 6],
      quantity: qty, unit: 'pcs', rate, discount_amount: disc, taxable, tax_rate: taxRate, cgst: r2(tax / 2), sgst: r2(tax - r2(tax / 2)),
      igst: 0, cess: 0, total, batch: i % 2 ? `B${100 + i}` : null,
    });
  }
  const sum = (k: keyof DocLine) => r2(lines.reduce((s, l) => s + (Number(l[k]) || 0), 0));
  const exact = sum('total');
  const total = Math.round(exact);
  return {
    id: 'sample', number: opts.credit ? 'CN/2627/000001' : 'INV/2627/000123', kind: opts.credit ? 'credit_note' : 'invoice', date: '2026-12-27',
    due_date: '2027-01-11', place_of_supply: 'Kerala (32)', is_interstate: false, status: 'sent', notes: 'Goods once sold will be taken back only with the bill.',
    original_number: opts.credit ? 'INV/2627/000123' : null, lines,
    totals: { taxable: sum('taxable'), cgst: sum('cgst'), sgst: sum('sgst'), igst: 0, cess: 0, round_off: r2(total - exact), total, paid: 0, credited: 0 },
  };
}
