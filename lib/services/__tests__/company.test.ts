/**
 * Unit tests for CompanyService
 * Tests company management operations
 * Requirements: 2.1, 2.5, 15.1
 */

import type { SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'
import { filterValue } from '@/lib/__tests__/helpers/supabase-mock'
import { CompanyService } from '../company'
import { ApiError, ErrorCode } from '../../utils/errors'

jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, supabase: client, __client: client }
})

const db: SupabaseMock = (jest.requireMock('@/lib/supabase') as any).__client

const companyData = {
  name: 'Test Company',
  registration_number: 'REG123',
  gst_number: '27AAPFU0939F1ZV',
  pan_number: 'ABCDE1234F',
  address: {
    street: '123 Main St',
    city: 'Mumbai',
    state: 'Maharashtra',
    postal_code: '400001',
    country: 'India',
  },
}

describe('CompanyService', () => {
  let service: CompanyService

  beforeEach(() => {
    db.reset()
    service = new CompanyService()
  })

  describe('createCompany', () => {
    it('should create a company with valid data', async () => {
      db.setTable('companies:insert', ({ payload }) => ({ data: [{ id: '1', ...payload }] }))

      const result = await service.createCompany(companyData as any)

      expect(result.name).toBe('Test Company')
      const insert = db.queriesFor('companies', 'insert')[0]
      expect(insert.payload).toEqual(companyData)
      expect(insert.returning).toBe(true)
    })

    it('should wrap database errors', async () => {
      db.setTable('companies:insert', { error: { code: '23505', message: 'duplicate key' } })

      await expect(service.createCompany(companyData as any)).rejects.toMatchObject({
        code: ErrorCode.INTERNAL_ERROR,
        message: 'Error creating company: duplicate key',
      })
    })

    it('should reject an invalid GST number before inserting', async () => {
      db.setTable('companies:insert', ({ payload }) => ({ data: [{ id: '1', ...payload }] }))

      await expect(service.createCompany({ name: 'Test Company', gst_number: 'INVALID' } as any)).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
      })
      expect(db.queriesFor('companies', 'insert')).toHaveLength(0)
    })
  })

  describe('validateCompanyData', () => {
    it('accepts valid data', () => {
      expect(service.validateCompanyData({ ...companyData, email: 'a@b.co', phone: '98765 43210' } as any)).toEqual({
        isValid: true,
        errors: [],
      })
    })

    it('reports every invalid field', () => {
      const result = service.validateCompanyData({
        name: 'A',
        gst_number: 'INVALID',
        pan_number: 'INVALID',
        email: 'nope',
        phone: '123',
      } as any)
      expect(result.isValid).toBe(false)
      expect(result.errors).toEqual([
        'Company name must be at least 2 characters long',
        'Invalid GST number format',
        'Invalid PAN number format',
        'Invalid email format',
        'Invalid phone number format',
      ])
    })
  })

  describe('getCompanyById', () => {
    it('should retrieve company by ID', async () => {
      const mockCompany = { id: '1', name: 'Test Company', settings: {} }
      db.setTable('companies', { data: [mockCompany] })

      const result = await service.getCompanyById('1')

      expect(result).toEqual(mockCompany)
      expect(filterValue(db.queriesFor('companies')[0], 'eq', 'id')).toBe('1')
    })

    it('should throw NOT_FOUND if company does not exist', async () => {
      db.setTable('companies', { data: [] })

      await expect(service.getCompanyById('999')).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND })
    })

    it('should fail (not return fake data) when the company is missing', async () => {
      db.setTable('companies', { data: [] })
      await expect(service.getCompanyById('999')).rejects.toBeInstanceOf(ApiError)
    })
  })

  describe('getUserCompanies', () => {
    it('returns [] when the profile has no company', async () => {
      db.setTable('profiles', { data: [{ company_id: null }] })
      await expect(service.getUserCompanies('user-1')).resolves.toEqual([])
      expect(db.queriesFor('companies')).toHaveLength(0)
    })

    it("returns the profile's company", async () => {
      db.setTable('profiles', { data: [{ company_id: 'c1' }] })
      db.setTable('companies', { data: [{ id: 'c1', name: 'Mine' }] })
      await expect(service.getUserCompanies('user-1')).resolves.toEqual([{ id: 'c1', name: 'Mine' }])
      expect(filterValue(db.queriesFor('companies')[0], 'eq', 'id')).toBe('c1')
    })
  })

  describe('updateCompany', () => {
    it('should update company with valid data', async () => {
      const updateData = { name: 'Updated Company' }
      db.setTable('companies:update', ({ payload }) => ({ data: [{ id: '1', ...payload }] }))

      const result = await service.updateCompany('1', updateData as any)

      expect(result.name).toBe('Updated Company')
      const q = db.queriesFor('companies', 'update')[0]
      expect(q.payload).toEqual(updateData)
      expect(filterValue(q, 'eq', 'id')).toBe('1')
    })

    it('should merge settings with the existing ones', async () => {
      db.setTable('companies:select', { data: [{ id: '1', settings: { currency: 'INR', timezone: 'Asia/Kolkata' } }] })
      db.setTable('companies:update', ({ payload }) => ({ data: [{ id: '1', ...payload }] }))

      await service.updateCompanySettings('1', { timezone: 'UTC', date_format: 'DD/MM/YYYY' })

      expect(db.queriesFor('companies', 'update')[0].payload).toEqual({
        settings: { currency: 'INR', timezone: 'UTC', date_format: 'DD/MM/YYYY' },
      })
    })
  })

  describe('uploadCompanyLogo', () => {
    it('rejects unsupported file types and oversized files', async () => {
      const gif = { name: 'a.gif', type: 'image/gif', size: 10 } as File
      await expect(service.uploadCompanyLogo('1', gif)).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR })
      const huge = { name: 'a.png', type: 'image/png', size: 6 * 1024 * 1024 } as File
      await expect(service.uploadCompanyLogo('1', huge)).rejects.toThrow('File size exceeds 5MB limit.')
      expect(db.storage.from).not.toHaveBeenCalled()
    })

    it('uploads to storage and stores the public URL', async () => {
      db.setTable('companies:update', ({ payload }) => ({ data: [{ id: '1', ...payload }] }))
      const png = { name: 'logo.png', type: 'image/png', size: 1000 } as File

      const result = await service.uploadCompanyLogo('1', png)

      expect(db.storage.from).toHaveBeenCalledWith('company-assets')
      expect(result.path).toMatch(/^company-logos\/1-\d+\.png$/)
      expect(db.queriesFor('companies', 'update')[0].payload).toEqual({ logo_url: result.url })
    })
  })

  describe('getSubscriptionStatus', () => {
    it('defaults to the free/active plan', async () => {
      db.setTable('companies', { data: [{ id: '1' }] })
      await expect(service.getSubscriptionStatus('1')).resolves.toEqual({ plan: 'free', status: 'active', expiresAt: undefined })
    })
  })

  describe('getAll (list companies)', () => {
    it('should list companies with filters and ordering', async () => {
      const mockCompanies = [{ id: '1', name: 'Active Company' }]
      db.setTable('companies', { data: mockCompanies })

      const result = await service.getAll({ filters: { status: 'active' }, orderBy: { column: 'name' } })

      expect(result).toEqual(mockCompanies)
      const q = db.queriesFor('companies')[0]
      expect(filterValue(q, 'eq', 'status')).toBe('active')
      expect(q.modifiers).toContainEqual({ method: 'order', args: ['name', { ascending: true }] })
    })
  })

  describe('delete', () => {
    it('should delete company by ID', async () => {
      await service.delete('1')

      const q = db.queriesFor('companies', 'delete')[0]
      expect(filterValue(q, 'eq', 'id')).toBe('1')
    })

    it('should handle deletion errors', async () => {
      db.setTable('companies:delete', { error: { message: 'Cannot delete' } })

      await expect(service.delete('1')).rejects.toMatchObject({ code: ErrorCode.DATABASE_ERROR })
    })
  })
})
