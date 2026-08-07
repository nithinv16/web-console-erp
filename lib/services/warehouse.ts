// @ts-nocheck
import { createClient } from '@/lib/supabase'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import type { Database } from '@/types/database'

type Warehouse = Database['public']['Tables']['warehouses']['Row']
type WarehouseInsert = Database['public']['Tables']['warehouses']['Insert']
type WarehouseUpdate = Database['public']['Tables']['warehouses']['Update']

export interface WarehouseWithUtilization extends Warehouse {
  utilization_percentage: number
  is_near_capacity: boolean
}

export interface WarehouseCapacityAlert {
  warehouse_id: string
  warehouse_name: string
  current_utilization: number
  capacity: number
  utilization_percentage: number
  alert_level: 'warning' | 'critical'
}

export class WarehouseService extends BaseService<Warehouse> {
  constructor() {
    const supabase = createClient()
    super(supabase, 'warehouses')
  }

  /**
   * Get all warehouses for a company with utilization data
   */
  async getByCompany(companyId: string): Promise<WarehouseWithUtilization[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .order('name')

      if (error) throw error

      // Calculate utilization percentage for each warehouse
      return (data || []).map((warehouse: Warehouse) => ({
        ...warehouse,
        utilization_percentage: warehouse.capacity 
          ? (warehouse.current_utilization / warehouse.capacity) * 100 
          : 0,
        is_near_capacity: warehouse.capacity 
          ? (warehouse.current_utilization / warehouse.capacity) >= 0.8 
          : false
      }))
    } catch (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch warehouses',
        { companyId, error }
      )
    }
  }

  /**
   * Get active warehouses for a company
   */
  async getActiveByCompany(companyId: string): Promise<Warehouse[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .order('name')

      if (error) throw error
      return data || []
    } catch (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch active warehouses',
        { companyId, error }
      )
    }
  }

  /**
   * Get warehouse by code
   */
  async getByCode(companyId: string, code: string): Promise<Warehouse | null> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('company_id', companyId)
        .eq('code', code)
        .single()

      if (error) {
        if (error.code === 'PGRST116') return null
        throw error
      }

      return data
    } catch (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch warehouse by code',
        { companyId, code, error }
      )
    }
  }

  /**
   * Create a new warehouse with validation
   */
  async createWarehouse(warehouse: WarehouseInsert): Promise<Warehouse> {
    try {
      // Check if warehouse code already exists
      const existing = await this.getByCode(warehouse.company_id, warehouse.code || '')
      if (existing) {
        throw new ApiError(
          ErrorCode.CONFLICT,
          'Warehouse code already exists',
          { code: warehouse.code }
        )
      }

      // Validate capacity
      if (warehouse.capacity && warehouse.capacity <= 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Warehouse capacity must be greater than 0'
        )
      }

      const { data, error } = await this.supabase
        .from(this.tableName)
        .insert(warehouse)
        .select()
        .single()

      if (error) throw error
      return data
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create warehouse',
        { warehouse, error }
      )
    }
  }

  /**
   * Update warehouse with validation
   */
  async updateWarehouse(id: string, updates: WarehouseUpdate): Promise<Warehouse> {
    try {
      // If updating code, check for conflicts
      if (updates.code) {
        const warehouse = await this.getById(id)
        if (!warehouse) {
          throw new ApiError(ErrorCode.NOT_FOUND, 'Warehouse not found')
        }

        const existing = await this.getByCode(warehouse.company_id, updates.code)
        if (existing && existing.id !== id) {
          throw new ApiError(
            ErrorCode.CONFLICT,
            'Warehouse code already exists',
            { code: updates.code }
          )
        }
      }

      // Validate capacity
      if (updates.capacity !== undefined && updates.capacity !== null && updates.capacity <= 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Warehouse capacity must be greater than 0'
        )
      }

      const { data, error } = await this.supabase
        .from(this.tableName)
        .update(updates)
        .eq('id', id)
        .select()
        .single()

      if (error) throw error
      return data
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update warehouse',
        { id, updates, error }
      )
    }
  }

  /**
   * Update warehouse utilization
   */
  async updateUtilization(id: string, utilization: number): Promise<Warehouse> {
    try {
      if (utilization < 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Utilization cannot be negative'
        )
      }

      const { data, error } = await this.supabase
        .from(this.tableName)
        .update({ current_utilization: utilization })
        .eq('id', id)
        .select()
        .single()

      if (error) throw error
      return data
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update warehouse utilization',
        { id, utilization, error }
      )
    }
  }

  /**
   * Get warehouses near capacity (>80%)
   */
  async getCapacityAlerts(companyId: string): Promise<WarehouseCapacityAlert[]> {
    try {
      const warehouses = await this.getByCompany(companyId)
      
      return warehouses
        .filter(w => w.capacity && w.utilization_percentage >= 80)
        .map(w => ({
          warehouse_id: w.id,
          warehouse_name: w.name,
          current_utilization: w.current_utilization,
          capacity: w.capacity!,
          utilization_percentage: w.utilization_percentage,
          alert_level: (w.utilization_percentage >= 95 ? 'critical' : 'warning') as 'warning' | 'critical'
        }))
        .sort((a, b) => b.utilization_percentage - a.utilization_percentage)
    } catch (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch capacity alerts',
        { companyId, error }
      )
    }
  }

  /**
   * Check if warehouse has capacity for additional items
   */
  async hasCapacity(id: string, additionalUnits: number): Promise<boolean> {
    try {
      const warehouse = await this.getById(id)
      if (!warehouse) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Warehouse not found')
      }

      // If no capacity limit set, assume unlimited
      if (!warehouse.capacity) return true

      const newUtilization = warehouse.current_utilization + additionalUnits
      return newUtilization <= warehouse.capacity
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to check warehouse capacity',
        { id, additionalUnits, error }
      )
    }
  }

  /**
   * Deactivate warehouse (soft delete)
   */
  async deactivate(id: string): Promise<Warehouse> {
    try {
      return await this.updateWarehouse(id, { status: 'inactive' })
    } catch (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to deactivate warehouse',
        { id, error }
      )
    }
  }

  /**
   * Activate warehouse
   */
  async activate(id: string): Promise<Warehouse> {
    try {
      return await this.updateWarehouse(id, { status: 'active' })
    } catch (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to activate warehouse',
        { id, error }
      )
    }
  }

  /**
   * Get warehouse statistics
   */
  async getStatistics(companyId: string) {
    try {
      const warehouses = await this.getByCompany(companyId)
      
      const totalWarehouses = warehouses.length
      const activeWarehouses = warehouses.filter(w => w.status === 'active').length
      const totalCapacity = warehouses.reduce((sum, w) => sum + (w.capacity || 0), 0)
      const totalUtilization = warehouses.reduce((sum, w) => sum + w.current_utilization, 0)
      const averageUtilization = totalCapacity > 0 ? (totalUtilization / totalCapacity) * 100 : 0
      const warehousesNearCapacity = warehouses.filter(w => w.is_near_capacity).length

      return {
        totalWarehouses,
        activeWarehouses,
        inactiveWarehouses: totalWarehouses - activeWarehouses,
        totalCapacity,
        totalUtilization,
        averageUtilization,
        warehousesNearCapacity
      }
    } catch (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch warehouse statistics',
        { companyId, error }
      )
    }
  }
}

// Export singleton instance
export const warehouseService = new WarehouseService()
