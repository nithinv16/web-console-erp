// @ts-nocheck
/**
 * Slow Moving Stock Analyzer
 * 
 * Identifies slow-moving and dead stock for clearance
 * - Turnover rate analysis
 * - ABC classification
 * - Clearance recommendations
 */

import { createClient } from '@/lib/supabase/server';

export interface SlowMovingAnalysis {
    productId: string;
    productName?: string;
    warehouseId?: string;
    analysisDate: Date;
    currentStock: number;
    stockValue: number;
    lastSaleDate?: Date;
    daysSinceLastSale?: number;
    turnoverRate: number; // Annual inventory turns
    daysOfStock: number;
    abcClassification: 'A' | 'B' | 'C' | 'D';
    movementStatus: 'fast' | 'medium' | 'slow' | 'dead';
    clearanceRecommended: boolean;
    suggestedDiscountPercentage?: number;
    suggestedAction: string;
}

export class SlowMovingAnalyzer {
    /**
     * Analyze all products for slow-moving stock
     */
    static async analyzeSlowMovingStock(organizationId: string): Promise<SlowMovingAnalysis[]> {
        const supabase = await createClient();

        // Get all products with current stock
        const { data: products, error: productsError } = await supabase
            .from('products')
            .select('id, name, sku, cost_price, selling_price')
            .eq('organization_id', organizationId)
            .eq('is_active', true);

        if (productsError) throw productsError;

        const analyses: SlowMovingAnalysis[] = [];

        for (const product of products || []) {
            try {
                const analysis = await this.analyzeProduct({
                    organizationId,
                    productId: product.id,
                    productName: product.name,
                    unitCost: product.cost_price || product.selling_price,
                });

                // Save to database
                await this.saveAnalysis(organizationId, analysis);

                analyses.push(analysis);
            } catch (error) {
                console.error(`Error analyzing product ${product.id}:`, error);
            }
        }

        return analyses;
    }

    /**
     * Analyze single product
     */
    private static async analyzeProduct(params: {
        organizationId: string;
        productId: string;
        productName?: string;
        unitCost: number;
    }): Promise<SlowMovingAnalysis> {
        const { organizationId, productId, productName, unitCost } = params;

        // Get current stock
        const currentStock = await this.getCurrentStock({ organizationId, productId });

        // Get sales history (last 12 months)
        const salesHistory = await this.getSalesHistory({ organizationId, productId, monthsBack: 12 });

        // Calculate last sale date
        const lastSaleDate = salesHistory.length > 0
            ? salesHistory[salesHistory.length - 1].date
            : undefined;

        const daysSinceLastSale = lastSaleDate
            ? Math.floor((new Date().getTime() - lastSaleDate.getTime()) / (1000 * 60 * 60 * 24))
            : undefined;

        // Calculate turnover rate
        const totalSales = salesHistory.reduce((sum, sale) => sum + sale.quantity, 0);
        const avgStock = currentStock; // Simplified - would use average over period
        const turnoverRate = avgStock > 0 ? (totalSales / avgStock) : 0;

        // Calculate average daily sales
        const avgDailySales = salesHistory.length > 0
            ? totalSales / 365
            : 0;

        const daysOfStock = avgDailySales > 0 ? currentStock / avgDailySales : 999;

        // ABC Classification based on value and turnover
        const stockValue = currentStock * unitCost;
        const abcClassification = this.classifyABC({ turnoverRate, stockValue });

        // Movement status
        const movementStatus = this.classifyMovement({ turnoverRate, daysSinceLastSale });

        // Clearance recommendation
        const clearanceRecommended = movementStatus === 'dead' ||
            (movementStatus === 'slow' && daysOfStock > 180);

        // Suggested discount
        const suggestedDiscountPercentage = this.calculateSuggestedDiscount({
            movementStatus,
            daysOfStock,
            daysSinceLastSale,
        });

        // Suggested action
        const suggestedAction = this.generateSuggestedAction({
            movementStatus,
            clearanceRecommended,
            suggestedDiscountPercentage,
            daysOfStock,
        });

        return {
            productId,
            productName,
            analysisDate: new Date(),
            currentStock,
            stockValue,
            lastSaleDate,
            daysSinceLastSale,
            turnoverRate,
            daysOfStock,
            abcClassification,
            movementStatus,
            clearanceRecommended,
            suggestedDiscountPercentage,
            suggestedAction,
        };
    }

    /**
     * Get current stock
     */
    private static async getCurrentStock(params: {
        organizationId: string;
        productId: string;
    }): Promise<number> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('inventory_transactions')
            .select('quantity, transaction_type')
            .eq('organization_id', params.organizationId)
            .eq('product_id', params.productId);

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
     * Get sales history
     */
    private static async getSalesHistory(params: {
        organizationId: string;
        productId: string;
        monthsBack: number;
    }): Promise<Array<{ date: Date; quantity: number }>> {
        const supabase = await createClient();
        const startDate = new Date();
        startDate.setMonth(startDate.getMonth() - params.monthsBack);

        const { data, error } = await supabase
            .from('sales_invoice_items')
            .select(`
        quantity,
        sales_invoices!inner(invoice_date)
      `)
            .eq('product_id', params.productId)
            .gte('sales_invoices.invoice_date', startDate.toISOString())
            .order('sales_invoices.invoice_date', { ascending: true });

        if (error) throw error;

        return (data as any[]).map(item => ({
            date: new Date(item.sales_invoices.invoice_date),
            quantity: parseFloat(item.quantity),
        }));
    }

    /**
     * Classify product as A, B, C, or D based on ABC analysis
     */
    private static classifyABC(params: {
        turnoverRate: number;
        stockValue: number;
    }): 'A' | 'B' | 'C' | 'D' {
        // A: High turnover (>6 times/year) OR high value
        if (params.turnoverRate > 6 || params.stockValue > 100000) {
            return 'A';
        }
        // B: Medium turnover (3-6 times/year)
        else if (params.turnoverRate >= 3) {
            return 'B';
        }
        // C: Low turnover (1-3 times/year)
        else if (params.turnoverRate >= 1) {
            return 'C';
        }
        // D: Very low or no turnover
        return 'D';
    }

    /**
     * Classify movement status
     */
    private static classifyMovement(params: {
        turnoverRate: number;
        daysSinceLastSale?: number;
    }): 'fast' | 'medium' | 'slow' | 'dead' {
        // Dead stock: No sales in 6+ months
        if (params.daysSinceLastSale && params.daysSinceLastSale > 180) {
            return 'dead';
        }

        // Fast moving: >6 turns/year
        if (params.turnoverRate > 6) {
            return 'fast';
        }
        // Medium moving: 3-6 turns/year
        else if (params.turnoverRate >= 3) {
            return 'medium';
        }
        // Slow moving: 1-3 turns/year
        else if (params.turnoverRate >= 1) {
            return 'slow';
        }

        // Dead stock: <1 turn/year
        return 'dead';
    }

    /**
     * Calculate suggested discount percentage
     */
    private static calculateSuggestedDiscount(params: {
        movementStatus: string;
        daysOfStock: number;
        daysSinceLastSale?: number;
    }): number | undefined {
        if (params.movementStatus === 'dead') {
            if (params.daysSinceLastSale && params.daysSinceLastSale > 365) {
                return 50; // 50% off for stock > 1 year old
            }
            return 30; // 30% off for dead stock
        }

        if (params.movementStatus === 'slow') {
            if (params.daysOfStock > 180) {
                return 20; // 20% off for excess stock
            }
            return 10; // 10% off to move slow stock
        }

        return undefined;
    }

    /**
     * Generate suggested action
     */
    private static generateSuggestedAction(params: {
        movementStatus: string;
        clearanceRecommended: boolean;
        suggestedDiscountPercentage?: number;
        daysOfStock: number;
    }): string {
        if (params.clearanceRecommended) {
            return `CLEARANCE: Offer ${params.suggestedDiscountPercentage}% discount to clear slow-moving stock (${Math.round(params.daysOfStock)} days of stock).`;
        }

        if (params.movementStatus === 'slow') {
            return `Consider promotion or bundling to increase movement. Current stock will last ${Math.round(params.daysOfStock)} days.`;
        }

        if (params.movementStatus === 'medium') {
            return `Monitor regularly. Stock levels are adequate for current demand.`;
        }

        return `Stock moving well. Maintain current inventory levels.`;
    }

    /**
     * Save analysis to database
     */
    private static async saveAnalysis(organizationId: string, analysis: SlowMovingAnalysis): Promise<void> {
        const supabase = await createClient();

        const { error } = await supabase
            .from('slow_moving_analysis')
            .upsert({
                organization_id: organizationId,
                product_id: analysis.productId,
                warehouse_id: analysis.warehouseId,
                analysis_date: analysis.analysisDate.toISOString(),
                current_stock: analysis.currentStock,
                stock_value: analysis.stockValue,
                last_sale_date: analysis.lastSaleDate?.toISOString(),
                days_since_last_sale: analysis.daysSinceLastSale,
                turnover_rate: analysis.turnoverRate,
                days_of_stock: analysis.daysOfStock,
                abc_classification: analysis.abcClassification,
                movement_status: analysis.movementStatus,
                clearance_recommended: analysis.clearanceRecommended,
                suggested_discount_percentage: analysis.suggestedDiscountPercentage,
                suggested_action: analysis.suggestedAction,
            }, {
                onConflict: 'organization_id,product_id,warehouse_id,analysis_date',
            });

        if (error) throw error;
    }

    /**
     * Get slow-moving and dead stock
     */
    static async getSlowMovingStock(params: {
        organizationId: string;
        movementStatus?: 'slow' | 'dead';
        clearanceOnly?: boolean;
    }): Promise<SlowMovingAnalysis[]> {
        const supabase = await createClient();

        let query = supabase
            .from('slow_moving_analysis')
            .select(`
        *,
        products(name, sku, selling_price)
      `)
            .eq('organization_id', params.organizationId)
            .order('stock_value', { ascending: false });

        if (params.movementStatus) {
            query = query.eq('movement_status', params.movementStatus);
        }

        if (params.clearanceOnly) {
            query = query.eq('clearance_recommended', true);
        }

        const { data, error } = await query;

        if (error) throw error;

        return (data as any[]).map(item => ({
            productId: item.product_id,
            productName: item.products?.name,
            warehouseId: item.warehouse_id,
            analysisDate: new Date(item.analysis_date),
            currentStock: parseFloat(item.current_stock),
            stockValue: parseFloat(item.stock_value),
            lastSaleDate: item.last_sale_date ? new Date(item.last_sale_date) : undefined,
            daysSinceLastSale: item.days_since_last_sale,
            turnoverRate: parseFloat(item.turnover_rate),
            daysOfStock: parseFloat(item.days_of_stock),
            abcClassification: item.abc_classification,
            movementStatus: item.movement_status,
            clearanceRecommended: item.clearance_recommended,
            suggestedDiscountPercentage: item.suggested_discount_percentage,
            suggestedAction: item.suggested_action,
        }));
    }
}
