/**
 * Unit tests for NLP Engine
 * Tests Hindi-English intent classification and entity extraction (rule based, offline).
 * Requirements: 3.1, 3.2, 3.3, 3.4
 */

import { HindiNLPEngine, BUSINESS_PHRASES } from '../nlp-engine'

// BaseAIService logs to Supabase; keep it offline.
jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, supabase: client, __client: client }
})

describe('HindiNLPEngine', () => {
  let service: HindiNLPEngine

  beforeEach(() => {
    service = new HindiNLPEngine()
  })

  describe('processQuery', () => {
    it('should understand Hinglish query "kitna stock hai"', async () => {
      const response = await service.processQuery({ text: 'kitna stock hai', userId: 'user-1' })

      expect(response.intent).toBe('check_inventory')
      expect(response.action).toBe('getInventoryLevels')
      expect(response.confidence).toBeGreaterThan(0.7)
      expect(response.response).toEqual(expect.any(String))
      expect(response.language).toBe('hinglish')
    })

    it('should understand English query "what is my stock"', async () => {
      const response = await service.processQuery({ text: 'what is my stock', userId: 'user-1' })

      expect(response.intent).toBe('check_inventory')
      expect(response.confidence).toBeGreaterThan(0.7)
      expect(response.language).toBe('en')
    })

    it('should understand Hinglish query "aaj ka sale dikhao"', async () => {
      const response = await service.processQuery({ text: 'aaj ka sale dikhao', language: 'hinglish' })

      expect(response.intent).toBe('today_sales')
      expect(response.action).toBe('getTodaySales')
    })

    it('should understand Devanagari Hindi', async () => {
      const response = await service.processQuery({ text: 'स्टॉक कितना है' })

      expect(response.language).toBe('hi')
    })

    it.each([
      ['udhar khata dikhao', 'check_credit'],
      ['bill banao', 'create_invoice'],
      ['maal mangao', 'create_purchase_order'],
    ])('should map the business phrase "%s" to %s', async (text, intent) => {
      const response = await service.processQuery({ text })

      expect(response.intent).toBe(intent)
      expect(response.action).toBe(BUSINESS_PHRASES[intent].action)
    })

    it('should answer unknown queries honestly with zero confidence', async () => {
      const response = await service.processQuery({ text: 'xyzzy plugh' })

      expect(response).toMatchObject({ intent: 'unknown', action: 'unknown', confidence: 0 })
    })

    it('should not invent an invoice number from "bill banao"', async () => {
      const response = await service.processQuery({ text: 'bill banao' })

      expect(response.entities.invoice_number).toBeUndefined()
    })

    it('should still extract invoice numbers that contain digits', async () => {
      const response = await service.processQuery({ text: 'bill no. INV/2627/000123 bhejo' })
      expect(response.entities.invoice_number).toBe('INV/2627/000123')
    })
    it('should extract the customer from "customer Ramesh ka balance check karo"', async () => {
      const response = await service.processQuery({ text: 'customer Ramesh ka balance check karo' })

      expect(response.intent).toBe('customer_balance')
      expect(JSON.stringify(response.entities)).toContain('Ramesh')
    })
  })

  describe('detectLanguage', () => {
    it('should detect Hindi script', () => {
      expect((service as any).detectLanguage('स्टॉक कितना है')).toBe('hi')
    })

    it('should detect English', () => {
      expect((service as any).detectLanguage('what is my stock')).toBe('en')
    })

    it('should detect Hinglish', () => {
      expect((service as any).detectLanguage('kitna stock hai')).toBe('hinglish')
    })
  })

  describe('rule-based helpers', () => {
    it('should extract amounts and relative dates', () => {
      expect((service as any).extractNumbers('500 ka payment')).toContain(500)
      const [today] = (service as any).extractDates('aaj ka sale')
      expect(today.toDateString()).toBe(new Date().toDateString())
      const [date] = (service as any).extractDates('bill dated 15/08/2024')
      expect(date).toEqual(new Date(2024, 7, 15))
    })

    it('should extract keywords without stop words', () => {
      expect((service as any).extractKeywords('udhar khata ka hai dikhao')).toEqual(['udhar', 'khata', 'dikhao'])
    })

    it('should match intents by pattern similarity', () => {
      expect((service as any).ruleBasedIntentMatching('udhar khata')).toEqual({ intent: 'check_credit', confidence: 1 })
    })
  })

  describe('intent catalogue', () => {
    it('should expose the supported intents and their examples', () => {
      const intents = service.getSupportedIntents().map(i => i.name)

      expect(intents).toEqual(expect.arrayContaining(['check_inventory', 'check_credit', 'create_invoice', 'record_payment', 'gst_summary']))
      expect(service.getIntentExamples('check_credit')).toContain('udhar khata dikhao')
      expect(service.getIntentExamples('nope')).toEqual([])
    })

    it('should not pretend to execute actions', async () => {
      await expect(service.executeAction('createInvoice', {})).resolves.toMatchObject({ status: 'pending_implementation' })
    })
  })
})
