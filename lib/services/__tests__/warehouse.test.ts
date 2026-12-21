/**
 * Unit tests for Warehouse Service
 * These tests verify warehouse management, capacity calculations, and selection logic
 */

import { WarehouseService } from '../warehouse'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import type { Database } from '@/types/database'
import { queue, type SupabaseMock } from '@/lib/__tests__/helpers/supabase-mock'

type Warehouse = Database['public']['Tables']['warehouses']['Row'] & Record<string, any>

jest.mock('@/lib/supabase', () => {
  const { createSupabaseMock } = jest.requireActual('@/lib/__tests__/helpers/supabase-mock')
  const client = createSupabaseMock()
  return { createClient: () => client, supabase: client, __client: client }
})

const db: SupabaseMock = (jest.requireMock('@/lib/supabase') as any).__client

/** All recorded calls of a filter/modifier method across the warehouse queries. */
const callsOf = (method: string) =>
  db.queriesFor('warehouses').flatMap(q => [...q.filters, ...q.modifiers]).filter(f => f.method === method).map(f => f.args)

describe('WarehouseService', () => {
  let warehouseService: WarehouseService

  beforeEach(() => {
    db.reset()
    warehouseService = new WarehouseService()
  })

  describe('Warehouse Capacity Calculations', () => {
    it('should calculate utilization percentage correctly', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Main Warehouse',
          capacity: 1000,
          current_utilization: 750,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: '2',
          company_id: 'company-1',
          code: 'WH-002',
          name: 'Secondary Warehouse',
          capacity: 500,
          current_utilization: 100,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const result = await warehouseService.getByCompany('company-1')

      expect(result).toHaveLength(2)
      expect(result[0].utilization_percentage).toBe(75) // 750/1000 * 100
      expect(result[1].utilization_percentage).toBe(20) // 100/500 * 100
    })

    it('should handle warehouses with no capacity limit', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Unlimited Warehouse',
          capacity: null,
          current_utilization: 500,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const result = await warehouseService.getByCompany('company-1')

      expect(result[0].utilization_percentage).toBe(0)
      expect(result[0].is_near_capacity).toBe(false)
    })

    it('should identify warehouses near capacity (>=80%)', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Near Capacity',
          capacity: 1000,
          current_utilization: 850,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: '2',
          company_id: 'company-1',
          code: 'WH-002',
          name: 'Normal',
          capacity: 1000,
          current_utilization: 500,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const result = await warehouseService.getByCompany('company-1')

      expect(result[0].is_near_capacity).toBe(true)
      expect(result[1].is_near_capacity).toBe(false)
    })

    it('should check if warehouse has capacity for additional items', async () => {
      const mockWarehouse: Warehouse = {
        id: '1',
        company_id: 'company-1',
        code: 'WH-001',
        name: 'Test Warehouse',
        capacity: 1000,
        current_utilization: 700,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      db.setTable('warehouses', { data: mockWarehouse, error: null })

      const hasCapacity = await warehouseService.hasCapacity('1', 200)
      expect(hasCapacity).toBe(true)

      const noCapacity = await warehouseService.hasCapacity('1', 400)
      expect(noCapacity).toBe(false)
    })

    it('should return true for unlimited capacity warehouses', async () => {
      const mockWarehouse: Warehouse = {
        id: '1',
        company_id: 'company-1',
        code: 'WH-001',
        name: 'Unlimited Warehouse',
        capacity: null,
        current_utilization: 5000,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      db.setTable('warehouses', { data: mockWarehouse, error: null })

      const hasCapacity = await warehouseService.hasCapacity('1', 10000)
      expect(hasCapacity).toBe(true)
    })

    it('should validate utilization cannot be negative', async () => {
      await expect(
        warehouseService.updateUtilization('1', -100)
      ).rejects.toThrow(ApiError)

      await expect(
        warehouseService.updateUtilization('1', -100)
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Utilization cannot be negative',
      })
    })
  })

  describe('Warehouse Capacity Alerts', () => {
    it('should generate warning alerts for warehouses at 80-94% capacity', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Warning Warehouse',
          capacity: 1000,
          current_utilization: 850,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const alerts = await warehouseService.getCapacityAlerts('company-1')

      expect(alerts).toHaveLength(1)
      expect(alerts[0].alert_level).toBe('warning')
      expect(alerts[0].utilization_percentage).toBe(85)
    })

    it('should generate critical alerts for warehouses at >=95% capacity', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Critical Warehouse',
          capacity: 1000,
          current_utilization: 980,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const alerts = await warehouseService.getCapacityAlerts('company-1')

      expect(alerts).toHaveLength(1)
      expect(alerts[0].alert_level).toBe('critical')
      expect(alerts[0].utilization_percentage).toBe(98)
    })

    it('should not generate alerts for warehouses below 80% capacity', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Normal Warehouse',
          capacity: 1000,
          current_utilization: 500,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const alerts = await warehouseService.getCapacityAlerts('company-1')

      expect(alerts).toHaveLength(0)
    })

    it('should sort alerts by utilization percentage (highest first)', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Warehouse 1',
          capacity: 1000,
          current_utilization: 850,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: '2',
          company_id: 'company-1',
          code: 'WH-002',
          name: 'Warehouse 2',
          capacity: 1000,
          current_utilization: 980,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: '3',
          company_id: 'company-1',
          code: 'WH-003',
          name: 'Warehouse 3',
          capacity: 1000,
          current_utilization: 900,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const alerts = await warehouseService.getCapacityAlerts('company-1')

      expect(alerts).toHaveLength(3)
      expect(alerts[0].utilization_percentage).toBe(98)
      expect(alerts[1].utilization_percentage).toBe(90)
      expect(alerts[2].utilization_percentage).toBe(85)
    })
  })

  describe('Warehouse Selection Logic', () => {
    it('should get all warehouses for a company', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Warehouse 1',
          capacity: 1000,
          current_utilization: 500,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: '2',
          company_id: 'company-1',
          code: 'WH-002',
          name: 'Warehouse 2',
          capacity: 500,
          current_utilization: 200,
          status: 'inactive',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const result = await warehouseService.getByCompany('company-1')

      expect(result).toHaveLength(2)
      expect(callsOf('eq')).toContainEqual(['company_id', 'company-1'])
    })

    it('should get only active warehouses', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Active Warehouse',
          capacity: 1000,
          current_utilization: 500,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const result = await warehouseService.getActiveByCompany('company-1')

      expect(result).toHaveLength(1)
      expect(callsOf('eq')).toContainEqual(['company_id', 'company-1'])
      expect(callsOf('eq')).toContainEqual(['status', 'active'])
    })

    it('should get warehouse by code', async () => {
      const mockWarehouse: Warehouse = {
        id: '1',
        company_id: 'company-1',
        code: 'WH-001',
        name: 'Test Warehouse',
        capacity: 1000,
        current_utilization: 500,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      db.setTable('warehouses', { data: mockWarehouse, error: null })

      const result = await warehouseService.getByCode('company-1', 'WH-001')

      expect(result).toEqual(mockWarehouse)
      expect(callsOf('eq')).toContainEqual(['company_id', 'company-1'])
      expect(callsOf('eq')).toContainEqual(['code', 'WH-001'])
    })

    it('should return null when warehouse code not found', async () => {
      db.setTable('warehouses', { 
        data: null, 
        error: { code: 'PGRST116' } 
      })

      const result = await warehouseService.getByCode('company-1', 'NONEXISTENT')

      expect(result).toBeNull()
    })

    it('should order warehouses by name', async () => {
      db.setTable('warehouses', { data: [], error: null })

      await warehouseService.getByCompany('company-1')

      expect(callsOf('order')).toContainEqual(['name'])
    })
  })

  describe('Warehouse Statistics', () => {
    it('should calculate warehouse statistics correctly', async () => {
      const mockWarehouses: Warehouse[] = [
        {
          id: '1',
          company_id: 'company-1',
          code: 'WH-001',
          name: 'Warehouse 1',
          capacity: 1000,
          current_utilization: 800,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: '2',
          company_id: 'company-1',
          code: 'WH-002',
          name: 'Warehouse 2',
          capacity: 1000,
          current_utilization: 600,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: '3',
          company_id: 'company-1',
          code: 'WH-003',
          name: 'Warehouse 3',
          capacity: 500,
          current_utilization: 100,
          status: 'inactive',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      db.setTable('warehouses', { data: mockWarehouses, error: null })

      const stats = await warehouseService.getStatistics('company-1')

      expect(stats.totalWarehouses).toBe(3)
      expect(stats.activeWarehouses).toBe(2)
      expect(stats.inactiveWarehouses).toBe(1)
      expect(stats.totalCapacity).toBe(2500)
      expect(stats.totalUtilization).toBe(1500)
      expect(stats.averageUtilization).toBe(60) // 1500/2500 * 100
      expect(stats.warehousesNearCapacity).toBe(1) // Only WH-001 at 80%
    })

    it('should handle empty warehouse list', async () => {
      db.setTable('warehouses', { data: [], error: null })

      const stats = await warehouseService.getStatistics('company-1')

      expect(stats.totalWarehouses).toBe(0)
      expect(stats.activeWarehouses).toBe(0)
      expect(stats.inactiveWarehouses).toBe(0)
      expect(stats.totalCapacity).toBe(0)
      expect(stats.totalUtilization).toBe(0)
      expect(stats.averageUtilization).toBe(0)
      expect(stats.warehousesNearCapacity).toBe(0)
    })
  })

  describe('Warehouse Validation', () => {
    it('should validate capacity is greater than 0', async () => {
      const invalidWarehouse = {
        company_id: 'company-1',
        code: 'WH-001',
        name: 'Invalid Warehouse',
        capacity: -100,
        current_utilization: 0,
        status: 'active' as const,
      }

      await expect(
        warehouseService.createWarehouse(invalidWarehouse)
      ).rejects.toThrow(ApiError)

      await expect(
        warehouseService.createWarehouse(invalidWarehouse)
      ).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Warehouse capacity must be greater than 0',
      })
    })

    it('should prevent duplicate warehouse codes', async () => {
      const existingWarehouse: Warehouse = {
        id: '1',
        company_id: 'company-1',
        code: 'WH-001',
        name: 'Existing Warehouse',
        capacity: 1000,
        current_utilization: 500,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      db.setTable('warehouses', { data: existingWarehouse, error: null })

      const newWarehouse = {
        company_id: 'company-1',
        code: 'WH-001',
        name: 'Duplicate Code',
        capacity: 500,
        current_utilization: 0,
        status: 'active' as const,
      }

      await expect(
        warehouseService.createWarehouse(newWarehouse)
      ).rejects.toThrow(ApiError)

      await expect(
        warehouseService.createWarehouse(newWarehouse)
      ).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
        message: 'Warehouse code already exists',
      })
    })

    it('should allow updating warehouse with same code', async () => {
      const warehouse: Warehouse = {
        id: '1',
        company_id: 'company-1',
        code: 'WH-001',
        name: 'Test Warehouse',
        capacity: 1000,
        current_utilization: 500,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      const updatedWarehouse = { ...warehouse, name: 'Updated Name' }
      db.setTable('warehouses', queue(
        { data: warehouse, error: null }, // getById
        { data: warehouse, error: null }, // getByCode
        { data: updatedWarehouse, error: null }, // update
      ))

      const result = await warehouseService.updateWarehouse('1', { 
        code: 'WH-001',
        name: 'Updated Name' 
      })

      expect(result.name).toBe('Updated Name')
    })
  })

  describe('Error handling', () => {
    it('wraps database errors when listing warehouses', async () => {
      db.setTable('warehouses', { data: null, error: { message: 'permission denied' } })

      await expect(warehouseService.getByCompany('company-1')).rejects.toMatchObject({
        code: ErrorCode.DATABASE_ERROR,
        message: 'Failed to fetch warehouses',
      })
    })

    it('rejects a code change that collides with another warehouse', async () => {
      const mine = { id: '1', company_id: 'company-1', code: 'WH-001' }
      const other = { id: '2', company_id: 'company-1', code: 'WH-002' }
      db.setTable('warehouses', queue({ data: mine }, { data: other }))

      await expect(warehouseService.updateWarehouse('1', { code: 'WH-002' })).rejects.toMatchObject({
        code: ErrorCode.CONFLICT,
      })
      expect(db.queriesFor('warehouses', 'update')).toHaveLength(0)
    })

    it('rejects a non-positive capacity on update', async () => {
      await expect(warehouseService.updateWarehouse('1', { capacity: 0 })).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
      })
    })

    it('throws NOT_FOUND from hasCapacity for a missing warehouse', async () => {
      db.setTable('warehouses', { data: [] })
      await expect(warehouseService.hasCapacity('missing', 1)).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND })
    })
  })

  describe('Warehouse Status Management', () => {
    it('should deactivate warehouse', async () => {
      const warehouse: Warehouse = {
        id: '1',
        company_id: 'company-1',
        code: 'WH-001',
        name: 'Test Warehouse',
        capacity: 1000,
        current_utilization: 500,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      db.setTable('warehouses:update', ({ payload }) => ({ data: { ...warehouse, ...payload }, error: null }))

      const result = await warehouseService.deactivate('1')

      expect(result.status).toBe('inactive')
      expect(db.queriesFor('warehouses', 'update')[0].payload).toEqual({ status: 'inactive' })
    })

    it('should activate warehouse', async () => {
      const warehouse: Warehouse = {
        id: '1',
        company_id: 'company-1',
        code: 'WH-001',
        name: 'Test Warehouse',
        capacity: 1000,
        current_utilization: 500,
        status: 'inactive',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      db.setTable('warehouses:update', ({ payload }) => ({ data: { ...warehouse, ...payload }, error: null }))

      const result = await warehouseService.activate('1')

      expect(result.status).toBe('active')
      expect(db.queriesFor('warehouses', 'update')[0].payload).toEqual({ status: 'active' })
    })
  })
})
