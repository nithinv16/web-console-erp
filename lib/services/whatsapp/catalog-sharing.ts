/**
 * WhatsApp Catalog Sharing Service
 * 
 * Shares product catalog via WhatsApp:
 * - Share product catalog
 * - Include product images
 * - Show prices
 * - Display stock availability
 * 
 * Requirements: 15.8
 */

import { createClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
import { whatsappAPI } from './whatsapp-business-api';

export interface CatalogSharingRequest {
  phoneNumber: string;
  customerId?: string;
  categoryId?: string;
  productIds?: string[];
  limit?: number;
}

export interface CatalogSharingResult {
  success: boolean;
  productsSent: number;
  error?: string;
}

export class CatalogSharingService {
  private supabase = createClient();

  /**
   * Share product catalog via WhatsApp
   */
  async shareCatalog(request: CatalogSharingRequest): Promise<CatalogSharingResult> {
    try {
      // 1. Get products
      const products = await this.getProducts(request);

      if (products.length === 0) {
        return {
          success: false,
          productsSent: 0,
          error: 'No products found to share',
        };
      }

      // 2. Get customer price list if customer ID provided
      let customerPriceList: any = null;
      if (request.customerId) {
        customerPriceList = await this.getCustomerPriceList(request.customerId);
      }

      // 3. Send products (up to 10 at a time)
      const productsToSend = products.slice(0, request.limit || 10);
      let sentCount = 0;

      // Send catalog header
      await whatsappAPI.sendTextMessage(
        request.phoneNumber,
        `📦 *Product Catalog*\n\n${productsToSend.length} products:\n`
      );

      // Send each product
      for (const product of productsToSend) {
        const price = this.getProductPrice(product, customerPriceList);
        const catalogMessage = this.formatProductMessage(product, price);

        const result = await whatsappAPI.sendTextMessage(request.phoneNumber, catalogMessage);

        if (result.success) {
          sentCount++;

          // Send product image if available
          if (product.image_url) {
            await whatsappAPI.sendDocument(
              request.phoneNumber,
              product.image_url,
              `${product.name}.jpg`,
              `${product.name} - ₹${price}`
            );
          }

          // Small delay to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }

      return {
        success: sentCount > 0,
        productsSent: sentCount,
      };
    } catch (error) {
      console.error('Error sharing catalog:', error);
      return {
        success: false,
        productsSent: 0,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Share catalog by category
   */
  async shareCatalogByCategory(
    phoneNumber: string,
    categoryId: string,
    customerId?: string
  ): Promise<CatalogSharingResult> {
    return this.shareCatalog({
      phoneNumber,
      customerId,
      categoryId,
      limit: 10,
    });
  }

  /**
   * Share featured products
   */
  async shareFeaturedProducts(
    phoneNumber: string,
    customerId?: string,
    limit: number = 10
  ): Promise<CatalogSharingResult> {
    return this.shareCatalog({
      phoneNumber,
      customerId,
      limit,
    });
  }

  /**
   * Get products based on request
   */
  private async getProducts(request: CatalogSharingRequest): Promise<any[]> {
    try {
      let query = this.supabase
        .from('products')
        // `sku`, `retail_price` and `wholesale_price` do not exist on `products`; the
        // single price column is `price`. `stock_quantity` is NULL in every row —
        // `stock_available` is the maintained rollup.
        .select('id, name, description, mrp, price, stock_available, image_url, category')
        .eq('is_active', true);

      // Filter by category
      if (request.categoryId) {
        query = query.eq('category_id', request.categoryId);
      }

      // Filter by product IDs
      if (request.productIds && request.productIds.length > 0) {
        query = query.in('id', request.productIds);
      }

      // Order by popularity or name
      query = query.order('name', { ascending: true });

      // Limit results
      const limit = request.limit || 50;
      query = query.limit(limit);

      const { data, error } = await query;

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching products:', error);
      return [];
    }
  }

  /**
   * Get customer price list
   */
  private async getCustomerPriceList(customerId: string): Promise<any | null> {
    try {
      const { data } = await this.supabase
        .from('customer_price_lists')
        .select('price_list_id, price_lists(*)')
        .eq('customer_id', customerId)
        .single();

      return data?.price_lists || null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Get product price (customer-specific or default)
   */
  private getProductPrice(product: any, customerPriceList: any | null): number {
    // If customer has price list, would need to fetch customer-specific price
    // For now, return retail price or MRP
    // `price` is the deployed selling-price column; `retail_price` does not exist and
    // resolved to undefined, so this silently fell through to mrp every time.
    return product.price || product.mrp || 0;
  }

  /**
   * Format product message for WhatsApp
   */
  private formatProductMessage(product: any, price: number): string {
    const stockStatus = (product.stock_available || 0) > 0 ? '✅ In Stock' : '❌ Out of Stock';

    let message = `📦 *${product.name}*\n\n`;
    message += `SKU: ${product.sku}\n`;
    message += `Price: ₹${price.toLocaleString('en-IN')}\n`;
    message += `Stock: ${stockStatus}\n`;

    if (product.description) {
      const desc = product.description.substring(0, 150);
      message += `\n${desc}${product.description.length > 150 ? '...' : ''}\n`;
    }

    message += `\nReply "ORDER ${product.sku} x1" to place an order.`;

    return message;
  }

  /**
   * Share single product
   */
  async shareProduct(
    phoneNumber: string,
    productId: string,
    customerId?: string
  ): Promise<CatalogSharingResult> {
    return this.shareCatalog({
      phoneNumber,
      customerId,
      productIds: [productId],
      limit: 1,
    });
  }

  /**
   * Share search results
   */
  async shareSearchResults(
    phoneNumber: string,
    searchTerm: string,
    customerId?: string
  ): Promise<CatalogSharingResult> {
    try {
      // Search products
      const safeSearchTerm = sanitizePostgRestFilterValue(searchTerm);
      const { data: products } = await this.supabase
        .from('products')
        .select('id, name, description, mrp, price, stock_available, image_url')
        .or(`name.ilike.%${safeSearchTerm}%,sku.ilike.%${safeSearchTerm}%,description.ilike.%${safeSearchTerm}%`)
        .eq('is_active', true)
        .limit(10);

      if (!products || products.length === 0) {
        await whatsappAPI.sendTextMessage(
          phoneNumber,
          `❌ No products found matching "${searchTerm}". Please try a different search term.`
        );
        return {
          success: false,
          productsSent: 0,
          error: 'No products found',
        };
      }

      const productIds = products.map(p => p.id);
      return this.shareCatalog({
        phoneNumber,
        customerId,
        productIds,
        limit: 10,
      });
    } catch (error) {
      return {
        success: false,
        productsSent: 0,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}

export const catalogSharingService = new CatalogSharingService();

