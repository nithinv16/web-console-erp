/**
 * Product Bundling Service
 * 
 * Analyzes purchase history to identify products frequently bought together
 * and suggests bundles during invoice creation.
 * 
 * Requirements: 27.2
 */

import { RuleBasedAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface ProductBundle {
  products: BundleProduct[];
  confidence: number;
  frequency: number;
  totalValue: number;
  suggestedDiscount?: number;
  reason: string;
  reasonHindi?: string;
}

export interface BundleProduct {
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  category?: string;
}

export interface PurchaseTransaction {
  transactionId: string;
  customerId: string;
  products: string[];
  date: Date;
  totalAmount: number;
}

export interface AssociationRule {
  antecedent: string[]; // Products that trigger the rule
  consequent: string[]; // Products that are suggested
  support: number; // Frequency in all transactions
  confidence: number; // Probability of consequent given antecedent
  lift: number; // How much more likely than random
}

// ============================================================================
// Product Bundling Service
// ============================================================================

export class ProductBundling extends RuleBasedAIService {
  private transactionHistory: PurchaseTransaction[] = [];
  private associationRules: AssociationRule[] = [];
  private productCooccurrence: Map<string, Map<string, number>> = new Map();

  constructor() {
    super({ serviceName: 'ProductBundling', enableLogging: true });
  }

  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    // Not used for this service
    return { prediction: null, confidence: 0 };
  }

  /**
   * Helper method for logging
   */
  private log(level: string, message: string): void {
    console.log(`[${this.config.serviceName}] ${level.toUpperCase()}: ${message}`);
  }

  /**
   * Helper method for error handling
   */
  private handleError(error: Error, operation: string): void {
    console.error(`[${this.config.serviceName}] Error in ${operation}:`, error);
  }

  /**
   * Suggest product bundles based on current cart items
   */
  async suggestBundles(
    currentProducts: string[],
    customerId?: string,
    maxSuggestions: number = 5
  ): Promise<ProductBundle[]> {
    try {
      this.log('info', `Suggesting bundles for ${currentProducts.length} products`);

      // Get customer-specific history if available
      let relevantTransactions = this.transactionHistory;
      
      if (customerId) {
        relevantTransactions = this.transactionHistory.filter(
          t => t.customerId === customerId
        );
      }

      // Find frequently bought together products
      const suggestions = await this.findFrequentlyBoughtTogether(
        currentProducts,
        relevantTransactions
      );

      // Rank and filter suggestions
      const rankedSuggestions = this.rankBundleSuggestions(suggestions);

      return rankedSuggestions.slice(0, maxSuggestions);
    } catch (error) {
      this.handleError(error as Error, 'suggestBundles');
      return [];
    }
  }

  /**
   * Analyze purchase history to build association rules
   */
  async analyzePurchaseHistory(transactions: PurchaseTransaction[]): Promise<void> {
    try {
      this.log('info', `Analyzing ${transactions.length} transactions`);

      this.transactionHistory = transactions;

      // Build product co-occurrence matrix
      this.buildCooccurrenceMatrix(transactions);

      // Generate association rules using Apriori algorithm
      this.associationRules = this.generateAssociationRules(
        transactions,
        0.01, // Minimum support (1%)
        0.3   // Minimum confidence (30%)
      );

      this.log('info', `Generated ${this.associationRules.length} association rules`);
    } catch (error) {
      this.handleError(error as Error, 'analyzePurchaseHistory');
    }
  }

  /**
   * Get bundle suggestions for invoice creation
   */
  async getBundlesForInvoice(
    customerId: string,
    currentItems: BundleProduct[]
  ): Promise<ProductBundle[]> {
    try {
      const currentProductIds = currentItems.map(item => item.productId);
      
      // Get general bundles
      const generalBundles = await this.suggestBundles(currentProductIds);

      // Get customer-specific bundles
      const customerBundles = await this.suggestBundles(
        currentProductIds,
        customerId
      );

      // Merge and deduplicate
      const allBundles = [...customerBundles, ...generalBundles];
      const uniqueBundles = this.deduplicateBundles(allBundles);

      return uniqueBundles.slice(0, 5);
    } catch (error) {
      this.handleError(error as Error, 'getBundlesForInvoice');
      return [];
    }
  }

  /**
   * Get popular product combinations
   */
  async getPopularCombinations(limit: number = 10): Promise<ProductBundle[]> {
    try {
      // Sort association rules by lift (strength of association)
      const topRules = [...this.associationRules]
        .sort((a, b) => b.lift - a.lift)
        .slice(0, limit);

      // Convert rules to bundles
      const bundles: ProductBundle[] = [];

      for (const rule of topRules) {
        const products = await this.getProductDetails([
          ...rule.antecedent,
          ...rule.consequent
        ]);

        bundles.push({
          products,
          confidence: rule.confidence,
          frequency: rule.support,
          totalValue: products.reduce((sum, p) => sum + p.price * p.quantity, 0),
          reason: 'Frequently bought together by customers',
          reasonHindi: 'ग्राहकों द्वारा अक्सर एक साथ खरीदा जाता है'
        });
      }

      return bundles;
    } catch (error) {
      this.handleError(error as Error, 'getPopularCombinations');
      return [];
    }
  }

  /**
   * Suggest complementary products
   */
  async suggestComplementaryProducts(
    productId: string,
    limit: number = 5
  ): Promise<BundleProduct[]> {
    try {
      const cooccurrences = this.productCooccurrence.get(productId);
      
      if (!cooccurrences) {
        return [];
      }

      // Sort by co-occurrence frequency
      const sortedProducts = Array.from(cooccurrences.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit);

      // Get product details
      const productIds = sortedProducts.map(([id]) => id);
      const products = await this.getProductDetails(productIds);

      return products;
    } catch (error) {
      this.handleError(error as Error, 'suggestComplementaryProducts');
      return [];
    }
  }

  // ============================================================================
  // Private Helper Methods
  // ============================================================================

  /**
   * Find frequently bought together products
   */
  private async findFrequentlyBoughtTogether(
    currentProducts: string[],
    transactions: PurchaseTransaction[]
  ): Promise<ProductBundle[]> {
    const bundles: ProductBundle[] = [];

    // Find transactions containing any of the current products
    const relevantTransactions = transactions.filter(t =>
      currentProducts.some(p => t.products.includes(p))
    );

    if (relevantTransactions.length === 0) {
      return bundles;
    }

    // Count product occurrences
    const productCounts = new Map<string, number>();
    
    relevantTransactions.forEach(t => {
      t.products.forEach(p => {
        if (!currentProducts.includes(p)) {
          const count = productCounts.get(p) || 0;
          productCounts.set(p, count + 1);
        }
      });
    });

    // Calculate confidence and create bundles
    const entries = Array.from(productCounts.entries());
    for (const [productId, count] of entries) {
      const confidence = count / relevantTransactions.length;
      
      if (confidence >= 0.2) { // At least 20% confidence
        const products = await this.getProductDetails([productId]);
        
        if (products.length > 0) {
          bundles.push({
            products,
            confidence,
            frequency: count / transactions.length,
            totalValue: products[0].price * products[0].quantity,
            reason: `Bought together in ${Math.round(confidence * 100)}% of cases`,
            reasonHindi: `${Math.round(confidence * 100)}% मामलों में एक साथ खरीदा गया`
          });
        }
      }
    }

    return bundles;
  }

  /**
   * Build product co-occurrence matrix
   */
  private buildCooccurrenceMatrix(transactions: PurchaseTransaction[]): void {
    this.productCooccurrence.clear();

    transactions.forEach(transaction => {
      const products = transaction.products;

      // For each pair of products in the transaction
      for (let i = 0; i < products.length; i++) {
        for (let j = i + 1; j < products.length; j++) {
          const product1 = products[i];
          const product2 = products[j];

          // Update co-occurrence count for product1 -> product2
          if (!this.productCooccurrence.has(product1)) {
            this.productCooccurrence.set(product1, new Map());
          }
          const product1Map = this.productCooccurrence.get(product1)!;
          product1Map.set(product2, (product1Map.get(product2) || 0) + 1);

          // Update co-occurrence count for product2 -> product1
          if (!this.productCooccurrence.has(product2)) {
            this.productCooccurrence.set(product2, new Map());
          }
          const product2Map = this.productCooccurrence.get(product2)!;
          product2Map.set(product1, (product2Map.get(product1) || 0) + 1);
        }
      }
    });
  }

  /**
   * Generate association rules using Apriori algorithm
   */
  private generateAssociationRules(
    transactions: PurchaseTransaction[],
    minSupport: number,
    minConfidence: number
  ): AssociationRule[] {
    const rules: AssociationRule[] = [];
    const totalTransactions = transactions.length;

    // Get all unique products
    const allProducts = new Set<string>();
    transactions.forEach(t => t.products.forEach(p => allProducts.add(p)));

    // Generate rules for single product antecedents
    allProducts.forEach(product1 => {
      // Count transactions containing product1
      const product1Count = transactions.filter(t =>
        t.products.includes(product1)
      ).length;

      const product1Support = product1Count / totalTransactions;

      if (product1Support < minSupport) return;

      // Check each other product as consequent
      allProducts.forEach(product2 => {
        if (product1 === product2) return;

        // Count transactions containing both products
        const bothCount = transactions.filter(t =>
          t.products.includes(product1) && t.products.includes(product2)
        ).length;

        const confidence = bothCount / product1Count;
        const support = bothCount / totalTransactions;

        if (confidence >= minConfidence && support >= minSupport) {
          // Calculate lift
          const product2Count = transactions.filter(t =>
            t.products.includes(product2)
          ).length;
          const product2Support = product2Count / totalTransactions;
          const lift = confidence / product2Support;

          rules.push({
            antecedent: [product1],
            consequent: [product2],
            support,
            confidence,
            lift
          });
        }
      });
    });

    return rules;
  }

  /**
   * Rank bundle suggestions
   */
  private rankBundleSuggestions(bundles: ProductBundle[]): ProductBundle[] {
    return bundles.sort((a, b) => {
      // Primary: confidence
      if (Math.abs(a.confidence - b.confidence) > 0.1) {
        return b.confidence - a.confidence;
      }
      
      // Secondary: frequency
      return b.frequency - a.frequency;
    });
  }

  /**
   * Deduplicate bundles
   */
  private deduplicateBundles(bundles: ProductBundle[]): ProductBundle[] {
    const seen = new Set<string>();
    const unique: ProductBundle[] = [];

    bundles.forEach(bundle => {
      const key = bundle.products
        .map(p => p.productId)
        .sort()
        .join(',');

      if (!seen.has(key)) {
        seen.add(key);
        unique.push(bundle);
      }
    });

    return unique;
  }

  /**
   * Get product details from the products table. Products that cannot be
   * found are dropped rather than shown with invented names/prices.
   */
  private async getProductDetails(productIds: string[]): Promise<BundleProduct[]> {
    const ids = Array.from(new Set(productIds.filter(Boolean)));
    if (ids.length === 0) return [];
    try {
      const { createClient } = await import('@/lib/supabase');
      const supabase = createClient() as any;
      const { data, error } = await supabase
        .from('products')
        .select('id, name, price, category')
        .in('id', ids);
      if (error || !data) {
        console.warn('Bundle product lookup failed:', error?.message);
        return [];
      }
      const byId = new Map<string, any>(data.map((p: any) => [String(p.id), p]));
      return productIds
        .map(id => byId.get(String(id)))
        .filter(Boolean)
        .map((p: any) => ({
          productId: String(p.id),
          productName: p.name ?? '',
          quantity: 1,
          price: Number(p.price) || 0,
          category: p.category ?? undefined,
        }));
    } catch (error) {
      console.warn('Bundle product lookup failed:', error instanceof Error ? error.message : error);
      return [];
    }
  }
  /**
   * Calculate bundle discount suggestion
   */
  calculateBundleDiscount(bundle: ProductBundle): number {
    // Suggest 5-10% discount based on bundle value
    const baseDiscount = 5;
    const valueBonus = Math.min(bundle.totalValue / 1000, 5);
    return Math.round(baseDiscount + valueBonus);
  }

  /**
   * Get bundle statistics
   */
  getBundleStatistics(): {
    totalRules: number;
    averageConfidence: number;
    averageLift: number;
    topProducts: string[];
  } {
    if (this.associationRules.length === 0) {
      return {
        totalRules: 0,
        averageConfidence: 0,
        averageLift: 0,
        topProducts: []
      };
    }

    const avgConfidence = this.associationRules.reduce(
      (sum, rule) => sum + rule.confidence,
      0
    ) / this.associationRules.length;

    const avgLift = this.associationRules.reduce(
      (sum, rule) => sum + rule.lift,
      0
    ) / this.associationRules.length;

    // Count product appearances in rules
    const productCounts = new Map<string, number>();
    this.associationRules.forEach(rule => {
      [...rule.antecedent, ...rule.consequent].forEach(product => {
        productCounts.set(product, (productCounts.get(product) || 0) + 1);
      });
    });

    const topProducts = Array.from(productCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([product]) => product);

    return {
      totalRules: this.associationRules.length,
      averageConfidence: avgConfidence,
      averageLift: avgLift,
      topProducts
    };
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let productBundlingInstance: ProductBundling | null = null;

export function getProductBundling(): ProductBundling {
  if (!productBundlingInstance) {
    productBundlingInstance = new ProductBundling();
  }
  return productBundlingInstance;
}

export default ProductBundling;
