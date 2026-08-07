// @ts-nocheck
/**
 * Price Elasticity Calculator
 * 
 * Calculates price elasticity of demand for products and categories
 * Formula: Elasticity = (% Change in Quantity) / (% Change in Price)
 */

import { createClient } from '@/lib/supabase/server';

export interface ElasticityMetric {
    id: string;
    productId?: string;
    categoryId?: string;
    elasticityCoefficient: number;
    sampleSize: number;
    rSquared: number;
    baselinePrice: number;
    baselineQuantity: number;
    calculatedAt: Date;
}

export interface PriceQuantityPoint {
    price: number;
    quantity: number;
    date: Date;
}

export class PriceElasticityCalculator {
    private static readonly MIN_DATA_POINTS = 10;
    private static readonly VALIDITY_DAYS = 30;

    /**
     * Calculate elasticity for a product
     */
    static async calculateProductElasticity(params: {
        organizationId: string;
        productId: string;
        lookbackDays?: number;
    }): Promise<ElasticityMetric | null> {
        const { organizationId, productId, lookbackDays = 90 } = params;

        // Get historical price-quantity data
        const dataPoints = await this.getHistoricalPriceQuantity({
            organizationId,
            productId,
            lookbackDays,
        });

        if (dataPoints.length < this.MIN_DATA_POINTS) {
            console.log(`Insufficient data points (${dataPoints.length}) for product ${productId}`);
            return null;
        }

        // Calculate elasticity using linear regression
        const elasticity = this.calculateElasticity(dataPoints);

        if (elasticity.elasticityCoefficient === null) {
            return null;
        }

        // Store in database
        const supabase = await createClient();
        const validUntil = new Date();
        validUntil.setDate(validUntil.getDate() + this.VALIDITY_DAYS);

        const { data, error } = await supabase
            .from('price_elasticity_metrics')
            .upsert({
                organization_id: organizationId,
                product_id: productId,
                elasticity_coefficient: elasticity.elasticityCoefficient,
                sample_size: elasticity.sampleSize,
                r_squared: elasticity.rSquared,
                baseline_price: elasticity.baselinePrice,
                baseline_quantity: elasticity.baselineQuantity,
                price_range_min: elasticity.priceMin,
                price_range_max: elasticity.priceMax,
                calculation_method: 'linear_regression',
                valid_until: validUntil.toISOString(),
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            productId: data.product_id,
            elasticityCoefficient: parseFloat(data.elasticity_coefficient),
            sampleSize: data.sample_size,
            rSquared: parseFloat(data.r_squared),
            baselinePrice: parseFloat(data.baseline_price),
            baselineQuantity: parseFloat(data.baseline_quantity),
            calculatedAt: new Date(data.calculated_at),
        };
    }

    /**
     * Calculate elasticity for a category
     */
    static async calculateCategoryElasticity(params: {
        organizationId: string;
        categoryId: string;
        lookbackDays?: number;
    }): Promise<ElasticityMetric | null> {
        const { organizationId, categoryId, lookbackDays = 90 } = params;

        // Get products in category
        const supabase = await createClient();
        const { data: products } = await supabase
            .from('products')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('category_id', categoryId);

        if (!products || products.length === 0) return null;

        // Aggregate price-quantity data across all products
        const allDataPoints: PriceQuantityPoint[] = [];

        for (const product of products) {
            const productData = await this.getHistoricalPriceQuantity({
                organizationId,
                productId: product.id,
                lookbackDays,
            });
            allDataPoints.push(...productData);
        }

        if (allDataPoints.length < this.MIN_DATA_POINTS) {
            return null;
        }

        // Calculate category-level elasticity
        const elasticity = this.calculateElasticity(allDataPoints);

        if (elasticity.elasticityCoefficient === null) {
            return null;
        }

        // Store in database
        const validUntil = new Date();
        validUntil.setDate(validUntil.getDate() + this.VALIDITY_DAYS);

        const { data, error } = await supabase
            .from('price_elasticity_metrics')
            .upsert({
                organization_id: organizationId,
                category_id: categoryId,
                elasticity_coefficient: elasticity.elasticityCoefficient,
                sample_size: elasticity.sampleSize,
                r_squared: elasticity.rSquared,
                baseline_price: elasticity.baselinePrice,
                baseline_quantity: elasticity.baselineQuantity,
                price_range_min: elasticity.priceMin,
                price_range_max: elasticity.priceMax,
                calculation_method: 'linear_regression',
                valid_until: validUntil.toISOString(),
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            categoryId: data.category_id,
            elasticityCoefficient: parseFloat(data.elasticity_coefficient),
            sampleSize: data.sample_size,
            rSquared: parseFloat(data.r_squared),
            baselinePrice: parseFloat(data.baseline_price),
            baselineQuantity: parseFloat(data.baseline_quantity),
            calculatedAt: new Date(data.calculated_at),
        };
    }

    /**
     * Get historical price-quantity data
     */
    private static async getHistoricalPriceQuantity(params: {
        organizationId: string;
        productId: string;
        lookbackDays: number;
    }): Promise<PriceQuantityPoint[]> {
        const supabase = await createClient();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - params.lookbackDays);

        // Aggregate sales data by week to get price-quantity pairs
        const { data, error } = await supabase
            .from('sales_invoice_items')
            .select(`
        unit_price,
        quantity,
        sales_invoices!inner(invoice_date, organization_id)
      `)
            .eq('product_id', params.productId)
            .eq('sales_invoices.organization_id', params.organizationId)
            .gte('sales_invoices.invoice_date', startDate.toISOString())
            .order('sales_invoices.invoice_date');

        if (error || !data) return [];

        // Group by week and calculate average price and total quantity
        const weeklyData = new Map<string, { totalQty: number; prices: number[]; date: Date }>();

        data.forEach((item: any) => {
            const invoiceDate = new Date(item.sales_invoices.invoice_date);
            const weekKey = this.getWeekKey(invoiceDate);

            if (!weeklyData.has(weekKey)) {
                weeklyData.set(weekKey, { totalQty: 0, prices: [], date: invoiceDate });
            }

            const weekData = weeklyData.get(weekKey)!;
            weekData.totalQty += parseFloat(item.quantity);
            weekData.prices.push(parseFloat(item.unit_price));
        });

        // Convert to price-quantity points
        const dataPoints: PriceQuantityPoint[] = [];
        weeklyData.forEach((weekData) => {
            const avgPrice = weekData.prices.reduce((sum, p) => sum + p, 0) / weekData.prices.length;
            dataPoints.push({
                price: avgPrice,
                quantity: weekData.totalQty,
                date: weekData.date,
            });
        });

        return dataPoints;
    }

    /**
     * Calculate elasticity from price-quantity data points
     */
    private static calculateElasticity(dataPoints: PriceQuantityPoint[]): {
        elasticityCoefficient: number | null;
        sampleSize: number;
        rSquared: number;
        baselinePrice: number;
        baselineQuantity: number;
        priceMin: number;
        priceMax: number;
    } {
        if (dataPoints.length < 2) {
            return {
                elasticityCoefficient: null,
                sampleSize: 0,
                rSquared: 0,
                baselinePrice: 0,
                baselineQuantity: 0,
                priceMin: 0,
                priceMax: 0,
            };
        }

        // Calculate means
        const n = dataPoints.length;
        const meanPrice = dataPoints.reduce((sum, p) => sum + p.price, 0) / n;
        const meanQty = dataPoints.reduce((sum, p) => sum + p.quantity, 0) / n;

        // Calculate covariance and variance
        let covariance = 0;
        let priceVariance = 0;

        dataPoints.forEach(point => {
            const priceDiff = point.price - meanPrice;
            const qtyDiff = point.quantity - meanQty;
            covariance += priceDiff * qtyDiff;
            priceVariance += priceDiff * priceDiff;
        });

        covariance /= n;
        priceVariance /= n;

        // Calculate slope (beta) of price-quantity relationship
        const beta = priceVariance !== 0 ? covariance / priceVariance : 0;

        // Calculate elasticity coefficient
        // Elasticity = (dQ/dP) * (P/Q)
        // Since beta = dQ/dP, elasticity = beta * (meanPrice / meanQty)
        const elasticityCoefficient = meanQty !== 0 ? beta * (meanPrice / meanQty) : 0;

        // Calculate R-squared
        let ssTotal = 0;
        let ssResidual = 0;

        dataPoints.forEach(point => {
            const predicted = meanQty + beta * (point.price - meanPrice);
            ssTotal += (point.quantity - meanQty) ** 2;
            ssResidual += (point.quantity - predicted) ** 2;
        });

        const rSquared = ssTotal !== 0 ? 1 - (ssResidual / ssTotal) : 0;

        // Get price range
        const prices = dataPoints.map(p => p.price);
        const priceMin = Math.min(...prices);
        const priceMax = Math.max(...prices);

        return {
            elasticityCoefficient,
            sampleSize: n,
            rSquared: Math.max(0, Math.min(1, rSquared)), // Clamp to [0, 1]
            baselinePrice: meanPrice,
            baselineQuantity: meanQty,
            priceMin,
            priceMax,
        };
    }

    /**
     * Get week key for grouping (YYYY-Www format)
     */
    private static getWeekKey(date: Date): string {
        const year = date.getFullYear();
        const weekNum = this.getWeekNumber(date);
        return `${year}-W${weekNum.toString().padStart(2, '0')}`;
    }

    /**
     * Get ISO week number
     */
    private static getWeekNumber(date: Date): number {
        const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
        const dayNum = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    }

    /**
     * Get elasticity metric for product or category
     */
    static async getElasticity(params: {
        organizationId: string;
        productId?: string;
        categoryId?: string;
    }): Promise<ElasticityMetric | null> {
        const supabase = await createClient();

        const query = supabase
            .from('price_elasticity_metrics')
            .select('*')
            .eq('organization_id', params.organizationId);

        if (params.productId) {
            query.eq('product_id', params.productId);
        } else if (params.categoryId) {
            query.eq('category_id', params.categoryId);
        } else {
            return null;
        }

        const { data, error } = await query
            .order('calculated_at', { ascending: false })
            .limit(1)
            .single();

        if (error || !data) return null;

        return {
            id: data.id,
            productId: data.product_id,
            categoryId: data.category_id,
            elasticityCoefficient: parseFloat(data.elasticity_coefficient),
            sampleSize: data.sample_size,
            rSquared: parseFloat(data.r_squared),
            baselinePrice: parseFloat(data.baseline_price),
            baselineQuantity: parseFloat(data.baseline_quantity),
            calculatedAt: new Date(data.calculated_at),
        };
    }

    /**
     * Batch calculate elasticity for all products
     */
    static async calculateAllProducts(organizationId: string): Promise<number> {
        const supabase = await createClient();

        // Get all products with sales history
        const { data: products } = await supabase
            .from('products')
            .select('id')
            .eq('organization_id', organizationId);

        if (!products) return 0;

        let successCount = 0;

        for (const product of products) {
            try {
                const result = await this.calculateProductElasticity({
                    organizationId,
                    productId: product.id,
                });
                if (result) successCount++;
            } catch (error) {
                console.error(`Failed to calculate elasticity for product ${product.id}:`, error);
            }
        }

        return successCount;
    }
}
