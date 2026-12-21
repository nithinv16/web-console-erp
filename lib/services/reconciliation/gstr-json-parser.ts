/**
 * Parser for the GSTR-2A / GSTR-2B JSON files a taxpayer downloads from gst.gov.in
 * (Returns → GSTR-2A / GSTR-2B → Download → "Generate JSON file to download").
 *
 * With no GSP integration this is how purchase-side GST data gets into the app: the user
 * uploads the file, it is mapped to GSTR2Entry (the shape gst-reconciliation.ts reconciles)
 * and stored in gstr_cache.
 *
 * Accepted shapes (anything else is rejected with GstrParseError):
 *
 *   GSTR-2A  { gstin, fp: 'MMYYYY', b2b: [{ ctin, cfs, fldtr1, inv: [{ inum, idt, val, pos,
 *              rchrg, inv_typ, itms: [{ num, itm_det: { txval, rt, iamt, camt, samt, csamt } }] }] }],
 *              cdn | cdnr: [{ ctin, nt: [{ ntty, nt_num, nt_dt, val, pos, rchrg, itms }] }] }
 *
 *   GSTR-2B  { data: { gstin, rtnprd: 'MMYYYY', docdata: { b2b: [{ ctin, trdnm, supfildt,
 *              inv: [{ inum, dt, val, pos, rev, itcavl, rsn, items: [{ txval, rt, igst, cgst,
 *              sgst, cess }] }] }], cdnr: [{ ctin, trdnm, nt: [{ ntnum, typ, dt, val, ... }] }] } } }
 *
 * Field names are read leniently across both (e.g. idt|dt, rchrg|rev, itms[].itm_det|items[])
 * because the portal has changed them between versions. Credit notes are emitted with
 * negative values so ITC totals net them off.
 */

import type { GSTR2Entry, GSTR2Item, GSTRType } from './gst-reconciliation';

export class GstrParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GstrParseError';
  }
}

export interface ParsedGstrFile {
  gstrType: GSTRType;
  /** Recipient GSTIN the file was generated for. */
  gstin: string;
  /** Return period as on the portal: MMYYYY. */
  returnPeriod: string;
  /** First day of the period, YYYY-MM-01 — the tax_period format gstr_cache is queried with. */
  taxPeriod: string;
  entries: GSTR2Entry[];
  counts: { invoices: number; creditNotes: number; debitNotes: number };
}

const GSTIN_RE = /^[0-9]{2}[A-Z0-9]{13}$/;
const PERIOD_RE = /^(0[1-9]|1[0-2])(\d{4})$/;
/** Hard cap on documents per file, to bound memory and the gstr_cache row size. */
export const MAX_GSTR_DOCUMENTS = 50_000;

type Json = Record<string, any>;

/** Top-level sections only a GSTR-1 (outward supplies) file has. */
const GSTR1_MARKERS = ['gt', 'cur_gt', 'b2cs', 'b2cl', 'hsn', 'doc_issue', 'nil', 'exp', 'txpd', 'at', 'cdnur'];

function isObject(value: unknown): value is Json {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function num(value: unknown): number {
  const n = typeof value === 'string' ? Number(value.replace(/,/g, '')) : Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function text(value: unknown): string {
  return value === undefined || value === null ? '' : String(value).trim();
}

function yesNo(value: unknown): boolean {
  return text(value).toUpperCase() === 'Y';
}

/** Portal dates are DD-MM-YYYY; also accepts YYYY-MM-DD. Returns '' when unparseable. */
export function portalDateToIso(value: unknown): string {
  const s = text(value);
  let m = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return '';
}

/** 'MMYYYY' → 'YYYY-MM-01'. */
export function returnPeriodToTaxPeriod(fp: string): string {
  const m = PERIOD_RE.exec(fp);
  if (!m) throw new GstrParseError(`Return period "${fp}" is not MMYYYY`);
  return `${m[2]}-${m[1]}-01`;
}

function items2A(itms: unknown, sign: number): GSTR2Item[] {
  if (!Array.isArray(itms)) return [];
  return itms.map((raw) => {
    const d = isObject(raw) && isObject(raw.itm_det) ? raw.itm_det : isObject(raw) ? raw : {};
    return {
      hsnCode: text(d.hsn_sc ?? d.hsn),
      taxableValue: sign * num(d.txval),
      taxRate: num(d.rt),
      igstAmount: sign * num(d.iamt ?? d.igst),
      cgstAmount: sign * num(d.camt ?? d.cgst),
      sgstAmount: sign * num(d.samt ?? d.sgst),
      cessAmount: sign * num(d.csamt ?? d.cess),
    };
  });
}

function items2B(items: unknown, sign: number): GSTR2Item[] {
  if (!Array.isArray(items)) return [];
  return items.map((raw) => {
    const d = isObject(raw) ? (isObject(raw.itm_det) ? raw.itm_det : raw) : {};
    return {
      hsnCode: text(d.hsn_sc ?? d.hsn),
      taxableValue: sign * num(d.txval),
      taxRate: num(d.rt),
      igstAmount: sign * num(d.igst ?? d.iamt),
      cgstAmount: sign * num(d.cgst ?? d.camt),
      sgstAmount: sign * num(d.sgst ?? d.samt),
      cessAmount: sign * num(d.cess ?? d.csamt),
    };
  });
}

interface SupplierBlock {
  ctin: string;
  trdnm: string;
  filed: boolean;
  filingDate: string;
}

function supplierOf(block: Json, gstrType: GSTRType): SupplierBlock {
  const ctin = text(block.ctin).toUpperCase();
  if (!GSTIN_RE.test(ctin)) {
    throw new GstrParseError(`Supplier GSTIN "${text(block.ctin)}" is not a valid GSTIN`);
  }
  return {
    ctin,
    trdnm: text(block.trdnm),
    // 2B only lists documents the supplier has filed; 2A says so per supplier (cfs).
    filed: gstrType === 'GSTR2B' ? true : block.cfs === undefined ? true : yesNo(block.cfs),
    filingDate: portalDateToIso(block.supfildt ?? block.fldtr1),
  };
}

function buildEntry(
  kind: 'invoice' | 'credit_note' | 'debit_note',
  supplier: SupplierBlock,
  doc: Json,
  items: GSTR2Item[],
  returnPeriod: string,
  gstrType: GSTRType,
  sign: number
): GSTR2Entry {
  const number = text(kind === 'invoice' ? doc.inum : doc.nt_num ?? doc.ntnum ?? doc.inum);
  if (!number) {
    throw new GstrParseError(`A ${kind.replace('_', ' ')} from ${supplier.ctin} has no number`);
  }
  const date = portalDateToIso(kind === 'invoice' ? doc.idt ?? doc.dt : doc.nt_dt ?? doc.dt ?? doc.idt);
  const itcAvailable = doc.itcavl === undefined ? true : text(doc.itcavl).toUpperCase() !== 'N';
  const taxable = items.reduce((sum, i) => sum + i.taxableValue, 0);

  return {
    id: `${gstrType}:${kind}:${supplier.ctin}:${number}`,
    supplierGstin: supplier.ctin,
    supplierName: supplier.trdnm,
    invoiceNumber: number,
    invoiceDate: date,
    invoiceValue: sign * num(doc.val),
    taxableValue: Math.round(taxable * 100) / 100,
    placeOfSupply: text(doc.pos).padStart(2, '0').slice(-2),
    reverseCharge: yesNo(doc.rchrg ?? doc.rev),
    itcAvailable,
    reasonForIneligibility: text(doc.rsn) || undefined,
    items,
    filingStatus: supplier.filed ? 'filed' : 'pending',
    filingDate: supplier.filingDate || undefined,
    returnPeriod,
    documentType: kind,
  };
}

function noteKind(doc: Json): 'credit_note' | 'debit_note' {
  const t = text(doc.ntty ?? doc.typ).toUpperCase();
  if (t === 'C') return 'credit_note';
  if (t === 'D') return 'debit_note';
  throw new GstrParseError(`Credit/debit note ${text(doc.nt_num ?? doc.ntnum)} has unknown type "${t}"`);
}

function parseSections(
  b2b: unknown,
  cdn: unknown,
  gstrType: GSTRType,
  returnPeriod: string
): { entries: GSTR2Entry[]; counts: ParsedGstrFile['counts'] } {
  const entries: GSTR2Entry[] = [];
  const counts = { invoices: 0, creditNotes: 0, debitNotes: 0 };
  const itemsOf = gstrType === 'GSTR2B'
    ? (doc: Json, sign: number) => items2B(doc.items ?? doc.itms, sign)
    : (doc: Json, sign: number) => items2A(doc.itms ?? doc.items, sign);

  const push = (entry: GSTR2Entry) => {
    entries.push(entry);
    if (entries.length > MAX_GSTR_DOCUMENTS) {
      throw new GstrParseError(`The file has more than ${MAX_GSTR_DOCUMENTS} documents`);
    }
  };

  if (b2b !== undefined && !Array.isArray(b2b)) throw new GstrParseError('"b2b" must be an array');
  for (const block of (b2b as unknown[]) ?? []) {
    if (!isObject(block)) throw new GstrParseError('Each "b2b" entry must be an object');
    const supplier = supplierOf(block, gstrType);
    if (!Array.isArray(block.inv)) throw new GstrParseError(`"inv" for ${supplier.ctin} must be an array`);
    for (const doc of block.inv) {
      if (!isObject(doc)) throw new GstrParseError(`An invoice from ${supplier.ctin} is not an object`);
      push(buildEntry('invoice', supplier, doc, itemsOf(doc, 1), returnPeriod, gstrType, 1));
      counts.invoices += 1;
    }
  }

  if (cdn !== undefined && !Array.isArray(cdn)) throw new GstrParseError('"cdnr" must be an array');
  for (const block of (cdn as unknown[]) ?? []) {
    if (!isObject(block)) throw new GstrParseError('Each "cdnr" entry must be an object');
    const supplier = supplierOf(block, gstrType);
    if (!Array.isArray(block.nt)) throw new GstrParseError(`"nt" for ${supplier.ctin} must be an array`);
    for (const doc of block.nt) {
      if (!isObject(doc)) throw new GstrParseError(`A note from ${supplier.ctin} is not an object`);
      const kind = noteKind(doc);
      const sign = kind === 'credit_note' ? -1 : 1;
      push(buildEntry(kind, supplier, doc, itemsOf(doc, sign), returnPeriod, gstrType, sign));
      if (kind === 'credit_note') counts.creditNotes += 1;
      else counts.debitNotes += 1;
    }
  }

  return { entries, counts };
}

function validGstinOrThrow(value: unknown): string {
  const gstin = text(value).toUpperCase();
  if (!GSTIN_RE.test(gstin)) throw new GstrParseError('The file has no valid recipient "gstin"');
  return gstin;
}

/**
 * Parse a downloaded GSTR-2A or GSTR-2B JSON document. `expected` rejects a file of the
 * other kind when the user picked one explicitly.
 */
export function parseGstrJson(input: unknown, expected?: GSTRType): ParsedGstrFile {
  if (!isObject(input)) {
    throw new GstrParseError('Not a GSTR-2A/2B file: expected a JSON object');
  }

  // GSTR-2B: { data: { gstin, rtnprd, docdata: { b2b, cdnr } } } (some tools strip "data").
  const root2B = isObject(input.data) && isObject(input.data.docdata)
    ? input.data
    : isObject(input.docdata) ? input : null;

  let gstrType: GSTRType;
  let gstin: string;
  let returnPeriod: string;
  let parsed: { entries: GSTR2Entry[]; counts: ParsedGstrFile['counts'] };

  if (root2B) {
    gstrType = 'GSTR2B';
    gstin = validGstinOrThrow(root2B.gstin);
    returnPeriod = text(root2B.rtnprd ?? root2B.fp);
    if (!PERIOD_RE.test(returnPeriod)) throw new GstrParseError('GSTR-2B file has no valid "rtnprd" (MMYYYY)');
    const doc = root2B.docdata;
    parsed = parseSections(doc.b2b, doc.cdnr ?? doc.cdn, gstrType, returnPeriod);
  } else if (GSTR1_MARKERS.some((key) => key in input)) {
    // Same b2b/inv shape as 2A, but ctin is the BUYER: importing it would book sales as ITC.
    throw new GstrParseError(
      'This looks like a GSTR-1 (outward supplies) file. Upload the GSTR-2A or GSTR-2B JSON instead.'
    );
  } else if ('fp' in input && ('b2b' in input || 'cdn' in input || 'cdnr' in input)) {
    gstrType = 'GSTR2A';
    gstin = validGstinOrThrow(input.gstin);
    returnPeriod = text(input.fp);
    if (!PERIOD_RE.test(returnPeriod)) throw new GstrParseError('GSTR-2A file has no valid "fp" (MMYYYY)');
    parsed = parseSections(input.b2b, input.cdn ?? input.cdnr, gstrType, returnPeriod);
  } else {
    throw new GstrParseError(
      'Not a GSTR-2A/2B file. Download the JSON from gst.gov.in (Returns → GSTR-2A or GSTR-2B → Download) and upload it unchanged.'
    );
  }

  if (expected && expected !== gstrType) {
    throw new GstrParseError(`This is a ${gstrType.replace('GSTR', 'GSTR-')} file, not ${expected.replace('GSTR', 'GSTR-')}`);
  }

  return {
    gstrType,
    gstin,
    returnPeriod,
    taxPeriod: returnPeriodToTaxPeriod(returnPeriod),
    entries: parsed.entries,
    counts: parsed.counts,
  };
}
