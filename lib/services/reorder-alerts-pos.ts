/**
 * Reorder Alerts Service for POS
 * Generate shopping list when stock reaches reorder level
 * 
 * Requirements: 8.7
 */

import { createClient } from '@/lib/supabase';

export interface ReorderAlert {
  productId: string;
  productName: string;
  currentStock: number;
  reorderLevel: number;
  reorderQuantity: number;
  supplierName?: string;
  lastPurchasePrice?: number;
  daysUntilStockout?: number;
}

export interface ShoppingList {
  id: string;
  generatedAt: Date;
  items: ReorderAlert[];
  totalItems: number;
  estimatedCost: number;
}

export class ReorderAlertsPOSService {
  private supabase = createClient();

  /**
   * Get products that need reordering
   */
  async getReorderAlerts(): Promise<ReorderAlert[]> {
    try {
      // NOTE: PostgREST compares a column against a *literal* value, so the
      // previous `.lte('quantity_on_hand', 'reorder_level')` compared stock
      // against the string "reorder_level" instead of the column — the filter
      // never matched correctly. Column-to-column comparison has to happen
      // after the fetch (or in a DB view/RPC), so narrow to rows that actually
      // define a reorder level and do the comparison here.
      // Deployed columns only. This select previously asked for quantity_on_hand,
      // reorder_level, reorder_quantity, supplier_id, last_purchase_price and a
      // suppliers join — NONE of which exist on `products`. It failed with 42703 on every
      // call, so reorder alerts never fired at all.
      //
      // Mapped to what is actually there: stock_available (the rollup the inventory
      // trigger maintains) and min_quantity (the reorder threshold). There is no
      // per-product supplier link or last purchase price on this table; average cost lives
      // on inventory_stock and would need a separate query.
      const { data: products, error } = await this.supabase
        .from('products')
        .select('id, name, stock_available, min_quantity')
        .not('min_quantity', 'is', null)
        .gt('min_quantity', 0);

      if (error) {
        console.error('Error fetching products for reorder alerts:', error);
        return [];
      }

      if (!products) {
        return [];
      }

      const needsReorder = products.filter(
        product => (product.stock_available ?? 0) <= (product.min_quantity ?? 0)
      );

      // calculateDaysUntilStockout is async: without awaiting it the field held
      // a Promise, which made the comparator below evaluate to NaN and left the
      // list effectively unsorted.
      const alerts: ReorderAlert[] = await Promise.all(
        needsReorder.map(async product => ({
          productId: product.id,
          productName: product.name,
          currentStock: product.stock_available || 0,
          reorderLevel: product.min_quantity || 0,
          // No reorder_quantity column exists; default to twice the threshold so the
          // suggestion clears the reorder point rather than landing exactly on it.
          reorderQuantity: (product.min_quantity || 5) * 2,
          supplierName: undefined,
          lastPurchasePrice: undefined,
          daysUntilStockout: await this.calculateDaysUntilStockout(
            product.stock_available,
            product.id
          ),
        }))
      );

      // Use ?? so a genuine 0 days-until-stockout sorts first instead of being
      // coerced to the 999 fallback.
      return alerts.sort(
        (a, b) => (a.daysUntilStockout ?? 999) - (b.daysUntilStockout ?? 999)
      );
    } catch (error) {
      console.error('Error getting reorder alerts:', error);
      return [];
    }
  }

  /**
   * Calculate days until stockout based on average daily sales
   */
  private async calculateDaysUntilStockout(currentStock: number, productId: string): Promise<number | undefined> {
    try {
      // Get sales from last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const { data: sales, error } = await this.supabase
        .from('invoice_line_items')
        .select('quantity, invoices!inner(created_at)')
        .eq('product_id', productId)
        .gte('invoices.created_at', thirtyDaysAgo.toISOString());

      if (error || !sales || sales.length === 0) {
        return undefined;
      }

      const totalSold = sales.reduce((sum, item) => sum + item.quantity, 0);
      const averageDailySales = totalSold / 30;

      if (averageDailySales <= 0) {
        return undefined;
      }

      return Math.floor(currentStock / averageDailySales);
    } catch (error) {
      return undefined;
    }
  }

  /**
   * Generate shopping list
   */
  async generateShoppingList(): Promise<ShoppingList> {
    try {
      const alerts = await this.getReorderAlerts();
      
      const estimatedCost = alerts.reduce((sum, alert) => {
        const price = alert.lastPurchasePrice || 0;
        return sum + (price * alert.reorderQuantity);
      }, 0);

      const user = await this.supabase.auth.getUser();

      // Save shopping list
      const { data: shoppingList, error } = await this.supabase
        .from('shopping_lists')
        .insert({
          generated_at: new Date().toISOString(),
          items: alerts,
          total_items: alerts.length,
          estimated_cost: estimatedCost,
          created_by: user.data.user?.id
        })
        .select()
        .single();

      if (error || !shoppingList) {
        throw new Error('Failed to generate shopping list');
      }

      return {
        id: shoppingList.id,
        generatedAt: new Date(shoppingList.generated_at),
        items: alerts,
        totalItems: alerts.length,
        estimatedCost
      };
    } catch (error) {
      console.error('Error generating shopping list:', error);
      throw error;
    }
  }

  /**
   * Get shopping list history
   */
  async getShoppingListHistory(limit: number = 10): Promise<ShoppingList[]> {
    try {
      const { data: lists, error } = await this.supabase
        .from('shopping_lists')
        .select('*')
        .order('generated_at', { ascending: false })
        .limit(limit);

      if (error || !lists) {
        return [];
      }

      return lists.map(list => ({
        id: list.id,
        generatedAt: new Date(list.generated_at),
        items: list.items || [],
        totalItems: list.total_items,
        estimatedCost: list.estimated_cost
      }));
    } catch (error) {
      console.error('Error getting shopping list history:', error);
      return [];
    }
  }

  /**
   * Mark products as ordered
   */
  async markAsOrdered(productIds: string[]): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from('products')
        .update({ last_ordered_at: new Date().toISOString() })
        .in('id', productIds);

      return !error;
    } catch (error) {
      console.error('Error marking products as ordered:', error);
      return false;
    }
  }
}

export const reorderAlertsPOSService = new ReorderAlertsPOSService();
