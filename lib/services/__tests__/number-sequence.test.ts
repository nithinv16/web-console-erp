// @ts-nocheck
/**
 * Unit tests for NumberSequenceService
 * Tests automatic number generation for documents
 * Requirements: 15.4
 */

import { NumberSequenceService } from '../number-sequence'
import { ValidationError } from '../../utils/errors'

const mockSupabase = {
  from: jest.fn(() => mockSupabase),
  select: jest.fn(() => mockSupabase),
  insert: jest.fn(() => mockSupabase),
  update: jest.fn(() => mockSupabase),
  eq: jest.fn(() => mockSupabase),
  single: jest.fn(() => mockSupabase),
  rpc: jest.fn(() => mockSupabase),
}

describe('NumberSequenceService', () => {
  let service: NumberSequenceService

  beforeEach(() => {
    jest.clearAllMocks()
    service = new NumberSequenceService(mockSupabase as any)
  })

  describe('generateNumber', () => {
    it('should generate number with prefix and padding', async () => {
      const mockSequence = {
        id: '1',
        prefix: 'INV',
        suffix: '',
        padding: 5,
        current_value: 123,
        increment: 1,
      }

      mockSupabase.single.mockResolvedValueOnce({
        data: mockSequence,
        error: null,
      })

      mockSupabase.single.mockResolvedValueOnce({
        data: { ...mockSequence, current_value: 124 },
        error: null,
      })

      const result = await service.generateNumber('comp1', 'invoice')

      expect(result).toBe('INV00124')
    })

    it('should generate number with suffix', async () => {
      const mockSequence = {
        id: '1',
        prefix: 'PO',
        suffix: '-2024',
        padding: 4,
        current_value: 99,
        increment: 1,
      }

      mockSupabase.single.mockResolvedValueOnce({
        data: mockSequence,
        error: null,
      })

      mockSupabase.single.mockResolvedValueOnce({
        data: { ...mockSequence, current_value: 100 },
        error: null,
      })

      const result = await service.generateNumber('comp1', 'purchase_order')

      expect(result).toBe('PO0100-2024')
    })

    it('should handle custom increment values', async () => {
      const mockSequence = {
        id: '1',
        prefix: 'SO',
        suffix: '',
        padding: 3,
        current_value: 100,
        increment: 5,
      }

      mockSupabase.single.mockResolvedValueOnce({
        data: mockSequence,
        error: null,
      })

      mockSupabase.single.mockResolvedValueOnce({
        data: { ...mockSequence, current_value: 105 },
        error: null,
      })

      const result = await service.generateNumber('comp1', 'sales_order')

      expect(result).toBe('SO105')
    })

    it('should handle no padding', async () => {
      const mockSequence = {
        id: '1',
        prefix: 'QT',
        suffix: '',
        padding: 0,
        current_value: 5,
        increment: 1,
      }

      mockSupabase.single.mockResolvedValueOnce({
        data: mockSequence,
        error: null,
      })

      mockSupabase.single.mockResolvedValueOnce({
        data: { ...mockSequence, current_value: 6 },
        error: null,
      })

      const result = await service.generateNumber('comp1', 'quotation')

      expect(result).toBe('QT6')
    })
  })

  describe('formatNumber', () => {
    it('should format number with padding', () => {
      const result = service.formatNumber(123, 'INV', '', 5)
      expect(result).toBe('INV00123')
    })

    it('should format number with prefix and suffix', () => {
      const result = service.formatNumber(45, 'PO', '-2024', 4)
      expect(result).toBe('PO0045-2024')
    })

    it('should handle numbers larger than padding', () => {
      const result = service.formatNumber(123456, 'INV', '', 3)
      expect(result).toBe('INV123456')
    })

    it('should handle zero padding', () => {
      const result = service.formatNumber(123, 'INV', '', 0)
      expect(result).toBe('INV123')
    })

    it('should handle no prefix or suffix', () => {
      const result = service.formatNumber(123, '', '', 5)
      expect(result).toBe('00123')
    })
  })

  describe('validateSequenceConfig', () => {
    it('should validate valid configuration', () => {
      const config = {
        prefix: 'INV',
        suffix: '',
        padding: 5,
        start_value: 1,
        increment: 1,
      }

      expect(() => service.validateSequenceConfig(config)).not.toThrow()
    })

    it('should reject negative padding', () => {
      const config = {
        prefix: 'INV',
        suffix: '',
        padding: -1,
        start_value: 1,
        increment: 1,
      }

      expect(() => service.validateSequenceConfig(config)).toThrow(
        ValidationError
      )
    })

    it('should reject zero or negative increment', () => {
      const config = {
        prefix: 'INV',
        suffix: '',
        padding: 5,
        start_value: 1,
        increment: 0,
      }

      expect(() => service.validateSequenceConfig(config)).toThrow(
        ValidationError
      )
    })

    it('should reject negative start value', () => {
      const config = {
        prefix: 'INV',
        suffix: '',
        padding: 5,
        start_value: -1,
        increment: 1,
      }

      expect(() => service.validateSequenceConfig(config)).toThrow(
        ValidationError
      )
    })
  })

  describe('resetSequence', () => {
    it('should reset sequence to start value', async () => {
      mockSupabase.single.mockResolvedValue({
        data: { id: '1', current_value: 1 },
        error: null,
      })

      await service.resetSequence('seq1', 1)

      expect(mockSupabase.update).toHaveBeenCalledWith({ current_value: 1 })
    })

    it('should reset to custom value', async () => {
      mockSupabase.single.mockResolvedValue({
        data: { id: '1', current_value: 100 },
        error: null,
      })

      await service.resetSequence('seq1', 100)

      expect(mockSupabase.update).toHaveBeenCalledWith({ current_value: 100 })
    })
  })

  describe('previewNumber', () => {
    it('should preview next number without incrementing', () => {
      const sequence = {
        prefix: 'INV',
        suffix: '-2024',
        padding: 5,
        current_value: 123,
        increment: 1,
      }

      const preview = service.previewNumber(sequence)

      expect(preview).toBe('INV00124-2024')
    })

    it('should preview with custom increment', () => {
      const sequence = {
        prefix: 'SO',
        suffix: '',
        padding: 4,
        current_value: 100,
        increment: 10,
      }

      const preview = service.previewNumber(sequence)

      expect(preview).toBe('SO0110')
    })
  })
})
