// @ts-nocheck
/**
 * WhatsApp Product Catalog Sharing Service
 * 
 * Generates product catalogs with images
 * Sends via WhatsApp
 * Updates automatically when products change
 * 
 * Requirements: 22.7
 */

import { WhatsAppIntegration } from './whatsapp-integration';

// Product information
export interface Product {
  id: string;
  name: string;
  description?: string;
  category: string;
  price: number;
  unit: string;
  imageUrl?: string;
  inStock: boolean;
  stockQuantity: number;
  hsnCode?: string;
  sku?: string;
}

// Catalog configuration
export interface CatalogConfig {
  title: string;
  description?: string;
  categories?: string[];
  includeOutOfStock: boolean;
  includeImages: boolean;
  includePrices: boolean;
  language: 'en' | 'hi';
  format: 'text' | 'pdf' | 'image';
}

// Catalog share record
export interface CatalogShare {
  id: string;
  customerId?: string;
  customerPhone: string;
  catalogVersion: string;
  products: Product[];
  format: CatalogConfig['format'];
  sentAt: Date;
  messageId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
}

// Catalog update subscription
export interface CatalogSubscription {
  customerId: string;
  customerPhone: string;
  categories: string[];
  frequency: 'daily' | 'weekly' | 'monthly' | 'on_change';
  lastSent?: Date;
  active: boolean;
}

/**
 * WhatsApp Product Catalog Sharing Service
 */
export class WhatsAppCatalogSharing {
  private whatsappService: WhatsAppIntegration;
  private catalogShares: Map<string, CatalogShare>;
  private subscriptions: Map<string, CatalogSubscription>;
  private catalogVersion: string;

  constructor() {
    this.whatsappService = new WhatsAppIntegration();
    this.catalogShares = new Map();
    this.subscriptions = new Map();
    this.catalogVersion = this.generateCatalogVersion();
  }

  /**
   * Log message
   */
  protected log(message: string): void {
    console.log(`[WhatsAppCatalogSharing] ${message}`);
  }

  /**
   * Handle error
   */
  protected handleError(error: any, context: string): void {
    console.error(`[WhatsAppCatalogSharing] ${context}:`, error);
  }

  /**
   * Share product catalog via WhatsApp
   */
  async shareCatalog(
    customerPhone: string,
    products: Product[],
    config: CatalogConfig,
    customerId?: string
  ): Promise<string> {
    try {
      // Validate phone number
      if (!this.whatsappService.isValidPhoneNumber(customerPhone)) {
        throw new Error(`Invalid phone number: ${customerPhone}`);
      }

      // Filter products based on config
      const filteredProducts = this.filterProducts(products, config);

      if (filteredProducts.length === 0) {
        throw new Error('No products to share');
      }

      // Generate catalog based on format
      let messageId: string;
      switch (config.format) {
        case 'text':
          messageId = await this.shareTextCatalog(customerPhone, filteredProducts, config);
          break;
        case 'pdf':
          messageId = await this.sharePDFCatalog(customerPhone, filteredProducts, config);
          break;
        case 'image':
          messageId = await this.shareImageCatalog(customerPhone, filteredProducts, config);
          break;
        default:
          throw new Error(`Unsupported format: ${config.format}`);
      }

      // Record share
      const share: CatalogShare = {
        id: messageId,
        customerId,
        customerPhone: this.whatsappService.formatPhoneNumber(customerPhone),
        catalogVersion: this.catalogVersion,
        products: filteredProducts,
        format: config.format,
        sentAt: new Date(),
        messageId,
        status: 'sent',
      };

      this.catalogShares.set(messageId, share);

      this.log(`Catalog shared with ${customerPhone} (${filteredProducts.length} products)`);
      return messageId;
    } catch (error) {
      this.handleError(error, 'Failed to share catalog');
      throw error;
    }
  }

  /**
   * Filter products based on configuration
   */
  private filterProducts(products: Product[], config: CatalogConfig): Product[] {
    let filtered = [...products];

    // Filter by categories
    if (config.categories && config.categories.length > 0) {
      filtered = filtered.filter(p => config.categories!.includes(p.category));
    }

    // Filter out of stock products
    if (!config.includeOutOfStock) {
      filtered = filtered.filter(p => p.inStock && p.stockQuantity > 0);
    }

    return filtered;
  }

  /**
   * Share catalog as text message
   */
  private async shareTextCatalog(
    customerPhone: string,
    products: Product[],
    config: CatalogConfig
  ): Promise<string> {
    const message = this.buildTextCatalog(products, config);
    const phoneNumber = this.whatsappService.formatPhoneNumber(customerPhone);

    return await this.whatsappService.sendMessage({
      to: phoneNumber,
      type: 'text',
      content: message,
    });
  }

  /**
   * Build text catalog message
   */
  private buildTextCatalog(products: Product[], config: CatalogConfig): string {
    const { title, description, language, includePrices } = config;

    let message = '';

    // Header
    if (language === 'hi') {
      message += `📦 ${title || 'उत्पाद सूची'}\n\n`;
      if (description) {
        message += `${description}\n\n`;
      }
    } else {
      message += `📦 ${title || 'Product Catalog'}\n\n`;
      if (description) {
        message += `${description}\n\n`;
      }
    }

    // Group products by category
    const productsByCategory = this.groupByCategory(products);

    // Add products
    for (const [category, categoryProducts] of Object.entries(productsByCategory)) {
      message += `\n*${category}*\n`;
      message += '─'.repeat(30) + '\n';

      categoryProducts.forEach((product, index) => {
        message += `${index + 1}. ${product.name}\n`;
        
        if (product.description) {
          message += `   ${product.description}\n`;
        }

        if (includePrices) {
          message += `   💰 ${this.formatPrice(product.price)} per ${product.unit}\n`;
        }

        if (product.inStock) {
          if (language === 'hi') {
            message += `   ✅ स्टॉक में उपलब्ध\n`;
          } else {
            message += `   ✅ In Stock\n`;
          }
        } else {
          if (language === 'hi') {
            message += `   ❌ स्टॉक में नहीं\n`;
          } else {
            message += `   ❌ Out of Stock\n`;
          }
        }

        message += '\n';
      });
    }

    // Footer
    if (language === 'hi') {
      message += '\n📞 ऑर्डर करने के लिए हमें मैसेज करें!\n';
      message += 'उदाहरण: "2 किलो चावल चाहिए"';
    } else {
      message += '\n📞 Message us to place an order!\n';
      message += 'Example: "I need 2 kg rice"';
    }

    return message;
  }

  /**
   * Share catalog as PDF
   */
  private async sharePDFCatalog(
    customerPhone: string,
    products: Product[],
    config: CatalogConfig
  ): Promise<string> {
    // Generate PDF
    const pdfBuffer = await this.generateCatalogPDF(products, config);
    
    // Upload PDF
    const pdfUrl = await this.uploadPDF(pdfBuffer);

    // Send via WhatsApp
    const phoneNumber = this.whatsappService.formatPhoneNumber(customerPhone);
    
    return await this.whatsappService.sendMessage({
      to: phoneNumber,
      type: 'document',
      content: pdfUrl,
      filename: `${config.title || 'Catalog'}.pdf`,
      caption: config.language === 'hi' 
        ? '📦 हमारी उत्पाद सूची देखें'
        : '📦 Check out our product catalog',
    });
  }

  /**
   * Share catalog as image
   */
  private async shareImageCatalog(
    customerPhone: string,
    products: Product[],
    config: CatalogConfig
  ): Promise<string> {
    // Generate catalog image
    const imageBuffer = await this.generateCatalogImage(products, config);
    
    // Upload image
    const imageUrl = await this.uploadImage(imageBuffer);

    // Send via WhatsApp
    const phoneNumber = this.whatsappService.formatPhoneNumber(customerPhone);
    
    return await this.whatsappService.sendMessage({
      to: phoneNumber,
      type: 'image',
      content: imageUrl,
      caption: config.language === 'hi'
        ? '📦 हमारी उत्पाद सूची'
        : '📦 Our Product Catalog',
    });
  }

  /**
   * Generate catalog PDF
   */
  private async generateCatalogPDF(products: Product[], config: CatalogConfig): Promise<Buffer> {
    // In real implementation, use PDF generation library
    // For now, return placeholder
    const html = this.generateCatalogHTML(products, config);
    return Buffer.from(html, 'utf-8');
  }

  /**
   * Generate catalog HTML
   */
  private generateCatalogHTML(products: Product[], config: CatalogConfig): string {
    const { title, description, language, includePrices, includeImages } = config;

    const productsByCategory = this.groupByCategory(products);

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          .header { text-align: center; margin-bottom: 30px; }
          .title { font-size: 28px; font-weight: bold; color: #333; }
          .description { font-size: 14px; color: #666; margin-top: 10px; }
          .category { font-size: 20px; font-weight: bold; margin-top: 30px; margin-bottom: 15px; color: #2563eb; }
          .product { display: flex; margin-bottom: 20px; padding: 15px; border: 1px solid #e5e7eb; border-radius: 8px; }
          .product-image { width: 100px; height: 100px; object-fit: cover; margin-right: 15px; border-radius: 4px; }
          .product-details { flex: 1; }
          .product-name { font-size: 16px; font-weight: bold; margin-bottom: 5px; }
          .product-description { font-size: 14px; color: #666; margin-bottom: 5px; }
          .product-price { font-size: 16px; color: #059669; font-weight: bold; }
          .product-stock { font-size: 12px; color: #10b981; }
          .out-of-stock { color: #ef4444; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title">${title || 'Product Catalog'}</div>
          ${description ? `<div class="description">${description}</div>` : ''}
        </div>
        
        ${Object.entries(productsByCategory).map(([category, categoryProducts]) => `
          <div class="category">${category}</div>
          ${categoryProducts.map(product => `
            <div class="product">
              ${includeImages && product.imageUrl ? `
                <img src="${product.imageUrl}" alt="${product.name}" class="product-image">
              ` : ''}
              <div class="product-details">
                <div class="product-name">${product.name}</div>
                ${product.description ? `<div class="product-description">${product.description}</div>` : ''}
                ${includePrices ? `<div class="product-price">${this.formatPrice(product.price)} per ${product.unit}</div>` : ''}
                <div class="product-stock ${product.inStock ? '' : 'out-of-stock'}">
                  ${product.inStock ? (language === 'hi' ? '✅ स्टॉक में' : '✅ In Stock') : (language === 'hi' ? '❌ स्टॉक में नहीं' : '❌ Out of Stock')}
                </div>
              </div>
            </div>
          `).join('')}
        `).join('')}
      </body>
      </html>
    `;
  }

  /**
   * Generate catalog image
   */
  private async generateCatalogImage(products: Product[], config: CatalogConfig): Promise<Buffer> {
    // In real implementation, use image generation library (e.g., Canvas, Sharp)
    // For now, return placeholder
    return Buffer.from('catalog-image-placeholder');
  }

  /**
   * Upload PDF to storage
   */
  private async uploadPDF(pdfBuffer: Buffer): Promise<string> {
    // In real implementation, upload to S3, Cloudinary, etc.
    const filename = `catalog_${Date.now()}.pdf`;
    return `https://storage.example.com/catalogs/${filename}`;
  }

  /**
   * Upload image to storage
   */
  private async uploadImage(imageBuffer: Buffer): Promise<string> {
    // In real implementation, upload to S3, Cloudinary, etc.
    const filename = `catalog_${Date.now()}.jpg`;
    return `https://storage.example.com/catalogs/${filename}`;
  }

  /**
   * Group products by category
   */
  private groupByCategory(products: Product[]): Record<string, Product[]> {
    return products.reduce((acc, product) => {
      if (!acc[product.category]) {
        acc[product.category] = [];
      }
      acc[product.category].push(product);
      return acc;
    }, {} as Record<string, Product[]>);
  }

  /**
   * Format price
   */
  private formatPrice(price: number): string {
    return `₹${price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  /**
   * Subscribe customer to catalog updates
   */
  async subscribeToCatalog(subscription: CatalogSubscription): Promise<void> {
    const key = subscription.customerId || subscription.customerPhone;
    this.subscriptions.set(key, subscription);
    this.log(`Customer ${key} subscribed to catalog updates`);
  }

  /**
   * Unsubscribe customer from catalog updates
   */
  async unsubscribeFromCatalog(customerId: string): Promise<void> {
    const subscription = this.subscriptions.get(customerId);
    if (subscription) {
      subscription.active = false;
      this.subscriptions.set(customerId, subscription);
      this.log(`Customer ${customerId} unsubscribed from catalog updates`);
    }
  }

  /**
   * Send catalog updates to subscribers
   */
  async sendCatalogUpdates(updatedProducts: Product[]): Promise<void> {
    const activeSubscriptions = Array.from(this.subscriptions.values())
      .filter(sub => sub.active);

    for (const subscription of activeSubscriptions) {
      try {
        // Check if it's time to send based on frequency
        if (!this.shouldSendUpdate(subscription)) {
          continue;
        }

        // Filter products by subscribed categories
        const relevantProducts = updatedProducts.filter(p =>
          subscription.categories.length === 0 || subscription.categories.includes(p.category)
        );

        if (relevantProducts.length === 0) {
          continue;
        }

        // Send catalog
        await this.shareCatalog(
          subscription.customerPhone,
          relevantProducts,
          {
            title: 'Updated Product Catalog',
            includeOutOfStock: false,
            includeImages: true,
            includePrices: true,
            language: 'en',
            format: 'text',
          },
          subscription.customerId
        );

        // Update last sent time
        subscription.lastSent = new Date();
        this.subscriptions.set(subscription.customerId, subscription);
      } catch (error) {
        this.handleError(error, `Failed to send catalog update to ${subscription.customerId}`);
      }
    }
  }

  /**
   * Check if update should be sent based on frequency
   */
  private shouldSendUpdate(subscription: CatalogSubscription): boolean {
    if (!subscription.lastSent) {
      return true;
    }

    const now = new Date();
    const lastSent = subscription.lastSent;
    const daysSinceLastSent = Math.floor((now.getTime() - lastSent.getTime()) / (1000 * 60 * 60 * 24));

    switch (subscription.frequency) {
      case 'daily':
        return daysSinceLastSent >= 1;
      case 'weekly':
        return daysSinceLastSent >= 7;
      case 'monthly':
        return daysSinceLastSent >= 30;
      case 'on_change':
        return true; // Always send on change
      default:
        return false;
    }
  }

  /**
   * Generate catalog version
   */
  private generateCatalogVersion(): string {
    return `v${Date.now()}`;
  }

  /**
   * Update catalog version (call when products change)
   */
  updateCatalogVersion(): void {
    this.catalogVersion = this.generateCatalogVersion();
    this.log(`Catalog version updated to ${this.catalogVersion}`);
  }

  /**
   * Get catalog share statistics
   */
  getCatalogStats(): {
    totalShares: number;
    textShares: number;
    pdfShares: number;
    imageShares: number;
    activeSubscriptions: number;
  } {
    const shares = Array.from(this.catalogShares.values());
    const subscriptions = Array.from(this.subscriptions.values());

    return {
      totalShares: shares.length,
      textShares: shares.filter(s => s.format === 'text').length,
      pdfShares: shares.filter(s => s.format === 'pdf').length,
      imageShares: shares.filter(s => s.format === 'image').length,
      activeSubscriptions: subscriptions.filter(s => s.active).length,
    };
  }

  /**
   * Get customer catalog history
   */
  getCustomerCatalogHistory(customerId: string): CatalogShare[] {
    return Array.from(this.catalogShares.values())
      .filter(s => s.customerId === customerId)
      .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime());
  }

  /**
   * Update share status
   */
  async updateShareStatus(shareId: string, status: 'delivered' | 'read' | 'failed'): Promise<void> {
    const share = this.catalogShares.get(shareId);
    if (share) {
      share.status = status;
      this.catalogShares.set(shareId, share);
      this.log(`Catalog share ${shareId} status updated to ${status}`);
    }
  }
}

// Export singleton instance
export const whatsappCatalogSharing = new WhatsAppCatalogSharing();
