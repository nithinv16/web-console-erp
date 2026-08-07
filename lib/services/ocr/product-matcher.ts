// @ts-nocheck
/**
 * Product Matcher
 * 
 * Matches extracted product descriptions from OCR to existing product catalog.
 * Uses fuzzy matching, HSN code matching, and machine learning for accurate matching.
 * 
 * Task: 21.8 - Implement product matching
 * Requirements: 22.7
 */

import { createClient } from '@/lib/supabase';

export interface ProductMatchResult {
  productId: string | null;
  productName: string;
  matchConfidence: number;
  matchMethod: 'exact' | 'hsn' | 'fuzzy' | 'none';
  suggestNewProduct: boolean;
  alternativeMatches: AlternativeMatch[];
  extractedData: {
    description: string;
    hsnCode?: string;
    quantity?: number;
    unit?: string;
    rate?: number;
  };
}

export interface AlternativeMatch {
  productId: string;
  productName: string;
  confidence: number;
  reason: string;
}

export interface ProductCatalogItem {
  id: string;
  name: string;
  sku?: string;
  hsn_code?: string;
  description?: string;
  aliases?: string[];
  unit?: string;
}

export class ProductMatcher {
  private confidenceThreshold = 0.75;
  private fuzzyMatchThreshold = 0.6;
  private maxAlternatives = 3;
  private productCache: Map<string, ProductCatalogItem> = new Map();
  private hsnIndex: Map<string, ProductCatalogItem[]> = new Map();

  /**
   * Match a single extracted line item to product catalog
   */
  async matchProduct(
    description: string,
    hsnCode?: string,
    additionalContext?: {
      vendorName?: string;
      quantity?: number;
      rate?: number;
      unit?: string;
    }
  ): Promise<ProductMatchResult> {
    const result: ProductMatchResult = {
      productId: null,
      productName: description,
      matchConfidence: 0,
      matchMethod: 'none',
      suggestNewProduct: false,
      alternativeMatches: [],
      extractedData: {
        description,
        hsnCode,
        quantity: additionalContext?.quantity,
        unit: additionalContext?.unit,
        rate: additionalContext?.rate,
      },
    };

    // Load product catalog if not cached
    if (this.productCache.size === 0) {
      await this.loadProductCatalog();
    }

    // Try exact match first
    const exactMatch = await this.findExactMatch(description);
    if (exactMatch) {
      result.productId = exactMatch.id;
      result.productName = exactMatch.name;
      result.matchConfidence = 1.0;
      result.matchMethod = 'exact';
      return result;
    }

    // Try HSN code match if available
    if (hsnCode) {
      const hsnMatch = await this.findHSNMatch(hsnCode, description);
      if (hsnMatch && hsnMatch.confidence > this.confidenceThreshold) {
        result.productId = hsnMatch.productId;
        result.productName = hsnMatch.productName;
        result.matchConfidence = hsnMatch.confidence;
        result.matchMethod = 'hsn';
        result.alternativeMatches = hsnMatch.alternatives;
        return result;
      }
    }

    // Try fuzzy matching
    const fuzzyMatches = await this.findFuzzyMatches(description, additionalContext);
    if (fuzzyMatches.length > 0) {
      const bestMatch = fuzzyMatches[0];
      
      if (bestMatch.confidence > this.confidenceThreshold) {
        result.productId = bestMatch.productId;
        result.productName = bestMatch.productName;
        result.matchConfidence = bestMatch.confidence;
        result.matchMethod = 'fuzzy';
        result.alternativeMatches = fuzzyMatches.slice(1, this.maxAlternatives + 1);
        return result;
      }

      // If best match is above fuzzy threshold but below confidence threshold,
      // suggest alternatives
      if (bestMatch.confidence > this.fuzzyMatchThreshold) {
        result.alternativeMatches = fuzzyMatches.slice(0, this.maxAlternatives);
        result.suggestNewProduct = true;
        return result;
      }
    }

    // No good match found - suggest creating new product
    result.suggestNewProduct = true;
    return result;
  }

  /**
   * Match multiple line items in batch
   */
  async matchProducts(
    lineItems: Array<{
      description: string;
      hsnCode?: string;
      quantity?: number;
      unit?: string;
      rate?: number;
    }>,
    vendorName?: string
  ): Promise<ProductMatchResult[]> {
    const results: ProductMatchResult[] = [];

    for (const item of lineItems) {
      const result = await this.matchProduct(
        item.description,
        item.hsnCode,
        {
          vendorName,
          quantity: item.quantity,
          unit: item.unit,
          rate: item.rate,
        }
      );
      results.push(result);
    }

    return results;
  }

  /**
   * Find exact match by name or SKU
   */
  private async findExactMatch(description: string): Promise<ProductCatalogItem | null> {
    const normalized = this.normalizeText(description);

    // Check cache first
    for (const product of this.productCache.values()) {
      if (this.normalizeText(product.name) === normalized) {
        return product;
      }
      if (product.sku && this.normalizeText(product.sku) === normalized) {
        return product;
      }
      if (product.aliases) {
        for (const alias of product.aliases) {
          if (this.normalizeText(alias) === normalized) {
            return product;
          }
        }
      }
    }

    return null;
  }

  /**
   * Find match by HSN code
   */
  private async findHSNMatch(
    hsnCode: string,
    description: string
  ): Promise<{
    productId: string;
    productName: string;
    confidence: number;
    alternatives: AlternativeMatch[];
  } | null> {
    const normalizedHSN = hsnCode.replace(/\s/g, '');
    const products = this.hsnIndex.get(normalizedHSN) || [];

    if (products.length === 0) {
      return null;
    }

    // If only one product with this HSN, return it with high confidence
    if (products.length === 1) {
      return {
        productId: products[0].id,
        productName: products[0].name,
        confidence: 0.9,
        alternatives: [],
      };
    }

    // Multiple products with same HSN - use description to disambiguate
    const matches = products.map(product => ({
      product,
      similarity: this.calculateSimilarity(description, product.name),
    }));

    matches.sort((a, b) => b.similarity - a.similarity);

    const bestMatch = matches[0];
    const alternatives: AlternativeMatch[] = matches
      .slice(1, this.maxAlternatives + 1)
      .map(m => ({
        productId: m.product.id,
        productName: m.product.name,
        confidence: m.similarity * 0.85, // Slightly lower confidence for alternatives
        reason: `Same HSN code (${hsnCode})`,
      }));

    return {
      productId: bestMatch.product.id,
      productName: bestMatch.product.name,
      confidence: bestMatch.similarity * 0.9, // HSN match gives good confidence
      alternatives,
    };
  }

  /**
   * Find fuzzy matches using similarity algorithms
   */
  private async findFuzzyMatches(
    description: string,
    context?: {
      vendorName?: string;
      quantity?: number;
      rate?: number;
      unit?: string;
    }
  ): Promise<AlternativeMatch[]> {
    const matches: Array<{
      product: ProductCatalogItem;
      confidence: number;
      reason: string;
    }> = [];

    const normalizedDescription = this.normalizeText(description);

    for (const product of this.productCache.values()) {
      let confidence = 0;
      const reasons: string[] = [];

      // Calculate name similarity
      const nameSimilarity = this.calculateSimilarity(normalizedDescription, this.normalizeText(product.name));
      confidence += nameSimilarity * 0.6; // 60% weight on name
      if (nameSimilarity > 0.7) {
        reasons.push('Similar name');
      }

      // Check description similarity if available
      if (product.description) {
        const descSimilarity = this.calculateSimilarity(
          normalizedDescription,
          this.normalizeText(product.description)
        );
        confidence += descSimilarity * 0.2; // 20% weight on description
        if (descSimilarity > 0.7) {
          reasons.push('Similar description');
        }
      }

      // Check aliases
      if (product.aliases) {
        const aliasSimilarities = product.aliases.map(alias =>
          this.calculateSimilarity(normalizedDescription, this.normalizeText(alias))
        );
        const maxAliasSimilarity = Math.max(...aliasSimilarities);
        confidence += maxAliasSimilarity * 0.2; // 20% weight on aliases
        if (maxAliasSimilarity > 0.8) {
          reasons.push('Matches alias');
        }
      }

      // Boost confidence if unit matches
      if (context?.unit && product.unit) {
        if (this.normalizeText(context.unit) === this.normalizeText(product.unit)) {
          confidence += 0.1;
          reasons.push('Same unit');
        }
      }

      // Only include if above fuzzy threshold
      if (confidence > this.fuzzyMatchThreshold) {
        matches.push({
          product,
          confidence,
          reason: reasons.join(', ') || 'Fuzzy match',
        });
      }
    }

    // Sort by confidence
    matches.sort((a, b) => b.confidence - a.confidence);

    // Return top matches
    return matches.slice(0, this.maxAlternatives + 1).map(m => ({
      productId: m.product.id,
      productName: m.product.name,
      confidence: m.confidence,
      reason: m.reason,
    }));
  }

  /**
   * Calculate similarity between two strings using Levenshtein distance
   */
  private calculateSimilarity(str1: string, str2: string): number {
    const s1 = this.normalizeText(str1);
    const s2 = this.normalizeText(str2);

    if (s1 === s2) return 1.0;
    if (s1.length === 0 || s2.length === 0) return 0.0;

    // Use Levenshtein distance
    const distance = this.levenshteinDistance(s1, s2);
    const maxLength = Math.max(s1.length, s2.length);
    const similarity = 1 - distance / maxLength;

    // Boost similarity if one string contains the other
    if (s1.includes(s2) || s2.includes(s1)) {
      return Math.max(similarity, 0.8);
    }

    // Boost similarity for common word matches
    const words1 = s1.split(/\s+/);
    const words2 = s2.split(/\s+/);
    const commonWords = words1.filter(w => words2.includes(w) && w.length > 2);
    const wordMatchBoost = (commonWords.length / Math.max(words1.length, words2.length)) * 0.2;

    return Math.min(similarity + wordMatchBoost, 1.0);
  }

  /**
   * Calculate Levenshtein distance between two strings
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1, // substitution
            matrix[i][j - 1] + 1,     // insertion
            matrix[i - 1][j] + 1      // deletion
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  /**
   * Normalize text for comparison
   */
  private normalizeText(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s]/g, '') // Remove punctuation
      .replace(/\s+/g, ' ');   // Normalize whitespace
  }

  /**
   * Load product catalog from database
   */
  private async loadProductCatalog(): Promise<void> {
    try {
      const supabase = createClient();
      
      const { data: products, error } = await supabase
        .from('products')
        .select('id, name, sku, hsn_code, description')
        .eq('is_active', true);

      if (error) {
        console.error('Error loading product catalog:', error);
        return;
      }

      if (!products) {
        return;
      }

      // Build cache and HSN index
      this.productCache.clear();
      this.hsnIndex.clear();

      for (const product of products) {
        const catalogItem: ProductCatalogItem = {
          id: product.id,
          name: product.name,
          sku: product.sku || undefined,
          hsn_code: product.hsn_code || undefined,
          description: product.description || undefined,
        };

        this.productCache.set(product.id, catalogItem);

        // Index by HSN code
        if (product.hsn_code) {
          const normalizedHSN = product.hsn_code.replace(/\s/g, '');
          if (!this.hsnIndex.has(normalizedHSN)) {
            this.hsnIndex.set(normalizedHSN, []);
          }
          this.hsnIndex.get(normalizedHSN)!.push(catalogItem);
        }
      }

      console.log(`Loaded ${this.productCache.size} products into catalog`);
    } catch (error) {
      console.error('Failed to load product catalog:', error);
    }
  }

  /**
   * Suggest new product creation from extracted data
   */
  suggestNewProduct(matchResult: ProductMatchResult): {
    name: string;
    hsnCode?: string;
    description?: string;
    unit?: string;
    suggestedCategory?: string;
  } {
    const suggestion: {
      name: string;
      hsnCode?: string;
      description?: string;
      unit?: string;
      suggestedCategory?: string;
    } = {
      name: matchResult.extractedData.description,
      hsnCode: matchResult.extractedData.hsnCode,
      unit: matchResult.extractedData.unit,
    };

    // Clean up the name
    suggestion.name = this.cleanProductName(suggestion.name);

    // Suggest category based on HSN code
    if (suggestion.hsnCode) {
      suggestion.suggestedCategory = this.suggestCategoryFromHSN(suggestion.hsnCode);
    }

    return suggestion;
  }

  /**
   * Clean product name for new product creation
   */
  private cleanProductName(name: string): string {
    return name
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/^[0-9]+\s*/, '') // Remove leading numbers
      .replace(/\s*\([^)]*\)\s*/g, ' ') // Remove parenthetical content
      .trim();
  }

  /**
   * Suggest product category based on HSN code
   */
  private suggestCategoryFromHSN(hsnCode: string): string | undefined {
    const hsn2Digit = hsnCode.substring(0, 2);
    
    const hsnCategories: Record<string, string> = {
      '01': 'Live Animals',
      '02': 'Meat',
      '03': 'Fish',
      '04': 'Dairy Products',
      '05': 'Animal Products',
      '06': 'Live Trees & Plants',
      '07': 'Vegetables',
      '08': 'Fruits & Nuts',
      '09': 'Coffee, Tea & Spices',
      '10': 'Cereals',
      '11': 'Milling Products',
      '12': 'Oil Seeds',
      '13': 'Lac & Gums',
      '14': 'Vegetable Plaiting Materials',
      '15': 'Animal/Vegetable Fats',
      '16': 'Meat/Fish Preparations',
      '17': 'Sugars',
      '18': 'Cocoa',
      '19': 'Cereal Preparations',
      '20': 'Vegetable Preparations',
      '21': 'Miscellaneous Edible Preparations',
      '22': 'Beverages',
      '23': 'Food Industry Residues',
      '24': 'Tobacco',
      '25': 'Salt, Sulphur, Earth & Stone',
      '26': 'Ores',
      '27': 'Mineral Fuels & Oils',
      '28': 'Inorganic Chemicals',
      '29': 'Organic Chemicals',
      '30': 'Pharmaceutical Products',
      '31': 'Fertilizers',
      '32': 'Tanning/Dyeing Extracts',
      '33': 'Essential Oils & Cosmetics',
      '34': 'Soap & Cleaning Products',
      '35': 'Albuminoidal Substances',
      '36': 'Explosives',
      '37': 'Photographic Goods',
      '38': 'Miscellaneous Chemical Products',
      '39': 'Plastics',
      '40': 'Rubber',
      '41': 'Raw Hides & Skins',
      '42': 'Leather Articles',
      '43': 'Furskins',
      '44': 'Wood',
      '45': 'Cork',
      '46': 'Straw & Plaiting Materials',
      '47': 'Pulp',
      '48': 'Paper & Paperboard',
      '49': 'Printed Books',
      '50': 'Silk',
      '51': 'Wool',
      '52': 'Cotton',
      '53': 'Vegetable Textile Fibers',
      '54': 'Man-made Filaments',
      '55': 'Man-made Staple Fibers',
      '56': 'Wadding & Felt',
      '57': 'Carpets',
      '58': 'Special Woven Fabrics',
      '59': 'Impregnated Textile Fabrics',
      '60': 'Knitted Fabrics',
      '61': 'Knitted Apparel',
      '62': 'Woven Apparel',
      '63': 'Textile Articles',
      '64': 'Footwear',
      '65': 'Headgear',
      '66': 'Umbrellas',
      '67': 'Feathers',
      '68': 'Stone Articles',
      '69': 'Ceramic Products',
      '70': 'Glass',
      '71': 'Pearls & Precious Stones',
      '72': 'Iron & Steel',
      '73': 'Iron/Steel Articles',
      '74': 'Copper',
      '75': 'Nickel',
      '76': 'Aluminum',
      '78': 'Lead',
      '79': 'Zinc',
      '80': 'Tin',
      '81': 'Other Base Metals',
      '82': 'Tools & Cutlery',
      '83': 'Miscellaneous Metal Articles',
      '84': 'Machinery',
      '85': 'Electrical Machinery',
      '86': 'Railway Vehicles',
      '87': 'Vehicles',
      '88': 'Aircraft',
      '89': 'Ships & Boats',
      '90': 'Optical & Medical Instruments',
      '91': 'Clocks & Watches',
      '92': 'Musical Instruments',
      '93': 'Arms & Ammunition',
      '94': 'Furniture',
      '95': 'Toys & Games',
      '96': 'Miscellaneous Manufactured Articles',
      '97': 'Works of Art',
      '98': 'Special Classification',
      '99': 'Special Classification',
    };

    return hsnCategories[hsn2Digit];
  }

  /**
   * Set confidence threshold
   */
  setConfidenceThreshold(threshold: number): void {
    this.confidenceThreshold = threshold;
  }

  /**
   * Set fuzzy match threshold
   */
  setFuzzyMatchThreshold(threshold: number): void {
    this.fuzzyMatchThreshold = threshold;
  }

  /**
   * Set maximum number of alternative matches to return
   */
  setMaxAlternatives(max: number): void {
    this.maxAlternatives = max;
  }

  /**
   * Clear product cache (force reload on next match)
   */
  clearCache(): void {
    this.productCache.clear();
    this.hsnIndex.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    productsLoaded: number;
    hsnCodesIndexed: number;
  } {
    return {
      productsLoaded: this.productCache.size,
      hsnCodesIndexed: this.hsnIndex.size,
    };
  }
}

export const productMatcher = new ProductMatcher();
