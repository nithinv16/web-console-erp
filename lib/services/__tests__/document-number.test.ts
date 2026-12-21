import { nextDocumentNumber, nextDocumentNumberForCurrentUser } from '../document-number'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

const SELLER = '11111111-2222-3333-4444-555555555555'

function mockClient(result: { data: unknown; error: any }) {
  return { rpc: jest.fn().mockResolvedValue(result) }
}

describe('nextDocumentNumber', () => {
  it('calls erp_next_document_number with the IST financial-year period', async () => {
    const client = mockClient({ data: 'QT-2026-27-0007', error: null })
    // 2026-04-01 00:30 IST: already FY 2026-27 although UTC is still 31 March
    const n = await nextDocumentNumber(client, SELLER, 'quotation', 'QT', {
      date: new Date('2026-03-31T19:00:00.000Z'),
    })
    expect(n).toBe('QT-2026-27-0007')
    expect(client.rpc).toHaveBeenCalledTimes(1)
    expect(client.rpc).toHaveBeenCalledWith('erp_next_document_number', {
      p_seller_id: SELLER,
      p_doc_type: 'quotation',
      p_prefix: 'QT',
      p_period: '2026-27',
    })
  })

  it('never computes a number locally (one RPC per allocation)', async () => {
    let seq = 0
    const client = {
      rpc: jest.fn().mockImplementation(async () => ({ data: `PO-2026-27-${String(++seq).padStart(4, '0')}`, error: null })),
    }
    const numbers = await Promise.all([1, 2, 3].map(() => nextDocumentNumber(client, SELLER, 'purchase_order', 'PO')))
    expect(new Set(numbers).size).toBe(3)
    expect(client.rpc).toHaveBeenCalledTimes(3)
  })

  it('accepts an explicit period override', async () => {
    const client = mockClient({ data: 'X-P-0001', error: null })
    await nextDocumentNumber(client, SELLER, 'thing', 'X', { period: 'P' })
    expect(client.rpc.mock.calls[0][1].p_period).toBe('P')
  })

  it('maps ownership errors to ACCESS_DENIED and others to DATABASE_ERROR', async () => {
    await expect(
      nextDocumentNumber(mockClient({ data: null, error: { code: '42501', message: 'Access denied' } }), SELLER, 'journal', 'JE')
    ).rejects.toMatchObject({ code: ErrorCode.ACCESS_DENIED })
    await expect(
      nextDocumentNumber(mockClient({ data: null, error: { code: 'XX000', message: 'boom' } }), SELLER, 'journal', 'JE')
    ).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR })
  })

  it('rejects an empty RPC result instead of inventing a number', async () => {
    await expect(nextDocumentNumber(mockClient({ data: null, error: null }), SELLER, 'journal', 'JE')).rejects.toBeInstanceOf(
      ApiError
    )
  })

  it('validates inputs before calling the database', async () => {
    const client = mockClient({ data: 'x', error: null })
    await expect(nextDocumentNumber(client, '', 'journal', 'JE')).rejects.toMatchObject({
      code: ErrorCode.REQUIRED_FIELD_MISSING,
    })
    await expect(nextDocumentNumber(client, SELLER, "bad'type", 'JE')).rejects.toMatchObject({
      code: ErrorCode.INVALID_INPUT,
    })
    await expect(nextDocumentNumber(client, SELLER, 'journal', '')).rejects.toMatchObject({
      code: ErrorCode.INVALID_INPUT,
    })
    expect(client.rpc).not.toHaveBeenCalled()
  })
})

describe('nextDocumentNumberForCurrentUser', () => {
  it('uses the signed-in user as the seller', async () => {
    const client = {
      rpc: jest.fn().mockResolvedValue({ data: 'RC-2026-27-0001', error: null }),
      auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: SELLER } }, error: null }) },
    }
    await expect(nextDocumentNumberForCurrentUser(client, 'rate_contract', 'RC')).resolves.toBe('RC-2026-27-0001')
    expect(client.rpc.mock.calls[0][1].p_seller_id).toBe(SELLER)
  })

  it('fails when nobody is signed in', async () => {
    const client = {
      rpc: jest.fn(),
      auth: { getUser: jest.fn().mockResolvedValue({ data: { user: null }, error: null }) },
    }
    await expect(nextDocumentNumberForCurrentUser(client, 'rate_contract', 'RC')).rejects.toMatchObject({
      code: ErrorCode.AUTHENTICATION_ERROR,
    })
    expect(client.rpc).not.toHaveBeenCalled()
  })
})
