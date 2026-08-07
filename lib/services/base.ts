// @ts-nocheck
import { SupabaseClient } from '@supabase/supabase-js'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

/**
 * Base service class providing common CRUD operations for all services
 * Implements standard patterns for database operations with error handling
 */
export abstract class BaseService<T = any> {
  protected supabase: SupabaseClient
  protected tableName: string

  constructor(supabase: SupabaseClient, tableName: string) {
    this.supabase = supabase
    this.tableName = tableName
  }

  /**
   * Get all records with optional filtering and pagination
   */
  async getAll(options?: {
    filters?: Record<string, any>
    orderBy?: { column: string; ascending?: boolean }
    limit?: number
    offset?: number
  }): Promise<T[]> {
    try {
      let query = this.supabase.from(this.tableName).select('*')

      if (options?.filters) {
        Object.entries(options.filters).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            query = query.eq(key, value)
          }
        })
      }

      if (options?.orderBy) {
        query = query.order(options.orderBy.column, {
          ascending: options.orderBy.ascending ?? true,
        })
      }

      if (options?.limit) {
        query = query.limit(options.limit)
      }

      if (options?.offset) {
        query = query.range(
          options.offset,
          options.offset + (options.limit || 10) - 1
        )
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to fetch ${this.tableName}`,
          { originalError: error }
        )
      }

      return data as T[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error fetching ${this.tableName}`,
        { originalError: error }
      )
    }
  }

  /**
   * Get a single record by ID
   */
  async getById(id: string): Promise<T | null> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .select('*')
        .eq('id', id)
        .single()

      if (error) {
        if (error.code === 'PGRST116') {
          return null
        }
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to fetch ${this.tableName} by ID`,
          { originalError: error, id }
        )
      }

      return data as T
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error fetching ${this.tableName} by ID`,
        { originalError: error, id }
      )
    }
  }

  /**
   * Create a new record
   */
  async create(data: Partial<T>): Promise<T> {
    try {
      const { data: created, error } = await this.supabase
        .from(this.tableName)
        .insert(data)
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to create ${this.tableName}`,
          { originalError: error, data }
        )
      }

      return created as T
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error creating ${this.tableName}`,
        { originalError: error }
      )
    }
  }

  /**
   * Update an existing record
   */
  async update(id: string, data: Partial<T>): Promise<T> {
    try {
      const { data: updated, error } = await this.supabase
        .from(this.tableName)
        .update(data)
        .eq('id', id)
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to update ${this.tableName}`,
          { originalError: error, id, data }
        )
      }

      return updated as T
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error updating ${this.tableName}`,
        { originalError: error, id }
      )
    }
  }

  /**
   * Delete a record by ID
   */
  async delete(id: string): Promise<void> {
    try {
      const { error } = await this.supabase
        .from(this.tableName)
        .delete()
        .eq('id', id)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to delete ${this.tableName}`,
          { originalError: error, id }
        )
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error deleting ${this.tableName}`,
        { originalError: error, id }
      )
    }
  }

  /**
   * Count records with optional filtering
   */
  async count(filters?: Record<string, any>): Promise<number> {
    try {
      let query = this.supabase
        .from(this.tableName)
        .select('*', { count: 'exact', head: true })

      if (filters) {
        Object.entries(filters).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            query = query.eq(key, value)
          }
        })
      }

      const { count, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to count ${this.tableName}`,
          { originalError: error }
        )
      }

      return count || 0
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error counting ${this.tableName}`,
        { originalError: error }
      )
    }
  }

  /**
   * Check if a record exists
   */
  async exists(id: string): Promise<boolean> {
    try {
      const { count, error } = await this.supabase
        .from(this.tableName)
        .select('*', { count: 'exact', head: true })
        .eq('id', id)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to check existence in ${this.tableName}`,
          { originalError: error, id }
        )
      }

      return (count || 0) > 0
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error checking existence in ${this.tableName}`,
        { originalError: error, id }
      )
    }
  }

  /**
   * Bulk create records
   */
  async bulkCreate(records: Partial<T>[]): Promise<T[]> {
    try {
      const { data, error } = await this.supabase
        .from(this.tableName)
        .insert(records)
        .select()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to bulk create ${this.tableName}`,
          { originalError: error, count: records.length }
        )
      }

      return data as T[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error bulk creating ${this.tableName}`,
        { originalError: error }
      )
    }
  }

  /**
   * Bulk update records
   */
  async bulkUpdate(updates: Array<{ id: string; data: Partial<T> }>): Promise<T[]> {
    try {
      const results: T[] = []
      
      for (const update of updates) {
        const result = await this.update(update.id, update.data)
        results.push(result)
      }

      return results
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error bulk updating ${this.tableName}`,
        { originalError: error }
      )
    }
  }

  /**
   * Bulk delete records
   */
  async bulkDelete(ids: string[]): Promise<void> {
    try {
      const { error } = await this.supabase
        .from(this.tableName)
        .delete()
        .in('id', ids)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to bulk delete ${this.tableName}`,
          { originalError: error, count: ids.length }
        )
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        `Unexpected error bulk deleting ${this.tableName}`,
        { originalError: error }
      )
    }
  }
}
