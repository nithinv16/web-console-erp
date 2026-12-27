/**
 * Load everything a stored bill needs to render, with the design version it was issued
 * under (invoices.design_version_id for page paper, roll_design_version_id for thermal).
 * Works with any Supabase client (browser or route handler); every read is scoped to the
 * seller.
 */
import { isRoll, type Paper } from './design';
import { addressText, buildRenderModel, docFromRows, type RenderModel } from './model';

export interface LoadedBill {
  model: RenderModel;
  invoiceNumber: string;
  customerPhone: string | null;
  designVersionId: string | null;
}

export async function loadBillModel(db: any, sellerId: string, invoiceId: string, paperWanted?: Paper | null): Promise<LoadedBill | null> {
  const { data: inv, error } = await db.from('invoices')
    .select('*, items:invoice_items(*), customer:customers(business_name, phone_number, gst_number, address)')
    .eq('seller_id', sellerId).eq('id', invoiceId).maybeSingle();
  if (error) throw error;
  if (!inv) return null;
  const [seller, settings, original, lots] = await Promise.all([
    db.from('seller_details').select('business_name, gst_number, address, location_address').eq('user_id', sellerId).maybeSingle(),
    db.from('company_settings').select('contact_phone, contact_email, bank_name, bank_account, bank_ifsc, upi_id, invoice_terms, invoice_footer').eq('seller_id', sellerId).maybeSingle(),
    inv.reverses_invoice_id
      ? db.from('invoices').select('invoice_number').eq('seller_id', sellerId).eq('id', inv.reverses_invoice_id).maybeSingle()
      : Promise.resolve({ data: null }),
    db.from('inventory_lot_movements').select('reference_id, lot:inventory_lots(lot_number, product_id)').eq('seller_id', sellerId)
      .eq('reference_id', invoiceId).in('reference_type', ['invoice', 'credit_note']),
  ]);
  // Paper: what was asked for, else what the bill's page design is for.
  let versionId: string | null = null;
  let stored: any = null;
  let paper: Paper = paperWanted || 'a4';
  const pick = async (id: string | null) => {
    if (!id) return null;
    const { data } = await db.from('invoice_design_versions').select('id, paper, settings').eq('seller_id', sellerId).eq('id', id).maybeSingle();
    return data;
  };
  const wantRoll = paperWanted ? isRoll(paperWanted) : false;
  const v = await pick(wantRoll ? inv.roll_design_version_id : inv.design_version_id);
  if (v) {
    versionId = v.id;
    stored = v.settings;
    if (!paperWanted) paper = v.paper;
  }
  const batches: Record<string, string> = {};
  for (const m of lots.data || []) {
    const lot = m.lot;
    if (!lot?.lot_number) continue;
    const prev = batches[lot.product_id];
    batches[lot.product_id] = prev ? Array.from(new Set([...prev.split(', '), lot.lot_number])).join(', ') : lot.lot_number;
  }
  const s = seller.data || {};
  const cs = settings.data || {};
  const c = inv.customer || null;
  const model = buildRenderModel({
    doc: docFromRows(inv, inv.items || [], { original_number: original.data?.invoice_number ?? null, batches }),
    seller: { name: s.business_name ?? null, gstin: s.gst_number ?? null, phone: cs.contact_phone ?? null, email: cs.contact_email ?? null,
      address: addressText(s.address) ?? addressText(s.location_address) },
    buyer: c ? { name: c.business_name, phone: c.phone_number, gstin: c.gst_number ?? inv.buyer_gstin, address: addressText(c.address) }
      : inv.buyer_name ? { name: inv.buyer_name, gstin: inv.buyer_gstin } : null,
    settings: stored,
    paper,
    fallbackPayment: { bank_name: cs.bank_name || '', account_number: cs.bank_account || '', ifsc: cs.bank_ifsc || '', upi_id: cs.upi_id || '',
      terms: cs.invoice_terms || '', footer: cs.invoice_footer || '' },
  });
  return { model, invoiceNumber: inv.invoice_number, customerPhone: c?.phone_number ?? null, designVersionId: versionId };
}
