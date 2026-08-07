// @ts-nocheck
/**
 * Inventory Shrinkage Detection Service
 * 
 * Advanced inventory shrinkage detection and analysis system that tracks
 * discrepancies, identifies patterns, and generates detailed reports.
 * 
 * Requirement: 12.4 - Inventory shrinkage monitoring
 */

import { createClient } from '@/lib/supabase';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface ShrinkageAnalysis {
  warehouseId: string;
  warehouseName: string;
  period: {
    start: Date;
    end: Date;
  };
  summary: {
    totalShrinkage: number;
    shrinkageValue: number;
    shrinkagePercentage: number;
    affectedProductCount: number;
    highRiskProducts: number;
  };
  products: ProductShrinkage[];
  patterns: ShrinkagePattern[];
  recommendations: string[];
  riskScore: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface ProductShrinkage {
  productId: string;
  productName: string;
  category: string;
  expectedQuantity: number;
  actualQuantity: number;
  shrinkage: number;
  shrinkagePercentage: number;
  costPrice: number;
  shrinkageValue: number;
  lastCountDate: Date;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  suspiciousIndicators: string[];
}

export interface ShrinkagePattern {
  type: 'time_based' | 'location_based' | 'product_based' | 'employee_based';
  description: string;
  frequency: number;
  impact: number;
  confidence: number;
  details: Record<string, any>;
}

export interface ShrinkageTrend {
  month: string;
  shrinkageValue: number;
  shrinkagePercentage: number;
  affectedProducts: number;
}

export interface LocationComparison {
  warehouseId: string;
  warehouseName: string;
  shrinkagePercentage: number;
  shrinkageValue: number;
  ranking: number;
}

// ============================================================================
// Inventory Shrinkage Service Class
// ============================================================================

export class InventoryShrinkageService {
  private supabase = createClient();

  /**
   * Analyze inventory shrinkage for a warehouse
   */
  async analyzeShrinkage(
    warehouseId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ShrinkageAnalysis> {
    // Get warehouse info
    const { data: warehouse } = await this.supabase
      .from('warehouses')
      .select('id, name')
      .eq('id', warehouseId)
      .single();

    if (!warehouse) {
      throw new Error(`Warehouse ${warehouseId} not found`);
    }

    // Get inventory movements
    const { data: movements } = await this.supabase
      .from('inventory_transactions')
      .select(`
        *,
        products (
          id,
          name,
          category,
          cost_price
        )
      `)
      .eq('warehouse_id', warehouseId)
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString());

    // Calculate expected inventory
    const expectedInventory = this.calculateExpectedInventory(movements || []);

    // Get actual inventory counts
    const { data: actualCounts } = await this.supabase
      .from('inventory')
      .select('product_id, quantity, last_count_date')
      .eq('warehouse_id', warehouseId);

    // Calculate shrinkage per product
    const productShrinkages = this.calculateProductShrinkage(
      expectedInventory,
      actualCounts || []
    );

    // Identify patterns
    const patterns = await this.identifyPatterns(
      warehouseId,
      productShrinkages,
      movements || [],
      startDate,
      endDate
    );

    // Calculate summary
    const totalShrinkage = productShrinkages.reduce((sum, p) => sum + p.shrinkage, 0);
    const shrinkageValue = productShrinkages.reduce((sum, p) => sum + p.shrinkageValue, 0);
    const totalExpected = productShrinkages.reduce((sum, p) => sum + p.expectedQuantity, 0);
    const shrinkagePercentage = totalExpected > 0 ? (totalShrinkage / totalExpected) * 100 : 0;
    const highRiskProducts = productShrinkages.filter(p => p.riskLevel === 'high' || p.riskLevel === 'critical').length;

    // Calculate risk score
    const riskScore = this.calculateRiskScore(shrinkagePercentage, shrinkageValue, highRiskProducts);
    const severity = this.getSeverity(riskScore);

    // Generate recommendations
    const recommendations = this.generateRecommendations(
      shrinkagePercentage,
      shrinkageValue,
      patterns,
      productShrinkages
    );

    return {
      warehouseId,
      warehouseName: warehouse.name,
      period: { start: startDate, end: endDate },
      summary: {
        totalShrinkage,
        shrinkageValue,
        shrinkagePercentage,
        affectedProductCount: productShrinkages.length,
        highRiskProducts
      },
      products: productShrinkages,
      patterns,
      recommendations,
      riskScore,
      severity
    };
  }

  /**
   * Get shrinkage trends over time
   */
  async getShrinkageTrends(
    warehouseId: string,
    months: number = 6
  ): Promise<ShrinkageTrend[]> {
    const trends: ShrinkageTrend[] = [];
    const now = new Date();

    for (let i = months - 1; i >= 0; i--) {
      const startDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const endDate = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

      const analysis = await this.analyzeShrinkage(warehouseId, startDate, endDate);

      trends.push({
        month: startDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short' }),
        shrinkageValue: analysis.summary.shrinkageValue,
        shrinkagePercentage: analysis.summary.shrinkagePercentage,
        affectedProducts: analysis.summary.affectedProductCount
      });
    }

    return trends;
  }

  /**
   * Compare shrinkage across locations
   */
  async compareLocations(
    warehouseIds: string[],
    startDate: Date,
    endDate: Date
  ): Promise<LocationComparison[]> {
    const comparisons: LocationComparison[] = [];

    for (const warehouseId of warehouseIds) {
      const analysis = await this.analyzeShrinkage(warehouseId, startDate, endDate);
      comparisons.push({
        warehouseId,
        warehouseName: analysis.warehouseName,
        shrinkagePercentage: analysis.summary.shrinkagePercentage,
        shrinkageValue: analysis.summary.shrinkageValue,
        ranking: 0 // Will be set after sorting
      });
    }

    // Sort by shrinkage percentage (descending) and assign rankings
    comparisons.sort((a, b) => b.shrinkagePercentage - a.shrinkagePercentage);
    comparisons.forEach((comp, index) => {
      comp.ranking = index + 1;
    });

    return comparisons;
  }

  /**
   * Get high-risk products across all warehouses
   */
  async getHighRiskProducts(limit: number = 20): Promise<ProductShrinkage[]> {
    const { data: warehouses } = await this.supabase
      .from('warehouses')
      .select('id');

    if (!warehouses) return [];

    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 30); // Last 30 days

    const allProducts: ProductShrinkage[] = [];

    for (const warehouse of warehouses) {
      const analysis = await this.analyzeShrinkage(warehouse.id, startDate, endDate);
      allProducts.push(...analysis.products);
    }

    // Sort by shrinkage value and return top products
    return allProducts
      .sort((a, b) => b.shrinkageValue - a.shrinkageValue)
      .slice(0, limit);
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Calculate expected inventory from movements
   */
  private calculateExpectedInventory(movements: any[]): Map<string, {
    productId: string;
    productName: string;
    category: string;
    costPrice: number;
    expectedQuantity: number;
  }> {
    const inventory = new Map();

    movements.forEach(movement => {
      const productId = movement.product_id;
      
      if (!inventory.has(productId)) {
        inventory.set(productId, {
          productId,
          productName: movement.products?.name || 'Unknown',
          category: movement.products?.category || 'Uncategorized',
          costPrice: movement.products?.cost_price || 0,
          expectedQuantity: 0
        });
      }

      const data = inventory.get(productId);
      
      if (movement.type === 'in' || movement.type === 'purchase') {
        data.expectedQuantity += movement.quantity;
      } else if (movement.type === 'out' || movement.type === 'sale') {
        data.expectedQuantity -= movement.quantity;
      } else if (movement.type === 'adjustment') {
        data.expectedQuantity += movement.quantity; // Can be positive or negative
      }
    });

    return inventory;
  }

  /**
   * Calculate shrinkage per product
   */
  private calculateProductShrinkage(
    expectedInventory: Map<string, any>,
    actualCounts: any[]
  ): ProductShrinkage[] {
    const shrinkages: ProductShrinkage[] = [];

    expectedInventory.forEach((expected, productId) => {
      const actual = actualCounts.find(c => c.product_id === productId);
      const actualQuantity = actual?.quantity || 0;
      const shrinkage = expected.expectedQuantity - actualQuantity;

      if (shrinkage > 0) {
        const shrinkagePercentage = expected.expectedQuantity > 0 
          ? (shrinkage / expected.expectedQuantity) * 100 
          : 0;
        const shrinkageValue = shrinkage * expected.costPrice;

        const suspiciousIndicators: string[] = [];
        let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';

        // Determine risk level and indicators
        if (shrinkagePercentage > 20) {
          riskLevel = 'critical';
          suspiciousIndicators.push(`Very high shrinkage rate: ${shrinkagePercentage.toFixed(1)}%`);
        } else if (shrinkagePercentage > 10) {
          riskLevel = 'high';
          suspiciousIndicators.push(`High shrinkage rate: ${shrinkagePercentage.toFixed(1)}%`);
        } else if (shrinkagePercentage > 5) {
          riskLevel = 'medium';
          suspiciousIndicators.push(`Moderate shrinkage rate: ${shrinkagePercentage.toFixed(1)}%`);
        }

        if (shrinkageValue > 50000) {
          riskLevel = riskLevel === 'critical' ? 'critical' : 'high';
          suspiciousIndicators.push(`High value loss: ₹${shrinkageValue.toFixed(2)}`);
        } else if (shrinkageValue > 20000) {
          suspiciousIndicators.push(`Significant value loss: ₹${shrinkageValue.toFixed(2)}`);
        }

        if (shrinkage > 100) {
          suspiciousIndicators.push(`Large quantity missing: ${shrinkage} units`);
        }

        shrinkages.push({
          productId,
          productName: expected.productName,
          category: expected.category,
          expectedQuantity: expected.expectedQuantity,
          actualQuantity,
          shrinkage,
          shrinkagePercentage,
          costPrice: expected.costPrice,
          shrinkageValue,
          lastCountDate: actual?.last_count_date ? new Date(actual.last_count_date) : new Date(),
          riskLevel,
          suspiciousIndicators
        });
      }
    });

    return shrinkages.sort((a, b) => b.shrinkageValue - a.shrinkageValue);
  }

  /**
   * Identify shrinkage patterns
   */
  private async identifyPatterns(
    warehouseId: string,
    productShrinkages: ProductShrinkage[],
    movements: any[],
    startDate: Date,
    endDate: Date
  ): Promise<ShrinkagePattern[]> {
    const patterns: ShrinkagePattern[] = [];

    // Time-based patterns
    const timePattern = this.analyzeTimePatterns(movements);
    if (timePattern) {
      patterns.push(timePattern);
    }

    // Product category patterns
    const categoryPattern = this.analyzeCategoryPatterns(productShrinkages);
    if (categoryPattern) {
      patterns.push(categoryPattern);
    }

    // High-value product patterns
    const highValuePattern = this.analyzeHighValuePatterns(productShrinkages);
    if (highValuePattern) {
      patterns.push(highValuePattern);
    }

    // Employee-based patterns (if employee data available)
    const employeePattern = await this.analyzeEmployeePatterns(warehouseId, startDate, endDate);
    if (employeePattern) {
      patterns.push(employeePattern);
    }

    return patterns;
  }

  /**
   * Analyze time-based patterns
   */
  private analyzeTimePatterns(movements: any[]): ShrinkagePattern | null {
    const hourCounts = new Map<number, number>();
    const dayCounts = new Map<string, number>();

    movements.forEach(movement => {
      const date = new Date(movement.created_at);
      const hour = date.getHours();
      const day = date.toLocaleDateString('en-US', { weekday: 'long' });

      hourCounts.set(hour, (hourCounts.get(hour) || 0) + 1);
      dayCounts.set(day, (dayCounts.get(day) || 0) + 1);
    });

    // Find peak hours
    const peakHour = Array.from(hourCounts.entries())
      .sort((a, b) => b[1] - a[1])[0];

    // Find peak day
    const peakDay = Array.from(dayCounts.entries())
      .sort((a, b) => b[1] - a[1])[0];

    if (peakHour && peakHour[1] > movements.length * 0.3) {
      return {
        type: 'time_based',
        description: `Unusual activity concentration during ${peakHour[0]}:00 hours`,
        frequency: peakHour[1],
        impact: 60,
        confidence: 0.75,
        details: {
          peakHour: peakHour[0],
          peakDay: peakDay?.[0],
          movementCount: peakHour[1]
        }
      };
    }

    return null;
  }

  /**
   * Analyze category-based patterns
   */
  private analyzeCategoryPatterns(productShrinkages: ProductShrinkage[]): ShrinkagePattern | null {
    const categoryShrinkage = new Map<string, { count: number; value: number }>();

    productShrinkages.forEach(product => {
      const category = product.category;
      const current = categoryShrinkage.get(category) || { count: 0, value: 0 };
      categoryShrinkage.set(category, {
        count: current.count + 1,
        value: current.value + product.shrinkageValue
      });
    });

    // Find most affected category
    const topCategory = Array.from(categoryShrinkage.entries())
      .sort((a, b) => b[1].value - a[1].value)[0];

    if (topCategory && topCategory[1].count > 3) {
      return {
        type: 'product_based',
        description: `High shrinkage in ${topCategory[0]} category`,
        frequency: topCategory[1].count,
        impact: Math.min(topCategory[1].value / 1000, 100),
        confidence: 0.8,
        details: {
          category: topCategory[0],
          affectedProducts: topCategory[1].count,
          totalValue: topCategory[1].value
        }
      };
    }

    return null;
  }

  /**
   * Analyze high-value product patterns
   */
  private analyzeHighValuePatterns(productShrinkages: ProductShrinkage[]): ShrinkagePattern | null {
    const highValueProducts = productShrinkages.filter(p => p.costPrice > 1000);

    if (highValueProducts.length > 0) {
      const totalValue = highValueProducts.reduce((sum, p) => sum + p.shrinkageValue, 0);
      const avgShrinkagePercentage = highValueProducts.reduce((sum, p) => sum + p.shrinkagePercentage, 0) / highValueProducts.length;

      if (avgShrinkagePercentage > 5) {
        return {
          type: 'product_based',
          description: `Targeted shrinkage of high-value products`,
          frequency: highValueProducts.length,
          impact: Math.min(totalValue / 1000, 100),
          confidence: 0.85,
          details: {
            affectedProducts: highValueProducts.length,
            totalValue,
            averageShrinkagePercentage: avgShrinkagePercentage.toFixed(2)
          }
        };
      }
    }

    return null;
  }

  /**
   * Analyze employee-based patterns
   */
  private async analyzeEmployeePatterns(
    warehouseId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ShrinkagePattern | null> {
    const { data: movements } = await this.supabase
      .from('inventory_transactions')
      .select('employee_id, type, quantity')
      .eq('warehouse_id', warehouseId)
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString())
      .not('employee_id', 'is', null);

    if (!movements || movements.length === 0) return null;

    const employeeActivity = new Map<string, { adjustments: number; totalQuantity: number }>();

    movements.forEach(movement => {
      const employeeId = movement.employee_id;
      if (!employeeId) return;

      const current = employeeActivity.get(employeeId) || { adjustments: 0, totalQuantity: 0 };
      
      if (movement.type === 'adjustment') {
        current.adjustments++;
        current.totalQuantity += Math.abs(movement.quantity);
      }

      employeeActivity.set(employeeId, current);
    });

    // Find employee with unusual adjustment activity
    const suspiciousEmployee = Array.from(employeeActivity.entries())
      .filter(([_, activity]) => activity.adjustments > 5)
      .sort((a, b) => b[1].adjustments - a[1].adjustments)[0];

    if (suspiciousEmployee) {
      return {
        type: 'employee_based',
        description: `Unusual adjustment activity by employee`,
        frequency: suspiciousEmployee[1].adjustments,
        impact: 70,
        confidence: 0.7,
        details: {
          employeeId: suspiciousEmployee[0],
          adjustmentCount: suspiciousEmployee[1].adjustments,
          totalQuantity: suspiciousEmployee[1].totalQuantity
        }
      };
    }

    return null;
  }

  /**
   * Calculate overall risk score
   */
  private calculateRiskScore(
    shrinkagePercentage: number,
    shrinkageValue: number,
    highRiskProducts: number
  ): number {
    let score = 0;

    // Shrinkage percentage contribution (max 40 points)
    if (shrinkagePercentage > 15) score += 40;
    else if (shrinkagePercentage > 10) score += 30;
    else if (shrinkagePercentage > 5) score += 20;
    else if (shrinkagePercentage > 2) score += 10;

    // Shrinkage value contribution (max 40 points)
    if (shrinkageValue > 100000) score += 40;
    else if (shrinkageValue > 50000) score += 30;
    else if (shrinkageValue > 20000) score += 20;
    else if (shrinkageValue > 10000) score += 10;

    // High-risk products contribution (max 20 points)
    if (highRiskProducts > 10) score += 20;
    else if (highRiskProducts > 5) score += 15;
    else if (highRiskProducts > 2) score += 10;
    else if (highRiskProducts > 0) score += 5;

    return Math.min(score, 100);
  }

  /**
   * Get severity from risk score
   */
  private getSeverity(riskScore: number): 'low' | 'medium' | 'high' | 'critical' {
    if (riskScore >= 80) return 'critical';
    if (riskScore >= 60) return 'high';
    if (riskScore >= 40) return 'medium';
    return 'low';
  }

  /**
   * Generate recommendations
   */
  private generateRecommendations(
    shrinkagePercentage: number,
    shrinkageValue: number,
    patterns: ShrinkagePattern[],
    productShrinkages: ProductShrinkage[]
  ): string[] {
    const recommendations: string[] = [];

    // General recommendations based on shrinkage level
    if (shrinkagePercentage > 10) {
      recommendations.push('Conduct immediate physical inventory count across all locations');
      recommendations.push('Review and strengthen inventory control procedures');
      recommendations.push('Implement CCTV surveillance in high-risk areas');
    } else if (shrinkagePercentage > 5) {
      recommendations.push('Schedule comprehensive inventory audit');
      recommendations.push('Review access controls and employee permissions');
    }

    // Value-based recommendations
    if (shrinkageValue > 50000) {
      recommendations.push('Consider filing insurance claim for high-value losses');
      recommendations.push('Engage security consultant for warehouse assessment');
    }

    // Pattern-based recommendations
    patterns.forEach(pattern => {
      if (pattern.type === 'time_based') {
        recommendations.push(`Increase monitoring during peak activity hours (${pattern.details.peakHour}:00)`);
      } else if (pattern.type === 'product_based') {
        recommendations.push(`Implement additional security for ${pattern.details.category} products`);
      } else if (pattern.type === 'employee_based') {
        recommendations.push('Review employee access logs and conduct internal investigation');
      }
    });

    // Product-specific recommendations
    const highValueProducts = productShrinkages.filter(p => p.shrinkageValue > 10000);
    if (highValueProducts.length > 0) {
      recommendations.push('Implement serial number tracking for high-value items');
      recommendations.push('Require dual authorization for high-value product movements');
    }

    // If no specific recommendations, add general ones
    if (recommendations.length === 0) {
      recommendations.push('Continue regular cycle counting procedures');
      recommendations.push('Maintain current inventory control measures');
    }

    return recommendations;
  }
}

// Export singleton instance
export const inventoryShrinkageService = new InventoryShrinkageService();
