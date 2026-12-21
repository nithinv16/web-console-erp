/**
 * Unit tests for AccountingService
 * Tests chart of accounts management. Balances are maintained in the database
 * (update_account_balance / get_account_type_balance RPCs); the service methods
 * return `{ data, error }` instead of throwing.
 * Requirements: 8.3
 */

import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { filterValue } from '@/lib/__tests__/helpers/supabase-mock'
import { AccountingService } from '../accounting'

jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, supabase: client, __client: client }
})

const db: SupabaseMock = (jest.requireMock('@/lib/supabase') as any).__client

const account = (overrides: Record<string, any> = {}) => ({
  id: 'acc1',
  company_id: 'comp1',
  account_code: '1000',
  account_name: 'Cash',
  account_type: 'asset',
  parent_id: null,
  level: 0,
  balance: 0,
  is_system_account: false,
  is_active: true,
  ...overrides,
})

/** Route chart_of_accounts selects by the filters used. */
function accountsTable(rows: any[]) {
  db.setTable('chart_of_accounts:select', ({ filters }) => {
    const matches = rows.filter(r =>
      filters.every(f => {
        if (f.method === 'eq') return r[f.args[0]] === f.args[1]
        if (f.method === 'is') return r[f.args[0]] === f.args[1]
        return true
      })
    )
    return { data: matches }
  })
}

describe('AccountingService', () => {
  let service: AccountingService

  beforeEach(() => {
    db.reset()
    jest.spyOn(console, 'error').mockImplementation(() => {})
    service = new AccountingService()
  })

  afterEach(() => jest.restoreAllMocks())

  describe('createAccount', () => {
    it('should create account with valid data and zero balances', async () => {
      accountsTable([])
      db.setTable('chart_of_accounts:insert', ({ payload }) => ({ data: [{ id: 'new', ...payload }] }))

      const { data, error } = await service.createAccount({
        company_id: 'comp1',
        account_code: '1000',
        account_name: 'Cash',
        account_type: 'asset',
      })

      expect(error).toBeNull()
      expect(data).toMatchObject({ account_code: '1000', balance: 0, level: 0, currency: 'INR' })
      expect(db.queriesFor('chart_of_accounts', 'insert')[0].payload).toMatchObject({
        is_system_account: false,
        debit_balance: 0,
        credit_balance: 0,
      })
    })

    it('should reject a duplicate account code', async () => {
      accountsTable([account()])

      const { data, error } = await service.createAccount({
        company_id: 'comp1',
        account_code: '1000',
        account_name: 'Cash 2',
        account_type: 'asset',
      })

      expect(data).toBeNull()
      expect(error).toEqual({ message: 'Account code already exists' })
      expect(db.queriesFor('chart_of_accounts', 'insert')).toHaveLength(0)
    })

    it('should place a child one level below its parent', async () => {
      accountsTable([account({ id: 'parent', account_code: '1000', level: 1 })])
      db.setTable('chart_of_accounts:insert', ({ payload }) => ({ data: [{ id: 'new', ...payload }] }))

      const { data } = await service.createAccount({
        company_id: 'comp1',
        account_code: '1001',
        account_name: 'Petty Cash',
        account_type: 'asset',
        parent_id: 'parent',
      })

      expect(data?.level).toBe(2)
    })

    it('should return the database error on insert failure', async () => {
      accountsTable([])
      db.setTable('chart_of_accounts:insert', { error: { message: 'check violation' } })

      const { data, error } = await service.createAccount({
        company_id: 'comp1',
        account_code: '1000',
        account_name: 'Cash',
        account_type: 'invalid' as any,
      })

      expect(data).toBeNull()
      expect(error).toMatchObject({ message: 'check violation' })
    })
  })

  describe('updateAccount / deleteAccount', () => {
    it('refuses to modify system accounts', async () => {
      accountsTable([account({ is_system_account: true })])

      const { error } = await service.updateAccount('acc1', { account_name: 'x' })

      expect(error).toEqual({ message: 'Cannot modify system accounts' })
      expect(db.queriesFor('chart_of_accounts', 'update')).toHaveLength(0)
    })

    it('recomputes the level when the parent changes', async () => {
      accountsTable([account(), account({ id: 'p', account_code: '2000', level: 2 })])
      db.setTable('chart_of_accounts:update', ({ payload }) => ({ data: [{ ...account(), ...payload }] }))

      await service.updateAccount('acc1', { parent_id: 'p' })
      await service.updateAccount('acc1', { parent_id: '' })

      const [toChild, toRoot] = db.queriesFor('chart_of_accounts', 'update')
      expect(toChild.payload).toMatchObject({ parent_id: 'p', level: 3 })
      expect(toRoot.payload).toMatchObject({ level: 0 })
    })

    it.each([
      [[], 'Account not found'],
      [[account({ is_system_account: true })], 'Cannot delete system accounts'],
      [[account({ balance: 50 })], 'Cannot delete account with non-zero balance'],
      [[account(), account({ id: 'child', account_code: '1001', parent_id: 'acc1' })], 'Cannot delete account with child accounts'],
    ])('refuses to delete when %#', async (rows, message) => {
      accountsTable(rows as any[])

      const result = await service.deleteAccount('acc1')

      expect(result).toEqual({ success: false, error: { message } })
      expect(db.queriesFor('chart_of_accounts', 'delete')).toHaveLength(0)
    })

    it('deletes an empty leaf account', async () => {
      accountsTable([account()])

      await expect(service.deleteAccount('acc1')).resolves.toEqual({ success: true, error: null })
      expect(filterValue(db.queriesFor('chart_of_accounts', 'delete')[0], 'eq', 'id')).toBe('acc1')
    })
  })

  describe('balances (database RPCs)', () => {
    it('updateAccountBalance posts debit/credit through the RPC', async () => {
      await expect(service.updateAccountBalance('acc1', 1000, 300)).resolves.toEqual({ success: true, error: null })
      expect(db.rpcCalls('update_account_balance')[0].args).toEqual({
        p_account_id: 'acc1',
        p_debit_amount: 1000,
        p_credit_amount: 300,
      })
    })

    it('updateAccountBalance reports RPC failures', async () => {
      db.setRpc('update_account_balance', { error: { message: 'denied' } })
      const result = await service.updateAccountBalance('acc1', 1)
      expect(result.success).toBe(false)
    })

    it('getAccountTypeBalance returns the RPC value', async () => {
      db.setRpc('get_account_type_balance', { data: 1200 })
      await expect(service.getAccountTypeBalance('comp1', 'asset')).resolves.toEqual({ data: 1200, error: null })
    })

    it('getBalanceSummary covers every account type', async () => {
      accountsTable([account(), account({ id: 'l1', account_type: 'liability' })])
      db.setRpc('get_account_type_balance', (args: any) => ({ data: args.p_account_type === 'asset' ? 500 : null }))

      const { data } = await service.getBalanceSummary('comp1')

      expect(data?.map(s => s.account_type)).toEqual(['asset', 'liability', 'equity', 'revenue', 'expense'])
      expect(data?.[0]).toMatchObject({ total_balance: 500, accounts: [expect.objectContaining({ id: 'acc1' })] })
      expect(data?.[1].total_balance).toBe(0)
    })
  })

  describe('getAccountHierarchy / buildAccountTree', () => {
    it('loads the hierarchy from the RPC', async () => {
      db.setRpc('get_account_hierarchy', { data: [{ id: '1', children: [] }] })
      const { data } = await service.getAccountHierarchy('comp1')
      expect(data).toEqual([{ id: '1', children: [] }])
      expect(db.rpcCalls('get_account_hierarchy')[0].args).toEqual({ p_company_id: 'comp1' })
    })

    it('should build account hierarchy tree', () => {
      const tree = service.buildAccountTree([
        account({ id: '1', account_code: '1000', account_name: 'Assets' }),
        account({ id: '2', account_code: '1100', account_name: 'Current Assets', parent_id: '1' }),
        account({ id: '3', account_code: '1110', account_name: 'Cash', parent_id: '2' }),
      ] as any)

      expect(tree).toHaveLength(1)
      expect(tree[0].children?.[0].children?.[0]).toMatchObject({ id: '3', path: '1000 > 1100 > 1110' })
    })

    it('should handle flat account structure and orphans', () => {
      const tree = service.buildAccountTree([
        account({ id: '1', account_code: '1000' }),
        account({ id: '2', account_code: '2000', parent_id: 'missing' }),
      ] as any)

      expect(tree).toHaveLength(2)
      expect(tree[0].children).toEqual([])
    })
  })

  describe('getAccounts', () => {
    it('should filter accounts by type, activity and root level', async () => {
      db.setTable('chart_of_accounts', { data: [account()] })

      const { data } = await service.getAccounts('comp1', { account_type: 'asset', is_active: true, parent_id: null })

      expect(data).toHaveLength(1)
      const q = db.queriesFor('chart_of_accounts')[0]
      expect(filterValue(q, 'eq', 'company_id')).toBe('comp1')
      expect(filterValue(q, 'eq', 'account_type')).toBe('asset')
      expect(filterValue(q, 'eq', 'is_active')).toBe(true)
      expect(filterValue(q, 'is', 'parent_id')).toBeNull()
    })

    it('returns the error instead of throwing', async () => {
      db.setTable('chart_of_accounts', { error: { message: 'boom' } })
      await expect(service.getAccounts('comp1')).resolves.toEqual({ data: null, error: { message: 'boom' } })
    })

    it('sanitises the search term used in the or() filter', async () => {
      db.setTable('chart_of_accounts', { data: [] })

      await service.getAccounts('comp1', { search: 'x%,is_system_account.eq.true' })

      const orArg = db.queriesFor('chart_of_accounts')[0].filters.find(f => f.method === 'or')?.args[0]
      expect(orArg).not.toContain(',is_system_account.eq.true')
    })
  })

  describe('account codes', () => {
    it('validateAccountCode accepts upper-case alphanumerics and hyphens', () => {
      expect(service.validateAccountCode('1000')).toBe(true)
      expect(service.validateAccountCode('AR-100')).toBe(true)
      expect(service.validateAccountCode('ar 100')).toBe(false)
      expect(service.validateAccountCode('')).toBe(false)
    })

    it('generateNextAccountCode steps by 10 under the parent prefix', async () => {
      accountsTable([
        account({ id: 'p', account_code: '10' }),
        account({ id: 'a', account_code: '1010' }),
        account({ id: 'b', account_code: '1020' }),
        account({ id: 'c', account_code: '2000' }),
      ])

      await expect(service.generateNextAccountCode('comp1', 'p')).resolves.toEqual({ data: '1030', error: null })
    })
  })
})
