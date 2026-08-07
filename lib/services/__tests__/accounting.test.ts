// @ts-nocheck
/**
 * Unit tests for AccountingService
 * Tests chart of accounts and account balance calculations
 * Requirements: 8.3
 */

import { AccountingService } from '../accounting'
import { ValidationError, NotFoundError } from '../../utils/errors'

const mockSupabase = {
  from: jest.fn(() => mockSupabase),
  select: jest.fn(() => mockSupabase),
  insert: jest.fn(() => mockSupabase),
  update: jest.fn(() => mockSupabase),
  eq: jest.fn(() => mockSupabase),
  single: jest.fn(() => mockSupabase),
  order: jest.fn(() => mockSupabase),
  is: jest.fn(() => mockSupabase),
}

describe('AccountingService', () => {
  let service: AccountingService

  beforeEach(() => {
    jest.clearAllMocks()
    service = new AccountingService(mockSupabase as any)
  })

  describe('createAccount', () => {
    it('should create account with valid data', async () => {
      const accountData = {
        company_id: 'comp1',
        account_code: '1000',
        account_name: 'Cash',
        account_type: 'asset' as const,
        is_active: true,
      }

      mockSupabase.single.mockResolvedValue({
        data: { id: '1', ...accountData, balance: 0 },
        error: null,
      })

      const result = await service.createAccount(accountData)

      expect(result).toBeDefined()
      expect(result.account_code).toBe('1000')
      expect(result.balance).toBe(0)
      expect(mockSupabase.insert).toHaveBeenCalled()
    })

    it('should validate required fields', async () => {
      const invalidData = {
        company_id: 'comp1',
        account_code: '',
        account_name: 'Cash',
      }

      await expect(
        service.createAccount(invalidData as any)
      ).rejects.toThrow(ValidationError)
    })

    it('should validate account type', async () => {
      const invalidData = {
        company_id: 'comp1',
        account_code: '1000',
        account_name: 'Cash',
        account_type: 'invalid',
      }

      await expect(
        service.createAccount(invalidData as any)
      ).rejects.toThrow(ValidationError)
    })

    it('should validate parent account exists', async () => {
      const accountData = {
        company_id: 'comp1',
        account_code: '1001',
        account_name: 'Petty Cash',
        account_type: 'asset' as const,
        parent_id: 'nonexistent',
      }

      mockSupabase.single.mockResolvedValueOnce({
        data: null,
        error: { message: 'Parent not found' },
      })

      await expect(service.createAccount(accountData)).rejects.toThrow()
    })
  })

  describe('getAccountBalance', () => {
    it('should calculate account balance from journal entries', async () => {
      const mockEntries = [
        { debit_amount: 1000, credit_amount: 0 },
        { debit_amount: 500, credit_amount: 0 },
        { debit_amount: 0, credit_amount: 300 },
      ]

      mockSupabase.select.mockResolvedValue({
        data: mockEntries,
        error: null,
      })

      const balance = await service.getAccountBalance('acc1')

      expect(balance).toBe(1200) // 1000 + 500 - 300
    })

    it('should handle accounts with no entries', async () => {
      mockSupabase.select.mockResolvedValue({
        data: [],
        error: null,
      })

      const balance = await service.getAccountBalance('acc1')

      expect(balance).toBe(0)
    })

    it('should calculate balance for liability accounts', async () => {
      const mockEntries = [
        { debit_amount: 0, credit_amount: 1000 },
        { debit_amount: 300, credit_amount: 0 },
      ]

      mockSupabase.select.mockResolvedValue({
        data: mockEntries,
        error: null,
      })

      const balance = await service.getAccountBalance('acc1', 'liability')

      expect(balance).toBe(700) // 1000 - 300 (credit balance)
    })
  })

  describe('getAccountHierarchy', () => {
    it('should build account hierarchy tree', async () => {
      const mockAccounts = [
        { id: '1', account_code: '1000', account_name: 'Assets', parent_id: null },
        { id: '2', account_code: '1100', account_name: 'Current Assets', parent_id: '1' },
        { id: '3', account_code: '1110', account_name: 'Cash', parent_id: '2' },
      ]

      mockSupabase.select.mockResolvedValue({
        data: mockAccounts,
        error: null,
      })

      const hierarchy = await service.getAccountHierarchy('comp1')

      expect(hierarchy).toBeDefined()
      expect(hierarchy.length).toBeGreaterThan(0)
      expect(hierarchy[0].children).toBeDefined()
    })

    it('should handle flat account structure', async () => {
      const mockAccounts = [
        { id: '1', account_code: '1000', account_name: 'Cash', parent_id: null },
        { id: '2', account_code: '2000', account_name: 'Revenue', parent_id: null },
      ]

      mockSupabase.select.mockResolvedValue({
        data: mockAccounts,
        error: null,
      })

      const hierarchy = await service.getAccountHierarchy('comp1')

      expect(hierarchy.length).toBe(2)
      expect(hierarchy[0].children).toEqual([])
    })
  })

  describe('validateAccountCode', () => {
    it('should validate unique account codes', async () => {
      mockSupabase.select.mockResolvedValue({
        data: [],
        error: null,
      })

      const isValid = await service.validateAccountCode('comp1', '1000')

      expect(isValid).toBe(true)
    })

    it('should reject duplicate account codes', async () => {
      mockSupabase.select.mockResolvedValue({
        data: [{ id: '1', account_code: '1000' }],
        error: null,
      })

      const isValid = await service.validateAccountCode('comp1', '1000')

      expect(isValid).toBe(false)
    })
  })

  describe('calculateTrialBalance', () => {
    it('should calculate trial balance for all accounts', async () => {
      const mockAccounts = [
        { id: '1', account_code: '1000', account_name: 'Cash', account_type: 'asset' },
        { id: '2', account_code: '2000', account_name: 'Revenue', account_type: 'revenue' },
      ]

      const mockEntries = {
        '1': [{ debit_amount: 1000, credit_amount: 0 }],
        '2': [{ debit_amount: 0, credit_amount: 1000 }],
      }

      mockSupabase.select.mockResolvedValueOnce({
        data: mockAccounts,
        error: null,
      })

      mockSupabase.select.mockResolvedValue({
        data: mockEntries['1'],
        error: null,
      })

      const trialBalance = await service.calculateTrialBalance('comp1')

      expect(trialBalance).toBeDefined()
      expect(trialBalance.total_debits).toBeDefined()
      expect(trialBalance.total_credits).toBeDefined()
      expect(trialBalance.is_balanced).toBeDefined()
    })

    it('should identify unbalanced trial balance', async () => {
      const mockAccounts = [
        { id: '1', account_code: '1000', account_name: 'Cash', account_type: 'asset' },
      ]

      mockSupabase.select.mockResolvedValueOnce({
        data: mockAccounts,
        error: null,
      })

      mockSupabase.select.mockResolvedValue({
        data: [{ debit_amount: 1000, credit_amount: 500 }],
        error: null,
      })

      const trialBalance = await service.calculateTrialBalance('comp1')

      expect(trialBalance.is_balanced).toBe(false)
    })
  })

  describe('getAccountsByType', () => {
    it('should filter accounts by type', async () => {
      const mockAccounts = [
        { id: '1', account_type: 'asset', account_name: 'Cash' },
        { id: '2', account_type: 'asset', account_name: 'Inventory' },
      ]

      mockSupabase.select.mockResolvedValue({
        data: mockAccounts,
        error: null,
      })

      const accounts = await service.getAccountsByType('comp1', 'asset')

      expect(accounts).toEqual(mockAccounts)
      expect(mockSupabase.eq).toHaveBeenCalledWith('account_type', 'asset')
    })

    it('should return empty array if no accounts found', async () => {
      mockSupabase.select.mockResolvedValue({
        data: [],
        error: null,
      })

      const accounts = await service.getAccountsByType('comp1', 'asset')

      expect(accounts).toEqual([])
    })
  })
})
