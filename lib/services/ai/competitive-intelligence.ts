// @ts-nocheck
/**
 * Competitive Intelligence Service
 * 
 * Provides market analysis, trend identification, and competitive benchmarking
 * for Indian MSMEs to identify opportunities and stay competitive.
 * 
 * Requirements: 14.1, 14.2, 14.3, 14.4, 14.5
 */

import { RuleBasedAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface MarketInsight {
  type: 'emerging_category' | 'declining_segment' | 'pricing_trend' | 'opportunity' | 'geographic_expansion';
  title: string;
  description: string;
  impact: number; // Potential revenue impact in INR
  confidence: number; // 0-100
  actionable: boolean;
  recommendedAction?: string;
  data?: Record<string, any>;
  createdAt: Date;
}

export interface TrendAnalysis {
  category: string;
  trend: 'emerging' | 'growing' | 'stable' | 'declining';
  growthRate: number; // Percentage
  currentVolume: number;
  projectedVolume: number;
  timeframe: string;
  confidence: number;
  factors: string[];
}

export interface BenchmarkData {
  metric: string;
  yourValue: number;
  industryAverage: number;
  topPerformers: number;
  percentile: number; // Your percentile ranking (0-100)
  gap: number; // Difference from industry average
  recommendation: string;
}

export interface CustomerSegment {
  segmentName: string;
  size: number;
  growthRate: number;
  averageOrderValue: number;
  profitability: number;
  penetration: number; // Your current penetration %
  opportunity: number; // Potential revenue
}

export interface PricingTrend {
  productCategory: string;
  averagePrice: number;
  priceRange: { min: number; max: number };
  trend: 'increasing' | 'decreasing' | 'stable';
  changePercentage: number;
  competitorCount: number;
  yourPosition: 'below_market' | 'at_market' | 'above_market';
}

export interface GeographicOpportunity {
  region: string;
  state: string;
  city?: string;
  marketSize: number;
  competition: 'low' | 'medium' | 'high';
  yourPresence: number; // Current sales in this region
  opportunity: number; // Potential additional revenue
  barriers: string[];
  recommendations: string[];
}

export interface SalesHistory {
  date: Date;
  productId: string;
  productName: string;
  category: string;
  quantity: number;
  revenue: number;
  profit: number;
  customerId?: string;
  region?: string;
}

interface CategoryPerformance {
  category: string;
  totalRevenue: number;
  totalQuantity: number;
  growthRate: number;
  profitMargin: number;
  transactionCount: number;
}

// ============================================================================
// Competitive Intelligence Service
// ============================================================================

export class CompetitiveIntelligence extends RuleBasedAIService {
  private readonly GROWTH_THRESHOLD_EMERGING = 0.30; // 30% growth = emerging
  private readonly GROWTH_THRESHOLD_DECLINING = -0.10; // -10% growth = declining
  private readonly MIN_DATA_POINTS = 30; // Minimum days of data for analysis

  constructor() {
    super({
      serviceName: 'competitive-intelligence',
      enableLogging: true,
      enableMonitoring: true,
      fallbackEnabled: true
    });
  }

  // Implement required abstract method from BaseAIService
  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    // This service uses direct method calls, not the predict() pattern
    // Return a default implementation
    return {
      prediction: null,
      confidence: 0,
      metadata: { message: 'Use specific methods like identifyEmergingTrends()' }
    };
  }

  // Helper method for error handling
  protected handleError<T>(error: unknown, operation: string, defaultValue: T): T {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[CompetitiveIntelligence] ${operation} failed:`, errorMessage);
    
    // Log error if logging is enabled
    if (this.config.enableLogging) {
      this.logOperation({
        serviceName: this.config.serviceName,
        operation,
        status: 'error',
        executionTimeMs: 0,
        errorMessage
      }).catch(console.error);
    }
    
    return defaultValue;
  }

  // Helper method for info logging
  protected logInfo(message: string, data?: Record<string, any>): void {
    if (this.config.enableLogging) {
      console.log(`[CompetitiveIntelligence] ${message}`, data || '');
    }
  }

  // ==========================================================================
  // Trend Analysis (Subtask 15.1)
  // ==========================================================================

  /**
   * Identify emerging and declining product categories
   * Requirement 14.1, 14.2
   */
  async identifyEmergingTrends(
    salesData: SalesHistory[],
    timeframe: 'monthly' | 'quarterly' | 'yearly' = 'monthly'
  ): Promise<TrendAnalysis[]> {
    try {
      this.logInfo('Identifying emerging trends', { dataPoints: salesData.length, timeframe });

      if (salesData.length < this.MIN_DATA_POINTS) {
        throw new Error(`Insufficient data for trend analysis. Need at least ${this.MIN_DATA_POINTS} days of data.`);
      }

      // Group sales by category and time period
      const categoryPerformance = this.aggregateSalesByCategory(salesData, timeframe);

      // Calculate growth rates
      const trends: TrendAnalysis[] = [];
      for (const [category, performance] of Object.entries(categoryPerformance)) {
        const trend = this.analyzeCategoryTrend(category, performance, timeframe);
        if (trend) {
          trends.push(trend);
        }
      }

      // Sort by growth rate (highest first)
      trends.sort((a, b) => b.growthRate - a.growthRate);

      this.logInfo('Trend analysis complete', { trendsFound: trends.length });
      return trends;
    } catch (error) {
      return this.handleError(error, 'identifyEmergingTrends', []);
    }
  }

  /**
   * Detect growth patterns in sales data
   * Requirement 14.2
   */
  async detectGrowthPatterns(salesData: SalesHistory[]): Promise<MarketInsight[]> {
    try {
      this.logInfo('Detecting growth patterns', { dataPoints: salesData.length });

      const insights: MarketInsight[] = [];
      const trends = await this.identifyEmergingTrends(salesData);

      // Identify emerging categories (high growth)
      const emergingCategories = trends.filter(
        t => t.growthRate >= this.GROWTH_THRESHOLD_EMERGING
      );

      for (const trend of emergingCategories) {
        insights.push({
          type: 'emerging_category',
          title: `${trend.category} is Growing Rapidly`,
          description: `${trend.category} has grown by ${(trend.growthRate * 100).toFixed(1)}% in the last ${trend.timeframe}. This represents a strong market opportunity.`,
          impact: trend.projectedVolume - trend.currentVolume,
          confidence: trend.confidence,
          actionable: true,
          recommendedAction: `Increase inventory for ${trend.category} products. Consider expanding product range in this category.`,
          data: { trend },
          createdAt: new Date()
        });
      }

      // Identify declining segments (negative growth)
      const decliningCategories = trends.filter(
        t => t.growthRate <= this.GROWTH_THRESHOLD_DECLINING
      );

      for (const trend of decliningCategories) {
        insights.push({
          type: 'declining_segment',
          title: `${trend.category} Sales Declining`,
          description: `${trend.category} has declined by ${Math.abs(trend.growthRate * 100).toFixed(1)}% in the last ${trend.timeframe}. Consider adjusting strategy.`,
          impact: trend.currentVolume - trend.projectedVolume,
          confidence: trend.confidence,
          actionable: true,
          recommendedAction: `Review pricing and promotions for ${trend.category}. Consider clearance sales or discontinuing slow-moving items.`,
          data: { trend },
          createdAt: new Date()
        });
      }

      this.logInfo('Growth pattern detection complete', { insightsGenerated: insights.length });
      return insights;
    } catch (error) {
      return this.handleError(error, 'detectGrowthPatterns', []);
    }
  }

  /**
   * Generate actionable opportunity insights
   * Requirement 14.1, 14.2
   */
  async generateOpportunityInsights(
    salesData: SalesHistory[],
    businessType: string,
    region: string
  ): Promise<MarketInsight[]> {
    try {
      this.logInfo('Generating opportunity insights', { businessType, region });

      const insights: MarketInsight[] = [];

      // Get growth patterns
      const growthInsights = await this.detectGrowthPatterns(salesData);
      insights.push(...growthInsights);

      // Identify cross-selling opportunities
      const crossSellOpportunities = this.identifyCrossSellOpportunities(salesData);
      insights.push(...crossSellOpportunities);

      // Identify seasonal opportunities
      const seasonalOpportunities = this.identifySeasonalOpportunities(salesData);
      insights.push(...seasonalOpportunities);

      // Sort by impact (highest first)
      insights.sort((a, b) => b.impact - a.impact);

      this.logInfo('Opportunity insights generated', { totalInsights: insights.length });
      return insights;
    } catch (error) {
      return this.handleError(error, 'generateOpportunityInsights', []);
    }
  }

  // ==========================================================================
  // Benchmarking System (Subtask 15.2)
  // ==========================================================================

  /**
   * Compare performance against industry averages
   * Requirement 14.3
   */
  async benchmarkPerformance(
    businessType: string,
    region: string,
    yourMetrics: Record<string, number>
  ): Promise<BenchmarkData[]> {
    try {
      this.logInfo('Benchmarking performance', { businessType, region });

      // Get industry benchmarks (in production, this would come from a database)
      const industryBenchmarks = this.getIndustryBenchmarks(businessType, region);

      const benchmarks: BenchmarkData[] = [];

      for (const [metric, yourValue] of Object.entries(yourMetrics)) {
        const industryData = industryBenchmarks[metric];
        if (!industryData) continue;

        const gap = yourValue - industryData.average;
        const percentile = this.calculatePercentile(yourValue, industryData);

        benchmarks.push({
          metric,
          yourValue,
          industryAverage: industryData.average,
          topPerformers: industryData.topPerformers,
          percentile,
          gap,
          recommendation: this.generateBenchmarkRecommendation(
            metric,
            yourValue,
            industryData,
            percentile
          )
        });
      }

      this.logInfo('Benchmarking complete', { metricsCompared: benchmarks.length });
      return benchmarks;
    } catch (error) {
      return this.handleError(error, 'benchmarkPerformance', []);
    }
  }

  /**
   * Show percentile rankings
   * Requirement 14.3
   */
  async getPercentileRankings(
    businessType: string,
    region: string,
    yourMetrics: Record<string, number>
  ): Promise<{ metric: string; percentile: number; ranking: string }[]> {
    try {
      const benchmarks = await this.benchmarkPerformance(businessType, region, yourMetrics);

      return benchmarks.map(b => ({
        metric: b.metric,
        percentile: b.percentile,
        ranking: this.getPercentileLabel(b.percentile)
      }));
    } catch (error) {
      return this.handleError(error, 'getPercentileRankings', []);
    }
  }

  /**
   * Identify performance gaps
   * Requirement 14.3
   */
  async identifyPerformanceGaps(
    businessType: string,
    region: string,
    yourMetrics: Record<string, number>
  ): Promise<MarketInsight[]> {
    try {
      this.logInfo('Identifying performance gaps', { businessType, region });

      const benchmarks = await this.benchmarkPerformance(businessType, region, yourMetrics);
      const insights: MarketInsight[] = [];

      // Identify significant gaps (below 40th percentile)
      const significantGaps = benchmarks.filter(b => b.percentile < 40);

      for (const gap of significantGaps) {
        const improvementPotential = gap.industryAverage - gap.yourValue;

        insights.push({
          type: 'opportunity',
          title: `Improve ${this.formatMetricName(gap.metric)}`,
          description: `Your ${this.formatMetricName(gap.metric)} is at ${gap.percentile.toFixed(0)}th percentile. Industry average is ${gap.industryAverage.toFixed(2)}.`,
          impact: improvementPotential * 1000, // Rough estimate of revenue impact
          confidence: 75,
          actionable: true,
          recommendedAction: gap.recommendation,
          data: { benchmark: gap },
          createdAt: new Date()
        });
      }

      this.logInfo('Performance gaps identified', { gapsFound: insights.length });
      return insights;
    } catch (error) {
      return this.handleError(error, 'identifyPerformanceGaps', []);
    }
  }

  // ==========================================================================
  // Market Opportunity Identifier (Subtask 15.3)
  // ==========================================================================

  /**
   * Analyze underserved customer segments
   * Requirement 14.4
   */
  async identifyUnderservedSegments(
    salesData: SalesHistory[],
    region: string
  ): Promise<CustomerSegment[]> {
    try {
      this.logInfo('Identifying underserved segments', { region });

      // Analyze customer distribution by segment
      const segments = this.analyzeCustomerSegments(salesData);

      // Calculate market potential for each segment
      const underservedSegments: CustomerSegment[] = [];

      for (const segment of segments) {
        // Segment is underserved if penetration < 30%
        if (segment.penetration < 30 && segment.growthRate > 0) {
          underservedSegments.push(segment);
        }
      }

      // Sort by opportunity (highest first)
      underservedSegments.sort((a, b) => b.opportunity - a.opportunity);

      this.logInfo('Underserved segments identified', { count: underservedSegments.length });
      return underservedSegments;
    } catch (error) {
      return this.handleError(error, 'identifyUnderservedSegments', []);
    }
  }

  /**
   * Identify geographic expansion opportunities
   * Requirement 14.5
   */
  async identifyGeographicOpportunities(
    salesData: SalesHistory[],
    currentRegions: string[]
  ): Promise<GeographicOpportunity[]> {
    try {
      this.logInfo('Identifying geographic opportunities', { currentRegions });

      // Analyze current regional performance
      const regionalPerformance = this.analyzeRegionalPerformance(salesData);

      // Identify potential expansion regions
      const opportunities: GeographicOpportunity[] = [];

      // Indian states with market potential
      const potentialRegions = this.getIndianMarketRegions();

      for (const region of potentialRegions) {
        if (currentRegions.includes(region.state)) continue;

        const opportunity = this.evaluateRegionalOpportunity(
          region,
          regionalPerformance
        );

        if (opportunity.opportunity > 0) {
          opportunities.push(opportunity);
        }
      }

      // Sort by opportunity (highest first)
      opportunities.sort((a, b) => b.opportunity - a.opportunity);

      this.logInfo('Geographic opportunities identified', { count: opportunities.length });
      return opportunities;
    } catch (error) {
      return this.handleError(error, 'identifyGeographicOpportunities', []);
    }
  }

  /**
   * Suggest new product categories
   * Requirement 14.4, 14.5
   */
  async suggestNewProductCategories(
    salesData: SalesHistory[],
    businessType: string
  ): Promise<MarketInsight[]> {
    try {
      this.logInfo('Suggesting new product categories', { businessType });

      const insights: MarketInsight[] = [];

      // Analyze current product mix
      const currentCategories = new Set(salesData.map(s => s.category));

      // Get complementary categories based on business type
      const complementaryCategories = this.getComplementaryCategories(
        Array.from(currentCategories),
        businessType
      );

      for (const category of complementaryCategories) {
        insights.push({
          type: 'opportunity',
          title: `Expand into ${category.name}`,
          description: category.description,
          impact: category.estimatedRevenue,
          confidence: category.confidence,
          actionable: true,
          recommendedAction: `Research suppliers for ${category.name}. Start with ${category.suggestedProducts.join(', ')}.`,
          data: { category },
          createdAt: new Date()
        });
      }

      this.logInfo('Product category suggestions generated', { count: insights.length });
      return insights;
    } catch (error) {
      return this.handleError(error, 'suggestNewProductCategories', []);
    }
  }

  /**
   * Track competitor pricing trends
   * Requirement 14.1
   */
  async trackCompetitorPricing(
    productCategory: string,
    competitorPrices: { productId: string; price: number; competitor: string }[]
  ): Promise<PricingTrend> {
    try {
      this.logInfo('Tracking competitor pricing', { category: productCategory });

      if (competitorPrices.length === 0) {
        throw new Error('No competitor price data available');
      }

      const prices = competitorPrices.map(cp => cp.price);
      const averagePrice = prices.reduce((sum, p) => sum + p, 0) / prices.length;
      const minPrice = Math.min(...prices);
      const maxPrice = Math.max(...prices);

      // Determine trend (would use historical data in production)
      const trend = this.determinePriceTrend(competitorPrices);

      return {
        productCategory,
        averagePrice,
        priceRange: { min: minPrice, max: maxPrice },
        trend: trend.direction,
        changePercentage: trend.changePercentage,
        competitorCount: new Set(competitorPrices.map(cp => cp.competitor)).size,
        yourPosition: 'at_market' // Would compare with actual prices
      };
    } catch (error) {
      return this.handleError(error, 'trackCompetitorPricing', {
        productCategory,
        averagePrice: 0,
        priceRange: { min: 0, max: 0 },
        trend: 'stable',
        changePercentage: 0,
        competitorCount: 0,
        yourPosition: 'at_market'
      });
    }
  }

  // ==========================================================================
  // Private Helper Methods
  // ==========================================================================

  private aggregateSalesByCategory(
    salesData: SalesHistory[],
    timeframe: 'monthly' | 'quarterly' | 'yearly'
  ): Record<string, CategoryPerformance[]> {
    const categoryData: Record<string, SalesHistory[]> = {};

    // Group by category
    for (const sale of salesData) {
      if (!categoryData[sale.category]) {
        categoryData[sale.category] = [];
      }
      categoryData[sale.category].push(sale);
    }

    // Aggregate by time period
    const aggregated: Record<string, CategoryPerformance[]> = {};

    for (const [category, sales] of Object.entries(categoryData)) {
      aggregated[category] = this.aggregateByTimePeriod(sales, timeframe);
    }

    return aggregated;
  }

  private aggregateByTimePeriod(
    sales: SalesHistory[],
    timeframe: 'monthly' | 'quarterly' | 'yearly'
  ): CategoryPerformance[] {
    const periods: Record<string, SalesHistory[]> = {};

    for (const sale of sales) {
      const periodKey = this.getPeriodKey(sale.date, timeframe);
      if (!periods[periodKey]) {
        periods[periodKey] = [];
      }
      periods[periodKey].push(sale);
    }

    return Object.entries(periods).map(([period, periodSales]) => {
      const totalRevenue = periodSales.reduce((sum, s) => sum + s.revenue, 0);
      const totalQuantity = periodSales.reduce((sum, s) => sum + s.quantity, 0);
      const totalProfit = periodSales.reduce((sum, s) => sum + s.profit, 0);

      return {
        category: periodSales[0].category,
        totalRevenue,
        totalQuantity,
        growthRate: 0, // Calculated later
        profitMargin: totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0,
        transactionCount: periodSales.length
      };
    });
  }

  private getPeriodKey(date: Date, timeframe: 'monthly' | 'quarterly' | 'yearly'): string {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;

    switch (timeframe) {
      case 'monthly':
        return `${year}-${month.toString().padStart(2, '0')}`;
      case 'quarterly':
        const quarter = Math.ceil(month / 3);
        return `${year}-Q${quarter}`;
      case 'yearly':
        return `${year}`;
    }
  }

  private analyzeCategoryTrend(
    category: string,
    performance: CategoryPerformance[],
    timeframe: string
  ): TrendAnalysis | null {
    if (performance.length < 2) return null;

    // Sort by time (oldest first)
    performance.sort((a, b) => a.totalRevenue - b.totalRevenue);

    // Calculate growth rate
    const oldestPeriod = performance[0];
    const latestPeriod = performance[performance.length - 1];
    const growthRate = (latestPeriod.totalRevenue - oldestPeriod.totalRevenue) / oldestPeriod.totalRevenue;

    // Determine trend
    let trend: 'emerging' | 'growing' | 'stable' | 'declining';
    if (growthRate >= this.GROWTH_THRESHOLD_EMERGING) {
      trend = 'emerging';
    } else if (growthRate > 0.10) {
      trend = 'growing';
    } else if (growthRate >= this.GROWTH_THRESHOLD_DECLINING) {
      trend = 'stable';
    } else {
      trend = 'declining';
    }

    // Project future volume
    const projectedVolume = latestPeriod.totalRevenue * (1 + growthRate);

    // Calculate confidence based on data consistency
    const confidence = this.calculateTrendConfidence(performance);

    // Identify contributing factors
    const factors = this.identifyTrendFactors(category, performance, growthRate);

    return {
      category,
      trend,
      growthRate,
      currentVolume: latestPeriod.totalRevenue,
      projectedVolume,
      timeframe,
      confidence,
      factors
    };
  }

  private calculateTrendConfidence(performance: CategoryPerformance[]): number {
    // Simple confidence calculation based on data points and consistency
    const dataPointScore = Math.min(performance.length / 12, 1) * 50; // Max 50 points for 12+ periods

    // Calculate variance in growth rates
    const growthRates: number[] = [];
    for (let i = 1; i < performance.length; i++) {
      const rate = (performance[i].totalRevenue - performance[i - 1].totalRevenue) / 
                   performance[i - 1].totalRevenue;
      growthRates.push(rate);
    }

    const avgGrowth = growthRates.reduce((sum, r) => sum + r, 0) / growthRates.length;
    const variance = growthRates.reduce((sum, r) => sum + Math.pow(r - avgGrowth, 2), 0) / growthRates.length;
    const consistencyScore = Math.max(0, 50 - variance * 100); // Lower variance = higher confidence

    return Math.min(100, dataPointScore + consistencyScore);
  }

  private identifyTrendFactors(
    category: string,
    performance: CategoryPerformance[],
    growthRate: number
  ): string[] {
    const factors: string[] = [];

    if (growthRate > 0.20) {
      factors.push('Strong market demand');
      factors.push('Successful product positioning');
    } else if (growthRate < -0.10) {
      factors.push('Market saturation');
      factors.push('Increased competition');
    }

    // Check profit margin trends
    const avgMargin = performance.reduce((sum, p) => sum + p.profitMargin, 0) / performance.length;
    if (avgMargin > 25) {
      factors.push('High profit margins');
    } else if (avgMargin < 10) {
      factors.push('Price pressure');
    }

    // Check transaction frequency
    const avgTransactions = performance.reduce((sum, p) => sum + p.transactionCount, 0) / performance.length;
    if (avgTransactions > 100) {
      factors.push('High customer demand');
    }

    return factors;
  }

  private identifyCrossSellOpportunities(salesData: SalesHistory[]): MarketInsight[] {
    const insights: MarketInsight[] = [];

    // Analyze products frequently bought together
    const customerPurchases: Record<string, Set<string>> = {};

    for (const sale of salesData) {
      if (!sale.customerId) continue;

      if (!customerPurchases[sale.customerId]) {
        customerPurchases[sale.customerId] = new Set();
      }
      customerPurchases[sale.customerId].add(sale.category);
    }

    // Find common category combinations
    const combinations: Record<string, number> = {};

    for (const categories of Object.values(customerPurchases)) {
      const categoryArray = Array.from(categories);
      for (let i = 0; i < categoryArray.length; i++) {
        for (let j = i + 1; j < categoryArray.length; j++) {
          const key = [categoryArray[i], categoryArray[j]].sort().join(' + ');
          combinations[key] = (combinations[key] || 0) + 1;
        }
      }
    }

    // Generate insights for top combinations
    const topCombinations = Object.entries(combinations)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    for (const [combo, count] of topCombinations) {
      const [cat1, cat2] = combo.split(' + ');
      insights.push({
        type: 'opportunity',
        title: `Cross-Sell ${cat1} with ${cat2}`,
        description: `${count} customers buy both ${cat1} and ${cat2}. Create bundle offers to increase sales.`,
        impact: count * 500, // Rough estimate
        confidence: 70,
        actionable: true,
        recommendedAction: `Create promotional bundles combining ${cat1} and ${cat2} products.`,
        createdAt: new Date()
      });
    }

    return insights;
  }

  private identifySeasonalOpportunities(salesData: SalesHistory[]): MarketInsight[] {
    const insights: MarketInsight[] = [];

    // Group sales by month
    const monthlyData: Record<number, SalesHistory[]> = {};

    for (const sale of salesData) {
      const month = sale.date.getMonth();
      if (!monthlyData[month]) {
        monthlyData[month] = [];
      }
      monthlyData[month].push(sale);
    }

    // Identify peak months
    const monthlyRevenue: { month: number; revenue: number }[] = [];

    for (const [month, sales] of Object.entries(monthlyData)) {
      const revenue = sales.reduce((sum, s) => sum + s.revenue, 0);
      monthlyRevenue.push({ month: parseInt(month), revenue });
    }

    monthlyRevenue.sort((a, b) => b.revenue - a.revenue);

    // Generate insights for top 2 months
    const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                        'July', 'August', 'September', 'October', 'November', 'December'];

    for (let i = 0; i < Math.min(2, monthlyRevenue.length); i++) {
      const { month, revenue } = monthlyRevenue[i];
      const avgRevenue = monthlyRevenue.reduce((sum, m) => sum + m.revenue, 0) / monthlyRevenue.length;
      const uplift = ((revenue - avgRevenue) / avgRevenue) * 100;

      if (uplift > 20) {
        insights.push({
          type: 'opportunity',
          title: `${monthNames[month]} is Peak Season`,
          description: `Sales in ${monthNames[month]} are ${uplift.toFixed(0)}% higher than average. Plan inventory and promotions accordingly.`,
          impact: revenue - avgRevenue,
          confidence: 80,
          actionable: true,
          recommendedAction: `Stock up 2-3 weeks before ${monthNames[month]}. Plan promotional campaigns.`,
          createdAt: new Date()
        });
      }
    }

    return insights;
  }

  private getIndustryBenchmarks(
    businessType: string,
    region: string
  ): Record<string, { average: number; topPerformers: number; distribution: number[] }> {
    // In production, this would fetch from a database
    // Using sample data for Indian MSME benchmarks

    const benchmarks: Record<string, any> = {
      'gross_margin': {
        average: 25,
        topPerformers: 35,
        distribution: [15, 20, 25, 30, 35, 40]
      },
      'inventory_turnover': {
        average: 6,
        topPerformers: 10,
        distribution: [3, 4, 6, 8, 10, 12]
      },
      'revenue_per_customer': {
        average: 50000,
        topPerformers: 100000,
        distribution: [20000, 35000, 50000, 75000, 100000, 150000]
      },
      'customer_retention_rate': {
        average: 70,
        topPerformers: 85,
        distribution: [50, 60, 70, 75, 85, 90]
      },
      'average_order_value': {
        average: 5000,
        topPerformers: 10000,
        distribution: [2000, 3500, 5000, 7500, 10000, 15000]
      }
    };

    return benchmarks;
  }

  private calculatePercentile(
    value: number,
    industryData: { average: number; topPerformers: number; distribution: number[] }
  ): number {
    const distribution = [...industryData.distribution].sort((a, b) => a - b);

    let percentile = 0;
    for (let i = 0; i < distribution.length; i++) {
      if (value >= distribution[i]) {
        percentile = ((i + 1) / distribution.length) * 100;
      } else {
        break;
      }
    }

    return Math.round(percentile);
  }

  private generateBenchmarkRecommendation(
    metric: string,
    yourValue: number,
    industryData: { average: number; topPerformers: number },
    percentile: number
  ): string {
    if (percentile >= 75) {
      return `Excellent performance! You're in the top 25% for ${this.formatMetricName(metric)}.`;
    } else if (percentile >= 50) {
      return `Good performance. Consider strategies to reach top performers (${industryData.topPerformers}).`;
    } else if (percentile >= 25) {
      return `Below average. Focus on improving ${this.formatMetricName(metric)} to reach industry average (${industryData.average}).`;
    } else {
      return `Significant improvement needed. Analyze successful competitors and implement best practices for ${this.formatMetricName(metric)}.`;
    }
  }

  private getPercentileLabel(percentile: number): string {
    if (percentile >= 90) return 'Top 10%';
    if (percentile >= 75) return 'Top 25%';
    if (percentile >= 50) return 'Above Average';
    if (percentile >= 25) return 'Below Average';
    return 'Bottom 25%';
  }

  private formatMetricName(metric: string): string {
    return metric
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  private analyzeCustomerSegments(salesData: SalesHistory[]): CustomerSegment[] {
    // Simplified segmentation by order value
    const segments = [
      { name: 'Small Retailers', minValue: 0, maxValue: 10000 },
      { name: 'Medium Retailers', minValue: 10000, maxValue: 50000 },
      { name: 'Large Retailers', minValue: 50000, maxValue: 200000 },
      { name: 'Wholesalers', minValue: 200000, maxValue: Infinity }
    ];

    return segments.map(seg => {
      const segmentSales = salesData.filter(
        s => s.revenue >= seg.minValue && s.revenue < seg.maxValue
      );

      const totalRevenue = segmentSales.reduce((sum, s) => sum + s.revenue, 0);
      const avgOrderValue = segmentSales.length > 0 ? totalRevenue / segmentSales.length : 0;

      // Estimate market size and penetration (simplified)
      const estimatedMarketSize = seg.maxValue * 100; // Rough estimate
      const penetration = (totalRevenue / estimatedMarketSize) * 100;

      return {
        segmentName: seg.name,
        size: segmentSales.length,
        growthRate: 0.15, // Would calculate from historical data
        averageOrderValue: avgOrderValue,
        profitability: avgOrderValue * 0.20, // Assume 20% margin
        penetration,
        opportunity: estimatedMarketSize - totalRevenue
      };
    });
  }

  private analyzeRegionalPerformance(
    salesData: SalesHistory[]
  ): Record<string, { revenue: number; customers: number; avgOrderValue: number }> {
    const regional: Record<string, SalesHistory[]> = {};

    for (const sale of salesData) {
      const region = sale.region || 'Unknown';
      if (!regional[region]) {
        regional[region] = [];
      }
      regional[region].push(sale);
    }

    const performance: Record<string, any> = {};

    for (const [region, sales] of Object.entries(regional)) {
      const revenue = sales.reduce((sum, s) => sum + s.revenue, 0);
      const customers = new Set(sales.map(s => s.customerId)).size;
      const avgOrderValue = revenue / sales.length;

      performance[region] = { revenue, customers, avgOrderValue };
    }

    return performance;
  }

  private getIndianMarketRegions(): Array<{
    state: string;
    marketSize: number;
    population: number;
    gdp: number;
  }> {
    // Top Indian states by market potential
    return [
      { state: 'Maharashtra', marketSize: 5000000000, population: 112000000, gdp: 400000000000 },
      { state: 'Tamil Nadu', marketSize: 3000000000, population: 72000000, gdp: 250000000000 },
      { state: 'Karnataka', marketSize: 2500000000, population: 61000000, gdp: 220000000000 },
      { state: 'Gujarat', marketSize: 2200000000, population: 60000000, gdp: 200000000000 },
      { state: 'Uttar Pradesh', marketSize: 4000000000, population: 200000000, gdp: 210000000000 },
      { state: 'West Bengal', marketSize: 2000000000, population: 91000000, gdp: 150000000000 },
      { state: 'Rajasthan', marketSize: 1500000000, population: 68000000, gdp: 120000000000 },
      { state: 'Andhra Pradesh', marketSize: 1800000000, population: 49000000, gdp: 130000000000 },
      { state: 'Telangana', marketSize: 1600000000, population: 35000000, gdp: 110000000000 },
      { state: 'Kerala', marketSize: 1400000000, population: 33000000, gdp: 100000000000 }
    ];
  }

  private evaluateRegionalOpportunity(
    region: { state: string; marketSize: number; population: number; gdp: number },
    currentPerformance: Record<string, any>
  ): GeographicOpportunity {
    // Estimate competition level (simplified)
    const competition: 'low' | 'medium' | 'high' = 
      region.gdp > 200000000000 ? 'high' : 
      region.gdp > 100000000000 ? 'medium' : 'low';

    // Calculate opportunity
    const yourPresence = 0; // New region
    const opportunity = region.marketSize * 0.01; // Assume 1% market capture potential

    // Identify barriers
    const barriers: string[] = [];
    if (competition === 'high') {
      barriers.push('High competition from established players');
    }
    if (region.population > 100000000) {
      barriers.push('Large market requires significant investment');
    }

    // Generate recommendations
    const recommendations: string[] = [
      `Start with major cities in ${region.state}`,
      'Partner with local distributors',
      'Adapt product mix to local preferences'
    ];

    return {
      region: region.state,
      state: region.state,
      marketSize: region.marketSize,
      competition,
      yourPresence,
      opportunity,
      barriers,
      recommendations
    };
  }

  private getComplementaryCategories(
    currentCategories: string[],
    businessType: string
  ): Array<{
    name: string;
    description: string;
    estimatedRevenue: number;
    confidence: number;
    suggestedProducts: string[];
  }> {
    // Complementary categories based on business type
    const complementaryMap: Record<string, any> = {
      'grocery': [
        {
          name: 'Personal Care',
          description: 'Add personal care products like soaps, shampoos, and toiletries',
          estimatedRevenue: 500000,
          confidence: 80,
          suggestedProducts: ['Soaps', 'Shampoos', 'Toothpaste', 'Face Wash']
        },
        {
          name: 'Household Items',
          description: 'Expand into household cleaning and kitchen products',
          estimatedRevenue: 400000,
          confidence: 75,
          suggestedProducts: ['Detergents', 'Dishwash', 'Floor Cleaners', 'Kitchen Utensils']
        }
      ],
      'electronics': [
        {
          name: 'Mobile Accessories',
          description: 'High-margin accessories complement electronics sales',
          estimatedRevenue: 300000,
          confidence: 85,
          suggestedProducts: ['Phone Cases', 'Chargers', 'Earphones', 'Screen Guards']
        },
        {
          name: 'Smart Home Devices',
          description: 'Growing market for IoT and smart home products',
          estimatedRevenue: 600000,
          confidence: 70,
          suggestedProducts: ['Smart Bulbs', 'Smart Plugs', 'Security Cameras', 'Voice Assistants']
        }
      ],
      'clothing': [
        {
          name: 'Footwear',
          description: 'Natural complement to clothing business',
          estimatedRevenue: 700000,
          confidence: 80,
          suggestedProducts: ['Casual Shoes', 'Sandals', 'Sports Shoes', 'Formal Shoes']
        },
        {
          name: 'Accessories',
          description: 'High-margin fashion accessories',
          estimatedRevenue: 400000,
          confidence: 75,
          suggestedProducts: ['Bags', 'Belts', 'Watches', 'Jewelry']
        }
      ]
    };

    // Find matching business type
    const businessTypeKey = Object.keys(complementaryMap).find(key =>
      businessType.toLowerCase().includes(key)
    );

    if (businessTypeKey) {
      return complementaryMap[businessTypeKey].filter(
        (cat: any) => !currentCategories.includes(cat.name)
      );
    }

    // Default suggestions
    return [
      {
        name: 'Seasonal Products',
        description: 'Add seasonal items for festivals and special occasions',
        estimatedRevenue: 300000,
        confidence: 65,
        suggestedProducts: ['Festival Decorations', 'Gift Items', 'Seasonal Foods']
      }
    ];
  }

  private determinePriceTrend(
    competitorPrices: { productId: string; price: number; competitor: string }[]
  ): { direction: 'increasing' | 'decreasing' | 'stable'; changePercentage: number } {
    // In production, would compare with historical data
    // For now, return stable trend
    return {
      direction: 'stable',
      changePercentage: 0
    };
  }
}

// Export singleton instance
export const competitiveIntelligence = new CompetitiveIntelligence();
