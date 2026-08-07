/**
 * Barcode Scanner Service for POS
 * Instant product addition to cart with auto-calculated prices and taxes
 * 
 * Requirements: 8.2
 */

import { createClient } from '@/lib/supabase';

export interface BarcodeProduct {
  id: string;
  name: string;
  barcode: string;
  sellingPrice: number;
  taxRate: number;
  discountPercentage: number;
  quantityOnHand: number;
  category?: string;
  unit?: string;
}

export interface BarcodeScanResult {
  success: boolean;
  product?: BarcodeProduct;
  error?: string;
  suggestions?: BarcodeProduct[];
}

export class BarcodeScannerPOSService {
  private supabase = createClient();
  private scanBuffer: string = '';
  private scanTimeout: NodeJS.Timeout | null = null;

  /**
   * Scan barcode and retrieve product instantly
   */
  async scanBarcode(barcode: string): Promise<BarcodeScanResult> {
    try {
      // Clean barcode (remove whitespace, special characters)
      const cleanBarcode = barcode.trim().replace(/[^0-9A-Za-z]/g, '');

      if (!cleanBarcode) {
        return {
          success: false,
          error: 'Invalid barcode format'
        };
      }

      // Search for product by barcode
      const { data: productData, error } = await this.supabase
        .from('products')
        .select(`
          id,
          name,
          barcode,
          selling_price,
          tax_rate,
          discount_percentage,
          quantity_on_hand,
          category,
          unit
        `)
        .eq('barcode', cleanBarcode)
        .single();

      const product = productData as any;

      if (error || !product) {
        // Try fuzzy search if exact match not found
        const suggestions = await this.fuzzyBarcodeSearch(cleanBarcode);
        
        return {
          success: false,
          error: 'Product not found',
          suggestions
        };
      }

      // Check stock availability
      if (product.quantity_on_hand <= 0) {
        return {
          success: false,
          error: 'Product out of stock',
          product: this.mapToBarcodeProduct(product)
        };
      }

      return {
        success: true,
        product: this.mapToBarcodeProduct(product)
      };
    } catch (error) {
      console.error('Error scanning barcode:', error);
      return {
        success: false,
        error: 'Failed to scan barcode'
      };
    }
  }

  /**
   * Fuzzy search for similar barcodes
   */
  private async fuzzyBarcodeSearch(barcode: string): Promise<BarcodeProduct[]> {
    try {
      const { data, error } = await this.supabase
        .from('products')
        .select(`
          id,
          name,
          barcode,
          selling_price,
          tax_rate,
          discount_percentage,
          quantity_on_hand,
          category,
          unit
        `)
        .ilike('barcode', `%${barcode}%`)
        .limit(5);

      if (error || !data) {
        return [];
      }

      return data.map(p => this.mapToBarcodeProduct(p));
    } catch (error) {
      console.error('Error in fuzzy barcode search:', error);
      return [];
    }
  }

  /**
   * Map database product to BarcodeProduct
   */
  private mapToBarcodeProduct(product: any): BarcodeProduct {
    return {
      id: product.id,
      name: product.name,
      barcode: product.barcode,
      sellingPrice: product.selling_price || 0,
      taxRate: product.tax_rate || 0,
      discountPercentage: product.discount_percentage || 0,
      quantityOnHand: product.quantity_on_hand || 0,
      category: product.category,
      unit: product.unit
    };
  }

  /**
   * Handle keyboard input for barcode scanner
   * Barcode scanners typically send characters rapidly followed by Enter
   */
  handleKeyboardInput(key: string, onScan: (barcode: string) => void): void {
    // Clear existing timeout
    if (this.scanTimeout) {
      clearTimeout(this.scanTimeout);
    }

    // Handle Enter key (end of barcode scan)
    if (key === 'Enter') {
      if (this.scanBuffer.length > 0) {
        onScan(this.scanBuffer);
        this.scanBuffer = '';
      }
      return;
    }

    // Add character to buffer
    this.scanBuffer += key;

    // Set timeout to clear buffer if no more input
    // Barcode scanners typically send all characters within 100ms
    this.scanTimeout = setTimeout(() => {
      this.scanBuffer = '';
    }, 200);
  }

  /**
   * Calculate item total with tax and discount
   */
  calculateItemTotal(
    quantity: number,
    price: number,
    taxRate: number,
    discountPercentage: number
  ): {
    baseAmount: number;
    discountAmount: number;
    taxableAmount: number;
    taxAmount: number;
    totalAmount: number;
  } {
    const baseAmount = quantity * price;
    const discountAmount = baseAmount * (discountPercentage / 100);
    const taxableAmount = baseAmount - discountAmount;
    const taxAmount = taxableAmount * (taxRate / 100);
    const totalAmount = taxableAmount + taxAmount;

    return {
      baseAmount,
      discountAmount,
      taxableAmount,
      taxAmount,
      totalAmount
    };
  }

  /**
   * Validate barcode format
   */
  validateBarcodeFormat(barcode: string): {
    valid: boolean;
    type?: 'EAN-13' | 'EAN-8' | 'UPC-A' | 'CODE-128' | 'UNKNOWN';
    error?: string;
  } {
    const cleanBarcode = barcode.trim();

    if (!cleanBarcode) {
      return { valid: false, error: 'Barcode is empty' };
    }

    // EAN-13 (13 digits)
    if (/^\d{13}$/.test(cleanBarcode)) {
      return { valid: true, type: 'EAN-13' };
    }

    // EAN-8 (8 digits)
    if (/^\d{8}$/.test(cleanBarcode)) {
      return { valid: true, type: 'EAN-8' };
    }

    // UPC-A (12 digits)
    if (/^\d{12}$/.test(cleanBarcode)) {
      return { valid: true, type: 'UPC-A' };
    }

    // CODE-128 (alphanumeric)
    if (/^[A-Za-z0-9]+$/.test(cleanBarcode)) {
      return { valid: true, type: 'CODE-128' };
    }

    return { valid: true, type: 'UNKNOWN' };
  }

  /**
   * Get product by multiple identifiers (barcode, SKU, name)
   */
  async getProductByIdentifier(identifier: string): Promise<BarcodeScanResult> {
    try {
      const cleanIdentifier = identifier.trim();

      // Try exact barcode match first
      let result = await this.scanBarcode(cleanIdentifier);
      if (result.success) {
        return result;
      }

      // Try SKU match
      const { data: productBySKU, error: skuError } = await this.supabase
        .from('products')
        .select(`
          id,
          name,
          barcode,
          selling_price,
          tax_rate,
          discount_percentage,
          quantity_on_hand,
          category,
          unit
        `)
        .eq('sku', cleanIdentifier)
        .single();

      if (!skuError && productBySKU) {
        return {
          success: true,
          product: this.mapToBarcodeProduct(productBySKU)
        };
      }

      // Try name search
      const { data: productsByName, error: nameError } = await this.supabase
        .from('products')
        .select(`
          id,
          name,
          barcode,
          selling_price,
          tax_rate,
          discount_percentage,
          quantity_on_hand,
          category,
          unit
        `)
        .ilike('name', `%${cleanIdentifier}%`)
        .limit(5);

      if (!nameError && productsByName && productsByName.length > 0) {
        return {
          success: false,
          error: 'Multiple products found',
          suggestions: productsByName.map(p => this.mapToBarcodeProduct(p))
        };
      }

      return {
        success: false,
        error: 'Product not found'
      };
    } catch (error) {
      console.error('Error getting product by identifier:', error);
      return {
        success: false,
        error: 'Failed to retrieve product'
      };
    }
  }

  /**
   * Batch scan multiple barcodes
   */
  async batchScanBarcodes(barcodes: string[]): Promise<Map<string, BarcodeScanResult>> {
    const results = new Map<string, BarcodeScanResult>();

    for (const barcode of barcodes) {
      const result = await this.scanBarcode(barcode);
      results.set(barcode, result);
    }

    return results;
  }

  /**
   * Get recently scanned products for quick access
   */
  async getRecentlyScannedProducts(limit: number = 10): Promise<BarcodeProduct[]> {
    try {
      // Get recent invoice line items to find frequently scanned products
      const { data, error } = await this.supabase
        .from('invoice_line_items')
        .select(`
          product:products (
            id,
            name,
            barcode,
            selling_price,
            tax_rate,
            discount_percentage,
            quantity_on_hand,
            category,
            unit
          )
        `)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error || !data) {
        return [];
      }

      // Extract unique products
      const uniqueProducts = new Map<string, any>();
      (data as any[]).forEach(item => {
        if (item.product && !uniqueProducts.has(item.product.id)) {
          uniqueProducts.set(item.product.id, item.product);
        }
      });

      return Array.from(uniqueProducts.values()).map(p => this.mapToBarcodeProduct(p));
    } catch (error) {
      console.error('Error getting recently scanned products:', error);
      return [];
    }
  }
}

export const barcodeScannerPOSService = new BarcodeScannerPOSService();
