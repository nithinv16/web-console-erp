/**
 * SQL Injection Prevention Utilities
 * 
 * Provides utilities to prevent SQL injection attacks when building queries
 * Note: Always prefer using Supabase's built-in query builders and parameterized queries
 */
import { escapeOrValue } from './postgrest'

/**
 * Validate table name to prevent SQL injection
 */
export function validateTableName(tableName: string): boolean {
  // Only allow alphanumeric characters and underscores
  const validPattern = /^[a-zA-Z_][a-zA-Z0-9_]*$/
  return validPattern.test(tableName)
}

/**
 * Validate column name to prevent SQL injection
 */
export function validateColumnName(columnName: string): boolean {
  // Only allow alphanumeric characters, underscores, and dots (for joins)
  const validPattern = /^[a-zA-Z_][a-zA-Z0-9_.]*$/
  return validPattern.test(columnName)
}

/**
 * Validate order direction
 */
export function validateOrderDirection(direction: string): 'asc' | 'desc' | null {
  const normalized = direction.toLowerCase().trim()
  if (normalized === 'asc' || normalized === 'desc') {
    return normalized
  }
  return null
}

/**
 * Validate limit value
 */
export function validateLimit(limit: any): number | null {
  const num = Number(limit)
  if (isNaN(num) || num < 1 || num > 1000) {
    return null
  }
  return Math.floor(num)
}

/**
 * Validate offset value
 */
export function validateOffset(offset: any): number | null {
  const num = Number(offset)
  if (isNaN(num) || num < 0) {
    return null
  }
  return Math.floor(num)
}

/**
 * Escape string for LIKE queries
 */
export function escapeLikePattern(pattern: string): string {
  // Escape special LIKE characters
  return pattern
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')
}

/**
 * Sanitize a value that will be interpolated into a PostgREST filter
 * expression, e.g. a Supabase `.or()` / `.filter()` string such as
 * `name.ilike.%value%,code.eq.value`.
 *
 * The value portion of a PostgREST filter is delimited by the grammar
 * characters `,` `(` `)` (and values may be double-quoted). A user-supplied
 * value that contains any of these can "break out" of the intended filter and
 * inject additional OR conditions (e.g. searching for `x,is_deleted.eq.false`).
 * This strips those structural characters plus quotes/backslashes and control
 * characters, so the input can only ever be matched as data — never parsed as
 * filter syntax. LIKE wildcards (`%` `_`) are intentionally left intact because
 * callers place them around the value on purpose.
 *
 * NOTE: This is a defense-in-depth helper for the cases where an `.or()` string
 * must be composed by hand. Prefer the dedicated builder methods
 * (`.eq()`, `.ilike()`, ...) which parameterize the value for you.
 */
export function sanitizePostgRestFilterValue(value: unknown): string {
  // Single implementation shared with lib/utils/postgrest.ts.
  return escapeOrValue(value)
}

/**
 * Build safe WHERE clause using Supabase query builder
 * This is a helper to ensure proper query construction
 */
export interface WhereCondition {
  column: string
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'ilike' | 'in' | 'is'
  value: any
}

/**
 * Validate WHERE condition
 */
export function validateWhereCondition(condition: WhereCondition): boolean {
  // Validate column name
  if (!validateColumnName(condition.column)) {
    return false
  }

  // Validate operator
  const validOperators = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is']
  if (!validOperators.includes(condition.operator)) {
    return false
  }

  // Validate value based on operator
  if (condition.operator === 'in') {
    if (!Array.isArray(condition.value)) {
      return false
    }
  }

  return true
}

/**
 * Sanitize identifier (table or column name)
 */
export function sanitizeIdentifier(identifier: string): string {
  // Remove any characters that aren't alphanumeric, underscore, or dot
  return identifier.replace(/[^a-zA-Z0-9_.]/g, '')
}

/**
 * Build safe ORDER BY clause
 */
export interface OrderByClause {
  column: string
  direction: 'asc' | 'desc'
}

/**
 * Validate ORDER BY clause
 */
export function validateOrderBy(orderBy: OrderByClause): boolean {
  if (!validateColumnName(orderBy.column)) {
    return false
  }

  if (orderBy.direction !== 'asc' && orderBy.direction !== 'desc') {
    return false
  }

  return true
}

/**
 * Validate SELECT columns
 */
export function validateSelectColumns(columns: string[]): boolean {
  return columns.every((col) => validateColumnName(col))
}

/**
 * Safe query builder helper for Supabase
 */
export class SafeQueryBuilder {
  private tableName: string
  private selectColumns: string[] = ['*']
  private whereConditions: WhereCondition[] = []
  private orderByClause?: OrderByClause
  private limitValue?: number
  private offsetValue?: number

  constructor(tableName: string) {
    if (!validateTableName(tableName)) {
      throw new Error(`Invalid table name: ${tableName}`)
    }
    this.tableName = tableName
  }

  select(columns: string[]): this {
    if (!validateSelectColumns(columns)) {
      throw new Error('Invalid column names in SELECT')
    }
    this.selectColumns = columns
    return this
  }

  where(condition: WhereCondition): this {
    if (!validateWhereCondition(condition)) {
      throw new Error('Invalid WHERE condition')
    }
    this.whereConditions.push(condition)
    return this
  }

  orderBy(column: string, direction: 'asc' | 'desc'): this {
    const orderBy: OrderByClause = { column, direction }
    if (!validateOrderBy(orderBy)) {
      throw new Error('Invalid ORDER BY clause')
    }
    this.orderByClause = orderBy
    return this
  }

  limit(limit: number): this {
    const validated = validateLimit(limit)
    if (validated === null) {
      throw new Error('Invalid LIMIT value')
    }
    this.limitValue = validated
    return this
  }

  offset(offset: number): this {
    const validated = validateOffset(offset)
    if (validated === null) {
      throw new Error('Invalid OFFSET value')
    }
    this.offsetValue = validated
    return this
  }

  /**
   * Build the query using Supabase client
   */
  build(supabaseClient: any): any {
    let query = supabaseClient
      .from(this.tableName)
      .select(this.selectColumns.join(','))

    // Apply WHERE conditions
    for (const condition of this.whereConditions) {
      switch (condition.operator) {
        case 'eq':
          query = query.eq(condition.column, condition.value)
          break
        case 'neq':
          query = query.neq(condition.column, condition.value)
          break
        case 'gt':
          query = query.gt(condition.column, condition.value)
          break
        case 'gte':
          query = query.gte(condition.column, condition.value)
          break
        case 'lt':
          query = query.lt(condition.column, condition.value)
          break
        case 'lte':
          query = query.lte(condition.column, condition.value)
          break
        case 'like':
          query = query.like(condition.column, condition.value)
          break
        case 'ilike':
          query = query.ilike(condition.column, condition.value)
          break
        case 'in':
          query = query.in(condition.column, condition.value)
          break
        case 'is':
          query = query.is(condition.column, condition.value)
          break
      }
    }

    // Apply ORDER BY
    if (this.orderByClause) {
      query = query.order(this.orderByClause.column, {
        ascending: this.orderByClause.direction === 'asc',
      })
    }

    // Apply LIMIT
    if (this.limitValue !== undefined) {
      query = query.limit(this.limitValue)
    }

    // Apply OFFSET
    if (this.offsetValue !== undefined) {
      query = query.range(
        this.offsetValue,
        this.offsetValue + (this.limitValue || 10) - 1
      )
    }

    return query
  }
}

/**
 * Prevent common SQL injection patterns
 */
export function detectSqlInjection(input: string): boolean {
  if (typeof input !== 'string') {
    return false
  }

  const suspiciousPatterns = [
    /(\bUNION\b.*\bSELECT\b)/i,
    /(\bSELECT\b.*\bFROM\b)/i,
    /(\bINSERT\b.*\bINTO\b)/i,
    /(\bUPDATE\b.*\bSET\b)/i,
    /(\bDELETE\b.*\bFROM\b)/i,
    /(\bDROP\b.*\bTABLE\b)/i,
    /(\bEXEC\b|\bEXECUTE\b)/i,
    /(;.*--)/,
    /('.*OR.*'.*=.*')/i,
    /(\bOR\b.*\b1\b.*=.*\b1\b)/i,
    /(\bAND\b.*\b1\b.*=.*\b1\b)/i,
  ]

  return suspiciousPatterns.some((pattern) => pattern.test(input))
}

/**
 * Validate UUID format
 */
export function validateUuid(uuid: string): boolean {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  return uuidPattern.test(uuid)
}

/**
 * Validate integer ID
 */
export function validateIntegerId(id: any): number | null {
  const num = Number(id)
  if (isNaN(num) || !Number.isInteger(num) || num < 1) {
    return null
  }
  return num
}
