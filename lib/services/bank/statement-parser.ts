/**
 * Bank statement files -> rows for erp_import_bank_statement.
 *
 * Bank exports differ: a few lines of account details before the table, a single
 * "Amount" column with Dr/Cr, or separate Withdrawal / Deposit columns, Indian number
 * grouping (1,23,456.00), dates as 05/12/2026, 05-Dec-2026 or 2026-12-05. The seller
 * confirms the column mapping; every row that cannot be read is listed with the reason
 * instead of being guessed.
 */

export type Table = string[][];

export interface ColumnMap {
  date: number | null;
  description: number | null;
  reference: number | null;
  /** Money out (withdrawal / debit). */
  debit: number | null;
  /** Money in (deposit / credit). */
  credit: number | null;
  /** One signed column, or one column with Dr/Cr in it or in drCr. */
  amount: number | null;
  /** A column that says DR / CR for the amount column. */
  drCr: number | null;
  balance: number | null;
}

export type DateOrder = 'dmy' | 'mdy' | 'ymd';

export interface ParsedRow {
  line_no: number;
  date: string;
  description: string;
  reference: string | null;
  amount: number;
  balance: number | null;
}

export interface RejectedRow {
  line_no: number;
  reason: string;
  raw: string[];
}

export interface ParseResult {
  rows: ParsedRow[];
  rejected: RejectedRow[];
  /** Rows where the running balance does not follow from the previous one. */
  balanceBreaks: number[];
  opening: number | null;
  closing: number | null;
}

/** RFC 4180-style CSV (quotes, doubled quotes, newlines inside quotes); also ; or tab separated. */
export function parseCsv(text: string): Table {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const counts = [',', ';', '\t'].map((d) => [d, (firstLine.match(new RegExp(d === '\t' ? '\t' : `\\${d}`, 'g')) || []).length] as const);
  const sep = counts.sort((a, b) => b[1] - a[1])[0][1] > 0 ? counts[0][0] : ',';
  const out: Table = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell.trim() === '') { quoted = true; cell = ''; continue; }
    if (ch === sep) { row.push(cell.trim()); cell = ''; continue; }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell.trim());
      out.push(row);
      row = [];
      cell = '';
      continue;
    }
    cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell.trim()); out.push(row); }
  // Blank lines are kept so row numbers match the file; only trailing ones are dropped.
  while (out.length && out[out.length - 1].every((c) => c === '')) out.pop();
  return out;
}

const H = {
  date: /^(txn|tran|transaction|value)?\s*(date|dt)$|^date$|posting date|txn date|tran date|transaction date/i,
  valueDate: /value\s*(date|dt)/i,
  description: /narration|description|particulars|details|remarks|transaction details/i,
  reference: /ref|chq|cheque|utr|instrument/i,
  debit: /withdrawal|debit|dr\.?\s*amount|^dr$|money out|paid out/i,
  credit: /deposit|credit|cr\.?\s*amount|^cr$|money in|paid in/i,
  amount: /^amount|txn amount|transaction amount/i,
  drCr: /^(dr\s*\/\s*cr|cr\s*\/\s*dr|type|dr\/cr)$/i,
  balance: /balance/i,
};

/** The header row: the first row that names a date and some money column. */
export function findHeaderRow(table: Table): number {
  for (let i = 0; i < Math.min(table.length, 40); i++) {
    const cells = table[i].map((c) => c.toLowerCase());
    const hasDate = cells.some((c) => /date/.test(c));
    const hasMoney = cells.some((c) => H.debit.test(c) || H.credit.test(c) || H.amount.test(c) || H.balance.test(c));
    if (hasDate && hasMoney) return i;
  }
  return 0;
}

export function guessColumns(header: string[]): ColumnMap {
  const find = (re: RegExp, skip: number[] = []) => {
    const i = header.findIndex((h, k) => !skip.includes(k) && re.test(h.trim()));
    return i >= 0 ? i : null;
  };
  // Prefer the transaction date over the value date.
  let date = header.findIndex((h) => H.date.test(h.trim()) && !H.valueDate.test(h));
  if (date < 0) date = header.findIndex((h) => /date/i.test(h));
  const balance = find(H.balance);
  const taken = [date, balance].filter((x): x is number => x != null && x >= 0);
  const debit = find(H.debit, taken);
  const credit = find(H.credit, [...taken, ...(debit != null ? [debit] : [])]);
  const description = find(H.description, taken);
  const reference = find(H.reference, [...taken, ...(description != null ? [description] : []), ...(debit != null ? [debit] : []), ...(credit != null ? [credit] : [])]);
  const amount = debit == null && credit == null ? find(H.amount, taken) : null;
  const drCr = find(H.drCr, taken);
  return { date: date >= 0 ? date : null, description, reference, debit, credit, amount, drCr, balance };
}

/**
 * Indian and international money: "1,23,456.78", "(500.00)", "-500", "500.00 Dr",
 * "₹ 500", "500 CR". Returns null when it is not a number; '' is 0.
 */
export function parseMoney(raw: string | null | undefined): { value: number; drCr: 'dr' | 'cr' | null } | null {
  let s = String(raw ?? '').trim();
  if (s === '' || s === '-') return { value: 0, drCr: null };
  let drCr: 'dr' | 'cr' | null = null;
  const m = s.match(/\s*(dr|cr)\.?$/i);
  if (m) { drCr = m[1].toLowerCase() as 'dr' | 'cr'; s = s.slice(0, m.index).trim(); }
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  s = s.replace(/[₹$]|rs\.?|inr/gi, '').replace(/[,\s]/g, '');
  if (s.startsWith('-')) { negative = !negative; s = s.slice(1); }
  if (s.startsWith('+')) s = s.slice(1);
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const value = Math.round(Number(s) * 100) / 100;
  return { value: negative ? -value : value, drCr };
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };

/** A bank date to YYYY-MM-DD, or null. Two-digit years are 20xx. */
export function parseBankDate(raw: string | null | undefined, order: DateOrder = 'dmy'): string | null {
  const s = String(raw ?? '').trim().replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s*[ap]m)?$/i, '');
  if (!s) return null;
  let y: number, mo: number, d: number;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else {
    m = s.match(/^(\d{1,2})[-/. ]([A-Za-z]{3,4})[-/. ,]*(\d{2,4})$/);
    if (m) {
      d = +m[1]; mo = MONTHS[m[2].toLowerCase()] || 0; y = +m[3];
    } else {
      m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
      if (!m) return null;
      if (order === 'mdy') { mo = +m[1]; d = +m[2]; } else { d = +m[1]; mo = +m[2]; }
      y = +m[3];
    }
  }
  if (y < 100) y += 2000;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Does this column look like day-first or month-first? (a value > 12 in either place decides) */
export function guessDateOrder(values: string[]): DateOrder {
  let dmy = 0, mdy = 0;
  for (const v of values) {
    const m = String(v).trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/);
    if (!m) continue;
    if (+m[1] > 12) dmy++;
    if (+m[2] > 12) mdy++;
  }
  return mdy > dmy ? 'mdy' : 'dmy';
}

export function buildRows(table: Table, headerRow: number, map: ColumnMap, order: DateOrder): ParseResult {
  const rows: ParsedRow[] = [];
  const rejected: RejectedRow[] = [];
  const cell = (r: string[], i: number | null) => (i == null ? '' : (r[i] ?? '').trim());
  for (let i = headerRow + 1; i < table.length; i++) {
    const raw = table[i];
    const line_no = i + 1;
    if (raw.every((c) => !c || !c.trim())) continue;
    const dateText = cell(raw, map.date);
    // Footer / summary lines ("Opening balance", "Total", "** End of statement **").
    if (!dateText && raw.every((c, k) => k === map.description || k === map.balance || !c || !/\d/.test(c))) continue;
    if (/opening balance|closing balance|^total|statement summary|end of statement/i.test(raw.join(' '))) continue;
    const date = parseBankDate(dateText, order);
    if (!date) { rejected.push({ line_no, reason: `date "${dateText || '(empty)'}" cannot be read`, raw }); continue; }
    let amount: number | null = null;
    if (map.debit != null || map.credit != null) {
      const dr = parseMoney(cell(raw, map.debit));
      const cr = parseMoney(cell(raw, map.credit));
      if (!dr || !cr) { rejected.push({ line_no, reason: 'the debit or credit amount is not a number', raw }); continue; }
      amount = Math.round((Math.abs(cr.value) - Math.abs(dr.value)) * 100) / 100;
    } else if (map.amount != null) {
      const a = parseMoney(cell(raw, map.amount));
      if (!a) { rejected.push({ line_no, reason: 'the amount is not a number', raw }); continue; }
      const flag = (cell(raw, map.drCr).toLowerCase().match(/^(dr|cr|d|c|debit|credit)/)?.[1]) || a.drCr;
      amount = flag ? (flag.startsWith('d') ? -Math.abs(a.value) : Math.abs(a.value)) : a.value;
    } else {
      rejected.push({ line_no, reason: 'no amount column chosen', raw });
      continue;
    }
    if (!amount) { rejected.push({ line_no, reason: 'the amount is zero', raw }); continue; }
    let balance: number | null = null;
    if (map.balance != null && cell(raw, map.balance)) {
      const b = parseMoney(cell(raw, map.balance));
      if (!b) { rejected.push({ line_no, reason: 'the balance is not a number', raw }); continue; }
      balance = b.drCr === 'dr' ? -Math.abs(b.value) : b.value;
    }
    rows.push({
      line_no, date, amount, balance,
      description: cell(raw, map.description).slice(0, 500),
      reference: cell(raw, map.reference).slice(0, 120) || null,
    });
  }
  // Some banks list newest first: put rows in date order when the balances say so.
  if (rows.length > 1 && rows[0].date > rows[rows.length - 1].date) rows.reverse();
  const balanceBreaks: number[] = [];
  for (let k = 1; k < rows.length; k++) {
    const prev = rows[k - 1].balance, cur = rows[k].balance;
    if (prev != null && cur != null && Math.abs(prev + rows[k].amount - cur) > 0.005) balanceBreaks.push(rows[k].line_no);
  }
  const first = rows[0], last = rows[rows.length - 1];
  return {
    rows, rejected, balanceBreaks,
    opening: first && first.balance != null ? Math.round((first.balance - first.amount) * 100) / 100 : null,
    closing: last && last.balance != null ? last.balance : null,
  };
}

/** Read the first sheet of an .xlsx file into a table (exceljs loaded on demand). */
export async function readXlsx(buffer: ArrayBuffer): Promise<Table> {
  const ExcelJS = (await import('exceljs')).default as any;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const out: Table = [];
  ws.eachRow({ includeEmpty: false }, (row: any) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (c: any, col: number) => {
      let v = c.value;
      if (v && typeof v === 'object') {
        if (v instanceof Date) v = `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, '0')}-${String(v.getUTCDate()).padStart(2, '0')}`;
        else if ('result' in v) v = v.result;
        else if ('richText' in v) v = v.richText.map((t: any) => t.text).join('');
        else if ('text' in v) v = v.text;
      }
      cells[col - 1] = v == null ? '' : String(v).trim();
    });
    out.push(Array.from(cells, (c) => c ?? ''));
  });
  return out.filter((r) => r.some((c) => c !== ''));
}

/** A stable fingerprint of the file content (same file = same hash). */
export async function fileHash(text: string): Promise<string> {
  const data = new TextEncoder().encode(text.replace(/\r\n/g, '\n').trim());
  const subtle = (globalThis.crypto as Crypto | undefined)?.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261;
  for (let i = 0; i < data.length; i++) { h ^= data[i]; h = Math.imul(h, 16777619) >>> 0; }
  return `fnv-${h.toString(16)}-${data.length}`;
}
