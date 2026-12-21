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
})
