// @ts-nocheck
/**
 * AI Cache Manager
 * 
 * Multi-tier caching system for AI service responses:
 * - Tier 1: Redis (hot cache) - Fast access, short TTL
 * - Tier 2: DynamoDB (warm cache) - Longer TTL, cost-effective storage
 * 
 * Implements cache-aside pattern with automatic promotion from warm to hot cache
 */

import { DynamoDBClient, PutItemCommand, GetItemCommand, DeleteItemCommand } from '@aws-sdk/client-dynamodb';
import { getAWSCredentials, getAWSRegion, getAWSConfig } from '@/lib/config/aws-config';

export interface CacheConfig {
  enableRedis?: boolean;
  enableDynamoDB?: boolean;
  defaultTTL?: number;
  redisTTL?: number;
  dynamoDBTTL?: number;
}

export interface CacheEntry {
  key: string;
  value: any;
  ttl: number;
  cost: number;
  createdAt: number;
  service: string;
  operation: string;
}

export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  totalCostSaved: number;
  entriesCount: number;
}

/**
 * AI Cache Manager with multi-tier caching
 */
export class AICacheManager {
  private config: Required<CacheConfig>;
  private dynamoDBClient: DynamoDBClient | null = null;
  private tableName: string;
  private stats: CacheStats;
  private memoryCache: Map<string, CacheEntry>;

  constructor(config: CacheConfig = {}) {
    this.config = {
      enableRedis: config.enableRedis ?? false, // Redis disabled by default (requires setup)
      enableDynamoDB: config.enableDynamoDB ?? true,
      defaultTTL: config.defaultTTL ?? 3600, // 1 hour
      redisTTL: config.redisTTL ?? 3600, // 1 hour
      dynamoDBTTL: config.dynamoDBTTL ?? 86400, // 24 hours
    };

    const awsConfig = getAWSConfig();
    this.tableName = awsConfig.dynamodb.tableName;

    // Initialize DynamoDB client if enabled
    if (this.config.enableDynamoDB) {
      try {
        this.dynamoDBClient = new DynamoDBClient({
          region: getAWSRegion(),
          credentials: getAWSCredentials(),
        });
      } catch (error) {
        console.warn('Failed to initialize DynamoDB client:', error);
        this.config.enableDynamoDB = false;
      }
    }

    // Initialize in-memory cache as fallback
    this.memoryCache = new Map();

    // Initialize stats
    this.stats = {
      hits: 0,
      misses: 0,
      hitRate: 0,
      totalCostSaved: 0,
      entriesCount: 0,
    };
  }

  /**
   * Get value from cache
   * Checks memory cache first, then DynamoDB
   */
  async get(key: string): Promise<any | null> {
    try {
      // Check memory cache first (fastest)
      const memoryEntry = this.memoryCache.get(key);
      if (memoryEntry && !this.isExpired(memoryEntry)) {
        this.recordHit(memoryEntry.cost);
        return memoryEntry.value;
      }

      // Check DynamoDB (warm cache)
      if (this.config.enableDynamoDB && this.dynamoDBClient) {
        const dynamoEntry = await this.getFromDynamoDB(key);
        if (dynamoEntry) {
          // Promote to memory cache
          this.memoryCache.set(key, dynamoEntry);
          this.recordHit(dynamoEntry.cost);
          return dynamoEntry.value;
        }
      }

      // Cache miss
      this.recordMiss();
      return null;
    } catch (error) {
      console.error('[AICacheManager] Error getting from cache:', error);
      this.recordMiss();
      return null;
    }
  }

  /**
   * Set value in cache
   * Stores in both memory and DynamoDB
   */
  async set(
    key: string,
    value: any,
    ttl: number = this.config.defaultTTL,
    cost: number = 0,
    service: string = 'unknown',
    operation: string = 'unknown'
  ): Promise<void> {
    try {
      const entry: CacheEntry = {
        key,
        value,
        ttl,
        cost,
        createdAt: Date.now(),
        service,
        operation,
      };

      // Store in memory cache
      this.memoryCache.set(key, entry);

      // Store in DynamoDB (warm cache) with longer TTL
      if (this.config.enableDynamoDB && this.dynamoDBClient) {
        await this.setInDynamoDB(entry);
      }

      this.stats.entriesCount++;
    } catch (error) {
      console.error('[AICacheManager] Error setting cache:', error);
    }
  }

  /**
   * Delete value from cache
   */
  async delete(key: string): Promise<void> {
    try {
      // Delete from memory cache
      this.memoryCache.delete(key);

      // Delete from DynamoDB
      if (this.config.enableDynamoDB && this.dynamoDBClient) {
        await this.deleteFromDynamoDB(key);
      }
    } catch (error) {
      console.error('[AICacheManager] Error deleting from cache:', error);
    }
  }

  /**
   * Clear all cache entries
   */
  async clear(): Promise<void> {
    this.memoryCache.clear();
    // Note: DynamoDB entries will expire based on TTL
    this.stats.entriesCount = 0;
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    const totalRequests = this.stats.hits + this.stats.misses;
    this.stats.hitRate = totalRequests > 0 ? this.stats.hits / totalRequests : 0;
    return { ...this.stats };
  }

  /**
   * Generate cache key from service, operation, and parameters
   */
  generateCacheKey(service: string, operation: string, params: Record<string, any>): string {
    const sortedParams = Object.keys(params)
      .sort()
      .map(key => `${key}:${this.hashValue(params[key])}`)
      .join('|');
    
    return `ai:${service}:${operation}:${sortedParams}`;
  }

  /**
   * Check if cache entry is expired
   */
  private isExpired(entry: CacheEntry): boolean {
    const now = Date.now();
    const expiresAt = entry.createdAt + (entry.ttl * 1000);
    return now > expiresAt;
  }

  /**
   * Get entry from DynamoDB
   */
  private async getFromDynamoDB(key: string): Promise<CacheEntry | null> {
    if (!this.dynamoDBClient) return null;

    try {
      const command = new GetItemCommand({
        TableName: this.tableName,
        Key: {
          cacheKey: { S: key },
        },
      });

      const response = await this.dynamoDBClient.send(command);
      
      if (!response.Item) {
        return null;
      }

      const entry: CacheEntry = {
        key,
        value: JSON.parse(response.Item.value.S || '{}'),
        ttl: parseInt(response.Item.ttl?.N || '0', 10),
        cost: parseFloat(response.Item.cost?.N || '0'),
        createdAt: parseInt(response.Item.createdAt?.N || '0', 10),
        service: response.Item.service?.S || 'unknown',
        operation: response.Item.operation?.S || 'unknown',
      };

      // Check if expired
      if (this.isExpired(entry)) {
        return null;
      }

      return entry;
    } catch (error) {
      console.error('[AICacheManager] Error getting from DynamoDB:', error);
      return null;
    }
  }

  /**
   * Set entry in DynamoDB
   */
  private async setInDynamoDB(entry: CacheEntry): Promise<void> {
    if (!this.dynamoDBClient) return;

    try {
      const expiresAt = Math.floor((entry.createdAt + (entry.ttl * 1000)) / 1000);

      const command = new PutItemCommand({
        TableName: this.tableName,
        Item: {
          cacheKey: { S: entry.key },
          value: { S: JSON.stringify(entry.value) },
          ttl: { N: String(entry.ttl) },
          cost: { N: String(entry.cost) },
          createdAt: { N: String(entry.createdAt) },
          expiresAt: { N: String(expiresAt) }, // DynamoDB TTL attribute
          service: { S: entry.service },
          operation: { S: entry.operation },
        },
      });

      await this.dynamoDBClient.send(command);
    } catch (error) {
      console.error('[AICacheManager] Error setting in DynamoDB:', error);
    }
  }

  /**
   * Delete entry from DynamoDB
   */
  private async deleteFromDynamoDB(key: string): Promise<void> {
    if (!this.dynamoDBClient) return;

    try {
      const command = new DeleteItemCommand({
        TableName: this.tableName,
        Key: {
          cacheKey: { S: key },
        },
      });

      await this.dynamoDBClient.send(command);
    } catch (error) {
      console.error('[AICacheManager] Error deleting from DynamoDB:', error);
    }
  }

  /**
   * Record cache hit
   */
  private recordHit(costSaved: number): void {
    this.stats.hits++;
    this.stats.totalCostSaved += costSaved;
  }

  /**
   * Record cache miss
   */
  private recordMiss(): void {
    this.stats.misses++;
  }

  /**
   * Hash a value for cache key generation
   */
  private hashValue(value: any): string {
    if (typeof value === 'string') {
      return value.length > 50 ? this.simpleHash(value) : value;
    }
    
    const str = JSON.stringify(value);
    return str.length > 50 ? this.simpleHash(str) : str;
  }

  /**
   * Simple hash function for long strings
   */
  private simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36);
  }

  /**
   * Clean up expired entries from memory cache
   */
  cleanupExpired(): void {
    const now = Date.now();
    let cleaned = 0;

    // Convert to array to avoid iterator issues
    const entries = Array.from(this.memoryCache.entries());
    
    for (const [key, entry] of entries) {
      if (this.isExpired(entry)) {
        this.memoryCache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      console.log(`[AICacheManager] Cleaned up ${cleaned} expired entries`);
      this.stats.entriesCount = this.memoryCache.size;
    }
  }

  /**
   * Start periodic cleanup of expired entries
   */
  startPeriodicCleanup(intervalMs: number = 300000): NodeJS.Timeout {
    return setInterval(() => {
      this.cleanupExpired();
    }, intervalMs);
  }
}

/**
 * Singleton instance of cache manager
 */
let cacheManagerInstance: AICacheManager | null = null;

/**
 * Get singleton cache manager instance
 */
export function getCacheManager(): AICacheManager {
  if (!cacheManagerInstance) {
    cacheManagerInstance = new AICacheManager();
    
    // Start periodic cleanup
    if (typeof window === 'undefined') {
      // Only in Node.js environment
      cacheManagerInstance.startPeriodicCleanup();
    }
  }
  return cacheManagerInstance;
}

/**
 * Reset cache manager (useful for testing)
 */
export function resetCacheManager(): void {
  cacheManagerInstance = null;
}
