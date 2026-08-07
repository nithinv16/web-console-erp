// @ts-nocheck
/**
 * Reorder Optimizer Service
 * 
 * Calculates optimal reorder points and order quantities using:
 * - Safety stock based on service level (95%)
 * - Lead time demand analysis
 * - Economic Order Quantity (EOQ)
 * - Stockout risk assessment
 */

import { createClient } from '@/lib/supabase/server';
import { ForecastingService } from './forecasting-service';

export interface ReorderCalculation {
    productId: string;
    warehouseId?: string;
    currentStock: number;
    reorderPoint: number;
    safetyStock: number;
    suggestedOrderQuantity: number;
    eoq: number;
    leadTimeDays: number;
    stockoutRisk: number; // Percentage
    stockoutDate?: Date;
    daysOfStock: number;
    holdingCost?: number;
    stockoutCost?: number;
    urgencyLevel: 'critical' | 'high' | 'medium' | 'low';
}

export interface InventoryParams {
    annualHoldingCostPercentage?: number; // Default 20%
    stockoutCostPerUnit?: number;
    orderCost?: number; // Fixed cost per order
    serviceLevel?: number; // Default 95%
}

export class ReorderOptimizer {
    /**
     * Calculate reorder suggestion for a product
     */
    static async calculateReorder(params: {
        organizationId: string;
        productId: string;
        warehouseId?: string;
        inventoryParams?: InventoryParams;
    }): Promise<ReorderCalculation> {
        const { organizationId, productId, warehouseId, inventoryParams = {} } = params;

        // Get current stock
        const currentStock = await this.getCurrentStock({ organizationId, productId, warehouseId });

        // Get product details
        const product = await this.getProductDetails({ productId });

        // Get lead time
        const leadTimeDays = product.lead_time_days || 7; // Default 7 days

        // Generate demand forecast
        const forecast = await ForecastingService.generateForecast({
            organizationId,
            productId,
            warehouseId,
            daysAhead: leadTimeDays + 30, // Lead time + buffer
        });

        // Calculate average daily demand from forecast
        const avgDailyDemand = this.calculateAverageDemand(forecast.forecasts);

        // Calculate standard deviation of demand
        const demandStdDev = this.calculateDemandStdDev(forecast.forecasts);

        // Calculate safety stock
        const serviceLevel = inventoryParams.serviceLevel || 95;
        const safetyStock = this.calculateSafetyStock({
            demandStdDev,
            leadTimeDays,
            serviceLevel,
        });

        // Calculate reorder point
        const leadTimeDemand = avgDailyDemand * leadTimeDays;
        const reorderPoint = leadTimeDemand + safetyStock;

        // Calculate EOQ (Economic Order Quantity)
        const annualDemand = avgDailyDemand * 365;
        const eoq = this.calculateEOQ({
            annualDemand,
            orderCost: inventoryParams.orderCost || 500, // Default ₹500 per order
            unitCost: product.cost_price || product.selling_price,
            holdingCostPercentage: inventoryParams.annualHoldingCostPercentage || 20,
        });

        // Calculate suggested order quantity (max of EOQ or what's needed to reach reorder point)
        const deficit = Math.max(0, reorderPoint - currentStock);
        const suggestedOrderQuantity = Math.max(eoq, deficit);

        // Calculate stockout risk and date
        const { stockoutRisk, stockoutDate } = this.calculateStockoutRisk({
            currentStock,
            avgDailyDemand,
            forecast: forecast.forecasts,
        });

        // Calculate days of stock
        const daysOfStock = avgDailyDemand > 0 ? currentStock / avgDailyDemand : 999;

        // Calculate costs
        const holdingCost = this.calculateHoldingCost({
            averageInventory: currentStock / 2,
            unitCost: product.cost_price || product.selling_price,
            holdingCostPercentage: inventoryParams.annualHoldingCostPercentage || 20,
        });

        const stockoutCost = stockoutRisk > 0
            ? (inventoryParams.stockoutCostPerUnit || product.selling_price) * avgDailyDemand * (stockoutRisk / 100)
            : 0;

        // Determine urgency level
        const urgencyLevel = this.determineUrgency({ stockoutRisk, daysOfStock });

        return {
            productId,
            warehouseId,
            currentStock,
            reorderPoint,
            safetyStock,
            suggestedOrderQuantity,
            eoq,
            leadTimeDays,
            stockoutRisk,
            stockoutDate,
            daysOfStock,
            holdingCost,
            stockoutCost,
            urgencyLevel,
        };
    }

    /**
     * Get current stock level
     */
    private static async getCurrentStock(params: {
        organizationId: string;
        productId: string;
        warehouseId?: string;
    }): Promise<number> {
        const supabase = await createClient();

        let query = supabase
            .from('inventory_transactions')
            .select('quantity, transaction_type')
            .eq('organization_id', params.organizationId)
            .eq('product_id', params.productId);

        if (params.warehouseId) {
            query = query.eq('warehouse_id', params.warehouseId);
        }

        const { data, error } = await query;

        if (error) throw error;

        let stock = 0;
        data?.forEach(transaction => {
            if (transaction.transaction_type === 'in' || transaction.transaction_type === 'purchase') {
                stock += parseFloat(transaction.quantity);
            } else if (transaction.transaction_type === 'out' || transaction.transaction_type === 'sale') {
                stock -= parseFloat(transaction.quantity);
            }
        });

        return Math.max(0, stock);
    }

    /**
     * Get product details
     */
    private static async getProductDetails(params: { productId: string }): Promise<any> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('products')
            .select('*')
            .eq('id', params.productId)
            .single();

        if (error) throw error;

        return data;
    }

    /**
     * Calculate average daily demand
     */
    private static calculateAverageDemand(forecasts: any[]): number {
        if (forecasts.length === 0) return 0;

        const sum = forecasts.reduce((total, f) => total + f.predictedDemand, 0);
        return sum / forecasts.length;
    }

    /**
     * Calculate standard deviation of demand
     */
    private static calculateDemandStdDev(forecasts: any[]): number {
        if (forecasts.length === 0) return 0;

        const avg = this.calculateAverageDemand(forecasts);
        const squaredDiffs = forecasts.map(f => Math.pow(f.predictedDemand - avg, 2));
        const variance = squaredDiffs.reduce((a, b) => a + b, 0) / forecasts.length;

        return Math.sqrt(variance);
    }

    /**
     * Calculate safety stock based on service level
     */
    private static calculateSafetyStock(params: {
        demandStdDev: number;
        leadTimeDays: number;
        serviceLevel: number;
    }): number {
        // Z-score for different service levels
        const zScores: { [key: number]: number } = {
            90: 1.28,
            95: 1.65,
            97: 1.88,
            99: 2.33,
        };

        const zScore = zScores[params.serviceLevel] || 1.65; // Default 95%

        // Safety stock = Z * σ * √L
        // where σ = demand std dev, L = lead time
        return zScore * params.demandStdDev * Math.sqrt(params.leadTimeDays);
    }

    /**
     * Calculate Economic Order Quantity (EOQ)
     */
    private static calculateEOQ(params: {
        annualDemand: number;
        orderCost: number;
        unitCost: number;
        holdingCostPercentage: number;
    }): number {
        const { annualDemand, orderCost, unitCost, holdingCostPercentage } = params;

        if (annualDemand === 0 || unitCost === 0) return 0;

        // EOQ = √[(2 * D * S) / (H * C)]
        // D = annual demand, S = order cost, H = holding cost %, C = unit cost
        const holdingCostPerUnit = (holdingCostPercentage / 100) * unitCost;

        const eoq = Math.sqrt((2 * annualDemand * orderCost) / holdingCostPerUnit);

        return Math.ceil(eoq);
    }

    /**
     * Calculate stockout risk
     */
    private static calculateStockoutRisk(params: {
        currentStock: number;
        avgDailyDemand: number;
        forecast: any[];
    }): { stockoutRisk: number; stockoutDate?: Date } {
        let runningStock = params.currentStock;
        let stockoutDate: Date | undefined;

        for (const forecast of params.forecast) {
            runningStock -= forecast.predictedDemand;

            if (runningStock <= 0 && !stockoutDate) {
                stockoutDate = forecast.forecastDate;
                break;
            }
        }

        // Calculate risk as percentage
        const daysUntilStockout = stockoutDate
            ? Math.max(0, (stockoutDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
            : 999;

        let stockoutRisk = 0;
        if (daysUntilStockout <= 7) {
            stockoutRisk = 80;
        } else if (daysUntilStockout <= 14) {
            stockoutRisk = 50;
        } else if (daysUntilStockout <= 30) {
            stockoutRisk = 20;
        } else {
            stockoutRisk = 5;
        }

        return { stockoutRisk, stockoutDate };
    }

    /**
     * Calculate holding cost
     */
    private static calculateHoldingCost(params: {
        averageInventory: number;
        unitCost: number;
        holdingCostPercentage: number;
    }): number {
        const { averageInventory, unitCost, holdingCostPercentage } = params;

        return averageInventory * unitCost * (holdingCostPercentage / 100);
    }

    /**
     * Determine urgency level
     */
    private static determineUrgency(params: {
        stockoutRisk: number;
        daysOfStock: number;
    }): 'critical' | 'high' | 'medium' | 'low' {
        if (params.stockoutRisk >= 80 || params.daysOfStock <= 3) {
            return 'critical';
        } else if (params.stockoutRisk >= 50 || params.daysOfStock <= 7) {
            return 'high';
        } else if (params.stockoutRisk >= 20 || params.daysOfStock <= 14) {
            return 'medium';
        }
        return 'low';
    }

    /**
     * Save reorder suggestion to database
     */
    static async saveReorderSuggestion(suggestion: ReorderCalculation, organizationId: string): Promise<void> {
        const supabase = await createClient();

        const { error } = await supabase
            .from('reorder_suggestions')
            .upsert({
                organization_id: organizationId,
                product_id: suggestion.productId,
                warehouse_id: suggestion.warehouseId,
                current_stock: suggestion.currentStock,
                reorder_point: suggestion.reorderPoint,
                safety_stock: suggestion.safetyStock,
                suggested_order_quantity: suggestion.suggestedOrderQuantity,
                eoq: suggestion.eoq,
                lead_time_days: suggestion.leadTimeDays,
                stockout_risk: suggestion.stockoutRisk,
                stockout_date: suggestion.stockoutDate?.toISOString(),
                days_of_stock: suggestion.daysOfStock,
                holding_cost: suggestion.holdingCost,
                stockout_cost: suggestion.stockoutCost,
                urgency_level: suggestion.urgencyLevel,
                status: 'pending',
            }, {
                onConflict: 'organization_id,product_id,warehouse_id',
            });

        if (error) throw error;
    }

    /**
     * Get all products needing reorder
     */
    static async getProductsNeedingReorder(params: {
        organizationId: string;
        riskThreshold?: number;
    }): Promise<ReorderCalculation[]> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('reorder_suggestions')
            .select(`
        *,
        products(name, sku, cost_price, selling_price)
      `)
            .eq('organization_id', params.organizationId)
            .gte('stockout_risk', params.riskThreshold || 20)
            .eq('status', 'pending')
            .order('stockout_risk', { ascending: false });

        if (error) throw error;

        return data as any[];
    }
}
