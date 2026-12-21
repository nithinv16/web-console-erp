/**
 * Unit tests for NumberSequenceService
 * Number generation and formatting happen in the database (get_next_sequence_number /
 * preview_sequence_number RPCs, atomic per call); this service validates configuration
 * and wraps the table/RPC access.
 * Requirements: 15.4
 */

import { NumberSequenceService, SEQUENCE_NAMES } from '../number-sequence'
import { createSupabaseMock, filterValue, queue, SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'

const COMPANY = 'comp-1'

const sequenceRow = (overrides: Record<string, any> = {}) => ({
  id: 'seq-1',
  company_id: COMPANY,
  sequence_name: 'invoice',
  prefix: 'INV',
  suffix: null,
  padding: 6,
  current_value: 0,
  increment_by: 1,
  reset_frequency: 'never',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
})

describe('NumberSequenceService', () => {
  let db: SupabaseMock
  let service: NumberSequenceService

  beforeEach(() => {
    db = createSupabaseMock()
    service = new NumberSequenceService(db as any)
  })

  describe('getNextNumber', () => {
    it('allocates the next number through the atomic RPC', async () => {
      db.setRpc('get_next_sequence_number', { data: 'INV000124' })

      const result = await service.getNextNumber(COMPANY, 'invoice', 'invoice', 'inv-1')

      expect(result).toBe('INV000124')
      expect(db.rpcCalls('get_next_sequence_number')[0].args).toEqual({
        p_company_id: COMPANY,
        p_sequence_name: 'invoice',
        p_reference_type: 'invoice',
        p_reference_id: 'inv-1',
      })
    })

    it('passes null references when none are given', async () => {
      db.setRpc('get_next_sequence_number', { data: 'PO0001' })
      await service.getNextNumber(COMPANY, 'purchase_order')
      expect(db.rpcCalls()[0].args).toMatchObject({ p_reference_type: null, p_reference_id: null })
    })

    it('surfaces database errors', async () => {
      db.setRpc('get_next_sequence_number', { error: { message: 'sequence not found' } })
      await expect(service.getNextNumber(COMPANY, 'nope')).rejects.toThrow(
        'Failed to generate next number: sequence not found'
      )
    })
  })

  describe('previewSequence', () => {
    it('builds the format string and asks the database to render each sample', async () => {
      db.setRpc('preview_sequence_number', (args: any) => ({
        data: `${args.p_prefix ?? ''}${String(args.p_sample_value).padStart(args.p_padding, '0')}${args.p_suffix ?? ''}`,
      }))

      const preview = await service.previewSequence('PO', '-24', 4, [1, 100])

      expect(preview).toEqual({ format: 'PO####-24', examples: ['PO0001-24', 'PO0100-24'] })
      expect(db.rpcCalls('preview_sequence_number')).toHaveLength(2)
    })

    it('defaults to 6 digits and the standard sample values', async () => {
      db.setRpc('preview_sequence_number', { data: 'x' })
      const preview = await service.previewSequence()
      expect(preview.format).toBe('######')
      expect(db.rpcCalls().map(c => c.args.p_sample_value)).toEqual([1, 10, 100, 1000])
    })

    it('throws when the preview RPC fails', async () => {
      db.setRpc('preview_sequence_number', { error: { message: 'boom' } })
      await expect(service.previewSequence('A')).rejects.toThrow('Failed to preview sequence: boom')
    })
  })

  describe('createSequence (validation)', () => {
    it('creates a sequence with defaults applied', async () => {
      db.setTable('number_sequences:select', { data: [] }) // not existing yet
      db.setTable('number_sequences:insert', ({ payload }) => ({ data: [sequenceRow(payload)] }))

      const created = await service.createSequence({ company_id: COMPANY, sequence_name: 'invoice', prefix: 'INV' })

      const insert = db.queriesFor('number_sequences', 'insert')[0]
      expect(insert.payload).toMatchObject({
        padding: 6,
        increment_by: 1,
        reset_frequency: 'never',
        is_active: true,
        current_value: 0,
      })
      expect(created.sequence_name).toBe('invoice')
    })

    it.each([
      [{ sequence_name: 'Bad Name' }, 'Sequence name must contain only lowercase letters, numbers, and underscores'],
      [{ padding: 0 }, 'Padding must be between 1 and 15'],
      [{ padding: 16 }, 'Padding must be between 1 and 15'],
      [{ increment_by: 0 }, 'Increment must be at least 1'],
      [{ prefix: 'X'.repeat(21) }, 'Prefix must be 20 characters or less'],
      [{ suffix: 'X'.repeat(21) }, 'Suffix must be 20 characters or less'],
    ])('rejects invalid configuration %p', async (overrides, message) => {
      await expect(
        service.createSequence({ company_id: COMPANY, sequence_name: 'invoice', ...overrides } as any)
      ).rejects.toThrow(message)
      expect(db.queriesFor('number_sequences', 'insert')).toHaveLength(0)
    })

    it('rejects a duplicate sequence name', async () => {
      db.setTable('number_sequences:select', { data: [sequenceRow()] })
      await expect(service.createSequence({ company_id: COMPANY, sequence_name: 'invoice' })).rejects.toThrow(
        "Number sequence 'invoice' already exists"
      )
    })
  })

  describe('updateSequence', () => {
    it('validates padding/increment changes before writing', async () => {
      await expect(service.updateSequence('seq-1', { padding: 20 })).rejects.toThrow('Padding must be between 1 and 15')
      expect(db.queriesFor('number_sequences', 'update')).toHaveLength(0)
    })

    it('updates and stamps updated_at', async () => {
      db.setTable('number_sequences:update', ({ payload }) => ({ data: [sequenceRow(payload)] }))
      const updated = await service.updateSequence('seq-1', { prefix: 'BILL' })
      const q = db.queriesFor('number_sequences', 'update')[0]
      expect(filterValue(q, 'eq', 'id')).toBe('seq-1')
      expect(q.payload).toMatchObject({ prefix: 'BILL', updated_at: expect.any(String) })
      expect(updated.prefix).toBe('BILL')
    })
  })

  describe('resetSequence', () => {
    it('resets the counter to 0 and records the reset date', async () => {
      db.setTable('number_sequences:update', ({ payload }) => ({ data: [sequenceRow(payload)] }))

      const result = await service.resetSequence('seq-1')

      const q = db.queriesFor('number_sequences', 'update')[0]
      expect(q.payload).toMatchObject({ current_value: 0, last_reset_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })
      expect(filterValue(q, 'eq', 'id')).toBe('seq-1')
      expect(result.current_value).toBe(0)
    })

    it('throws on failure', async () => {
      db.setTable('number_sequences:update', { error: { message: 'denied' } })
      await expect(service.resetSequence('seq-1')).rejects.toThrow('Failed to reset number sequence: denied')
    })
  })

  describe('reads', () => {
    it('getSequence returns null when the row does not exist', async () => {
      db.setTable('number_sequences', { data: [] })
      await expect(service.getSequence(COMPANY, 'invoice')).resolves.toBeNull()
    })

    it('getSequence throws on other errors', async () => {
      db.setTable('number_sequences', { error: { code: '42501', message: 'permission denied' } })
      await expect(service.getSequence(COMPANY, 'invoice')).rejects.toThrow('permission denied')
    })

    it('getSequences filters by company and orders by name', async () => {
      db.setTable('number_sequences', { data: [sequenceRow()] })
      const rows = await service.getSequences(COMPANY)
      const q = db.queriesFor('number_sequences')[0]
      expect(rows).toHaveLength(1)
      expect(filterValue(q, 'eq', 'company_id')).toBe(COMPANY)
      expect(q.modifiers[0]).toEqual({ method: 'order', args: ['sequence_name'] })
    })

    it('getSequenceHistory returns the newest entries first with a limit', async () => {
      db.setTable('number_sequence_history', { data: [{ id: 'h1' }] })
      await service.getSequenceHistory('seq-1', 10)
      const q = db.queriesFor('number_sequence_history')[0]
      expect(q.modifiers).toEqual([
        { method: 'order', args: ['generated_at', { ascending: false }] },
        { method: 'limit', args: [10] },
      ])
    })

    it('getHistoryByReference returns null when nothing matches', async () => {
      db.setTable('number_sequence_history', { data: [] })
      await expect(service.getHistoryByReference('invoice', 'x')).resolves.toBeNull()
    })
  })

  describe('createDefaultSequences', () => {
    it('creates only the sequences that are missing', async () => {
      db.setTable('number_sequences:select', ({ filters }) => {
        const name = filters.find(f => f.args[0] === 'sequence_name')?.args[1]
        return { data: name === SEQUENCE_NAMES.INVOICE ? [sequenceRow()] : [] }
      })
      db.setTable('number_sequences:insert', ({ payload }) => ({ data: [sequenceRow(payload)] }))

      const created = await service.createDefaultSequences(COMPANY)

      expect(created.map(s => s.sequence_name)).toEqual([
        SEQUENCE_NAMES.PURCHASE_ORDER,
        SEQUENCE_NAMES.SALES_ORDER,
        SEQUENCE_NAMES.QUOTATION,
        SEQUENCE_NAMES.PRODUCTION_ORDER,
      ])
    })
  })

  describe('duplicateSequence', () => {
    it('copies the configuration under a new name', async () => {
      db.setTable(
        'number_sequences:select',
        queue({ data: [sequenceRow({ prefix: 'SO', padding: 4, reset_frequency: 'yearly' })] }, { data: [] })
      )
      db.setTable('number_sequences:insert', ({ payload }) => ({ data: [sequenceRow(payload)] }))

      const copy = await service.duplicateSequence('seq-1', 'sales_order_b')

      expect(copy).toMatchObject({ sequence_name: 'sales_order_b', prefix: 'SO', padding: 4, reset_frequency: 'yearly' })
    })
  })

  describe('getAvailablePlaceholders', () => {
    it('lists the date placeholders with current examples', () => {
      const placeholders = service.getAvailablePlaceholders()
      expect(placeholders.map(p => p.placeholder)).toEqual(['{YYYY}', '{YY}', '{MM}', '{DD}'])
      expect(placeholders[0].example).toBe(String(new Date().getFullYear()))
    })
  })
})
