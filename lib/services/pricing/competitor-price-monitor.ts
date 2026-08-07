// @ts-nocheck
/**
 * Competitor Price Monitor
 * 
 * Monitors competitor pricing through manual entry and automated scraping
 */

import { createClient } from '@/lib/supabase/server';

export interface CompetitorPrice {
    id: string;
    competitorName: string;
    productName: string;
    ourPrice: number;
    competitorPrice: number;
    priceDifference: number;
    priceDifferencePct: number;
    dataSource: 'manual' | 'web_scraping' | 'api' | 'customer_report';
    priceDate: Date;
    verified: boolean;
}

export interface PriceAlert {
    competitorName: string;
    productName: string;
    priceDrop: number;
    priceDiffPct: number;
    recommendation: string;
}

export class CompetitorPriceMonitor {
    /**
     * Add competitor price (manual entry)
     */
    static async addCompetitorPrice(params: {
        organizationId: string;
        competitorName: string;
        productId?: string;
        productName: string;
        competitorPrice: number;
        dataSource?: 'manual' | 'customer_report';
        sourceUrl?: string;
    }): Promise<CompetitorPrice> {
        const supabase = await createClient();

        // Get our price
        let ourPrice = 0;
        if (params.productId) {
            const { data: product } = await supabase
                .from('products')
                .select('selling_price')
                .eq('id', params.productId)
                .single();

            ourPrice = parseFloat(product?.selling_price || 0);
        }

        const priceDifference = ourPrice - params.competitorPrice;
        const priceDifferencePct = ourPrice > 0 ? (priceDifference / ourPrice) * 100 : 0;

        const { data, error } = await supabase
            .from('competitor_pricing')
            .insert({
                organization_id: params.organizationId,
                competitor_name: params.competitorName,
                product_id: params.productId,
                product_name: params.productName,
                our_price: ourPrice,
                competitor_price: params.competitorPrice,
                price_difference: priceDifference,
                price_difference_pct: priceDifferencePct,
                data_source: params.dataSource || 'manual',
                source_url: params.sourceUrl,
                price_date: new Date().toISOString().split('T')[0],
                verified: params.dataSource === 'manual', // Auto-verify manual entries
            })
            .select()
            .single();

        if (error) throw error;

        // Check if price alert is needed
        await this.checkPriceAlert({
            organizationId: params.organizationId,
            competitorName: params.competitorName,
            productName: params.productName,
            priceDifferencePct,
        });

        return {
            id: data.id,
            competitorName: data.competitor_name,
            productName: data.product_name,
            ourPrice: parseFloat(data.our_price || 0),
            competitorPrice: parseFloat(data.competitor_price),
            priceDifference: parseFloat(data.price_difference),
            priceDifferencePct: parseFloat(data.price_difference_pct),
            dataSource: data.data_source,
            priceDate: new Date(data.price_date),
            verified: data.verified,
        };
    }

    /**
     * Setup automated scraping for competitor
     */
    static async setupCompetitorScraping(params: {
        organizationId: string;
        competitorName: string;
        websiteUrl: string;
        priceSelector: string;
        productNameSelector?: string;
        updateFrequency?: 'hourly' | 'daily' | 'weekly';
    }): Promise<string> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('competitor_scraping_configs')
            .insert({
                organization_id: params.organizationId,
                competitor_name: params.competitorName,
                website_url: params.websiteUrl,
                scraping_method: 'css_selector',
                price_selector: params.priceSelector,
                product_name_selector: params.productNameSelector,
                update_frequency: params.updateFrequency || 'daily',
                is_active: true,
            })
            .select()
            .single();

        if (error) throw error;

        return data.id;
    }

    /**
     * Scrape competitor prices (would be called by background job)
     */
    static async scrapeCompetitorPrices(scrapingConfigId: string): Promise<number> {
        const supabase = await createClient();

        // Get scraping config
        const { data: config } = await supabase
            .from('competitor_scraping_configs')
            .select('*')
            .eq('id', scrapingConfigId)
            .single();

        if (!config || !config.is_active) return 0;

        try {
            // TODO: Implement actual web scraping
            // This would use Puppeteer, Cheerio, or similar library
            // For now, return placeholder

            // Update last scraped timestamp
            await supabase
                .from('competitor_scraping_configs')
                .update({
                    last_scraped_at: new Date().toISOString(),
                    last_scrape_status: 'success',
                    error_count: 0,
                })
                .eq('id', scrapingConfigId);

            return 0; // Number of prices scraped
        } catch (error: any) {
            // Log error
            await supabase
                .from('competitor_scraping_configs')
                .update({
                    last_scrape_status: 'failed',
                    error_count: (config.error_count || 0) + 1,
                })
                .eq('id', scrapingConfigId);

            throw error;
        }
    }

    /**
     * Get competitor prices for organization
     */
    static async getCompetitorPrices(params: {
        organizationId: string;
        productId?: string;
        competitorName?: string;
        daysBack?: number;
    }): Promise<CompetitorPrice[]> {
        const supabase = await createClient();

        let query = supabase
            .from('competitor_pricing')
            .select('*')
            .eq('organization_id', params.organizationId);

        if (params.productId) {
            query = query.eq('product_id', params.productId);
        }

        if (params.competitorName) {
            query = query.eq('competitor_name', params.competitorName);
        }

        if (params.daysBack) {
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - params.daysBack);
            query = query.gte('price_date', cutoffDate.toISOString().split('T')[0]);
        }

        const { data, error } = await query.order('price_date', { ascending: false });

        if (error || !data) return [];

        return data.map(price => ({
            id: price.id,
            competitorName: price.competitor_name,
            productName: price.product_name,
            ourPrice: parseFloat(price.our_price || 0),
            competitorPrice: parseFloat(price.competitor_price),
            priceDifference: parseFloat(price.price_difference),
            priceDifferencePct: parseFloat(price.price_difference_pct),
            dataSource: price.data_source,
            priceDate: new Date(price.price_date),
            verified: price.verified,
        }));
    }

    /**
     * Get price positioning summary
     */
    static async getPricePositioningSummary(organizationId: string): Promise<{
        totalProducts: number;
        pricedLower: number;
        pricedHigher: number;
        pricedSimilar: number;
        avgPriceDifferencePct: number;
    }> {
        const supabase = await createClient();

        const { data: prices } = await supabase
            .from('competitor_pricing')
            .select('price_difference_pct')
            .eq('organization_id', organizationId)
            .order('price_date', { ascending: false })
            .limit(100);

        if (!prices || prices.length === 0) {
            return {
                totalProducts: 0,
                pricedLower: 0,
                pricedHigher: 0,
                pricedSimilar: 0,
                avgPriceDifferencePct: 0,
            };
        }

        const totalProducts = prices.length;
        const pricedLower = prices.filter(p => parseFloat(p.price_difference_pct) < -5).length;
        const pricedHigher = prices.filter(p => parseFloat(p.price_difference_pct) > 5).length;
        const pricedSimilar = totalProducts - pricedLower - pricedHigher;

        const avgPriceDifferencePct =
            prices.reduce((sum, p) => sum + parseFloat(p.price_difference_pct), 0) / totalProducts;

        return {
            totalProducts,
            pricedLower,
            pricedHigher,
            pricedSimilar,
            avgPriceDifferencePct,
        };
    }

    /**
     * Check if price alert is needed
     */
    private static async checkPriceAlert(params: {
        organizationId: string;
        competitorName: string;
        productName: string;
        priceDifferencePct: number;
    }): Promise<void> {
        // Alert if competitor is 10%+ cheaper
        if (params.priceDifferencePct > 10) {
            // TODO: Send notification
            console.log(`PRICE ALERT: ${params.competitorName} is 10%+ cheaper on ${params.productName}`);
        }

        // Alert if competitor is 20%+ more expensive (opportunity to increase price)
        if (params.priceDifferencePct < -20) {
            console.log(`PRICE OPPORTUNITY: We are 20%+ cheaper than ${params.competitorName} on ${params.productName}`);
        }
    }

    /**
     * Get pricing recommendations based on competitor data
     */
    static async getPricingRecommendations(organizationId: string): Promise<PriceAlert[]> {
        const prices = await this.getCompetitorPrices({
            organizationId,
            daysBack: 30,
        });

        const alerts: PriceAlert[] = [];

        // Group by product
        const productMap = new Map<string, CompetitorPrice[]>();
        prices.forEach(price => {
            const key = price.productName;
            if (!productMap.has(key)) {
                productMap.set(key, []);
            }
            productMap.get(key)!.push(price);
        });

        // Analyze each product
        productMap.forEach((productPrices, productName) => {
            const avgCompetitorPrice =
                productPrices.reduce((sum, p) => sum + p.competitorPrice, 0) / productPrices.length;

            const ourPrice = productPrices[0].ourPrice;
            const priceDiff = ourPrice - avgCompetitorPrice;
            const priceDiffPct = ourPrice > 0 ? (priceDiff / ourPrice) * 100 : 0;

            if (priceDiffPct > 10) {
                alerts.push({
                    competitorName: 'Average Competitors',
                    productName,
                    priceDrop: priceDiff,
                    priceDiffPct,
                    recommendation: `Consider reducing price by ${Math.round(priceDiffPct / 2)}% to remain competitive`,
                });
            } else if (priceDiffPct < -15) {
                alerts.push({
                    competitorName: 'Average Competitors',
                    productName,
                    priceDrop: priceDiff,
                    priceDiffPct,
                    recommendation: `Opportunity to increase price by ${Math.round(Math.abs(priceDiffPct) / 2)}% while remaining competitive`,
                });
            }
        });

        return alerts;
    }
}
