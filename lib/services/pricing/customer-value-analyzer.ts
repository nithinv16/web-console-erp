// @ts-nocheck
/**
 * Customer Value Analyzer
 * 
 * Calculates customer lifetime value and performs RFM segmentation
 */

import { createClient } from '@/lib/supabase/server';

export interface CustomerValue {
    id: string;
    customerId: string;
    totalRevenue: number;
    totalOrders: number;
    averageOrderValue: number;
    firstPurchaseDate: Date;
    lastPurchaseDate: Date;
    customerAgeDays: number;
    purchaseFrequency: number;
    recencyDays: number;
    rfmScore: number;
    recencyScore: number;
    frequencyScore: number;
    monetaryScore: number;
    clv12Months: number;
    clvLifetime: number;
    segment: 'platinum' | 'gold' | 'silver' | 'bronze' | 'dormant';
    churnRiskScore: number;
    churnRiskLevel: 'low' | 'medium' | 'high';
}

export class CustomerValueAnalyzer {
    /**
     * Calculate CLV for a customer
     */
    static async calculateCustomerValue(params: {
        organizationId: string;
        customerId: string;
    }): Promise<CustomerValue> {
        const supabase = await createClient();

        // Get customer purchase history
        const { data: invoices } = await supabase
            .from('sales_invoices')
            .select('id, invoice_date, grand_total')
            .eq('organization_id', params.organizationId)
            .eq('customer_id', params.customerId)
            .order('invoice_date');

        if (!invoices || invoices.length === 0) {
            return this.createDormantCustomerValue(params.organizationId, params.customerId);
        }

        // Calculate metrics
        const totalRevenue = invoices.reduce((sum, inv) => sum + parseFloat(inv.grand_total), 0);
        const totalOrders = invoices.length;
        const averageOrderValue = totalRevenue / totalOrders;

        const firstPurchaseDate = new Date(invoices[0].invoice_date);
        const lastPurchaseDate = new Date(invoices[invoices.length - 1].invoice_date);
        const now = new Date();

        const customerAgeDays = Math.floor(
            (now.getTime() - firstPurchaseDate.getTime()) / (1000 * 60 * 60 * 24)
        );

        const recencyDays = Math.floor(
            (now.getTime() - lastPurchaseDate.getTime()) / (1000 * 60 * 60 * 24)
        );

        // Purchase frequency (orders per month)
        const purchaseFrequency = customerAgeDays > 0
            ? (totalOrders / customerAgeDays) * 30
            : 0;

        // RFM Scoring (1-5 scale)
        const recencyScore = this.calculateRecencyScore(recencyDays);
        const frequencyScore = this.calculateFrequencyScore(purchaseFrequency);
        const monetaryScore = this.calculateMonetaryScore(totalRevenue);
        const rfmScore = recencyScore + frequencyScore + monetaryScore;

        // CLV Calculation
        const clv12Months = purchaseFrequency * 12 * averageOrderValue * 0.7; // 70% retention assumption
        const clvLifetime = totalRevenue + (clv12Months * 3); // 3-year projection

        // Segmentation
        const segment = this.assignSegment(rfmScore);

        // Churn risk
        const churnRiskScore = this.calculateChurnRisk(recencyDays, purchaseFrequency);
        const churnRiskLevel = this.getChurnRiskLevel(churnRiskScore);

        // Store in database
        const { data, error } = await supabase
            .from('customer_lifetime_value')
            .upsert({
                organization_id: params.organizationId,
                customer_id: params.customerId,
                total_revenue: totalRevenue,
                total_orders: totalOrders,
                average_order_value: averageOrderValue,
                first_purchase_date: firstPurchaseDate.toISOString().split('T')[0],
                last_purchase_date: lastPurchaseDate.toISOString().split('T')[0],
                customer_age_days: customerAgeDays,
                purchase_frequency: purchaseFrequency, recency_days: recencyDays,
                rfm_score: rfmScore,
                recency_score: recencyScore,
                frequency_score: frequencyScore,
                monetary_score: monetaryScore,
                clv_12_months: clv12Months,
                clv_lifetime: clvLifetime,
                segment,
                churn_risk_score: churnRiskScore,
                churn_risk_level: churnRiskLevel,
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            customerId: data.customer_id,
            totalRevenue,
            totalOrders,
            averageOrderValue,
            firstPurchaseDate,
            lastPurchaseDate,
            customerAgeDays,
            purchaseFrequency,
            recencyDays,
            rfmScore,
            recencyScore,
            frequencyScore,
            monetaryScore,
            clv12Months,
            clvLifetime,
            segment,
            churnRiskScore,
            churnRiskLevel,
        };
    }

    /**
     * Calculate recency score (1-5)
     */
    private static calculateRecencyScore(recencyDays: number): number {
        if (recencyDays <= 30) return 5;
        if (recencyDays <= 60) return 4;
        if (recencyDays <= 90) return 3;
        if (recencyDays <= 180) return 2;
        return 1;
    }

    /**
     * Calculate frequency score (1-5)
     */
    private static calculateFrequencyScore(purchaseFrequency: number): number {
        if (purchaseFrequency >= 4) return 5; // 4+ orders/month
        if (purchaseFrequency >= 2) return 4; // 2-4 orders/month
        if (purchaseFrequency >= 1) return 3; // 1-2 orders/month
        if (purchaseFrequency >= 0.5) return 2; // 0.5-1 orders/month
        return 1;
    }

    /**
     * Calculate monetary score (1-5)
     */
    private static calculateMonetaryScore(totalRevenue: number): number {
        if (totalRevenue >= 1000000) return 5; // 10L+
        if (totalRevenue >= 500000) return 4; // 5-10L
        if (totalRevenue >= 100000) return 3; // 1-5L
        if (totalRevenue >= 50000) return 2; // 50K-1L
        return 1;
    }

    /**
     * Assign customer segment based on RFM score
     */
    private static assignSegment(rfmScore: number): 'platinum' | 'gold' | 'silver' | 'bronze' | 'dormant' {
        if (rfmScore >= 13) return 'platinum'; // 13-15
        if (rfmScore >= 10) return 'gold'; // 10-12
        if (rfmScore >= 7) return 'silver'; // 7-9
        if (rfmScore >= 4) return 'bronze'; // 4-6
        return 'dormant'; // 1-3
    }

    /**
     * Calculate churn risk score (0-100)
     */
    private static calculateChurnRisk(recencyDays: number, purchaseFrequency: number): number {
        // Higher recency = higher risk
        const recencyRisk = Math.min(100, (recencyDays / 180) * 100);

        // Lower frequency = higher risk
        const frequencyRisk = Math.max(0, 100 - (purchaseFrequency * 25));

        // Average the two
        return (recencyRisk + frequencyRisk) / 2;
    }

    /**
     * Get churn risk level
     */
    private static getChurnRiskLevel(score: number): 'low' | 'medium' | 'high' {
        if (score >= 70) return 'high';
        if (score >= 40) return 'medium';
        return 'low';
    }

    /**
     * Create dormant customer value
     */
    private static createDormantCustomerValue(organizationId: string, customerId: string): CustomerValue {
        return {
            id: '',
            customerId,
            totalRevenue: 0,
            totalOrders: 0,
            averageOrderValue: 0,
            firstPurchaseDate: new Date(),
            lastPurchaseDate: new Date(),
            customerAgeDays: 0,
            purchaseFrequency: 0,
            recencyDays: 999,
            rfmScore: 3,
            recencyScore: 1,
            frequencyScore: 1,
            monetaryScore: 1,
            clv12Months: 0,
            clvLifetime: 0,
            segment: 'dormant',
            churnRiskScore: 100,
            churnRiskLevel: 'high',
        };
    }

    /**
     * Calculate CLV for all customers
     */
    static async calculateAllCustomers(organizationId: string): Promise<number> {
        const supabase = await createClient();

        const { data: customers } = await supabase
            .from('customers')
            .select('id')
            .eq('organization_id', organizationId);

        if (!customers) return 0;

        let successCount = 0;

        for (const customer of customers) {
            try {
                await this.calculateCustomerValue({
                    organizationId,
                    customerId: customer.id,
                });
                successCount++;
            } catch (error) {
                console.error(`Failed to calculate CLV for customer ${customer.id}:`, error);
            }
        }

        return successCount;
    }

    /**
     * Get high-value customers
     */
    static async getHighValueCustomers(params: {
        organizationId: string;
        segment?: 'platinum' | 'gold';
        limit?: number;
    }): Promise<CustomerValue[]> {
        const supabase = await createClient();

        let query = supabase
            .from('customer_lifetime_value')
            .select('*')
            .eq('organization_id', params.organizationId);

        if (params.segment) {
            query = query.eq('segment', params.segment);
        } else {
            query = query.in('segment', ['platinum', 'gold']);
        }

        const { data, error } = await query
            .order('clv_lifetime', { ascending: false })
            .limit(params.limit || 50);

        if (error || !data) return [];

        return data.map(this.mapToCustomerValue);
    }

    /**
     * Get customers at churn risk
     */
    static async getChurnRiskCustomers(params: {
        organizationId: string;
        riskLevel?: 'high' | 'medium';
        segment?: string;
    }): Promise<CustomerValue[]> {
        const supabase = await createClient();

        let query = supabase
            .from('customer_lifetime_value')
            .select('*')
            .eq('organization_id', params.organizationId);

        if (params.riskLevel) {
            query = query.eq('churn_risk_level', params.riskLevel);
        }

        if (params.segment) {
            query = query.eq('segment', params.segment);
        }

        const { data, error } = await query
            .order('churn_risk_score', { ascending: false })
            .limit(100);

        if (error || !data) return [];

        return data.map(this.mapToCustomerValue);
    }

    /**
     * Map database record to CustomerValue
     */
    private static mapToCustomerValue(data: any): CustomerValue {
        return {
            id: data.id,
            customerId: data.customer_id,
            totalRevenue: parseFloat(data.total_revenue),
            totalOrders: data.total_orders,
            averageOrderValue: parseFloat(data.average_order_value),
            firstPurchaseDate: new Date(data.first_purchase_date),
            lastPurchaseDate: new Date(data.last_purchase_date),
            customerAgeDays: data.customer_age_days,
            purchaseFrequency: parseFloat(data.purchase_frequency),
            recencyDays: data.recency_days,
            rfmScore: data.rfm_score,
            recencyScore: data.recency_score,
            frequencyScore: data.frequency_score,
            monetaryScore: data.monetary_score,
            clv12Months: parseFloat(data.clv_12_months),
            clvLifetime: parseFloat(data.clv_lifetime),
            segment: data.segment,
            churnRiskScore: parseFloat(data.churn_risk_score),
            churnRiskLevel: data.churn_risk_level,
        };
    }
}
