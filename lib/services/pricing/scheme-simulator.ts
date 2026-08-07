// @ts-nocheck
/**
 * Scheme Simulator
 * 
 * Simulates pricing scheme impact on revenue, margin, and volume
 */

import { createClient } from '@/lib/supabase/server';
import { PriceElasticityCalculator } from './price-elasticity-calculator';

export interface SchemeSimulationInput {
    organizationId: string;
    schemeName: string;
    discountPercentage: number;
    productIds: string[];
    categoryIds?: string[];
    durationDays: number;
    startDate: Date;
}

export interface SchemeSimulationResult {
    id: string;
    baselineRevenue: number;
    projectedRevenue: number;
    revenueChangePct: number;
    baselineMargin: number;
    projectedMargin: number;
    marginChangePct: number;
    baselineVolume: number;
    projectedVolume: number;
    volumeChangePct: number;
    confidenceLevel: number;
}

export class SchemeSimulator {
    private static readonly DEFAULT_CONFIDENCE = 75; // %
    private static readonly DEFAULT_MARGIN_PCT = 20; // Assume 20% if unknown

    /**
     * Simulate scheme impact
     */
    static async simulateScheme(input: SchemeSimulationInput): Promise<SchemeSimulationResult> {
        const supabase = await createClient();

        // Get baseline metrics for products
        const baseline = await this.getBaselineMetrics({
            organizationId: input.organizationId,
            productIds: input.productIds,
            durationDays: input.durationDays,
        });

        // Calculate projected metrics with scheme
        const projected = await this.calculateProjectedMetrics({
            organizationId: input.organizationId,
            productIds: input.productIds,
            discountPercentage: input.discountPercentage,
            baselineRevenue: baseline.revenue,
            baselineVolume: baseline.volume,
            baselineMargin: baseline.margin,
        });

        // Calculate percentage changes
        const revenueChangePct = baseline.revenue > 0
            ? ((projected.revenue - baseline.revenue) / baseline.revenue) * 100
            : 0;

        const marginChangePct = baseline.margin > 0
            ? ((projected.margin - baseline.margin) / baseline.margin) * 100
            : 0;

        const volumeChangePct = baseline.volume > 0
            ? ((projected.volume - baseline.volume) / baseline.volume) * 100
            : 0;

        // Store simulation result
        const { data, error } = await supabase
            .from('scheme_simulations')
            .insert({
                organization_id: input.organizationId,
                simulation_name: input.schemeName,
                scheme_config: {
                    discountPercentage: input.discountPercentage,
                    productIds: input.productIds,
                    categoryIds: input.categoryIds,
                    durationDays: input.durationDays,
                    startDate: input.startDate.toISOString(),
                },
                baseline_revenue: baseline.revenue,
                projected_revenue: projected.revenue,
                revenue_change_pct: revenueChangePct,
                baseline_margin: baseline.margin,
                projected_margin: projected.margin,
                margin_change_pct: marginChangePct,
                baseline_volume: baseline.volume,
                projected_volume: projected.volume,
                volume_change_pct: volumeChangePct,
                confidence_level: projected.confidence,
                assumptions: projected.assumptions,
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            baselineRevenue: parseFloat(baseline.revenue),
            projectedRevenue: parseFloat(projected.revenue),
            revenueChangePct,
            baselineMargin: parseFloat(baseline.margin),
            projectedMargin: parseFloat(projected.margin),
            marginChangePct,
            baselineVolume: baseline.volume,
            projectedVolume: projected.volume,
            volumeChangePct,
            confidenceLevel: projected.confidence,
        };
    }

    /**
     * Get baseline metrics (no scheme)
     */
    private static async getBaselineMetrics(params: {
        organizationId: string;
        productIds: string[];
        durationDays: number;
    }): Promise<{ revenue: number; volume: number; margin: number }> {
        const supabase = await createClient();

        // Get historical sales for similar period
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - params.durationDays);

        const { data: salesData } = await supabase
            .from('sales_invoice_items')
            .select(`
        quantity,
        unit_price,
        products!inner(cost_price),
        sales_invoices!inner(invoice_date, organization_id)
      `)
            .in('product_id', params.productIds)
            .eq('sales_invoices.organization_id', params.organizationId)
            .gte('sales_invoices.invoice_date', startDate.toISOString());

        if (!salesData || salesData.length === 0) {
            return { revenue: 0, volume: 0, margin: 0 };
        }

        let totalRevenue = 0;
        let totalVolume = 0;
        let totalCost = 0;

        salesData.forEach((item: any) => {
            const qty = parseFloat(item.quantity);
            const price = parseFloat(item.unit_price);
            const cost = parseFloat(item.products?.cost_price || 0);

            totalRevenue += qty * price;
            totalVolume += qty;
            totalCost += qty * cost;
        });

        const totalMargin = totalRevenue - totalCost;

        return {
            revenue: totalRevenue,
            volume: totalVolume,
            margin: totalMargin,
        };
    }

    /**
     * Calculate projected metrics with scheme
     */
    private static async calculateProjectedMetrics(params: {
        organizationId: string;
        productIds: string[];
        discountPercentage: number;
        baselineRevenue: number;
        baselineVolume: number;
        baselineMargin: number;
    }): Promise<{
        revenue: number;
        volume: number;
        margin: number;
        confidence: number;
        assumptions: any;
    }> {
        // Get average elasticity for products
        const elasticities = await Promise.all(
            params.productIds.map(productId =>
                PriceElasticityCalculator.getElasticity({
                    organizationId: params.organizationId,
                    productId,
                })
            )
        );

        const validElasticities = elasticities.filter(e => e !== null);

        // Calculate average elasticity coefficient
        let avgElasticity = -1.5; // Default assumption: moderately elastic
        let confidence = this.DEFAULT_CONFIDENCE;

        if (validElasticities.length > 0) {
            avgElasticity = validElasticities.reduce(
                (sum, e) => sum + Math.abs(e!.elasticityCoefficient),
                0
            ) / validElasticities.length;

            // Higher confidence if we have more data
            const avgRSquared = validElasticities.reduce(
                (sum, e) => sum + e!.rSquared,
                0
            ) / validElasticities.length;

            confidence = Math.min(95, this.DEFAULT_CONFIDENCE + (avgRSquared * 20));
        }

        // Calculate volume change based on elasticity
        // % Change in Quantity = Elasticity × % Change in Price
        const priceChangePct = -params.discountPercentage; // Negative because discount reduces price
        const volumeChangePct = avgElasticity * priceChangePct;
        const projectedVolume = params.baselineVolume * (1 + volumeChangePct / 100);

        // Calculate revenue with new price and volume
        const avgPrice = params.baselineRevenue / params.baselineVolume;
        const newPrice = avgPrice * (1 - params.discountPercentage / 100);
        const projectedRevenue = projectedVolume * newPrice;

        // Calculate margin (assuming cost stays same)
        const avgCost = avgPrice - (params.baselineMargin / params.baselineVolume);
        const projectedMargin = projectedVolume * (newPrice - avgCost);

        return {
            revenue: projectedRevenue,
            volume: projectedVolume,
            margin: projectedMargin,
            confidence,
            assumptions: {
                elasticityCoefficient: avgElasticity,
                hasRealData: validElasticities.length > 0,
                productsWithElasticity: validElasticities.length,
                totalProducts: params.productIds.length,
            },
        };
    }

    /**
     * Get simulation by ID
     */
    static async getSimulation(simulationId: string): Promise<SchemeSimulationResult | null> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('scheme_simulations')
            .select('*')
            .eq('id', simulationId)
            .single();

        if (error || !data) return null;

        return {
            id: data.id,
            baselineRevenue: parseFloat(data.baseline_revenue),
            projectedRevenue: parseFloat(data.projected_revenue),
            revenueChangePct: parseFloat(data.revenue_change_pct),
            baselineMargin: parseFloat(data.baseline_margin),
            projectedMargin: parseFloat(data.projected_margin),
            marginChangePct: parseFloat(data.margin_change_pct),
            baselineVolume: data.baseline_volume,
            projectedVolume: data.projected_volume,
            volumeChangePct: parseFloat(data.volume_change_pct),
            confidenceLevel: parseFloat(data.confidence_level),
        };
    }

    /**
     * Get recent simulations for organization
     */
    static async getRecentSimulations(params: {
        organizationId: string;
        limit?: number;
    }): Promise<SchemeSimulationResult[]> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('scheme_simulations')
            .select('*')
            .eq('organization_id', params.organizationId)
            .order('simulated_at', { ascending: false })
            .limit(params.limit || 10);

        if (error || !data) return [];

        return data.map(sim => ({
            id: sim.id,
            baselineRevenue: parseFloat(sim.baseline_revenue),
            projectedRevenue: parseFloat(sim.projected_revenue),
            revenueChangePct: parseFloat(sim.revenue_change_pct),
            baselineMargin: parseFloat(sim.baseline_margin),
            projectedMargin: parseFloat(sim.projected_margin),
            marginChangePct: parseFloat(sim.margin_change_pct),
            baselineVolume: sim.baseline_volume,
            projectedVolume: sim.projected_volume,
            volumeChangePct: parseFloat(sim.volume_change_pct),
            confidenceLevel: parseFloat(sim.confidence_level),
        }));
    }
}
