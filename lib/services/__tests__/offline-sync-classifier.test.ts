/**
 * The offline queue must retry only what can succeed later. A deterministic database
 * rejection retried forever hides the failure from the user and never drains.
 */
jest.mock('@/lib/supabase', () => ({ createClient: jest.fn() }))
jest.mock('../offline-storage', () => ({
  offlineStorage: {},
  STORES: { INVOICES: 'invoices', METADATA: 'metadata', PENDING_ACTIONS: 'pending_actions', SYNC_QUEUE: 'sync_queue' },
}))

import { classifySyncError, describeQueuedAction, SyncActionError } from '../offline-sync'

describe('classifySyncError', () => {
  it.each([
    ['23505', 'duplicate key value violates unique constraint'],
    ['23514', 'Insufficient stock'],
    ['22023', 'invalid parameter'],
    ['22P02', 'invalid input syntax for type uuid'],
    ['42501', 'permission denied'],
    ['42703', 'column does not exist'],
    ['P0001', 'raise exception'],
    ['P0002', 'not found'],
    ['PGRST202', 'Could not find the function'],
    ['PGRST116', 'JSON object requested, multiple (or no) rows returned'],
  ])('treats SQLSTATE %s as permanent', (code, message) => {
    expect(classifySyncError({ code, message, status: 400 })).toBe('permanent')
  })

  it.each([
    ['40001', 'could not serialize access'],
    ['40P01', 'deadlock detected'],
    ['57014', 'canceling statement due to statement timeout'],
    ['08006', 'connection failure'],
    ['53300', 'too many connections'],
    ['PGRST301', 'JWT expired'],
  ])('treats SQLSTATE %s as transient', (code, message) => {
    expect(classifySyncError({ code, message })).toBe('transient')
  })

  it('treats a fetch failure with no code as transient', () => {
    expect(classifySyncError({ message: 'TypeError: Failed to fetch', code: '', status: 0 })).toBe(
      'transient'
    )
    expect(classifySyncError(new TypeError('Load failed'))).toBe('transient')
  })

  it('treats 5xx, 408 and 429 as transient', () => {
    expect(classifySyncError({ message: 'Bad gateway', status: 502 })).toBe('transient')
    expect(classifySyncError({ message: 'Request timeout', status: 408 })).toBe('transient')
    expect(classifySyncError({ message: 'Too many requests', status: 429 })).toBe('transient')
  })

  it('treats a codeless 4xx as permanent, but not 401', () => {
    expect(classifySyncError({ message: 'Bad request', status: 400 })).toBe('permanent')
    expect(classifySyncError({ message: 'Unauthorized', status: 401 })).toBe('transient')
  })

  it('defaults unknown errors to transient so nothing is dead-lettered by mistake', () => {
    expect(classifySyncError(undefined)).toBe('transient')
    expect(classifySyncError(new Error('something odd'))).toBe('transient')
  })

  it('reads the code carried by SyncActionError', () => {
    const error = new SyncActionError('duplicate key', { code: '23505', status: 409 })
    expect(classifySyncError(error)).toBe('permanent')
  })
})

describe('describeQueuedAction', () => {
  it('names a queued invoice by its printed number', () => {
    expect(
      describeQueuedAction({
        id: 'a',
        type: 'rpc',
        entity: 'invoices',
        timestamp: 0,
        retryCount: 0,
        data: { fn: 'erp_create_pos_sale', args: { p_invoice_number: 'INV-AB12-20261031-0001' } },
      })
    ).toBe('Invoice INV-AB12-20261031-0001')
  })
})
