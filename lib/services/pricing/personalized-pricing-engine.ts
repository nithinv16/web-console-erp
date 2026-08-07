// @ts-nocheck
/**
 * Personalized Pricing Engine
 * 
 * Generates customer-specific pricing recommendations
 */

import { createClient } from '@/lib/supabase/server';
import { CustomerValueAnalyzer } from './customer-value-analyzer';

export interface PersonalizedPricing {
    id: string;
    customerId: string;
    productId?: string;
    categoryId?: string;
    standardPrice: number;
    recommendedPrice: number;
    discountPct: number;
    rationale: string;
    customerClv: number;
    customerSegment: string;
    priceSensitivity: 'low' | 'medium' | 'high';
    winProbability: number;
    marginPct: number;
    recommendationType: 'retention' | 'acquisition' | 'upsell' | 'winback';
}

export class PersonalizedPricingEngine {
    /**
       * Generate personalized pricing recommendation
       */
    static async generateRecommendation(params: {
        organizationId: string;
        customerId: string;
        productId?: string;
        categoryId?: string;
    }): Promise<PersonalizedPricing> {
        const supabase = await createClient();

        // Get customer value
        const customerValue = await CustomerValueAnalyzer.calculateCustomerValue({
            organizationId: params.organizationId,
            customerId: params.customerId,
        });

        // Get standard price
        const standardPrice = await this.getStandardPrice({
            organizationId: params.organizationId,
            productId: params.productId,
            categoryId: params.categoryId,
        });

        // Determine recommendation type
        const recommendationType = this.getRecommendationType(customerValue);

        // Calculate recommended discount based on customer segment and type
        const discountPct = this.calculateRecommendedDiscount({
            segment: customerValue.segment,
            clv: customerValue.clvLifetime,
            churnRisk: customerValue.churnRiskScore,
            recommendationType,
        });

        const recommendedPrice = standardPrice * (1 - discountPct / 100);

        // Determine price sensitivity
        const priceSensitivity = this.determinePriceSensitivity(customerValue);

        // Calculate win probability
        const winProbability = this.calculateWinProbability({
            segment: customerValue.segment,
            discountPct,
            priceSensitivity,
            churnRisk: customerValue.churnRiskScore,
        });

        // Get product cost for margin calculation
        const { data: product } = await supabase
            .from('products')
            .select('cost_price')
            .eq('id', params.productId)
            .single();

        const costPrice = parseFloat(product?.cost_price || 0);
        const marginPct = recommendedPrice > 0 ? ((recommendedPrice - costPrice) / recommendedPrice) * 100 : 0;

        // Generate rationale
        const rationale = this.generateRationale({
            segment: customerValue.segment,
            recommendationType,
            discountPct,
            churnRisk: customerValue.churnRiskLevel,
        });

        // Store recommendation
        const { data, error } = await supabase
            .from('personalized_pricing_recommendations')
            .insert({
                organization_id: params.organizationId,
                customer_id: params.customerId,
                product_id: params.productId,
                category_id: params.categoryId,
                standard_price: standardPrice,
                recommended_price: recommendedPrice,
                discount_pct: discountPct,
                rationale,
                customer_clv: customerValue.clvLifetime,
                customer_segment: customerValue.segment,
                price_sensitivity: priceSensitivity,
                win_probability: winProbability,
                margin_pct: marginPct,
                recommendation_type: recommendationType,
                valid_from: new Date().toISOString().split('T')[0],
                valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            customerId: data.customer_id,
            productId: data.product_id,
            categoryId: data.category_id,
            standardPrice: parseFloat(data.standard_price),
            recommendedPrice: parseFloat(data.recommended_price),
            discountPct: parseFloat(data.discount_pct),
            rationale: data.rationale,
            customerClv: parseFloat(data.customer_clv),
            customerSegment: data.customer_segment,
            priceSensitivity: data.price_sensitivity,
            winProbability: parseFloat(data.win_probability),
            marginPct: parseFloat(data.margin_pct),
            recommendationType: data.recommendation_type,
        };
    }

    /**
     * Get standard price for product or category average
     */
    private static async getStandardPrice(params: {
        organizationId: string;
        productId?: string;
        categoryId?: string;
    }): Promise<number> {
        const supabase = await createClient();

        if (params.productId) {
            const { data: product } = await supabase
                .from('products')
                .select('selling_price')
                .eq('id', params.productId)
                .single();

            return parseFloat(product?.selling_price || 0);
        }

        if (params.categoryId) {
            const { data: products } = await supabase
                .from('products')
                .select('selling_price')
                .eq('category_id', params.categoryId)
                .eq('organization_id', params.organizationId);

            if (!products || products.length === 0) return 0;

            const avgPrice = products.reduce((sum, p) => sum + parseFloat(p.selling_price), 0) / products.length;
            return avgPrice;
        }

        return 0;
    }

    /**
     * Get recommendation type based on customer status
     */
    private static getRecommendationType(customerValue: any): 'retention' | 'acquisition' | 'upsell' | 'winback' {
        // Winback: High churn risk, high value
        if (customerValue.churnRiskLevel === 'high' && ['platinum', 'gold'].includes(customerValue.segment)) {
            return 'winback';
        }

        // Retention: Medium churn risk, any value
        if (customerValue.churnRiskLevel === 'medium') {
            return 'retention';
        }

        // Upsell: Low churn risk, high value, frequent buyer
        if (customerValue.churnRiskLevel === 'low' && customerValue.purchaseFrequency > 2) {
            return 'upsell';
        }

        // Acquisition: New or dormant customers
        if (customerValue.segment === 'dormant' || customerValue.totalOrders < 3) {
            return 'acquisition';
        }

        return 'retention';
    }

    /**
     * Calculate recommended discount percentage
     */
    private static calculateRecommendedDiscount(params: {
        segment: string;
        clv: number;
        churnRisk: number;
        recommendationType: string;
    }): number {
        let baseDiscount = 0;

        // Base discount by segment
        switch (params.segment) {
            case 'platinum':
                baseDiscount = 15; // 15% for top tier
                break;
            case 'gold':
                baseDiscount = 10; // 10% for gold
                break;
            case 'silver':
                baseDiscount = 7; // 7% for silver
                break;
            case 'bronze':
                baseDiscount = 5; // 5% for bronze
                break;
            default:
                baseDiscount = 3; // 3% for others
        }

        // Adjust based on recommendation type
        if (params.recommendationType === 'winback') {
            baseDiscount += 10; // Extra 10% for winback
        } else if (params.recommendationType === 'acquisition') {
            baseDiscount += 5; // Extra 5% for acquisition
        } else if (params.recommendationType === 'upsell') {
            baseDiscount -= 2; // Reduce 2% for upsell (less price sensitive)
        }

        // Adjust based on churn risk
        if (params.churnRisk > 70) {
            baseDiscount += 5; // Extra 5% for high churn risk
        }

        return Math.max(0, Math.min(30, baseDiscount)); // Cap at 30%
    }

    /**
     * Determine price sensitivity
     */
    private static determinePriceSensitivity(customerValue: any): 'low' | 'medium' | 'high' {
        // High-value, frequent buyers are typically less price-sensitive
        if (['platinum', 'gold'].includes(customerValue.segment) && customerValue.purchaseFrequency > 3) {
            return 'low';
        }

        // Bronze/dormant customers are price-sensitive
        if (['bronze', 'dormant'].includes(customerValue.segment)) {
            return 'high';
        }

        return 'medium';
    }

    /**
     * Calculate win probability
     */
    private static calculateWinProbability(params: {
        segment: string;
        discountPct: number;
        priceSensitivity: string;
        churnRisk: number;
    }): number {
        let baseProbability = 50; // Start at 50%

        // Segment factor
        const segmentBonus: Record<string, number> = {
            platinum: 30,
            gold: 20,
            silver: 10,
            bronze: 5,
            dormant: 0,
        };
        baseProbability += segmentBonus[params.segment] || 0;

        // Discount factor
        baseProbability += params.discountPct * 2; // Each % discount adds 2% probability

        // Price sensitivity factor
        if (params.priceSensitivity === 'high') {
            baseProbability += 10; // Higher discount appeal
        } else if (params.priceSensitivity === 'low') {
            baseProbability -= 5; // Less discount-driven
        }

        // Churn risk factor (inverse)
        baseProbability -= params.churnRisk / 4; // High churn risk reduces probability

        return Math.max(0, Math.min(100, baseProbability)); // Clamp to 0-100
    }

    /**
     * Generate rationale for recommendation
     */
    private static generateRationale(params: {
        segment: string;
        recommendationType: string;
        discountPct: number;
        churnRisk: string;
    }): string {
        const segments: Record<string, string> = {
            platinum: 'top-tier',
            gold: 'high-value',
            silver: 'mid-value',
            bronze: 'emerging',
            dormant: 'inactive',
        };

        const segmentLabel = segments[params.segment] || 'standard';

        let rationale = `${segmentLabel.charAt(0).toUpperCase() + segmentLabel.slice(1)} customer with ${params.discountPct.toFixed(1)}% personalized discount. `;

        switch (params.recommendationType) {
            case 'winback':
                rationale += `High churn risk detected - aggressive pricing to retain valuable customer.`;
                break;
            case 'retention':
                rationale += `Competitive pricing to ensure continued loyalty.`;
                break;
            case 'upsell':
                rationale += `Opportunity to increase basket size with favorable pricing.`;
                break;
            case 'acquisition':
                rationale += `Attractive introductory pricing to build relationship.`;
                break;
        }

        return rationale;
    }

    /**
     * Get recommendations for customer
     */
    static async getCustomerRecommendations(params: {
        organizationId: string;
        customerId: string;
    }): Promise<PersonalizedPricing[]> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('personalized_pricing_recommendations')
            .select('*')
            .eq('organization_id', params.organizationId)
            .eq('customer_id', params.customerId)
            .gte('valid_until', new Date().toISOString().split('T')[0])
            .order('created_at', { ascending: false });

        if (error || !data) return [];

        return data.map(rec => ({
            id: rec.id,
            customerId: rec.customer_id,
            productId: rec.product_id,
            categoryId: rec.category_id,
            standardPrice: parseFloat(rec.standard_price),
            recommendedPrice: parseFloat(rec.recommended_price),
            discountPct: parseFloat(rec.discount_pct),
            rationale: rec.rationale,
            customerClv: parseFloat(rec.customer_clv),
            customerSegment: rec.customer_segment,
            priceSensitivity: rec.price_sensitivity,
            winProbability: parseFloat(rec.win_probability),
            marginPct: parseFloat(rec.margin_pct),
            recommendationType: rec.recommendation_type,
        }));
    }
}
