/**
 * API Cache
 * 
 * Provides client-side caching strategy for API responses
 * Implements TTL-based caching with cache invalidation
 *
 * Tenant isolation: the cache is a process-wide singleton. On the server one
 * process serves many tenants, so the cache refuses to store anything there
 * (every get misses, set is a no-op) unless `allowServerSide` is passed
 * explicitly. Keys built with CacheKeyBuilder always carry a scope
 * (tenant/user id) so entries from one user are never served to another in
 * the same browser after a re-login.
 */

/**
 * Cache entry with metadata
 */
interface CacheEntry<T> {
  data: T
  timestamp: number
  ttl: number
  key: string
}

/**
 * Cache configuration
 */
export interface CacheConfig {
  defaultTTL?: number // Default time-to-live in milliseconds
  maxSize?: number // Maximum number of entries
  enableLogging?: boolean
  /** Allow use outside the browser (tests / single-tenant scripts only). */
  allowServerSide?: boolean
}

/**
 * Cache statistics
 */
export interface CacheStats {
  hits: number
  misses: number
  size: number
  hitRate: number
}

/**
 * API Cache Manager
 */
export class ApiCache {
  private cache: Map<string, CacheEntry<any>>
  private config: Required<CacheConfig>
  private stats: { hits: number; misses: number }

  private readonly disabled: boolean
  constructor(config: CacheConfig = {}) {
    this.cache = new Map()
    this.config = {
      defaultTTL: config.defaultTTL || 5 * 60 * 1000, // 5 minutes default
      maxSize: config.maxSize || 100,
      enableLogging: config.enableLogging ?? false,
      allowServerSide: config.allowServerSide ?? false
    }
    this.stats = { hits: 0, misses: 0 }
    // A server-side singleton would be shared by all tenants of the process.
    this.disabled = typeof window === 'undefined' && !this.config.allowServerSide
  }
  /** True when the cache is bypassed (server-side without allowServerSide). */
  get isBypassed(): boolean {
    return this.disabled
  }

  /**
   * Get data from cache
   */
  get<T>(key: string): T | null {
    if (this.disabled) {
      this.stats.misses++
      return null
    }
    const entry = this.cache.get(key)

    if (!entry) {
      this.stats.misses++
      this.log('miss', key)
      return null
    }

    // Check if entry has expired
    const now = Date.now()
    if (now - entry.timestamp > entry.ttl) {
      this.cache.delete(key)
      this.stats.misses++
      this.log('expired', key)
      return null
    }

    this.stats.hits++
    this.log('hit', key)
    return entry.data as T
  }

  /**
   * Set data in cache
   */
  set<T>(key: string, data: T, ttl?: number): void {
    if (this.disabled) return
    // Enforce max size by removing oldest entries
    if (this.cache.size >= this.config.maxSize) {
      this.evictOldest()
    }

    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl: ttl || this.config.defaultTTL,
      key
    }

    this.cache.set(key, entry)
    this.log('set', key, ttl)
  }

  /**
   * Check if key exists and is valid
   */
  has(key: string): boolean {
    if (this.disabled) return false
    const entry = this.cache.get(key)
    if (!entry) return false

    const now = Date.now()
    if (now - entry.timestamp > entry.ttl) {
      this.cache.delete(key)
      return false
    }

    return true
  }

  /**
   * Invalidate a specific cache entry
   */
  invalidate(key: string): boolean {
    const deleted = this.cache.delete(key)
    if (deleted) {
      this.log('invalidate', key)
    }
    return deleted
  }

  /**
   * Invalidate cache entries matching a pattern
   */
  invalidatePattern(pattern: string | RegExp): number {
    const regex = typeof pattern === 'string' ? new RegExp(pattern) : pattern
    let count = 0

    const keys = Array.from(this.cache.keys())
    for (const key of keys) {
      if (regex.test(key)) {
        this.cache.delete(key)
        count++
      }
    }

    if (count > 0) {
      this.log('invalidate-pattern', pattern.toString(), count)
    }

    return count
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    const size = this.cache.size
    this.cache.clear()
    this.log('clear', 'all', size)
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    const total = this.stats.hits + this.stats.misses
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      size: this.cache.size,
      hitRate: total > 0 ? this.stats.hits / total : 0
    }
  }

  /**
   * Reset statistics
   */
  resetStats(): void {
    this.stats = { hits: 0, misses: 0 }
  }

  /**
   * Get or set pattern - fetch from cache or execute function and cache result
   */
  async getOrSet<T>(
    key: string,
    fetchFn: () => Promise<T>,
    ttl?: number
  ): Promise<T> {
    const cached = this.get<T>(key)
    if (cached !== null) {
      return cached
    }

    const data = await fetchFn()
    this.set(key, data, ttl)
    return data
  }

  /**
   * Evict oldest cache entry
   */
  private evictOldest(): void {
    let oldestKey: string | null = null
    let oldestTime = Infinity

    const entries = Array.from(this.cache.entries())
    for (const [key, entry] of entries) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp
        oldestKey = key
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey)
      this.log('evict', oldestKey)
    }
  }

  /**
   * Log cache operations
   */
  private log(operation: string, key: string, extra?: any): void {
    if (this.config.enableLogging) {
      console.log(`[Cache ${operation}]`, key, extra !== undefined ? extra : '')
    }
  }

  /**
   * Clean up expired entries
   */
  cleanup(): number {
    const now = Date.now()
    let removed = 0

    const entries = Array.from(this.cache.entries())
    for (const [key, entry] of entries) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key)
        removed++
      }
    }

    if (removed > 0) {
      this.log('cleanup', 'expired', removed)
    }

    return removed
  }
}

/**
 * Cache key builder utilities.
 *
 * Every key starts with a required scope (tenant / seller / user id) so that
 * cached rows can never be served across tenants or users.
 */
export class CacheKeyBuilder {
  private static requireScope(scope: string): string {
    const value = typeof scope === 'string' ? scope.trim() : ''
    if (!value) {
      throw new Error('CacheKeyBuilder: a scope (tenant or user id) is required')
    }
    return value
  }
  /**
   * Build a cache key from components
   */
  static build(...parts: (string | number | boolean | undefined | null)[]): string {
    return parts
      .filter(p => p !== undefined && p !== null)
      .map(p => String(p))
      .join(':')
  }
  /**
   * Build a scoped cache key: `scope:<id>:...parts`
   */
  static scoped(scope: string, ...parts: (string | number | boolean | undefined | null)[]): string {
    return this.build('scope', this.requireScope(scope), ...parts)
  }
  /**
   * Build a cache key for a query
   */
  static query(
    scope: string,
    table: string,
    filters?: Record<string, any>,
    options?: Record<string, any>
  ): string {
    const parts: string[] = [table]
    if (filters) {
      const filterStr = Object.entries(filters)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`)
        .join('&')
      parts.push(filterStr)
    }
    if (options) {
      const optionsStr = Object.entries(options)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`)
        .join('&')
      parts.push(optionsStr)
    }
    return this.scoped(scope, ...parts)
  }
  /**
   * Build a cache key for a single record
   */
  static record(scope: string, table: string, id: string | number): string {
    return this.scoped(scope, table, 'record', id)
  }
  /**
   * Build a cache key for a list
   */
  static list(scope: string, table: string, page?: number, limit?: number): string {
    return this.scoped(scope, table, 'list', page, limit)
  }
}
/**
 * Predefined cache TTL values (in milliseconds)
 */
export const CacheTTL = {
  SHORT: 1 * 60 * 1000,      // 1 minute
  MEDIUM: 5 * 60 * 1000,     // 5 minutes
  LONG: 15 * 60 * 1000,      // 15 minutes
  HOUR: 60 * 60 * 1000,      // 1 hour
  DAY: 24 * 60 * 60 * 1000,  // 24 hours
  NONE: 0                     // No caching
} as const

/**
 * Singleton instance
 */
let cacheInstance: ApiCache | null = null

/**
 * Get or create cache instance
 */
export const getCache = (config?: CacheConfig): ApiCache => {
  if (!cacheInstance) {
    cacheInstance = new ApiCache(config)
  }
  return cacheInstance
}

/**
 * Convenience functions using singleton instance
 */
export const cache = {
  get: <T>(key: string) => getCache().get<T>(key),
  set: <T>(key: string, data: T, ttl?: number) => getCache().set(key, data, ttl),
  has: (key: string) => getCache().has(key),
  invalidate: (key: string) => getCache().invalidate(key),
  invalidatePattern: (pattern: string | RegExp) => getCache().invalidatePattern(pattern),
  clear: () => getCache().clear(),
  getStats: () => getCache().getStats(),
  getOrSet: <T>(key: string, fetchFn: () => Promise<T>, ttl?: number) =>
    getCache().getOrSet(key, fetchFn, ttl),
  cleanup: () => getCache().cleanup()
}

/**
 * Auto cleanup interval (runs every 5 minutes)
 */
if (typeof window !== 'undefined') {
  setInterval(() => {
    getCache().cleanup()
  }, 5 * 60 * 1000)
}
