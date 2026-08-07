// @ts-nocheck
/**
 * Quick Actions Service
 * 
 * Provides quick action functionality for power users including:
 * - Tracking user action frequency
 * - Showing most common actions in FAB
 * - Supporting custom shortcuts
 * 
 * Requirements: 26.1, 26.3
 */

import { createClient } from '@/lib/supabase';

export interface QuickAction {
  id: string;
  name: string;
  label: string;
  icon: string;
  route?: string;
  handler?: () => void | Promise<void>;
  shortcut?: string;
  category: 'sales' | 'inventory' | 'finance' | 'reports' | 'settings' | 'custom';
  frequency: number;
  lastUsed?: Date;
  isCustom: boolean;
}

export interface ActionUsageStats {
  actionId: string;
  count: number;
  lastUsed: Date;
  averageTimeSpent?: number;
}

export interface CustomShortcut {
  id: string;
  userId: string;
  actionId: string;
  shortcut: string;
  createdAt: Date;
}

// Predefined system actions
const SYSTEM_ACTIONS: Omit<QuickAction, 'frequency' | 'lastUsed'>[] = [
  // Sales actions
  {
    id: 'create-invoice',
    name: 'Create Invoice',
    label: 'New Invoice',
    icon: 'receipt',
    route: '/sales/invoices/new',
    shortcut: 'Ctrl+N',
    category: 'sales',
    isCustom: false,
  },
  {
    id: 'create-quotation',
    name: 'Create Quotation',
    label: 'New Quotation',
    icon: 'description',
    route: '/sales/quotations/new',
    shortcut: 'Ctrl+Q',
    category: 'sales',
    isCustom: false,
  },
  {
    id: 'view-customers',
    name: 'View Customers',
    label: 'Customers',
    icon: 'people',
    route: '/sales/customers',
    shortcut: 'Ctrl+U',
    category: 'sales',
    isCustom: false,
  },
  
  // Finance actions
  {
    id: 'record-payment',
    name: 'Record Payment',
    label: 'New Payment',
    icon: 'payment',
    route: '/finance/payments/new',
    shortcut: 'Ctrl+P',
    category: 'finance',
    isCustom: false,
  },
  {
    id: 'view-receivables',
    name: 'View Receivables',
    label: 'Receivables',
    icon: 'account_balance',
    route: '/finance/receivables',
    shortcut: 'Ctrl+R',
    category: 'finance',
    isCustom: false,
  },
  {
    id: 'bank-reconciliation',
    name: 'Bank Reconciliation',
    label: 'Reconcile',
    icon: 'account_balance_wallet',
    route: '/finance/bank-reconciliation',
    category: 'finance',
    isCustom: false,
  },
  
  // Inventory actions
  {
    id: 'add-product',
    name: 'Add Product',
    label: 'New Product',
    icon: 'inventory_2',
    route: '/inventory/products/new',
    shortcut: 'Ctrl+Shift+P',
    category: 'inventory',
    isCustom: false,
  },
  {
    id: 'stock-adjustment',
    name: 'Stock Adjustment',
    label: 'Adjust Stock',
    icon: 'tune',
    route: '/inventory/adjustments/new',
    category: 'inventory',
    isCustom: false,
  },
  {
    id: 'stock-transfer',
    name: 'Stock Transfer',
    label: 'Transfer Stock',
    icon: 'swap_horiz',
    route: '/inventory/transfers/new',
    category: 'inventory',
    isCustom: false,
  },
  {
    id: 'view-inventory',
    name: 'View Inventory',
    label: 'Inventory',
    icon: 'warehouse',
    route: '/inventory/dashboard',
    shortcut: 'Ctrl+I',
    category: 'inventory',
    isCustom: false,
  },
  
  // Reports actions
  {
    id: 'sales-report',
    name: 'Sales Report',
    label: 'Sales Report',
    icon: 'trending_up',
    route: '/reports/sales',
    category: 'reports',
    isCustom: false,
  },
  {
    id: 'inventory-report',
    name: 'Inventory Report',
    label: 'Inventory Report',
    icon: 'assessment',
    route: '/reports/inventory',
    category: 'reports',
    isCustom: false,
  },
  {
    id: 'financial-report',
    name: 'Financial Report',
    label: 'Financial Report',
    icon: 'bar_chart',
    route: '/reports/financial',
    category: 'reports',
    isCustom: false,
  },
];

class QuickActionsService {
  private supabase = createClient();
  private userId: string | null = null;
  private actionCache: Map<string, QuickAction> = new Map();
  private usageStats: Map<string, ActionUsageStats> = new Map();

  /**
   * Initialize the service with user context
   */
  async initialize(userId: string): Promise<void> {
    this.userId = userId;
    await this.loadUserActions();
    await this.loadUsageStats();
  }

  /**
   * Load user's custom actions and usage data
   */
  private async loadUserActions(): Promise<void> {
    if (!this.userId) return;

    try {
      // Load custom actions
      const { data: customActions, error: customError } = await this.supabase
        .from('custom_quick_actions')
        .select('*')
        .eq('user_id', this.userId);

      if (customError) {
        // Handle specific Supabase/PostgreSQL errors gracefully
        // If table doesn't exist or permission denied, just use system actions
        const isTableNotFound = 
          customError.code === 'PGRST116' ||  // PostgREST: relation does not exist
          customError.code === '42501' ||      // PostgreSQL: insufficient privilege
          customError.code === '42P01' ||      // PostgreSQL: undefined_table
          (typeof customError.message === 'string' && 
           customError.message.includes('does not exist'));
        
        if (isTableNotFound) {
          // Table doesn't exist or permission denied - use only system actions
          // Silently continue - this is expected if tables haven't been created yet
          // Still load system actions below
        } else {
          throw customError;
        }
      }

      // Merge system actions with custom actions
      // Always load system actions, even if custom actions table doesn't exist
      SYSTEM_ACTIONS.forEach(action => {
        this.actionCache.set(action.id, {
          ...action,
          frequency: 0,
        });
      });

      // Add custom actions if they exist
      if (customActions && Array.isArray(customActions)) {
        customActions.forEach(action => {
          try {
            this.actionCache.set(action.id, {
              id: action.id,
              name: action.name,
              label: action.label,
              icon: action.icon,
              route: action.route,
              shortcut: action.shortcut,
              category: action.category,
              frequency: 0,
              isCustom: true,
            });
          } catch (actionError) {
            // Skip invalid custom actions
            console.warn('Skipping invalid custom action:', action.id, actionError);
          }
        });
      }
    } catch (error) {
      // Check if this is a table not found error - don't log these
      const isTableNotFound = 
        (error && typeof error === 'object' && 'code' in error && 
         (error.code === 'PGRST116' || error.code === '42501' || error.code === '42P01')) ||
        (error instanceof Error && error.message.includes('does not exist')) ||
        (typeof error === 'object' && error !== null && 
         'message' in error && typeof error.message === 'string' &&
         error.message.includes('does not exist'));
      
      // Only log if it's not a table not found error
      if (!isTableNotFound) {
        const errorMessage = error instanceof Error 
          ? error.message 
          : typeof error === 'object' && error !== null
          ? JSON.stringify(error)
          : String(error);
        
        // Only log if there's a meaningful error message
        if (errorMessage && errorMessage !== '{}' && errorMessage !== 'null') {
          console.error('Error loading user actions:', errorMessage);
        }
      }
      
      // Ensure system actions are still loaded even if custom actions fail
      SYSTEM_ACTIONS.forEach(action => {
        this.actionCache.set(action.id, {
          ...action,
          frequency: 0,
        });
      });
    }
  }

  /**
   * Load usage statistics for actions
   */
  private async loadUsageStats(): Promise<void> {
    if (!this.userId) return;

    try {
      const { data: stats, error } = await this.supabase
        .from('action_usage_stats')
        .select('*')
        .eq('user_id', this.userId)
        .order('count', { ascending: false });

      if (error) {
        // Handle specific Supabase/PostgreSQL errors gracefully
        // If table doesn't exist or permission denied, just continue without stats
        const isTableNotFound = 
          error.code === 'PGRST116' ||  // PostgREST: relation does not exist
          error.code === '42501' ||      // PostgreSQL: insufficient privilege
          error.code === '42P01' ||       // PostgreSQL: undefined_table
          (typeof error.message === 'string' && 
           error.message.includes('does not exist'));
        
        if (isTableNotFound) {
          // Table doesn't exist or permission denied - continue without usage stats
          // Silently continue - this is expected if tables haven't been created yet
          return;
        }
        throw error;
      }

      if (stats && Array.isArray(stats)) {
        stats.forEach(stat => {
          try {
            this.usageStats.set(stat.action_id, {
              actionId: stat.action_id,
              count: stat.count || 0,
              lastUsed: stat.last_used ? new Date(stat.last_used) : new Date(),
              averageTimeSpent: stat.average_time_spent,
            });

            // Update frequency in action cache
            const action = this.actionCache.get(stat.action_id);
            if (action) {
              action.frequency = stat.count || 0;
              action.lastUsed = stat.last_used ? new Date(stat.last_used) : undefined;
            }
          } catch (statError) {
            // Skip invalid stats
            console.warn('Skipping invalid usage stat:', stat.action_id, statError);
          }
        });
      }
    } catch (error) {
      // Check if this is a table not found error - don't log these
      const isTableNotFound = 
        (error && typeof error === 'object' && 'code' in error && 
         (error.code === 'PGRST116' || error.code === '42501' || error.code === '42P01')) ||
        (error instanceof Error && error.message.includes('does not exist')) ||
        (typeof error === 'object' && error !== null && 
         'message' in error && typeof error.message === 'string' &&
         error.message.includes('does not exist'));
      
      // Only log if it's not a table not found error
      if (!isTableNotFound) {
        const errorMessage = error instanceof Error 
          ? error.message 
          : typeof error === 'object' && error !== null
          ? JSON.stringify(error)
          : String(error);
        
        // Only log if there's a meaningful error message
        if (errorMessage && errorMessage !== '{}' && errorMessage !== 'null') {
          console.error('Error loading usage stats:', errorMessage);
        }
      }
      // Continue without usage stats - actions will still work with frequency 0
    }
  }

  /**
   * Get the top N most frequently used actions
   */
  getMostUsedActions(limit: number = 5): QuickAction[] {
    const actions = Array.from(this.actionCache.values());
    
    return actions
      .sort((a, b) => {
        // Sort by frequency first
        if (b.frequency !== a.frequency) {
          return b.frequency - a.frequency;
        }
        // Then by last used date
        if (a.lastUsed && b.lastUsed) {
          return b.lastUsed.getTime() - a.lastUsed.getTime();
        }
        return 0;
      })
      .slice(0, limit);
  }

  /**
   * Get actions by category
   */
  getActionsByCategory(category: QuickAction['category']): QuickAction[] {
    return Array.from(this.actionCache.values())
      .filter(action => action.category === category)
      .sort((a, b) => b.frequency - a.frequency);
  }

  /**
   * Get all available actions
   */
  getAllActions(): QuickAction[] {
    return Array.from(this.actionCache.values());
  }

  /**
   * Get a specific action by ID
   */
  getAction(actionId: string): QuickAction | undefined {
    return this.actionCache.get(actionId);
  }

  /**
   * Track action usage
   */
  async trackActionUsage(actionId: string, timeSpent?: number): Promise<void> {
    if (!this.userId) return;

    try {
      // Update local cache
      const action = this.actionCache.get(actionId);
      if (action) {
        action.frequency++;
        action.lastUsed = new Date();
      }

      const stats = this.usageStats.get(actionId);
      if (stats) {
        stats.count++;
        stats.lastUsed = new Date();
        if (timeSpent && stats.averageTimeSpent) {
          stats.averageTimeSpent = (stats.averageTimeSpent * (stats.count - 1) + timeSpent) / stats.count;
        }
      } else {
        this.usageStats.set(actionId, {
          actionId,
          count: 1,
          lastUsed: new Date(),
          averageTimeSpent: timeSpent,
        });
      }

      // Update database
      const { error } = await this.supabase
        .from('action_usage_stats')
        .upsert({
          user_id: this.userId,
          action_id: actionId,
          count: this.usageStats.get(actionId)?.count || 1,
          last_used: new Date().toISOString(),
          average_time_spent: timeSpent || null,
        }, {
          onConflict: 'user_id,action_id',
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error tracking action usage:', error);
    }
  }

  /**
   * Create a custom action
   */
  async createCustomAction(action: Omit<QuickAction, 'id' | 'frequency' | 'isCustom'>): Promise<QuickAction | null> {
    if (!this.userId) return null;

    try {
      const { data, error } = await this.supabase
        .from('custom_quick_actions')
        .insert({
          user_id: this.userId,
          name: action.name,
          label: action.label,
          icon: action.icon,
          route: action.route,
          shortcut: action.shortcut,
          category: action.category,
        })
        .select()
        .single();

      if (error) throw error;

      const newAction: QuickAction = {
        id: data.id,
        name: data.name,
        label: data.label,
        icon: data.icon,
        route: data.route,
        shortcut: data.shortcut,
        category: data.category,
        frequency: 0,
        isCustom: true,
      };

      this.actionCache.set(newAction.id, newAction);
      return newAction;
    } catch (error) {
      console.error('Error creating custom action:', error);
      return null;
    }
  }

  /**
   * Update a custom action
   */
  async updateCustomAction(actionId: string, updates: Partial<QuickAction>): Promise<boolean> {
    if (!this.userId) return false;

    try {
      const { error } = await this.supabase
        .from('custom_quick_actions')
        .update({
          name: updates.name,
          label: updates.label,
          icon: updates.icon,
          route: updates.route,
          shortcut: updates.shortcut,
          category: updates.category,
        })
        .eq('id', actionId)
        .eq('user_id', this.userId);

      if (error) throw error;

      // Update cache
      const action = this.actionCache.get(actionId);
      if (action) {
        Object.assign(action, updates);
      }

      return true;
    } catch (error) {
      console.error('Error updating custom action:', error);
      return false;
    }
  }

  /**
   * Delete a custom action
   */
  async deleteCustomAction(actionId: string): Promise<boolean> {
    if (!this.userId) return false;

    try {
      const { error } = await this.supabase
        .from('custom_quick_actions')
        .delete()
        .eq('id', actionId)
        .eq('user_id', this.userId);

      if (error) throw error;

      this.actionCache.delete(actionId);
      this.usageStats.delete(actionId);

      return true;
    } catch (error) {
      console.error('Error deleting custom action:', error);
      return false;
    }
  }

  /**
   * Create or update a custom shortcut
   */
  async setCustomShortcut(actionId: string, shortcut: string): Promise<boolean> {
    if (!this.userId) return false;

    try {
      // Check if shortcut is already in use
      const existingAction = Array.from(this.actionCache.values())
        .find(a => a.shortcut === shortcut && a.id !== actionId);

      if (existingAction) {
        throw new Error(`Shortcut ${shortcut} is already assigned to ${existingAction.name}`);
      }

      // Update the action
      const action = this.actionCache.get(actionId);
      if (!action) {
        throw new Error('Action not found');
      }

      if (action.isCustom) {
        // Update custom action
        await this.updateCustomAction(actionId, { shortcut });
      } else {
        // Store custom shortcut for system action
        const { error } = await this.supabase
          .from('custom_shortcuts')
          .upsert({
            user_id: this.userId,
            action_id: actionId,
            shortcut,
          }, {
            onConflict: 'user_id,action_id',
          });

        if (error) throw error;
      }

      // Update cache
      action.shortcut = shortcut;

      return true;
    } catch (error) {
      console.error('Error setting custom shortcut:', error);
      return false;
    }
  }

  /**
   * Get action by shortcut
   */
  getActionByShortcut(shortcut: string): QuickAction | undefined {
    return Array.from(this.actionCache.values())
      .find(action => action.shortcut === shortcut);
  }

  /**
   * Search actions by name or label
   */
  searchActions(query: string): QuickAction[] {
    const lowerQuery = query.toLowerCase();
    return Array.from(this.actionCache.values())
      .filter(action => 
        action.name.toLowerCase().includes(lowerQuery) ||
        action.label.toLowerCase().includes(lowerQuery)
      )
      .sort((a, b) => b.frequency - a.frequency);
  }

  /**
   * Get usage statistics for an action
   */
  getActionStats(actionId: string): ActionUsageStats | undefined {
    return this.usageStats.get(actionId);
  }

  /**
   * Get all usage statistics
   */
  getAllStats(): ActionUsageStats[] {
    return Array.from(this.usageStats.values())
      .sort((a, b) => b.count - a.count);
  }

  /**
   * Reset usage statistics
   */
  async resetStats(): Promise<boolean> {
    if (!this.userId) return false;

    try {
      const { error } = await this.supabase
        .from('action_usage_stats')
        .delete()
        .eq('user_id', this.userId);

      if (error) throw error;

      this.usageStats.clear();
      this.actionCache.forEach(action => {
        action.frequency = 0;
        action.lastUsed = undefined;
      });

      return true;
    } catch (error) {
      console.error('Error resetting stats:', error);
      return false;
    }
  }
}

// Export singleton instance
export const quickActionsService = new QuickActionsService();

// Export types
export type { QuickActionsService };
