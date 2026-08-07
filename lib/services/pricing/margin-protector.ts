// @ts-nocheck
/**
 * Margin Protector
 * 
 * Monitors and protects profit margins on pricing schemes
 * Min margin threshold: 3%
 */

import { createClient } from '@/lib/supabase/server';

export interface MarginAlert {
    id: string;
    alertType: 'negative_margin' | 'below_threshold' | 'excessive_discount';
    severity: 'info' | 'warning' | 'critical';
    schemeId?: string;
    productId?: string;
    expectedMarginPct: number;
    minimumMarginPct: number;
    violationAmount: number;
    message: string;
    status: 'active' | 'approved' | 'rejected' | 'resolved';
}

export class MarginProtector {
    private static readonly MIN_MARGIN_PCT = 3.0; // 3% minimum margin
    private static readonly EXCESSIVE_DISCOUNT_THRESHOLD = 50; // % 

    /**
     * Check scheme for margin violations
     */
    static async checkSchemeMargins(params: {
        organizationId: string;
        schemeId: string;
        discountPercentage: number;
        productIds: string[];
    }): Promise<MarginAlert[]> {
        const supabase = await createClient();
        const alerts: MarginAlert[] = [];

        // Get product costs and prices
        const { data: products } = await supabase
            .from('products')
            .select('id, name, selling_price, cost_price')
            .in('id', params.productIds)
            .eq('organization_id', params.organizationId);

        if (!products) return alerts;

        for (const product of products) {
            const sellingPrice = parseFloat(product.selling_price || 0);
            const costPrice = parseFloat(product.cost_price || 0);

            // Calculate margin after discount
            const discountedPrice = sellingPrice * (1 - params.discountPercentage / 100);
            const marginAmount = discountedPrice - costPrice;
            const marginPct = sellingPrice > 0 ? (marginAmount / discountedPrice) * 100 : 0;

            // Check for negative margin
            if (marginAmount < 0) {
                const alert = await this.createMarginAlert({
                    organizationId: params.organizationId,
                    alertType: 'negative_margin',
                    severity: 'critical',
                    schemeId: params.schemeId,
                    productId: product.id,
                    expectedMarginPct: marginPct,
                    minimumMarginPct: this.MIN_MARGIN_PCT,
                    violationAmount: Math.abs(marginAmount),
                    message: `Scheme will result in NEGATIVE margin of ${marginPct.toFixed(2)}% for product ${product.name}`,
                });
                alerts.push(alert);
            }
            // Check for below minimum margin
            else if (marginPct < this.MIN_MARGIN_PCT) {
                const alert = await this.createMarginAlert({
                    organizationId: params.organizationId,
                    alertType: 'below_threshold',
                    severity: 'warning',
                    schemeId: params.schemeId,
                    productId: product.id,
                    expectedMarginPct: marginPct,
                    minimumMarginPct: this.MIN_MARGIN_PCT,
                    violationAmount: (this.MIN_MARGIN_PCT - marginPct) * discountedPrice / 100,
                    message: `Scheme margin of ${marginPct.toFixed(2)}% is below ${this.MIN_MARGIN_PCT}% threshold for product ${product.name}`,
                });
                alerts.push(alert);
            }
        }

        // Check for excessive discount
        if (params.discountPercentage > this.EXCESSIVE_DISCOUNT_THRESHOLD) {
            const alert = await this.createMarginAlert({
                organizationId: params.organizationId,
                alertType: 'excessive_discount',
                severity: 'warning',
                schemeId: params.schemeId,
                expectedMarginPct: 0,
                minimumMarginPct: this.MIN_MARGIN_PCT,
                violationAmount: 0,
                message: `Discount of ${params.discountPercentage}% exceeds ${this.EXCESSIVE_DISCOUNT_THRESHOLD}% threshold`,
            });
            alerts.push(alert);
        }

        return alerts;
    }

    /**
     * Create margin alert
     */
    private static async createMarginAlert(params: {
        organizationId: string;
        alertType: 'negative_margin' | 'below_threshold' | 'excessive_discount';
        severity: 'info' | 'warning' | 'critical';
        schemeId?: string;
        productId?: string;
        expectedMarginPct: number;
        minimumMarginPct: number;
        violationAmount: number;
        message: string;
    }): Promise<MarginAlert> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('margin_alerts')
            .insert({
                organization_id: params.organizationId,
                alert_type: params.alertType,
                severity: params.severity,
                scheme_id: params.schemeId,
                product_id: params.productId,
                expected_margin_pct: params.expectedMarginPct,
                minimum_margin_pct: params.minimumMarginPct,
                violation_amount: params.violationAmount,
                message: params.message,
                status: 'active',
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            alertType: data.alert_type,
            severity: data.severity,
            schemeId: data.scheme_id,
            productId: data.product_id,
            expectedMarginPct: parseFloat(data.expected_margin_pct),
            minimumMarginPct: parseFloat(data.minimum_margin_pct),
            violationAmount: parseFloat(data.violation_amount),
            message: data.message,
            status: data.status,
        };
    }

    /**
     * Can activate scheme (no critical alerts)
     */
    static async canActivateScheme(params: {
        organizationId: string;
        schemeId: string;
    }): Promise<{ canActivate: boolean; criticalAlerts: MarginAlert[] }> {
        const supabase = await createClient();

        const { data: alerts } = await supabase
            .from('margin_alerts')
            .select('*')
            .eq('organization_id', params.organizationId)
            .eq('scheme_id', params.schemeId)
            .eq('status', 'active')
            .eq('severity', 'critical');

        const criticalAlerts: MarginAlert[] = (alerts || []).map(alert => ({
            id: alert.id,
            alertType: alert.alert_type,
            severity: alert.severity,
            schemeId: alert.scheme_id,
            productId: alert.product_id,
            expectedMarginPct: parseFloat(alert.expected_margin_pct),
            minimumMarginPct: parseFloat(alert.minimum_margin_pct),
            violationAmount: parseFloat(alert.violation_amount),
            message: alert.message,
            status: alert.status,
        }));

        return {
            canActivate: criticalAlerts.length === 0,
            criticalAlerts,
        };
    }

    /**
     * Approve margin alert (override)
     */
    static async approveAlert(params: {
        alertId: string;
        approvedBy: string;
        reason: string;
    }): Promise<void> {
        const supabase = await createClient();

        await supabase
            .from('margin_alerts')
            .update({
                status: 'approved',
                approved_by: params.approvedBy,
                approval_reason: params.reason,
                approved_at: new Date().toISOString(),
            })
            .eq('id', params.alertId);
    }

    /**
     * Get active alerts for organization
     */
    static async getActiveAlerts(organizationId: string): Promise<MarginAlert[]> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('margin_alerts')
            .select('*')
            .eq('organization_id', organizationId)
            .eq('status', 'active')
            .order('created_at', { ascending: false });

        if (error || !data) return [];

        return data.map(alert => ({
            id: alert.id,
            alertType: alert.alert_type,
            severity: alert.severity,
            schemeId: alert.scheme_id,
            productId: alert.product_id,
            expectedMarginPct: parseFloat(alert.expected_margin_pct),
            minimumMarginPct: parseFloat(alert.minimum_margin_pct),
            violationAmount: parseFloat(alert.violation_amount),
            message: alert.message,
            status: alert.status,
        }));
    }
}
