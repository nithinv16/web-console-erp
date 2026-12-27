/**
 * Invoice designs and bill actions (20261231000000_invoice_designs.sql).
 * Print / PDF / share render the STORED bill with the design version it was issued under;
 * none of them creates a bill, payment or stock movement. Each attempt is logged in
 * invoice_share_events.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';
import { loadBillModel } from '@/lib/services/invoice-render/load';
import { printRenderModel } from '@/lib/services/invoice-render/html';
import type { DesignSettings, Paper } from '@/lib/services/invoice-render/design';

const db = () => createClient() as any;

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) throw commandError(error);
  return data as T;
}

export type DocType = 'invoice' | 'credit_note';

export interface DesignVersion { id: string; version: number; settings: Partial<DesignSettings>; published_at: string }
export interface InvoiceDesign {
  id: string;
  name: string;
  doc_type: DocType;
  paper: Paper;
  draft_settings: Partial<DesignSettings>;
  current_version_id: string | null;
  has_unpublished: boolean;
  updated_at: string;
  versions: DesignVersion[];
  is_default: boolean;
}

export async function listDesigns(sellerId: string): Promise<InvoiceDesign[]> {
  const [d, defs] = await Promise.all([
    db().from('invoice_designs')
      .select('id, name, doc_type, paper, draft_settings, current_version_id, has_unpublished, updated_at, versions:invoice_design_versions!invoice_design_versions_design_id_fkey(id, version, settings, published_at)')
      .eq('seller_id', sellerId).eq('is_archived', false).order('name'),
    db().from('invoice_design_defaults').select('design_id').eq('seller_id', sellerId),
  ]);
  if (d.error) throw commandError(d.error);
  const defaults = new Set((defs.data || []).map((x: any) => x.design_id));
  return (d.data || []).map((x: any) => ({
    ...x, versions: (x.versions || []).sort((a: DesignVersion, b: DesignVersion) => b.version - a.version), is_default: defaults.has(x.id),
  }));
}

export const saveDesign = (sellerId: string, id: string | null, name: string, docType: DocType, paper: Paper, settings: Partial<DesignSettings>) =>
  rpc<{ design_id: string }>('erp_save_invoice_design', { p_seller_id: sellerId, p_id: id, p_name: name, p_doc_type: docType, p_paper: paper, p_settings: settings });
export const publishDesign = (sellerId: string, id: string) =>
  rpc<{ version_id: string; version?: number; is_default?: boolean; unchanged?: boolean }>('erp_publish_invoice_design', { p_seller_id: sellerId, p_id: id });
export const setDefaultDesign = (sellerId: string, id: string) => rpc('erp_set_default_invoice_design', { p_seller_id: sellerId, p_id: id });
export const duplicateDesign = (sellerId: string, id: string, name: string, paper: Paper | null) =>
  rpc<{ design_id: string }>('erp_duplicate_invoice_design', { p_seller_id: sellerId, p_id: id, p_name: name, p_paper: paper });
export const restoreDesign = (sellerId: string, id: string, versionId: string) =>
  rpc('erp_restore_invoice_design', { p_seller_id: sellerId, p_id: id, p_version_id: versionId });
export const archiveDesign = (sellerId: string, id: string) => rpc('erp_archive_invoice_design', { p_seller_id: sellerId, p_id: id });

type Channel = 'share_sheet' | 'whatsapp' | 'download' | 'print';
type Status = 'started' | 'done' | 'cancelled' | 'failed';

/** Log a share / print attempt. Never throws (logging must not block the seller). */
export async function logShare(sellerId: string, invoiceId: string, channel: Channel, status: Status,
  extra: { recipient?: string | null; error?: string | null; paper?: Paper | null; attemptOf?: string | null } = {}): Promise<string | null> {
  try {
    const r = await rpc<{ event_id: string }>('erp_log_invoice_share', {
      p_seller_id: sellerId, p_invoice_id: invoiceId, p_channel: channel, p_status: status, p_recipient: extra.recipient ?? null,
      p_error: extra.error ?? null, p_paper: extra.paper ?? null, p_attempt_of: extra.attemptOf ?? null,
    });
    return r?.event_id ?? null;
  } catch {
    return null;
  }
}

/** Print (or reprint) a stored bill with its issued design. */
export async function printBill(sellerId: string, invoiceId: string, paper?: Paper | null): Promise<void> {
  const bill = await loadBillModel(db(), sellerId, invoiceId, paper ?? null);
  if (!bill) throw new Error('Invoice not found');
  if (!printRenderModel(bill.model)) throw new Error('Allow pop-ups for this site to print');
  void logShare(sellerId, invoiceId, 'print', 'done', { paper: bill.model.paper });
}

export const pdfUrl = (invoiceId: string, paper?: Paper | null, inline = false) =>
  `/api/invoices/${encodeURIComponent(invoiceId)}/pdf?${new URLSearchParams({ ...(paper ? { paper } : {}), ...(inline ? { inline: '1' } : {}) })}`;

async function fetchPdf(invoiceId: string, paper?: Paper | null): Promise<Blob> {
  const res = await fetch(pdfUrl(invoiceId, paper), { credentials: 'include' });
  if (!res.ok) throw new Error(res.status === 404 ? 'Invoice not found' : 'The PDF could not be made. Try again.');
  return res.blob();
}

export async function downloadBillPdf(sellerId: string, invoiceId: string, invoiceNumber: string, paper?: Paper | null): Promise<void> {
  const blob = await fetchPdf(invoiceId, paper);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${invoiceNumber.replace(/[^A-Za-z0-9._-]/g, '_')}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  void logShare(sellerId, invoiceId, 'download', 'done', { paper: paper ?? null });
}

/** Can this device share a PDF file through the system share sheet (phones, some desktops)? */
export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || !('share' in navigator) || !('canShare' in navigator)) return false;
  try {
    return (navigator as any).canShare({ files: [new File([new Blob(['x'], { type: 'application/pdf' })], 'x.pdf', { type: 'application/pdf' })] });
  } catch {
    return false;
  }
}

/**
 * Share the bill's PDF through the system share sheet (WhatsApp, mail, ...). Resolves to
 * 'done', 'cancelled' (the user closed the sheet: nothing was sent) or throws on failure.
 * attemptOf links a retry to the failed attempt.
 */
export async function shareBillPdf(sellerId: string, invoiceId: string, invoiceNumber: string, text: string,
  opts: { paper?: Paper | null; attemptOf?: string | null } = {}): Promise<{ status: 'done' | 'cancelled'; eventId: string | null }> {
  let blob: Blob;
  try {
    blob = await fetchPdf(invoiceId, opts.paper);
  } catch (e: any) {
    const id = await logShare(sellerId, invoiceId, 'share_sheet', 'failed', { error: e.message, attemptOf: opts.attemptOf, paper: opts.paper });
    throw Object.assign(new Error(e.message), { eventId: id });
  }
  const file = new File([blob], `${invoiceNumber.replace(/[^A-Za-z0-9._-]/g, '_')}.pdf`, { type: 'application/pdf' });
  try {
    await (navigator as any).share({ files: [file], title: invoiceNumber, text });
    return { status: 'done', eventId: await logShare(sellerId, invoiceId, 'share_sheet', 'done', { attemptOf: opts.attemptOf, paper: opts.paper }) };
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      return { status: 'cancelled', eventId: await logShare(sellerId, invoiceId, 'share_sheet', 'cancelled', { attemptOf: opts.attemptOf, paper: opts.paper }) };
    }
    const id = await logShare(sellerId, invoiceId, 'share_sheet', 'failed', { error: String(e?.message || e), attemptOf: opts.attemptOf, paper: opts.paper });
    throw Object.assign(new Error('Sharing failed. Try again, or download the PDF and send it.'), { eventId: id });
  }
}

/** Normalise an Indian mobile number to 91XXXXXXXXXX, or null when it is not one. */
export function indianMobile(raw: string | null | undefined): string | null {
  const d = String(raw || '').replace(/\D/g, '').replace(/^0+/, '');
  const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d;
  return /^[6-9]\d{9}$/.test(ten) ? `91${ten}` : null;
}

/** Open WhatsApp from the seller's own phone with the message (and PDF link-free text). */
export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export interface ShareEvent { id: string; channel: Channel; status: Status; recipient: string | null; error: string | null; created_at: string }
export async function listShareEvents(sellerId: string, invoiceId: string): Promise<ShareEvent[]> {
  const { data, error } = await db().from('invoice_share_events').select('id, channel, status, recipient, error, created_at')
    .eq('seller_id', sellerId).eq('invoice_id', invoiceId).order('created_at', { ascending: false }).limit(20);
  if (error) throw commandError(error);
  return data || [];
}

/**
 * The seller's default designs (page and roll), cached on the device so the counter can
 * print offline with the same design new bills get. Returns the cached copy when offline.
 */
export async function defaultDesignsCached(sellerId: string): Promise<{ page: any; roll: any; rollPaper: Paper | null; pagePaper: Paper | null }> {
  const key = `erp.invoiceDesigns.${sellerId}`;
  try {
    const { data, error } = await db().from('invoice_design_defaults')
      .select('paper_class, doc_type, design:invoice_designs(paper, version:invoice_design_versions!invoice_designs_current_version_fk(settings))')
      .eq('seller_id', sellerId).eq('doc_type', 'invoice');
    if (error) throw error;
    const out: any = { page: null, roll: null, rollPaper: null, pagePaper: null };
    for (const d of data || []) {
      if (d.paper_class === 'roll') { out.roll = d.design?.version?.settings ?? null; out.rollPaper = d.design?.paper ?? null; }
      else { out.page = d.design?.version?.settings ?? null; out.pagePaper = d.design?.paper ?? null; }
    }
    try { localStorage.setItem(key, JSON.stringify(out)); } catch { /* storage full */ }
    return out;
  } catch {
    try { return JSON.parse(localStorage.getItem(key) || 'null') || { page: null, roll: null, rollPaper: null, pagePaper: null }; } catch { return { page: null, roll: null, rollPaper: null, pagePaper: null }; }
  }
}
