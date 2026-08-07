// @ts-nocheck
/**
 * Scheme ROI Tracker
 * 
 * Tracks actual scheme performance and calculates ROI
 */

import { createClient } from '@/lib/supabase/server';

export interface SchemeROI {
    id: string;
    schemeId: string;
    baselineRevenue: number;
    actualRevenue: number;
    incrementalRevenue: number;
    totalDiscountGiven: number;
    roiPercentage: number;
    roiAbsolute: number;
    volumeSold: number;
    volumeLiftPct: number;
    performanceRating: 'excellent' | 'good' | 'fair' | 'poor';
}

export class SchemeROITracker {
    /**
     * Calculate ROI for a scheme
     */
    static async calculateSchemeROI(params: {
        organizationId: string;
        schemeId: string;
        trackingPeriodStart: Date;
        trackingPeriodEnd: Date;
    }): Promise<SchemeROI> {
        const supabase = await createClient();

        // Get scheme details
        const { data: scheme } = await supabase
            .from('schemes')
            .select('*')
            .eq('id', params.schemeId)
            .single();

        if (!scheme) throw new Error('Scheme not found');

        // Get baseline (same period last year or simulation)
        const baselineRevenue = await this.getBaselineRevenue({
            organizationId: params.organizationId,
            schemeId: params.schemeId,
            periodStart: params.trackingPeriodStart,
            periodEnd: params.trackingPeriodEnd,
        });

        // Get actual performance during scheme
        const actualMetrics = await this.getActualMetrics({
            organizationId: params.organizationId,
            schemeId: params.schemeId,
            periodStart: params.trackingPeriodStart,
            periodEnd: params.trackingPeriodEnd,
        });

        // Calculate incremental revenue
        const incrementalRevenue = actualMetrics.revenue - baselineRevenue.revenue;

        // Calculate ROI
        const roiAbsolute = incrementalRevenue - actualMetrics.totalDiscount;
        const roiPercentage = actualMetrics.totalDiscount > 0
            ? (roiAbsolute / actualMetrics.totalDiscount) * 100
            : 0;

        // Calculate volume lift
        const volumeLiftPct = baselineRevenue.volume > 0
            ? ((actualMetrics.volume - baselineRevenue.volume) / baselineRevenue.volume) * 100
            : 0;

        // Determine performance rating
        const performanceRating = this.getPerformanceRating(roiPercentage);

        // Store tracking data
        const { data, error } = await supabase
            .from('scheme_roi_tracking')
            .upsert({
                organization_id: params.organizationId,
                scheme_id: params.schemeId,
                tracking_period_start: params.trackingPeriodStart.toISOString().split('T')[0],
                tracking_period_end: params.trackingPeriodEnd.toISOString().split('T')[0],
                baseline_revenue: baselineRevenue.revenue,
                actual_revenue: actualMetrics.revenue,
                incremental_revenue: incrementalRevenue,
                total_discount_given: actualMetrics.totalDiscount,
                roi_percentage: roiPercentage,
                roi_absolute: roiAbsolute,
                volume_sold: actualMetrics.volume,
                baseline_volume: baselineRevenue.volume,
                volume_lift_pct: volumeLiftPct,
                margin_impact: actualMetrics.margin - baselineRevenue.margin,
                performance_rating: performanceRating,
                recommendations: this.generateRecommendations(roiPercentage, volumeLiftPct),
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            schemeId: data.scheme_id,
            baselineRevenue: parseFloat(data.baseline_revenue),
            actualRevenue: parseFloat(data.actual_revenue),
            incrementalRevenue: parseFloat(data.incremental_revenue),
            totalDiscountGiven: parseFloat(data.total_discount_given),
            roiPercentage: parseFloat(data.roi_percentage),
            roiAbsolute: parseFloat(data.roi_absolute),
            volumeSold: data.volume_sold,
            volumeLiftPct: parseFloat(data.volume_lift_pct),
            performanceRating: data.performance_rating,
        };
    }

    /**
     * Get baseline revenue (from simulation or historical)
     */
    private static async getBaselineRevenue(params: {
        organizationId: string;
        schemeId: string;
        periodStart: Date;
        periodEnd: Date;
    }): Promise<{ revenue: number; volume: number; margin: number }> {
        const supabase = await createClient();

        // Try to get from simulation first
        const { data: simulation } = await supabase
            .from('scheme_simulations')
            .select('*')
            .eq('scheme_id', params.schemeId)
            .order('simulated_at', { ascending: false })
            .limit(1)
            .single();

        if (simulation) {
            return {
                revenue: parseFloat(simulation.baseline_revenue),
                volume: simulation.baseline_volume,
                margin: parseFloat(simulation.baseline_margin),
            };
        }

        // Otherwise calculate from historical (same period last year)
        const lastYearStart = new Date(params.periodStart);
        lastYearStart.setFullYear(lastYearStart.getFullYear() - 1);

        const lastYearEnd = new Date(params.periodEnd);
        lastYearEnd.setFullYear(lastYearEnd.getFullYear() - 1);

        const { data: sales } = await supabase
            .from('sales_invoices')
            .select('grand_total')
            .eq('organization_id', params.organizationId)
            .gte('invoice_date', lastYearStart.toISOString())
            .lte('invoice_date', lastYearEnd.toISOString());

        const revenue = (sales || []).reduce((sum, inv) => sum + parseFloat(inv.grand_total), 0);

        return { revenue, volume: sales?.length || 0, margin: revenue * 0.2 }; // Assume 20% margin
    }

    /**
     * Get actual metrics during scheme
     */
    private static async getActualMetrics(params: {
        organizationId: string;
        schemeId: string;
        periodStart: Date;
        periodEnd: Date;
    }): Promise<{ revenue: number; volume: number; margin: number; totalDiscount: number }> {
        const supabase = await createClient();

        // Get sales during scheme period
        const { data: invoices } = await supabase
            .from('sales_invoices')
            .select('grand_total, discount_amount, invoice_items:sales_invoice_items(quantity)')
            .eq('organization_id', params.organizationId)
            .gte('invoice_date', params.periodStart.toISOString())
            .lte('invoice_date', params.periodEnd.toISOString());

        if (!invoices || invoices.length === 0) {
            return { revenue: 0, volume: 0, margin: 0, totalDiscount: 0 };
        }

        const revenue = invoices.reduce((sum, inv) => sum + parseFloat(inv.grand_total), 0);
        const totalDiscount = invoices.reduce((sum, inv) => sum + parseFloat(inv.discount_amount || 0), 0);

        const volume = invoices.reduce((sum, inv) => {
            const items: any[] = inv.invoice_items || [];
            return sum + items.reduce((s, item) => s + parseFloat(item.quantity), 0);
        }, 0);

        return {
            revenue,
            volume,
            margin: revenue * 0.2, // Simplified: assume 20% margin
            totalDiscount,
        };
    }

    /**
     * Get performance rating
     */
    private static getPerformanceRating(roiPercentage: number): 'excellent' | 'good' | 'fair' | 'poor' {
        if (roiPercentage >= 50) return 'excellent'; // 50%+ ROI
        if (roiPercentage >= 20) return 'good'; // 20-50% ROI
        if (roiPercentage >= 0) return 'fair'; // 0-20% ROI
        return 'poor'; // Negative ROI
    }

    /**
     * Generate recommendations
     */
    private static generateRecommendations(roiPercentage: number, volumeLiftPct: number): string {
        const recommendations: string[] = [];

        if (roiPercentage < 0) {
            recommendations.push('ROI is negative. Consider reducing discount or discontinuing scheme.');
        } else if (roiPercentage < 20) {
            recommendations.push('ROI is below target. Analyze customer response and optimize discount levels.');
        } else if (roiPercentage > 100) {
            recommendations.push('Excellent ROI! Consider extending scheme duration or expanding to more products.');
        }

        if (volumeLiftPct < 10) {
            recommendations.push('Low volume lift. Consider increasing marketing efforts or adjusting discount.');
        } else if (volumeLiftPct > 50) {
            recommendations.push('Strong volume growth. Ensure adequate inventory to meet demand.');
        }

        return recommendations.join(' ');
    }

    /**
     * Get all scheme ROIs for organization
     */
    static async getAllSchemeROIs(organizationId: string): Promise<SchemeROI[]> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('scheme_roi_tracking')
            .select('*')
            .eq('organization_id', organizationId)
            .order('tracking_period_end', { ascending: false });

        if (error || !data) return [];

        return data.map(roi => ({
            id: roi.id,
            schemeId: roi.scheme_id,
            baselineRevenue: parseFloat(roi.baseline_revenue),
            actualRevenue: parseFloat(roi.actual_revenue),
            incrementalRevenue: parseFloat(roi.incremental_revenue),
            totalDiscountGiven: parseFloat(roi.total_discount_given),
            roiPercentage: parseFloat(roi.roi_percentage),
            roiAbsolute: parseFloat(roi.roi_absolute),
            volumeSold: roi.volume_sold,
            volumeLiftPct: parseFloat(roi.volume_lift_pct),
            performanceRating: roi.performance_rating,
        }));
    }
}
