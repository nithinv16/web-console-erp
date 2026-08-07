// @ts-nocheck
/**
 * Report Filters Service
 * 
 * Handles filtering logic for reports
 * Requirements: 16.2
 */

export interface ReportFilter {
  field: string
  operator: FilterOperator
  value: any
}

export type FilterOperator = 
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'greater_than'
  | 'less_than'
  | 'greater_than_or_equal'
  | 'less_than_or_equal'
  | 'between'
  | 'in'
  | 'not_in'
  | 'is_null'
  | 'is_not_null'

export interface DateRangeFilter {
  startDate: Date | null
  endDate: Date | null
}

export interface ReportFilterOptions {
  dateRange?: DateRangeFilter
  customerId?: string | string[]
  productId?: string | string[]
  categoryId?: string | string[]
  warehouseId?: string | string[]
  salesRepId?: string | string[]
  status?: string | string[]
  customFilters?: ReportFilter[]
}

export class ReportFilterService {
  /**
   * Build SQL WHERE clause from filter options
   */
  buildWhereClause(filters: ReportFilterOptions, tableAlias: string = ''): string {
    const conditions: string[] = []
    const prefix = tableAlias ? `${tableAlias}.` : ''

    // Date range filter
    if (filters.dateRange) {
      if (filters.dateRange.startDate) {
        conditions.push(`${prefix}created_at >= '${filters.dateRange.startDate.toISOString()}'`)
      }
      if (filters.dateRange.endDate) {
        conditions.push(`${prefix}created_at <= '${filters.dateRange.endDate.toISOString()}'`)
      }
    }

    // Customer filter
    if (filters.customerId) {
      if (Array.isArray(filters.customerId)) {
        conditions.push(`${prefix}customer_id IN (${filters.customerId.map(id => `'${id}'`).join(',')})`)
      } else {
        conditions.push(`${prefix}customer_id = '${filters.customerId}'`)
      }
    }

    // Product filter
    if (filters.productId) {
      if (Array.isArray(filters.productId)) {
        conditions.push(`${prefix}product_id IN (${filters.productId.map(id => `'${id}'`).join(',')})`)
      } else {
        conditions.push(`${prefix}product_id = '${filters.productId}'`)
      }
    }

    // Category filter
    if (filters.categoryId) {
      if (Array.isArray(filters.categoryId)) {
        conditions.push(`${prefix}category_id IN (${filters.categoryId.map(id => `'${id}'`).join(',')})`)
      } else {
        conditions.push(`${prefix}category_id = '${filters.categoryId}'`)
      }
    }

    // Warehouse filter
    if (filters.warehouseId) {
      if (Array.isArray(filters.warehouseId)) {
        conditions.push(`${prefix}warehouse_id IN (${filters.warehouseId.map(id => `'${id}'`).join(',')})`)
      } else {
        conditions.push(`${prefix}warehouse_id = '${filters.warehouseId}'`)
      }
    }

    // Sales representative filter
    if (filters.salesRepId) {
      if (Array.isArray(filters.salesRepId)) {
        conditions.push(`${prefix}sales_rep_id IN (${filters.salesRepId.map(id => `'${id}'`).join(',')})`)
      } else {
        conditions.push(`${prefix}sales_rep_id = '${filters.salesRepId}'`)
      }
    }

    // Status filter
    if (filters.status) {
      if (Array.isArray(filters.status)) {
        conditions.push(`${prefix}status IN (${filters.status.map(s => `'${s}'`).join(',')})`)
      } else {
        conditions.push(`${prefix}status = '${filters.status}'`)
      }
    }

    // Custom filters
    if (filters.customFilters) {
      filters.customFilters.forEach(filter => {
        const condition = this.buildFilterCondition(filter, prefix)
        if (condition) {
          conditions.push(condition)
        }
      })
    }

    return conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
  }

  /**
   * Build a single filter condition
   */
  private buildFilterCondition(filter: ReportFilter, prefix: string): string | null {
    const field = `${prefix}${filter.field}`

    switch (filter.operator) {
      case 'equals':
        return `${field} = '${filter.value}'`
      case 'not_equals':
        return `${field} != '${filter.value}'`
      case 'contains':
        return `${field} ILIKE '%${filter.value}%'`
      case 'not_contains':
        return `${field} NOT ILIKE '%${filter.value}%'`
      case 'starts_with':
        return `${field} ILIKE '${filter.value}%'`
      case 'ends_with':
        return `${field} ILIKE '%${filter.value}'`
      case 'greater_than':
        return `${field} > ${filter.value}`
      case 'less_than':
        return `${field} < ${filter.value}`
      case 'greater_than_or_equal':
        return `${field} >= ${filter.value}`
      case 'less_than_or_equal':
        return `${field} <= ${filter.value}`
      case 'between':
        if (Array.isArray(filter.value) && filter.value.length === 2) {
          return `${field} BETWEEN ${filter.value[0]} AND ${filter.value[1]}`
        }
        return null
      case 'in':
        if (Array.isArray(filter.value)) {
          return `${field} IN (${filter.value.map(v => `'${v}'`).join(',')})`
        }
        return null
      case 'not_in':
        if (Array.isArray(filter.value)) {
          return `${field} NOT IN (${filter.value.map(v => `'${v}'`).join(',')})`
        }
        return null
      case 'is_null':
        return `${field} IS NULL`
      case 'is_not_null':
        return `${field} IS NOT NULL`
      default:
        return null
    }
  }

  /**
   * Validate filter options
   */
  validateFilters(filters: ReportFilterOptions): { valid: boolean; errors: string[] } {
    const errors: string[] = []

    // Validate date range
    if (filters.dateRange) {
      if (filters.dateRange.startDate && filters.dateRange.endDate) {
        if (filters.dateRange.startDate > filters.dateRange.endDate) {
          errors.push('Start date must be before end date')
        }
      }
    }

    // Validate custom filters
    if (filters.customFilters) {
      filters.customFilters.forEach((filter, index) => {
        if (!filter.field) {
          errors.push(`Filter ${index + 1}: Field is required`)
        }
        if (!filter.operator) {
          errors.push(`Filter ${index + 1}: Operator is required`)
        }
        if (filter.value === undefined || filter.value === null) {
          if (!['is_null', 'is_not_null'].includes(filter.operator)) {
            errors.push(`Filter ${index + 1}: Value is required`)
          }
        }
      })
    }

    return {
      valid: errors.length === 0,
      errors,
    }
  }

  /**
   * Get filter summary for display
   */
  getFilterSummary(filters: ReportFilterOptions): string[] {
    const summary: string[] = []

    if (filters.dateRange?.startDate && filters.dateRange?.endDate) {
      summary.push(`Date: ${filters.dateRange.startDate.toLocaleDateString()} - ${filters.dateRange.endDate.toLocaleDateString()}`)
    }

    if (filters.customerId) {
      const count = Array.isArray(filters.customerId) ? filters.customerId.length : 1
      summary.push(`Customer: ${count} selected`)
    }

    if (filters.productId) {
      const count = Array.isArray(filters.productId) ? filters.productId.length : 1
      summary.push(`Product: ${count} selected`)
    }

    if (filters.categoryId) {
      const count = Array.isArray(filters.categoryId) ? filters.categoryId.length : 1
      summary.push(`Category: ${count} selected`)
    }

    if (filters.warehouseId) {
      const count = Array.isArray(filters.warehouseId) ? filters.warehouseId.length : 1
      summary.push(`Warehouse: ${count} selected`)
    }

    if (filters.salesRepId) {
      const count = Array.isArray(filters.salesRepId) ? filters.salesRepId.length : 1
      summary.push(`Sales Rep: ${count} selected`)
    }

    if (filters.status) {
      const count = Array.isArray(filters.status) ? filters.status.length : 1
      summary.push(`Status: ${count} selected`)
    }

    if (filters.customFilters && filters.customFilters.length > 0) {
      summary.push(`${filters.customFilters.length} custom filter(s)`)
    }

    return summary
  }
}

export const reportFilterService = new ReportFilterService()
