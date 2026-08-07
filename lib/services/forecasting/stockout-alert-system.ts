// @ts-nocheck
/**
 * Stockout Alert System
 * 
 * Proactive monitoring and alerting for stockout risks
 */

import { createClient } from '@/lib/supabase/server';
import { ReorderOptimizer } from './reorder-optimizer';

export interface StockoutAlert {
    id?: string;
    productId: string;
    productName?: string;
    warehouseId?: string;
    alertDate: Date;
    stockoutRisk: number;
    estimatedStockoutDate: Date;
    currentStock: number;
    dailyDemand: number;
    suggestedAction: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    status: 'active' | 'acknowledged' | 'resolved' | 'dismissed';
}

export class StockoutAlertSystem {
    /**
     * Monitor all products and generate stockout alerts
     */
    static async monitorStockoutRisks(organizationId: string): Promise<StockoutAlert[]> {
        const supabase = await createClient();

        // Get all active products
        const { data: products, error: productsError } = await supabase
            .from('products')
            .select('id, name, sku')
            .eq('organization_id', organizationId)
            .eq('is_active', true);

        if (productsError) throw productsError;

        const alerts: StockoutAlert[] = [];

        for (const product of products || []) {
            try {
                // Calculate reorder suggestion
                const reorderCalc = await ReorderOptimizer.calculateReorder({
                    organizationId,
                    productId: product.id,
                });

                // Check if stockout risk exceeds threshold (20%)
                if (reorderCalc.stockoutRisk >= 20 && reorderCalc.stockoutDate) {
                    const alert = await this.createStockoutAlert({
                        organizationId,
                        productId: product.id,
                        productName: product.name,
                        stockoutRisk: reorderCalc.stockoutRisk,
                        estimatedStockoutDate: reorderCalc.stockoutDate,
                        currentStock: reorderCalc.currentStock,
                        dailyDemand: reorderCalc.currentStock / reorderCalc.daysOfStock,
                        urgencyLevel: reorderCalc.urgencyLevel,
                    });

                    alerts.push(alert);
                }
            } catch (error) {
                console.error(`Error monitoring product ${product.id}:`, error);
            }
        }

        return alerts;
    }

    /**
     * Create stockout alert
     */
    private static async createStockoutAlert(params: {
        organizationId: string;
        productId: string;
        productName?: string;
        stockoutRisk: number;
        estimatedStockoutDate: Date;
        currentStock: number;
        dailyDemand: number;
        urgencyLevel: 'critical' | 'high' | 'medium' | 'low';
    }): Promise<StockoutAlert> {
        const {
            organizationId,
            productId,
            productName,
            stockoutRisk,
            estimatedStockoutDate,
            currentStock,
            dailyDemand,
            urgencyLevel,
        } = params;

        // Generate suggested action
        const suggestedAction = this.generateSuggestedAction({
            stockoutRisk,
            currentStock,
            dailyDemand,
            estimatedStockoutDate,
        });

        const alert: StockoutAlert = {
            productId,
            productName,
            alertDate: new Date(),
            stockoutRisk,
            estimatedStockoutDate,
            currentStock,
            dailyDemand,
            suggestedAction,
            severity: urgencyLevel,
            status: 'active',
        };

        // Save to database
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('stockout_alerts')
            .insert({
                organization_id: organizationId,
                product_id: productId,
                alert_date: alert.alertDate.toISOString(),
                stockout_risk: stockoutRisk,
                estimated_stockout_date: estimatedStockoutDate.toISOString(),
                current_stock: currentStock,
                daily_demand: dailyDemand,
                suggested_action: suggestedAction,
                severity: urgencyLevel,
                status: 'active',
            })
            .select()
            .single();

        if (error && error.code !== '23505') { // Ignore duplicate errors
            throw error;
        }

        if (data) {
            alert.id = data.id;
        }

        // Send notifications
        await this.sendNotifications({
            organizationId,
            alert,
        });

        return alert;
    }

    /**
     * Generate suggested action based on alert severity
     */
    private static generateSuggestedAction(params: {
        stockoutRisk: number;
        currentStock: number;
        dailyDemand: number;
        estimatedStockoutDate: Date;
    }): string {
        const daysUntilStockout = Math.ceil(
            (params.estimatedStockoutDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
        );

        if (params.stockoutRisk >= 80) {
            return `URGENT: Place emergency order immediately. Stockout expected in ${daysUntilStockout} days.`;
        } else if (params.stockoutRisk >= 50) {
            return `HIGH PRIORITY: Create purchase order within 24 hours. Stockout expected in ${daysUntilStockout} days.`;
        } else if (params.stockoutRisk >= 20) {
            return `Monitor closely and prepare purchase order. Stockout expected in ${daysUntilStockout} days.`;
        }

        return `Review inventory levels and plan reorder.`;
    }

    /**
     * Send notifications to purchase team
     */
    private static async sendNotifications(params: {
        organizationId: string;
        alert: StockoutAlert;
    }): Promise<void> {
        const supabase = await createClient();

        // Get users with purchase permissions
        const { data: users } = await supabase
            .from('organization_users')
            .select(`
        user_id,
        profiles(email, full_name)
      `)
            .eq('organization_id', params.organizationId);

        // Send in-app notification
        if (users) {
            for (const user of users) {
                try {
                    await supabase
                        .from('notifications')
                        .insert({
                            user_id: user.user_id,
                            type: 'stockout_alert',
                            title: `Stockout Risk: ${params.alert.productName}`,
                            message: params.alert.suggestedAction,
                            priority: params.alert.severity === 'critical' ? 'high' : 'medium',
                            data: {
                                product_id: params.alert.productId,
                                stockout_risk: params.alert.stockoutRisk,
                                estimated_stockout_date: params.alert.estimatedStockoutDate,
                            },
                        });
                } catch (error) {
                    console.error(`Error sending notification to user ${user.user_id}:`, error);
                }
            }
        }

        // TODO: Send email/SMS for critical alerts
        if (params.alert.severity === 'critical') {
            // Send email via email service
            console.log(`Critical stockout alert for product ${params.alert.productName}`);
        }
    }

    /**
     * Get active stockout alerts
     */
    static async getActiveAlerts(params: {
        organizationId: string;
        severity?: 'critical' | 'high' | 'medium' | 'low';
    }): Promise<StockoutAlert[]> {
        const supabase = await createClient();

        let query = supabase
            .from('stockout_alerts')
            .select(`
        *,
        products(name, sku)
      `)
            .eq('organization_id', params.organizationId)
            .eq('status', 'active')
            .order('stockout_risk', { ascending: false });

        if (params.severity) {
            query = query.eq('severity', params.severity);
        }

        const { data, error } = await query;

        if (error) throw error;

        return (data as any[]).map(alert => ({
            id: alert.id,
            productId: alert.product_id,
            productName: alert.products?.name,
            warehouseId: alert.warehouse_id,
            alertDate: new Date(alert.alert_date),
            stockoutRisk: parseFloat(alert.stockout_risk),
            estimatedStockoutDate: new Date(alert.estimated_stockout_date),
            currentStock: parseFloat(alert.current_stock),
            dailyDemand: parseFloat(alert.daily_demand),
            suggestedAction: alert.suggested_action,
            severity: alert.severity,
            status: alert.status,
        }));
    }

    /**
     * Acknowledge alert
     */
    static async acknowledgeAlert(params: {
        alertId: string;
        userId: string;
    }): Promise<void> {
        const supabase = await createClient();

        const { error } = await supabase
            .from('stockout_alerts')
            .update({
                status: 'acknowledged',
                acknowledged_by: params.userId,
                acknowledged_at: new Date().toISOString(),
            })
            .eq('id', params.alertId);

        if (error) throw error;
    }

    /**
     * Resolve alert (e.g., after purchase order created)
     */
    static async resolveAlert(params: {
        alertId: string;
        userId: string;
    }): Promise<void> {
        const supabase = await createClient();

        const { error } = await supabase
            .from('stockout_alerts')
            .update({
                status: 'resolved',
                acknowledged_by: params.userId,
                resolved_at: new Date().toISOString(),
            })
            .eq('id', params.alertId);

        if (error) throw error;
    }

    /**
     * Dismiss alert
     */
    static async dismissAlert(params: {
        alertId: string;
        userId: string;
    }): Promise<void> {
        const supabase = await createClient();

        const { error } = await supabase
            .from('stockout_alerts')
            .update({
                status: 'dismissed',
                acknowledged_by: params.userId,
                acknowledged_at: new Date().toISOString(),
            })
            .eq('id', params.alertId);

        if (error) throw error;
    }
}
