// @ts-nocheck
/**
 * Unit tests for NLP Engine
 * Tests Hindi-English intent classification and entity extraction
 * Requirements: 3.1, 3.2, 3.3, 3.4
 */

import { HindiNLPEngine } from '../nlp-engine'

const mockSupabase = {
  from: jest.fn(),
  rpc: jest.fn(),
} as any

describe('HindiNLPEngine', () => {
  let service: HindiNLPEngine

  beforeEach(() => {
    jest.clearAllMocks()
    service = new HindiNLPEngine(mockSupabase)
  })

  describe('processQuery', () => {
    it('should understand Hindi query "kitna stock hai"', async () => {
      const query = {
        text: 'kitna stock hai',
        language: 'hi' as const,
      }

      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          data: [{ product_id: 'p1', quantity: 100 }],
          error: null,
        }),
      })

      const response = await service.processQuery(query, 'user-1')

      expect(response.intent).toBe('check_inventory')
      expect(response.confidence).toBeGreaterThan(0.7)
      expect(response.response).toBeDefined()
    })

    it('should understand English query "what is my stock"', async () => {
      const query = {
        text: 'what is my stock',
        language: 'en' as const,
      }

      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          data: [{ product_id: 'p1', quantity: 100 }],
          error: null,
        }),
      })

      const response = await service.processQuery(query, 'user-1')

      expect(response.intent).toBe('check_inventory')
      expect(response.confidence).toBeGreaterThan(0.7)
    })

    it('should understand Hinglish query "aaj ka sale dikhao"', async () => {
      const query = {
        text: 'aaj ka sale dikhao',
        language: 'hinglish' as const,
      }

      mockSupabase.from.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          data: [{ date: '2024-01-01', total: 5000 }],
          error: null,
        }),
      })

      const response = await service.processQuery(query, 'user-1')

      expect(response.intent).toBe('today_sales')
      expect(response.action).toBe('getTodaySales')
    })

    it('should extract entities from query', async () => {
      const query = {
        text: 'customer Ramesh ka balance check karo',
        language: 'hinglish' as const,
      }

      const response = await service.processQuery(query, 'user-1')

      expect(response.entities).toBeDefined()
      expect(response.entities.customerName).toBe('Ramesh')
    })
  })

  describe('detectLanguage', () => {
    it('should detect Hindi script', () => {
      const text = 'स्टॉक कितना है'
      const language = (service as any).detectLanguage(text)

      expect(language).toBe('hi')
    })

    it('should detect English', () => {
      const text = 'what is my stock'
      const language = (service as any).detectLanguage(text)

      expect(language).toBe('en')
    })

    it('should detect Hinglish', () => {
      const text = 'kitna stock hai'
      const language = (service as any).detectLanguage(text)

      expect(language).toBe('hinglish')
    })
  })

  describe('extractBusinessTerms', () => {
    it('should extract business terms from query', () => {
      const text = 'udhar khata dikhao'
      const terms = (service as any).extractBusinessTerms(text)

      expect(terms).toContain('udhar')
      expect(terms).toContain('khata')
    })

    it('should recognize common business phrases', () => {
      const phrases = [
        'bill banao',
        'payment record karo',
        'maal mangao',
        'baki check karo',
      ]

      phrases.forEach(phrase => {
        const terms = (service as any).extractBusinessTerms(phrase)
        expect(terms.length).toBeGreaterThan(0)
      })
    })
  })
})
