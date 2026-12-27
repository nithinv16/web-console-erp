/**
 * @jest-environment node
 * @jest-environment-options {"customExportConditions": ["node", "require", "default"]}
 */
jest.mock('@/lib/supabase', () => ({ createClient: jest.fn() }));

import { resolveDesign } from '../design';
import { buildRenderModel, docFromRows, sampleDoc } from '../model';
import { renderInvoiceHtml } from '../html';
import { renderInvoicePdf, scriptRuns } from '../pdf';

jest.setTimeout(60000);

const seller = { name: 'A Traders', gstin: '32ABCDE1234F1Z5', phone: '9000000001', address: 'Kochi' };

describe('render model', () => {
  it('uses the stored figures; a credit note shows positive amounts', () => {
    const inv = { id: 'c1', invoice_number: 'CN/2627/000001', reverses_invoice_id: 'i1', invoice_date: '2026-12-27', taxable_amount: -100,
      cgst_amount: -2.5, sgst_amount: -2.5, igst_amount: 0, total_amount: -105, paid_amount: 0, round_off: 0 };
    const items = [{ description: 'Tea', quantity: -1, unit_price: 105, taxable_amount: -100, tax_rate: 5, cgst_amount: -2.5, sgst_amount: -2.5, total_amount: -105, sort_order: 1 }];
    const m = buildRenderModel({ doc: docFromRows(inv, items, { original_number: 'INV/2627/000009' }), seller, buyer: null, settings: null, paper: 'a4' });
    expect(m.title).toBe('CREDIT NOTE');
    expect(m.lines[0]).toMatchObject({ quantity: 1, taxable: 100, total: 105 });
    expect(m.taxRows).toEqual([{ rate: 5, taxable: 100, cgst: 2.5, sgst: 2.5, igst: 0, cess: 0 }]);
    expect(m.buyer.name).toBe('Cash / walk-in customer');
    expect(m.doc.original_number).toBe('INV/2627/000009');
  });
  it('a seller without GSTIN gets a bill of supply, no tax columns', () => {
    const m = buildRenderModel({ doc: sampleDoc(), seller: { name: 'Small shop' }, buyer: null, settings: { language: 'ml' }, paper: 'a4' });
    expect(m.isTaxInvoice).toBe(false);
    expect(m.title).toBe('ബിൽ ഓഫ് സപ്ലൈ');
    expect(m.titleEn).toBe('BILL OF SUPPLY');
    expect(m.columns.lineTax).toBe(false);
  });
  it('resolveDesign ignores bad values and keeps defaults', () => {
    const d = resolveDesign({ accent: 'red', language: 'fr', logo: 'javascript:x', show: { hsn: false } });
    expect(d.accent).toBe('#1F4E79');
    expect(d.language).toBe('en');
    expect(d.logo).toBeNull();
    expect(d.show.hsn).toBe(false);
    expect(d.show.signature).toBe(true);
  });
});

describe('HTML renderer', () => {
  const doc = sampleDoc({ longNames: 60 });
  it('F11.2: every line, every amount and the total are on the page', () => {
    const html = renderInvoiceHtml(buildRenderModel({ doc, seller, buyer: { name: 'Shop A' }, settings: { language: 'ml' }, paper: 'a4' }));
    for (let i = 1; i <= 60; i++) expect(html).toContain(`#${i}<`);
    expect(html).toContain(doc.number);
    expect(html).toContain(`₹${doc.totals.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
    expect(html).toContain('നികുതി ഇൻവോയ്സ് / TAX INVOICE');
  });
  it('required parts cannot be hidden; optional ones can', () => {
    const allOff = Object.fromEntries(['hsn', 'discount', 'line_tax', 'amount_in_words', 'bank_details', 'upi', 'terms', 'notes', 'signature',
      'customer_address', 'customer_gstin', 'balance', 'batch', 'logo', 'footer'].map((k) => [k, false]));
    const html = renderInvoiceHtml(buildRenderModel({ doc: sampleDoc(), seller, buyer: { name: 'Shop A', gstin: '32AAAAA0000A1Z5' }, settings: { show: allOff, terms_text: 'No returns' }, paper: 'a4' }));
    expect(html).toContain('A Traders');
    expect(html).toContain('GSTIN: 32ABCDE1234F1Z5');
    expect(html).toContain('INV/2627/000123');
    expect(html).toContain('Shop A');
    expect(html).toContain('>Total<');
    expect(html).not.toContain('No returns');
    expect(html).not.toContain('32AAAAA0000A1Z5');
    expect(html).not.toContain('Authorised signatory');
    expect(html).not.toContain('>HSN<');
  });
  it('escapes names from the database', () => {
    const d = sampleDoc();
    d.lines[0].description = '<img src=x onerror=alert(1)>';
    const html = renderInvoiceHtml(buildRenderModel({ doc: d, seller, buyer: null, settings: null, paper: 'thermal80' }));
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x');
  });
});

describe('PDF renderer', () => {
  it('splits text into script runs, keeping digits and spaces with their neighbours', () => {
    expect(scriptRuns('Coconut oil വെളിച്ചെണ്ണ 1 L').map((r) => r.script)).toEqual(['base', 'ml', 'base']);
    expect(scriptRuns('शक्कर (Sugar) 5 kg').map((r) => [r.script, r.text])).toEqual([['hi', 'शक्कर ('], ['base', 'Sugar) 5 kg']]);
    expect(scriptRuns('₹15.00').map((r) => r.script)).toEqual(['base']);
  });
  it.each(['a4', 'a5', 'thermal80', 'thermal58'] as const)('F11.2: renders 60 mixed-script lines on %s with the script fonts embedded', async (paper) => {
    const m = buildRenderModel({ doc: sampleDoc({ longNames: 60 }), seller, buyer: { name: 'Shop A' }, settings: { language: 'ml' }, paper });
    const pdf = await renderInvoicePdf(m);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    const raw = pdf.toString('latin1');
    expect(raw).toContain('NotoSansMalayalam');
    expect(raw).toContain('NotoSansDevanagari');
    expect(raw).toContain('NotoSansTamil');
    const pages = (raw.match(/\/Type \/Page[^s]/g) || []).length;
    if (paper === 'thermal80' || paper === 'thermal58') expect(pages).toBe(1);
    else expect(pages).toBeGreaterThan(1);
  });
});
