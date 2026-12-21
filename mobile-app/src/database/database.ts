/**
 * Database Manager for Offline-First Architecture
 * Handles SQLite database initialization and operations
 */

import * as SQLite from 'expo-sqlite';
import { CREATE_TABLES_SQL } from './schema';

class DatabaseManager {
  private db: SQLite.SQLiteDatabase | null = null;
  private readonly DB_NAME = 'erp_mobile.db';

  /**
   * Initialize database and create tables
   */
  async initialize(): Promise<void> {
    try {
      this.db = await SQLite.openDatabaseAsync(this.DB_NAME);
      
      // Enable foreign keys
      await this.db.execAsync('PRAGMA foreign_keys = ON;');
      
      // Create all tables
      await this.db.execAsync(CREATE_TABLES_SQL);
      
      console.log('Database initialized successfully');
    } catch (error) {
      console.error('Failed to initialize database:', error);
      throw error;
    }
  }

  /**
   * Get database instance
   */
  getDatabase(): SQLite.SQLiteDatabase {
    if (!this.db) {
      throw new Error('Database not initialized. Call initialize() first.');
    }
    return this.db;
  }

  /**
   * Execute a query with parameters
   */
  async query<T>(sql: string, params: any[] = []): Promise<T[]> {
    const db = this.getDatabase();
    try {
      const result = await db.getAllAsync<T>(sql, params);
      return result;
    } catch (error) {
      console.error('Query error:', error);
      throw error;
    }
  }

  /**
   * Execute a single row query
   */
  async queryOne<T>(sql: string, params: any[] = []): Promise<T | null> {
    const db = this.getDatabase();
    try {
      const result = await db.getFirstAsync<T>(sql, params);
      return result || null;
    } catch (error) {
      console.error('Query one error:', error);
      throw error;
    }
  }

  /**
   * Execute an insert/update/delete statement
   */
  async execute(sql: string, params: any[] = []): Promise<SQLite.SQLiteRunResult> {
    const db = this.getDatabase();
    try {
      const result = await db.runAsync(sql, params);
      return result;
    } catch (error) {
      console.error('Execute error:', error);
      throw error;
    }
  }

  /**
   * Execute multiple statements in a transaction
   */
  async transaction(statements: Array<{ sql: string; params?: any[] }>): Promise<void> {
    const db = this.getDatabase();
    try {
      await db.withTransactionAsync(async () => {
        for (const stmt of statements) {
          await db.runAsync(stmt.sql, stmt.params || []);
        }
      });
    } catch (error) {
      console.error('Transaction error:', error);
      throw error;
    }
  }

  /**
   * Clear all data from database (for testing/reset)
   */
  async clearAllData(): Promise<void> {
    if (!this.db) {
      await this.initialize();
    }
    // Every table in CREATE_TABLES_SQL (schema.ts), children before parents so the
    // foreign keys (PRAGMA foreign_keys = ON) don't block the deletes.
    const tables = [
      'delivery_notifications',
      'order_items',
      'orders',
      'photos',
      'customer_visits',
      'visits',
      'payments',
      'customer_ledgers',
      'product_prices',
      'price_lists',
      'schemes',
      'sync_conflicts',
      'sync_queue',
      'sales_reps',
      'customers',
      'products'
    ];

    const statements = tables.map(table => ({
      sql: `DELETE FROM ${table}`
    }));

    await this.transaction(statements);
    console.log('All data cleared from database');
  }

  /**
   * Get database statistics
   */
  async getStats(): Promise<{
    products: number;
    customers: number;
    orders: number;
    pendingSync: number;
  }> {
    const [products, customers, orders, pendingSync] = await Promise.all([
      this.queryOne<{ count: number }>('SELECT COUNT(*) as count FROM products'),
      this.queryOne<{ count: number }>('SELECT COUNT(*) as count FROM customers'),
      this.queryOne<{ count: number }>('SELECT COUNT(*) as count FROM orders'),
      this.queryOne<{ count: number }>(
        "SELECT COUNT(*) as count FROM sync_queue WHERE retry_count < 3"
      )
    ]);

    return {
      products: products?.count || 0,
      customers: customers?.count || 0,
      orders: orders?.count || 0,
      pendingSync: pendingSync?.count || 0
    };
  }

  /**
   * Close database connection
   */
  async close(): Promise<void> {
    if (this.db) {
      await this.db.closeAsync();
      this.db = null;
      console.log('Database closed');
    }
  }
}

// Export singleton instance
export const database = new DatabaseManager();
