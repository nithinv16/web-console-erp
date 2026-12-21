/**
 * Inventory Intelligence Service
 * 
 * AI-powered inventory management for Indian retailers, wholesalers, and distributors.
 * Features:
 * - Demand forecasting with Indian festival awareness
 * - Seasonal pattern detection
 * - Reorder point optimization (EOQ)
 * - Slow-moving stock identification
 * - Multi-warehouse stock distribution optimization
 * 
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 11.1
 */

import { BaseAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';
import { createClient as createSessionClient } from '@/lib/supabase';

// Initialize Supabase client
const supabase = createSessionClient();

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface DemandForecast {
  productId: string;
  productName: string;
  forecastedDemand: number;
  confidence: number;
  seasonalFactor: number;
  festivalImpact: FestivalImpact[];
  recommendedOrderQty: number;
  reorderDate: Date;
  currentStock: number;
  averageDailySales: number;
  trend: 'increasing' | 'stable' | 'decreasing';
}

export interface FestivalImpact {
  festivalName: string;
  date: Date;
  demandMultiplier: number;
  affectedDays: number;
  estimatedExtraDemand: number;
}

export interface FestivalCalendar {
  name: string;
  date: Date;
  region: string[];
  demandMultiplier: number;
  affectedCategories: string[];
  preparationDays: number;
}

export interface SeasonalPattern {
  productId: string;
  pattern: 'high_summer' | 'high_winter' | 'high_monsoon' | 'stable' | 'festival_driven';
  peakMonths: number[];
  lowMonths: number[];
  seasonalityStrength: number;
}

export interface SalesHistory {
  date: Date;
  productId: string;
  quantity: number;
  revenue: number;
  warehouseId?: string;
}

export interface EOQCalculation {
  productId: string;
  economicOrderQuantity: number;
  reorderPoint: number;
  safetyStock: number;
  orderingCost: number;
  holdingCost: number;
  annualDemand: number;
  leadTimeDays: number;
  serviceLevel: number;
}

export interface SlowMovingStock {
  productId: string;
  productName: string;
  currentStock: number;
  daysOfStock: number;
  inventoryTurnover: number;
  lastSaleDate: Date;
  valueAtCost: number;
  recommendation: 'clearance_sale' | 'return_to_supplier' | 'bundle_offer' | 'discontinue';
  suggestedDiscount: number;
}

export interface StockAllocation {
  productId: string;
  warehouseId: string;
  warehouseName: string;
  currentStock: number;
  recommendedStock: number;
  transferQuantity: number;
  transferFrom?: string;
  priority: 'high' | 'medium' | 'low';
  reasoning: string;
}

export interface StockoutPrediction {
  productId: string;
  productName: string;
  currentStock: number;
  predictedStockoutDate: Date;
  daysUntilStockout: number;
  probability: number;
  urgency: 'critical' | 'high' | 'medium' | 'low';
}

// ============================================================================
// Indian Festival Calendar (2024-2025)
// ============================================================================

export const INDIAN_FESTIVALS: FestivalCalendar[] = [
  {
    name: 'Diwali',
    date: new Date('2024-11-01'),
    region: ['all'],
    demandMultiplier: 2.5,
    affectedCategories: ['sweets', 'gifts', 'electronics', 'clothing', 'decorations', 'dry-fruits'],
    preparationDays: 15,
  },
  {
    name: 'Holi',
    date: new Date('2025-03-14'),
    region: ['north', 'west', 'central'],
    demandMultiplier: 1.8,
    affectedCategories: ['colors', 'sweets', 'beverages', 'snacks'],
    preparationDays: 7,
  },
  {
    name: 'Eid-ul-Fitr',
    date: new Date('2024-04-11'),
    region: ['all'],
    demandMultiplier: 2.0,
    affectedCategories: ['clothing', 'food', 'gifts', 'sweets', 'meat'],
    preparationDays: 10,
  },
  {
    name: 'Pongal',
    date: new Date('2025-01-15'),
    region: ['south', 'tamil-nadu'],
    demandMultiplier: 1.9,
    affectedCategories: ['rice', 'sugarcane', 'traditional-items', 'pots', 'clothing'],
    preparationDays: 7,
  },
  {
    name: 'Onam',
    date: new Date('2024-09-15'),
    region: ['kerala', 'south'],
    demandMultiplier: 2.2,
    affectedCategories: ['flowers', 'vegetables', 'clothing', 'traditional-items'],
    preparationDays: 10,
  },
  {
    name: 'Durga Puja',
    date: new Date('2024-10-10'),
    region: ['east', 'west-bengal', 'assam'],
    demandMultiplier: 2.3,
    affectedCategories: ['clothing', 'jewelry', 'sweets', 'decorations', 'fish'],
    preparationDays: 10,
  },
  {
    name: 'Christmas',
    date: new Date('2024-12-25'),
    region: ['all'],
    demandMultiplier: 1.6,
    affectedCategories: ['gifts', 'decorations', 'food', 'clothing', 'cakes'],
    preparationDays: 15,
  },
];

// ============================================================================
// Inventory Intelligence Service Class
// ============================================================================

export class InventoryIntelligence extends BaseAIService {
  private festivalCalendar: FestivalCalendar[] = INDIAN_FESTIVALS;
  private historicalDataCache: Map<string, SalesHistory[]> = new Map();
  private seasonalPatternsCache: Map<string, SeasonalPattern> = new Map();

  constructor() {
    super({
      serviceName: 'InventoryIntelligence',
      modelType: 'demand_forecasting',
      enableLogging: true,
      enableMonitoring: true,
      retryAttempts: 3,
      fallbackEnabled: true,
    });
  }

  protected async initialize(): Promise<void> {
    this.isInitialized = true;
  }

  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    const { operation, ...params } = input.data;

    switch (operation) {
      case 'forecast_demand':
        return await this.forecastDemandInternal(params);
      case 'calculate_eoq':
        return await this.calculateEOQInternal(params);
      case 'identify_slow_moving':
        return await this.identifySlowMovingInternal(params);
      case 'optimize_distribution':
        return await this.optimizeDistributionInternal(params);
      case 'predict_stockout':
        return await this.predictStockoutInternal(params);
      default:
        throw new Error(`Unknown operation: ${operation}`);
    }
  }

  protected async fallback(input: AIPredictionInput, error: Error): Promise<AIPredictionOutput> {
    const { operation, productId } = input.data;

    if (operation === 'forecast_demand') {
      const simpleForecast = await this.simpleRuleBasedForecast(productId);
      return {
        prediction: simpleForecast,
        confidence: 0.5,
        metadata: {
          fallbackUsed: true,
          error: error.message,
          method: 'rule_based',
        },
      };
    }

    return {
      prediction: null,
      confidence: 0,
      metadata: { error: error.message },
    };
  }

  // ============================================================================
  // Public API Methods
  // ============================================================================

  async generateDemandForecast(
    productId: string,
    days: number = 30,
    companyId?: string,
    userId?: string
  ): Promise<DemandForecast> {
    const result = await this.predict({
      data: { operation: 'forecast_demand', productId, days },
      companyId,
      userId,
    });
    return result.prediction as DemandForecast;
  }

  async calculateEOQ(
    productId: string,
    companyId?: string,
    userId?: string
  ): Promise<EOQCalculation> {
    const result = await this.predict({
      data: { operation: 'calculate_eoq', productId },
      companyId,
      userId,
    });
    return result.prediction as EOQCalculation;
  }

  async identifySlowMovingStock(
    warehouseId?: string,
    companyId?: string,
    userId?: string
  ): Promise<SlowMovingStock[]> {
    const result = await this.predict({
      data: { operation: 'identify_slow_moving', warehouseId },
      companyId,
      userId,
    });
    return result.prediction as SlowMovingStock[];
  }

  async optimizeStockDistribution(
    productIds: string[],
    companyId?: string,
    userId?: string
  ): Promise<StockAllocation[]> {
    const result = await this.predict({
      data: { operation: 'optimize_distribution', productIds },
      companyId,
      userId,
    });
    return result.prediction as StockAllocation[];
  }

  async predictStockout(
    productId: string,
    companyId?: string,
    userId?: string
  ): Promise<StockoutPrediction> {
    const result = await this.predict({
      data: { operation: 'predict_stockout', productId },
      companyId,
      userId,
    });
    return result.prediction as StockoutPrediction;
  }

  // ============================================================================
  // Internal Implementation Methods
  // ============================================================================

  private async forecastDemandInternal(params: any): Promise<AIPredictionOutput> {
    const { productId, days } = params;
    const salesHistory = await this.getHistoricalSales(productId, Math.max(days * 3, 60));
    
    if (salesHistory.length < 60) {
      throw new Error('Insufficient historical data (minimum 60 days required)');
    }

    const baseForecast = this.calculateBaseForecast(salesHistory, days);
    const seasonalPattern = this.detectSeasonalPattern(salesHistory);
    const seasonallyAdjusted = this.applySeasonalAdjustments(baseForecast, seasonalPattern);
    const festivalImpacts = this.calculateFestivalImpacts(productId, days);
    const finalForecast = this.applyFestivalAdjustments(seasonallyAdjusted, festivalImpacts);

    const currentStock = await this.getCurrentStock(productId);
    const averageDailySales = this.calculateAverageDailySales(salesHistory);
    const trend = this.identifyTrend(salesHistory);

    const eoqResult = await this.calculateEOQInternal({ productId });
    const recommendedOrderQty = eoqResult.prediction.economicOrderQuantity;

    const daysUntilReorder = Math.max(0, (currentStock / averageDailySales) - 7);
    const reorderDate = new Date();
    reorderDate.setDate(reorderDate.getDate() + daysUntilReorder);

    const forecast: DemandForecast = {
      productId,
      productName: await this.getProductName(productId),
      forecastedDemand: finalForecast,
      confidence: this.calculateForecastConfidence(salesHistory, seasonalPattern),
      seasonalFactor: seasonalPattern.seasonalityStrength,
      festivalImpact: festivalImpacts,
      recommendedOrderQty,
      reorderDate,
      currentStock,
      averageDailySales,
      trend,
    };

    return {
      prediction: forecast,
      confidence: forecast.confidence,
      metadata: {
        dataPoints: salesHistory.length,
        seasonalPattern: seasonalPattern.pattern,
        festivalsConsidered: festivalImpacts.length,
      },
    };
  }

  private async calculateEOQInternal(params: any): Promise<AIPredictionOutput> {
    const { productId } = params;
    const productData = await this.getProductData(productId);
    const salesHistory = await this.getHistoricalSales(productId, 365);
    
    const annualDemand = salesHistory.reduce((sum, sale) => sum + sale.quantity, 0);
    const orderingCost = productData.orderingCost || 500;
    const holdingCostRate = productData.holdingCostRate || 0.25;
    const holdingCost = productData.cost * holdingCostRate;
    
    const eoq = Math.sqrt((2 * annualDemand * orderingCost) / holdingCost);
    const leadTimeDays = productData.leadTimeDays || 7;
    const dailyDemand = annualDemand / 365;
    const leadTimeDemand = dailyDemand * leadTimeDays;
    
    const demandStdDev = this.calculateStandardDeviation(
      salesHistory.map(s => s.quantity)
    );
    
    const serviceLevel = 0.95;
    const zScore = 1.65;
    const safetyStock = zScore * demandStdDev * Math.sqrt(leadTimeDays);
    const reorderPoint = leadTimeDemand + safetyStock;

    const eoqCalculation: EOQCalculation = {
      productId,
      economicOrderQuantity: Math.ceil(eoq),
      reorderPoint: Math.ceil(reorderPoint),
      safetyStock: Math.ceil(safetyStock),
      orderingCost,
      holdingCost,
      annualDemand,
      leadTimeDays,
      serviceLevel,
    };

    return {
      prediction: eoqCalculation,
      confidence: this.calculateConfidence({
        dataQuality: salesHistory.length >= 365 ? 1 : salesHistory.length / 365,
        sampleSize: Math.min(salesHistory.length / 365, 1),
      }),
      metadata: {
        dataPoints: salesHistory.length,
        method: 'wilson_eoq',
      },
    };
  }

  private async identifySlowMovingInternal(params: any): Promise<AIPredictionOutput> {
    const { warehouseId } = params;
    const products = await this.getProductsWithStock(warehouseId);
    const slowMovingProducts: SlowMovingStock[] = [];

    for (const product of products) {
      const salesHistory = await this.getHistoricalSales(product.id, 90);
      
      if (salesHistory.length === 0 && product.currentStock > 0) {
        slowMovingProducts.push({
          productId: product.id,
          productName: product.name,
          currentStock: product.currentStock,
          daysOfStock: 999,
          inventoryTurnover: 0,
          lastSaleDate: product.lastSaleDate || new Date(0),
          valueAtCost: product.currentStock * product.cost,
          recommendation: 'discontinue',
          suggestedDiscount: 50,
        });
        continue;
      }

      const totalSold = salesHistory.reduce((sum, sale) => sum + sale.quantity, 0);
      const inventoryTurnover = totalSold / (product.currentStock || 1);
      const dailySales = totalSold / 90;
      const daysOfStock = dailySales > 0 ? product.currentStock / dailySales : 999;

      if (daysOfStock > 60 || inventoryTurnover < 1.5) {
        let recommendation: SlowMovingStock['recommendation'] = 'clearance_sale';
        let suggestedDiscount = 10;

        if (daysOfStock > 180) {
          recommendation = 'return_to_supplier';
          suggestedDiscount = 30;
        } else if (daysOfStock > 120) {
          recommendation = 'bundle_offer';
          suggestedDiscount = 20;
        }

        slowMovingProducts.push({
          productId: product.id,
          productName: product.name,
          currentStock: product.currentStock,
          daysOfStock: Math.round(daysOfStock),
          inventoryTurnover: Math.round(inventoryTurnover * 100) / 100,
          lastSaleDate: salesHistory[salesHistory.length - 1]?.date || new Date(0),
          valueAtCost: product.currentStock * product.cost,
          recommendation,
          suggestedDiscount,
        });
      }
    }

    slowMovingProducts.sort((a, b) => b.valueAtCost - a.valueAtCost);

    return {
      prediction: slowMovingProducts,
      confidence: 0.9,
      metadata: {
        totalProducts: products.length,
        slowMovingCount: slowMovingProducts.length,
        totalValueAtRisk: slowMovingProducts.reduce((sum, p) => sum + p.valueAtCost, 0),
      },
    };
  }

  private async optimizeDistributionInternal(params: any): Promise<AIPredictionOutput> {
    const { productIds } = params;
    const allocations: StockAllocation[] = [];

    for (const productId of productIds) {
      const warehouseStocks = await this.getWarehouseStocks(productId);
      
      if (warehouseStocks.length <= 1) continue;

      const warehouseDemands = await Promise.all(
        warehouseStocks.map(async (ws) => ({
          warehouseId: ws.warehouseId,
          warehouseName: ws.warehouseName,
          currentStock: ws.stock,
          forecastedDemand: await this.getWarehouseDemand(productId, ws.warehouseId, 30),
        }))
      );

      const warehouseMetrics = warehouseDemands.map(wd => ({
        ...wd,
        daysOfStock: wd.forecastedDemand > 0 ? wd.currentStock / (wd.forecastedDemand / 30) : 999,
      }));

      const avgDaysOfStock = warehouseMetrics.reduce((sum, wm) => sum + wm.daysOfStock, 0) / warehouseMetrics.length;
      
      for (const wm of warehouseMetrics) {
        if (wm.daysOfStock < 7) {
          const shortfall = Math.ceil((7 * wm.forecastedDemand / 30) - wm.currentStock);
          const excessWarehouse = warehouseMetrics.find(w => w.daysOfStock > avgDaysOfStock * 1.5);
          
          if (excessWarehouse && shortfall > 0) {
            allocations.push({
              productId,
              warehouseId: wm.warehouseId,
              warehouseName: wm.warehouseName,
              currentStock: wm.currentStock,
              recommendedStock: wm.currentStock + shortfall,
              transferQuantity: shortfall,
              transferFrom: excessWarehouse.warehouseId,
              priority: 'high',
              reasoning: `Critical shortage: Only ${Math.round(wm.daysOfStock)} days of stock remaining`,
            });
          }
        }
      }
    }

    allocations.sort((a, b) => (a.priority === 'high' ? -1 : 1));

    return {
      prediction: allocations,
      confidence: 0.85,
      metadata: {
        productsAnalyzed: productIds.length,
        transfersRecommended: allocations.filter(a => a.transferQuantity > 0).length,
      },
    };
  }

  private async predictStockoutInternal(params: any): Promise<AIPredictionOutput> {
    const { productId } = params;
    const currentStock = await this.getCurrentStock(productId);
    const salesHistory = await this.getHistoricalSales(productId, 30);
    
    if (salesHistory.length === 0) {
      return {
        prediction: {
          productId,
          productName: await this.getProductName(productId),
          currentStock,
          predictedStockoutDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          daysUntilStockout: 365,
          probability: 0,
          urgency: 'low',
        },
        confidence: 0.5,
      };
    }

    const totalSold = salesHistory.reduce((sum, sale) => sum + sale.quantity, 0);
    const dailySalesRate = totalSold / salesHistory.length;
    const dailySales = salesHistory.map(s => s.quantity);
    const stdDev = this.calculateStandardDeviation(dailySales);
    
    const conservativeDailyRate = dailySalesRate + stdDev;
    const daysUntilStockout = conservativeDailyRate > 0 ? Math.floor(currentStock / conservativeDailyRate) : 999;
    
    const predictedStockoutDate = new Date();
    predictedStockoutDate.setDate(predictedStockoutDate.getDate() + daysUntilStockout);

    const coefficientOfVariation = stdDev / (dailySalesRate || 1);
    const probability = Math.min(0.95, Math.max(0.05, 1 - (daysUntilStockout / 30)));

    let urgency: StockoutPrediction['urgency'] = 'low';
    if (daysUntilStockout <= 3) urgency = 'critical';
    else if (daysUntilStockout <= 7) urgency = 'high';
    else if (daysUntilStockout <= 14) urgency = 'medium';

    const prediction: StockoutPrediction = {
      productId,
      productName: await this.getProductName(productId),
      currentStock,
      predictedStockoutDate,
      daysUntilStockout,
      probability,
      urgency,
    };

    return {
      prediction,
      confidence: Math.max(0.6, 1 - coefficientOfVariation),
      metadata: {
        dailySalesRate,
        variability: stdDev,
        dataPoints: salesHistory.length,
      },
    };
  }

  // ============================================================================
  // Forecasting Helper Methods
  // ============================================================================

  private calculateBaseForecast(salesHistory: SalesHistory[], days: number): number {
    if (salesHistory.length === 0) return 0;

    const weights = salesHistory.map((_, i) => i + 1);
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    
    const weightedAvg = salesHistory.reduce((sum, sale, i) => {
      return sum + (sale.quantity * weights[i]);
    }, 0) / totalWeight;

    const trend = this.calculateTrend(salesHistory);
    const forecast = weightedAvg * days * (1 + trend);
    
    return Math.max(0, Math.round(forecast));
  }

  private detectSeasonalPattern(salesHistory: SalesHistory[]): SeasonalPattern {
    if (salesHistory.length < 90) {
      return {
        productId: salesHistory[0]?.productId || '',
        pattern: 'stable',
        peakMonths: [],
        lowMonths: [],
        seasonalityStrength: 0,
      };
    }

    const monthlySales = new Map<number, number>();
    salesHistory.forEach(sale => {
      const month = sale.date.getMonth();
      monthlySales.set(month, (monthlySales.get(month) || 0) + sale.quantity);
    });

    const avgSales = Array.from(monthlySales.values()).reduce((sum, val) => sum + val, 0) / monthlySales.size;
    const peakMonths: number[] = [];
    const lowMonths: number[] = [];

    monthlySales.forEach((sales, month) => {
      if (sales > avgSales * 1.3) peakMonths.push(month);
      if (sales < avgSales * 0.7) lowMonths.push(month);
    });

    let pattern: SeasonalPattern['pattern'] = 'stable';
    if (peakMonths.includes(4) || peakMonths.includes(5) || peakMonths.includes(6)) {
      pattern = 'high_summer';
    } else if (peakMonths.includes(11) || peakMonths.includes(0) || peakMonths.includes(1)) {
      pattern = 'high_winter';
    } else if (peakMonths.includes(6) || peakMonths.includes(7) || peakMonths.includes(8)) {
      pattern = 'high_monsoon';
    } else if (peakMonths.length > 0) {
      pattern = 'festival_driven';
    }

    const stdDev = this.calculateStandardDeviation(Array.from(monthlySales.values()));
    const seasonalityStrength = Math.min(1, stdDev / (avgSales || 1));

    return {
      productId: salesHistory[0]?.productId || '',
      pattern,
      peakMonths,
      lowMonths,
      seasonalityStrength,
    };
  }

  private applySeasonalAdjustments(baseForecast: number, pattern: SeasonalPattern): number {
    const currentMonth = new Date().getMonth();
    
    if (pattern.peakMonths.includes(currentMonth)) {
      return baseForecast * (1 + pattern.seasonalityStrength * 0.5);
    } else if (pattern.lowMonths.includes(currentMonth)) {
      return baseForecast * (1 - pattern.seasonalityStrength * 0.3);
    }
    
    return baseForecast;
  }

  private calculateFestivalImpacts(productId: string, days: number): FestivalImpact[] {
    const impacts: FestivalImpact[] = [];
    const today = new Date();
    const endDate = new Date(today.getTime() + days * 24 * 60 * 60 * 1000);

    for (const festival of this.festivalCalendar) {
      const festivalDate = new Date(festival.date);
      const preparationStart = new Date(festivalDate.getTime() - festival.preparationDays * 24 * 60 * 60 * 1000);
      
      if (festivalDate >= today && preparationStart <= endDate) {
        const adjustedMultiplier = festival.demandMultiplier * 0.7;
        
        impacts.push({
          festivalName: festival.name,
          date: festivalDate,
          demandMultiplier: adjustedMultiplier,
          affectedDays: festival.preparationDays + 3,
          estimatedExtraDemand: 0,
        });
      }
    }

    return impacts;
  }

  private applyFestivalAdjustments(baseForecast: number, impacts: FestivalImpact[]): number {
    if (impacts.length === 0) return baseForecast;

    const totalBoost = impacts.reduce((sum, impact) => {
      return sum + (impact.demandMultiplier - 1) * (impact.affectedDays / 30);
    }, 0);

    return Math.round(baseForecast * (1 + totalBoost));
  }

  private calculateTrend(salesHistory: SalesHistory[]): number {
    if (salesHistory.length < 7) return 0;

    const n = salesHistory.length;
    const x = Array.from({ length: n }, (_, i) => i);
    const y = salesHistory.map(s => s.quantity);

    const sumX = x.reduce((sum, val) => sum + val, 0);
    const sumY = y.reduce((sum, val) => sum + val, 0);
    const sumXY = x.reduce((sum, val, i) => sum + val * y[i], 0);
    const sumX2 = x.reduce((sum, val) => sum + val * val, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const avgY = sumY / n;

    return avgY > 0 ? slope / avgY : 0;
  }

  private identifyTrend(salesHistory: SalesHistory[]): 'increasing' | 'stable' | 'decreasing' {
    const trend = this.calculateTrend(salesHistory);
    
    if (trend > 0.02) return 'increasing';
    if (trend < -0.02) return 'decreasing';
    return 'stable';
  }

  private calculateAverageDailySales(salesHistory: SalesHistory[]): number {
    if (salesHistory.length === 0) return 0;
    
    const totalQuantity = salesHistory.reduce((sum, sale) => sum + sale.quantity, 0);
    return totalQuantity / salesHistory.length;
  }

  private calculateForecastConfidence(salesHistory: SalesHistory[], pattern: SeasonalPattern): number {
    const factors = {
      dataQuality: Math.min(1, salesHistory.length / 365),
      sampleSize: Math.min(1, salesHistory.length / 90),
      recency: 1,
    };

    const seasonalityPenalty = pattern.seasonalityStrength * 0.2;
    const baseConfidence = this.calculateConfidence(factors);
    return Math.max(0.5, baseConfidence - seasonalityPenalty);
  }

  private async simpleRuleBasedForecast(productId: string): Promise<DemandForecast> {
    const salesHistory = await this.getHistoricalSales(productId, 30);
    const currentStock = await this.getCurrentStock(productId);
    
    const avgDailySales = salesHistory.length > 0
      ? salesHistory.reduce((sum, s) => sum + s.quantity, 0) / salesHistory.length
      : 0;

    return {
      productId,
      productName: await this.getProductName(productId),
      forecastedDemand: Math.round(avgDailySales * 30),
      confidence: 0.5,
      seasonalFactor: 0,
      festivalImpact: [],
      recommendedOrderQty: Math.round(avgDailySales * 30),
      reorderDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      currentStock,
      averageDailySales: avgDailySales,
      trend: 'stable',
    };
  }

  private calculateStandardDeviation(values: number[]): number {
    if (values.length === 0) return 0;
    
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
    const variance = squaredDiffs.reduce((sum, val) => sum + val, 0) / values.length;
    
    return Math.sqrt(variance);
  }

  // ============================================================================
  // Data Access Methods
  // ============================================================================

  private async getHistoricalSales(productId: string, days: number, companyId?: string): Promise<SalesHistory[]> {
    const cacheKey = `${companyId}_${productId}_${days}`;
    
    if (this.historicalDataCache.has(cacheKey)) {
      return this.historicalDataCache.get(cacheKey)!;
    }

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    try {
      const { data, error } = await supabase
        .from('sales_order_items')
        .select(`
          quantity,
          created_at,
          sales_orders!inner(
            order_date,
            status
          )
        `)
        .eq('product_id', productId)
        .eq('sales_orders.status', 'completed')
        .gte('sales_orders.order_date', startDate.toISOString())
        .order('sales_orders.order_date', { ascending: true });

      if (error) throw error;

      const salesHistory: SalesHistory[] = (data || []).map((item: any) => ({
        date: new Date(item.sales_orders.order_date),
        productId,
        quantity: item.quantity,
        revenue: 0,
      }));

      this.historicalDataCache.set(cacheKey, salesHistory);
      return salesHistory;
    } catch (error) {
      console.error('Error fetching sales history:', error);
      return [];
    }
  }

  /**
   * On-hand stock of a product summed over all of the seller's warehouses
   * (inventory_stock has one row per product and warehouse; RLS limits it to the seller).
   */
  private async getCurrentStock(productId: string): Promise<number> {
    try {
      const { data, error } = await supabase
        .from('inventory_stock')
        .select('quantity')
        .eq('product_id', productId);
      if (error) throw error;
      return (data || []).reduce(
        (sum: number, row: { quantity: number | string | null }) => sum + (Number(row.quantity) || 0),
        0
      );
    } catch (error) {
      console.error('Error fetching current stock:', error);
      return 0;
    }
  }

  private async getProductName(productId: string): Promise<string> {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('name')
        .eq('id', productId)
        .single();

      if (error) throw error;
      return data?.name || 'Unknown Product';
    } catch (error) {
      console.error('Error fetching product name:', error);
      return 'Unknown Product';
    }
  }

  private async getProductData(productId: string): Promise<any> {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('id', productId)
        .single();

      if (error) throw error;
      return data || {};
    } catch (error) {
      console.error('Error fetching product data:', error);
      return {};
    }
  }

  private async getProductsWithStock(warehouseId?: string): Promise<any[]> {
    try {
      let query = supabase
        .from('inventory')
        .select(`
          product_id,
          quantity_on_hand,
          products!inner(
            id,
            name,
            cost
          )
        `)
        .gt('quantity_on_hand', 0);

      if (warehouseId) {
        query = query.eq('warehouse_id', warehouseId);
      }

      const { data, error } = await query;

      if (error) throw error;

      return (data || []).map((item: any) => ({
        id: item.product_id,
        name: item.products.name,
        cost: item.products.cost || 0,
        currentStock: item.quantity_on_hand,
        lastSaleDate: null,
      }));
    } catch (error) {
      console.error('Error fetching products with stock:', error);
      return [];
    }
  }

  private async getWarehouseStocks(productId: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('inventory')
        .select(`
          warehouse_id,
          quantity_on_hand,
          warehouses!inner(
            id,
            name
          )
        `)
        .eq('product_id', productId);

      if (error) throw error;

      return (data || []).map((item: any) => ({
        warehouseId: item.warehouse_id,
        warehouseName: item.warehouses.name,
        stock: item.quantity_on_hand,
      }));
    } catch (error) {
      console.error('Error fetching warehouse stocks:', error);
      return [];
    }
  }

  private async getWarehouseDemand(productId: string, warehouseId: string, days: number): Promise<number> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    try {
      const { data, error } = await supabase
        .from('sales_order_items')
        .select(`
          quantity,
          sales_orders!inner(
            warehouse_id,
            order_date,
            status
          )
        `)
        .eq('product_id', productId)
        .eq('sales_orders.warehouse_id', warehouseId)
        .eq('sales_orders.status', 'completed')
        .gte('sales_orders.order_date', startDate.toISOString());

      if (error) throw error;

      const totalQuantity = (data || []).reduce((sum: number, item: any) => sum + item.quantity, 0);
      return totalQuantity;
    } catch (error) {
      console.error('Error fetching warehouse demand:', error);
      return 0;
    }
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const inventoryIntelligence = new InventoryIntelligence();
export default inventoryIntelligence;
