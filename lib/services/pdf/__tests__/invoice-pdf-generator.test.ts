/**
 * @jest-environment node
 * @jest-environment-options {"customExportConditions": ["node", "require", "default"]}
 */
/**
 * Smoke test: the generator lays out a discounted GST invoice without throwing.
 */
jest.mock('@/lib/supabase', () => ({ createClient: jest.fn() }))

import { InvoicePDFGenerator } from '../invoice-pdf-generator'

describe('InvoicePDFGenerator', () => {
  it('renders an invoice with stored line amounts, HSN summary and amount in words', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const buffer = await InvoicePDFGenerator.generatePDF({
      invoice_number: 'INV-2026-0001',
      invoice_date: '2026-10-31',
      taxable_amount: 900,
      cgst_amount: 81,
      sgst_amount: 81,
      igst_amount: 0,
      round_off: 0,
      total_amount: 1062,
      customer: { business_name: 'Test Store', phone_number: '9876543210' },
      invoice_items: [
        {
          description: 'Rice 1kg',
          hsn_code: '1006',
          quantity: 10,
          unit_price: 100,
          discount_percentage: 10,
          tax_rate: 18,
          taxable_amount: 900,
          tax_amount: 162,
          cgst_amount: 81,
          sgst_amount: 81,
          igst_amount: 0,
          total_amount: 1062,
        },
      ],
    } as any)
    errorSpy.mockRestore()

    expect(Buffer.isBuffer(buffer)).toBe(true)
    expect(buffer.slice(0, 4).toString()).toBe('%PDF')
  })

  it('renders a tax invoice with GST rate per line and per HSN (mixed inclusive lines)', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const buffer = await InvoicePDFGenerator.generatePDF({
      invoice_number: 'INV/2627/000002',
      invoice_date: '2026-12-23',
      place_of_supply: '32',
      taxable_amount: 112.71,
      cgst_amount: 8.14,
      sgst_amount: 8.15,
      igst_amount: 0,
      round_off: 0,
      total_amount: 129,
      company: { name: 'A Traders', gst_number: '32ABCDE1234F1Z5', address: { city: 'Kochi', state: 'Kerala' } },
      customer: { business_name: 'Test Store', phone_number: '9876543210' },
      invoice_items: [
        { description: 'Soap', hsn_code: '3401', quantity: 1, unit_price: 15, tax_rate: 18, price_includes_tax: true,
          taxable_amount: 12.71, tax_amount: 2.29, cgst_amount: 1.14, sgst_amount: 1.15, igst_amount: 0, total_amount: 15 },
        { description: 'Delivery', hsn_code: '9965', quantity: 1, unit_price: 100, tax_rate: 12, price_includes_tax: false,
          taxable_amount: 100, tax_amount: 12, cgst_amount: 6, sgst_amount: 6, igst_amount: 0, total_amount: 112 },
      ],
    } as any)
    errorSpy.mockRestore()
    expect(buffer.slice(0, 4).toString()).toBe('%PDF')
    if (process.env.PDF_OUT) require('fs').writeFileSync(process.env.PDF_OUT, buffer)
  })
})
