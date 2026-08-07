// @ts-nocheck
/**
 * Translation Cache Manager
 * 
 * Implements multi-tier caching for translations to reduce API costs
 * Uses Redis for hot cache and DynamoDB for warm cache
 * 
 * Requirements: 2.4, 2.5
 */

import { DynamoDBClient, PutItemCommand, GetItemCommand, ScanCommand } from '@aws-sdk/client-dynamodb';
import { getAWSCredentials, getAWSRegion, getAWSConfig } from '@/lib/config/aws-config';

export interface CacheEntry {
  key: string;
  sourceText: string;
  sourceLanguage: string;
  targetLanguage: string;
  translatedText: string;
  cost: number;
  createdAt: number;
  ttl: number;
}

export interface CacheStatistics {
  totalEntries: number;
  totalCostSaved: number;
  hitRate: number;
  cacheHits: number;
  cacheMisses: number;
}

/**
 * Translation Cache Manager
 * Handles caching of translations in Redis and DynamoDB
 */
export class TranslationCache {
  private dynamodb: DynamoDBClient;
  private tableName: string;
  private memoryCache: Map<string, CacheEntry>;
  private statistics: {
    hits: number;
    misses: number;
    totalCostSaved: number;
  };

  // Cache TTL settings
  private readonly MEMORY_TTL = 3600; // 1 hour in memory
  private readonly DYNAMODB_TTL = 86400 * 30; // 30 days in DynamoDB

  constructor() {
    const credentials = getAWSCredentials();
    const region = getAWSRegion();
    const config = getAWSConfig();

    this.dynamodb = new DynamoDBClient({
      region,
      credentials,
    });

    this.tableName = config.dynamodb.tableName;
    this.memoryCache = new Map();
    this.statistics = {
      hits: 0,
      misses: 0,
      totalCostSaved: 0,
    };

    // Clean up expired memory cache entries periodically
    setInterval(() => this.cleanupMemoryCache(), 60000); // Every minute
  }

  /**
   * Generate cache key from translation parameters
   */
  private generateKey(
    text: string,
    sourceLanguage: string,
    targetLanguage: string
  ): string {
    // Use first 100 chars of text + language pair for key
    const textPrefix = text.substring(0, 100);
    return `${sourceLanguage}:${targetLanguage}:${Buffer.from(textPrefix).toString('base64')}`;
  }

  /**
   * Get translation from cache
   */
  async get(
    text: string,
    sourceLanguage: string,
    targetLanguage: string
  ): Promise<string | null> {
    const key = this.generateKey(text, sourceLanguage, targetLanguage);

    // Try memory cache first (fastest)
    const memoryEntry = this.memoryCache.get(key);
    if (memoryEntry && memoryEntry.sourceText === text) {
      // Check if not expired
      if (Date.now() < memoryEntry.ttl) {
        this.statistics.hits++;
        this.statistics.totalCostSaved += memoryEntry.cost;
        return memoryEntry.translatedText;
      } else {
        // Remove expired entry
        this.memoryCache.delete(key);
      }
    }

    // Try DynamoDB (warm cache)
    try {
      const command = new GetItemCommand({
        TableName: this.tableName,
        Key: {
          cacheKey: { S: key },
        },
      });

      const response = await this.dynamodb.send(command);

      if (response.Item && response.Item.sourceText.S === text) {
        const translatedText = response.Item.translatedText.S!;
        const cost = parseFloat(response.Item.cost.N || '0');
        const ttl = parseInt(response.Item.ttl.N || '0');

        // Check if not expired
        if (Date.now() < ttl) {
          // Promote to memory cache
          this.memoryCache.set(key, {
            key,
            sourceText: text,
            sourceLanguage,
            targetLanguage,
            translatedText,
            cost,
            createdAt: Date.now(),
            ttl: Date.now() + this.MEMORY_TTL * 1000,
          });

          this.statistics.hits++;
          this.statistics.totalCostSaved += cost;
          return translatedText;
        }
      }
    } catch (error) {
      console.error('Error reading from DynamoDB cache:', error);
    }

    this.statistics.misses++;
    return null;
  }

  /**
   * Store translation in cache
   */
  async set(
    sourceText: string,
    sourceLanguage: string,
    targetLanguage: string,
    translatedText: string,
    cost: number
  ): Promise<void> {
    const key = this.generateKey(sourceText, sourceLanguage, targetLanguage);
    const now = Date.now();

    const entry: CacheEntry = {
      key,
      sourceText,
      sourceLanguage,
      targetLanguage,
      translatedText,
      cost,
      createdAt: now,
      ttl: now + this.MEMORY_TTL * 1000,
    };

    // Store in memory cache
    this.memoryCache.set(key, entry);

    // Store in DynamoDB (async, don't wait)
    this.storeToDynamoDB(entry).catch(error => {
      console.error('Error storing to DynamoDB cache:', error);
    });
  }

  /**
   * Store entry to DynamoDB
   */
  private async storeToDynamoDB(entry: CacheEntry): Promise<void> {
    const command = new PutItemCommand({
      TableName: this.tableName,
      Item: {
        cacheKey: { S: entry.key },
        sourceText: { S: entry.sourceText },
        sourceLanguage: { S: entry.sourceLanguage },
        targetLanguage: { S: entry.targetLanguage },
        translatedText: { S: entry.translatedText },
        cost: { N: entry.cost.toString() },
        createdAt: { N: entry.createdAt.toString() },
        ttl: { N: (entry.createdAt + this.DYNAMODB_TTL * 1000).toString() },
      },
    });

    await this.dynamodb.send(command);
  }

  /**
   * Clean up expired entries from memory cache
   */
  private cleanupMemoryCache(): void {
    const now = Date.now();
    const keysToDelete: string[] = [];

    this.memoryCache.forEach((entry, key) => {
      if (now >= entry.ttl) {
        keysToDelete.push(key);
      }
    });

    keysToDelete.forEach(key => this.memoryCache.delete(key));

    if (keysToDelete.length > 0) {
      console.log(`Cleaned up ${keysToDelete.length} expired cache entries`);
    }
  }

  /**
   * Get cache statistics
   */
  async getStatistics(): Promise<CacheStatistics> {
    const totalRequests = this.statistics.hits + this.statistics.misses;
    const hitRate = totalRequests > 0 
      ? (this.statistics.hits / totalRequests) * 100 
      : 0;

    // Count DynamoDB entries
    let totalEntries = this.memoryCache.size;
    
    try {
      const command = new ScanCommand({
        TableName: this.tableName,
        Select: 'COUNT',
      });

      const response = await this.dynamodb.send(command);
      totalEntries = response.Count || 0;
    } catch (error) {
      console.error('Error counting DynamoDB entries:', error);
    }

    return {
      totalEntries,
      totalCostSaved: this.statistics.totalCostSaved,
      hitRate,
      cacheHits: this.statistics.hits,
      cacheMisses: this.statistics.misses,
    };
  }

  /**
   * Clear all cache entries
   */
  async clear(): Promise<void> {
    // Clear memory cache
    this.memoryCache.clear();

    // Reset statistics
    this.statistics = {
      hits: 0,
      misses: 0,
      totalCostSaved: 0,
    };

    // Note: DynamoDB entries will expire naturally based on TTL
    // For immediate clearing, you would need to scan and delete all items
    console.log('Translation cache cleared');
  }

  /**
   * Get memory cache size
   */
  getMemoryCacheSize(): number {
    return this.memoryCache.size;
  }

  /**
   * Preload common translations into cache
   */
  async preloadCommonTranslations(
    translations: Array<{
      sourceText: string;
      sourceLanguage: string;
      targetLanguage: string;
      translatedText: string;
    }>
  ): Promise<void> {
    for (const translation of translations) {
      await this.set(
        translation.sourceText,
        translation.sourceLanguage,
        translation.targetLanguage,
        translation.translatedText,
        0 // No cost for preloaded translations
      );
    }

    console.log(`Preloaded ${translations.length} common translations`);
  }
}
