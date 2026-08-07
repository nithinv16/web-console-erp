// @ts-nocheck
/**
 * Unit tests for CompanyService
 * Tests company management operations
 * Requirements: 2.1, 2.5, 15.1
 */

import { CompanyService } from '../company'
import { ValidationError, NotFoundError } from '../../utils/errors'

// Mock Supabase client
const mockSupabase = {
  from: jest.fn(() => mockSupabase),
  select: jest.fn(() => mockSupabase),
  insert: jest.fn(() => mockSupabase),
  update: jest.fn(() => mockSupabase),
  delete: jest.fn(() => mockSupabase),
  eq: jest.fn(() => mockSupabase),
  single: jest.fn(() => mockSupabase),
  order: jest.fn(() => mockSupabase),
}

describe('CompanyService', () => {
  let service: CompanyService

  beforeEach(() => {
    jest.clearAllMocks()
    service = new CompanyService(mockSupabase as any)
  })

  describe('createCompany', () => {
    it('should create a company with valid data', async () => {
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

      mockSupabase.single.mockResolvedValue({
        data: { id: '1', ...companyData },
        error: null,
      })

      const result = await service.createCompany(companyData)

      expect(result).toBeDefined()
      expect(result.name).toBe('Test Company')
      expect(mockSupabase.from).toHaveBeenCalledWith('companies')
      expect(mockSupabase.insert).toHaveBeenCalled()
    })

    it('should validate required fields', async () => {
      const invalidData = {
        name: '',
        registration_number: 'REG123',
      }

      await expect(service.createCompany(invalidData as any)).rejects.toThrow(
        ValidationError
      )
    })

    it('should validate GST number format', async () => {
      const invalidData = {
        name: 'Test Company',
        gst_number: 'INVALID',
      }

      await expect(service.createCompany(invalidData as any)).rejects.toThrow(
        ValidationError
      )
    })

    it('should validate PAN number format', async () => {
      const invalidData = {
        name: 'Test Company',
        pan_number: 'INVALID',
      }

      await expect(service.createCompany(invalidData as any)).rejects.toThrow(
        ValidationError
      )
    })
  })

  describe('getCompany', () => {
    it('should retrieve company by ID', async () => {
      const mockCompany = {
        id: '1',
        name: 'Test Company',
        status: 'active',
      }

      mockSupabase.single.mockResolvedValue({
        data: mockCompany,
        error: null,
      })

      const result = await service.getCompany('1')

      expect(result).toEqual(mockCompany)
      expect(mockSupabase.from).toHaveBeenCalledWith('companies')
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', '1')
    })

    it('should throw NotFoundError if company does not exist', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Not found' },
      })

      await expect(service.getCompany('999')).rejects.toThrow(NotFoundError)
    })
  })

  describe('updateCompany', () => {
    it('should update company with valid data', async () => {
      const updateData = {
        name: 'Updated Company',
        status: 'active',
      }

      mockSupabase.single.mockResolvedValue({
        data: { id: '1', ...updateData },
        error: null,
      })

      const result = await service.updateCompany('1', updateData)

      expect(result.name).toBe('Updated Company')
      expect(mockSupabase.update).toHaveBeenCalledWith(updateData)
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', '1')
    })

    it('should validate update data', async () => {
      const invalidData = {
        gst_number: 'INVALID',
      }

      await expect(
        service.updateCompany('1', invalidData)
      ).rejects.toThrow(ValidationError)
    })
  })

  describe('listCompanies', () => {
    it('should list all companies', async () => {
      const mockCompanies = [
        { id: '1', name: 'Company 1' },
        { id: '2', name: 'Company 2' },
      ]

      mockSupabase.select.mockResolvedValue({
        data: mockCompanies,
        error: null,
      })

      const result = await service.listCompanies()

      expect(result).toEqual(mockCompanies)
      expect(mockSupabase.from).toHaveBeenCalledWith('companies')
      expect(mockSupabase.order).toHaveBeenCalled()
    })

    it('should filter by status', async () => {
      const mockCompanies = [{ id: '1', name: 'Active Company' }]

      mockSupabase.select.mockResolvedValue({
        data: mockCompanies,
        error: null,
      })

      const result = await service.listCompanies({ status: 'active' })

      expect(result).toEqual(mockCompanies)
      expect(mockSupabase.eq).toHaveBeenCalledWith('status', 'active')
    })
  })

  describe('deleteCompany', () => {
    it('should delete company by ID', async () => {
      mockSupabase.delete.mockResolvedValue({
        data: null,
        error: null,
      })

      await service.deleteCompany('1')

      expect(mockSupabase.from).toHaveBeenCalledWith('companies')
      expect(mockSupabase.delete).toHaveBeenCalled()
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', '1')
    })

    it('should handle deletion errors', async () => {
      mockSupabase.delete.mockResolvedValue({
        data: null,
        error: { message: 'Cannot delete' },
      })

      await expect(service.deleteCompany('1')).rejects.toThrow()
    })
  })
})
