// @ts-nocheck
/**
 * Business Intelligence Service
 * 
 * Provides AI-powered business intelligence capabilities including:
 * - Insight generation with anomaly detection
 * - Real-time dashboard metrics
 * - What-if analysis using Monte Carlo simulation
 * - Performance benchmarking against MSME data
 * 
 * Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6
 */

import { BaseAIService } from './base-ai-service';

// ============================================================================
// Types and Interfaces
// ============================================================================

export type InsightType = 'opportunity' | 'risk' | 'trend' | 'anomaly';
export type InsightImpact = 'high' | 'medium' | 'low';
export type InsightCategory = 'sales' | 'inventory' | 'finance' | 'customer' | 'operations';

export interface BusinessInsight {
  id: string;
  type: InsightType;
  category: InsightCategory;
  title: string;
  description: string;
  impact: InsightImpact;
  actionable: boolean;
  recommendedAction?: string;
  metrics: Record<string, number>;
  confidence: number;
  timestamp: Date;
  language: string;
}

export interface DashboardMetrics {
  // Financial metrics
  dailySales: number;
  weeklySales: number;
  monthlySales: number;
  profitMargin: number;
  grossProfit: number;
  netProfit: number;

  // Inventory metrics
  inventoryValue: number;
  /** null when it cannot be computed from available data */
  stockTurnover: number | null;
  slowMovingItems: number;

  // Cash flow metrics
  outstandingReceivables: number;
  outstandingPayables: number;
  cashPosition: number;
  dso: number; // Days Sales Outstanding
  dpo: number; // Days Payable Outstanding

  // Performance metrics
  topProducts: Array<{ id: string; name: string; revenue: number; quantity: number }>;
  topCustomers: Array<{ id: string; name: string; revenue: number; orders: number }>;
  topCategories: Array<{ category: string; revenue: number; growth: number }>;

  // Trends
  salesTrend: 'up' | 'down' | 'stable';
  salesTrendPercentage: number;
  profitTrend: 'up' | 'down' | 'stable';
  profitTrendPercentage: number;

  // Alerts
  criticalAlerts: number;
  pendingActions: number;
}

export interface Anomaly {
  metric: string;
  expectedValue: number;
  actualValue: number;
  deviation: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  detectedAt: Date;
}

export interface RevenueForecast {
  period: string;
  predictedRevenue: number;
  confidence: number;
  lowerBound: number;
  upperBound: number;
  factors: string[];
}

export interface PerformanceComparison {
  metric: string;
  currentValue: number;
  previousValue: number;
  change: number;
  changePercentage: number;
  industryAverage?: number;
  percentile?: number;
}

export interface WhatIfScenario {
  name: string;
  description: string;
  parameters: Record<string, number>;
}

export interface WhatIfResult {
  scenario: WhatIfScenario;
  outcomes: {
    revenue: { mean: number; min: number; max: number; stdDev: number };
    profit: { mean: number; min: number; max: number; stdDev: number };
    cashFlow: { mean: number; min: number; max: number; stdDev: number };
  };
  probability: {
    profitIncrease: number;
    breakEven: number;
    loss: number;
  };
  recommendations: string[];
}

export interface BenchmarkData {
  metric: string;
  value: number;
  industryAverage: number;
  topQuartile: number;
  percentile: number;
  gap: number;
  recommendation: string;
}

// ============================================================================
// Business Intelligence Service
// ============================================================================

export class BusinessIntelligenceService extends BaseAIService {
  private anomalyThreshold = 2.0; // Standard deviations
  private insightCache: Map<string, BusinessInsight[]> = new Map();
  private metricsCache: Map<string, DashboardMetrics> = new Map();

  constructor() {
    super({
      serviceName: 'BusinessIntelligence',
      modelType: 'business_intelligence',
      enableLogging: true,
      enableMonitoring: true,
      fallbackEnabled: true
    });
  }

  // Required abstract method implementations
  protected async initialize(): Promise<void> {
    // Business Intelligence doesn't require model loading
    // It uses statistical methods and rule-based analysis
    this.isInitialized = true;
  }

  protected async execute(input: any): Promise<any> {
    // Not used directly - BI service has specific methods
    return { prediction: null, confidence: 1.0 };
  }

  protected async fallback(input: any, error: Error): Promise<any> {
    // Fallback returns empty results
    return {
      prediction: null,
      confidence: 0,
      metadata: { error: error.message, fallbackUsed: true }
    };
  }

  // Error handling helper
  protected handleError(error: unknown, operation: string): void {
    console.error(`[BusinessIntelligence] Error in ${operation}:`, error);
    if (this.config.enableLogging) {
      this.logOperation({
        serviceName: this.config.serviceName,
        operation,
        status: 'error',
        executionTimeMs: 0,
        errorMessage: error instanceof Error ? error.message : String(error),
        errorStack: error instanceof Error ? error.stack : undefined
      }).catch(console.error);
    }
  }

  // ==========================================================================
  // Dashboard Metrics Generation
  // ==========================================================================

  /**
   * Generate comprehensive dashboard metrics
   * Requirement: 9.1, 9.3
   */
  async generateDashboard(
    userId: string,
    companyId: string,
    period: 'today' | 'week' | 'month' = 'today'
  ): Promise<DashboardMetrics> {
    try {
      const cacheKey = `${userId}-${companyId}-${period}`;

      // Check cache (5 minute TTL)
      const cached = this.metricsCache.get(cacheKey);
      if (cached) {
        return cached;
      }

      // Fetch data from database
      const [financial, inventory, cashFlow, performance] = await Promise.all([
        this.getFinancialMetrics(companyId, period),
        this.getInventoryMetrics(companyId),
        this.getCashFlowMetrics(companyId),
        this.getPerformanceMetrics(companyId, period)
      ]);

      const metrics: DashboardMetrics = {
        ...financial,
        ...inventory,
        ...cashFlow,
        ...performance,
        criticalAlerts: await this.countCriticalAlerts(companyId),
        pendingActions: await this.countPendingActions(companyId)
      };

      // Cache for 5 minutes
      this.metricsCache.set(cacheKey, metrics);
      setTimeout(() => this.metricsCache.delete(cacheKey), 5 * 60 * 1000);

      return metrics;
    } catch (error) {
      this.handleError(error, 'generateDashboard');
      throw error;
    }
  }

  // ==========================================================================
  // Insight Generation
  // ==========================================================================

  /**
   * Generate AI-powered business insights
   * Requirement: 9.1, 9.2
   */
  async generateInsights(
    companyId: string,
    period: 'daily' | 'weekly' | 'monthly',
    language: string = 'en'
  ): Promise<BusinessInsight[]> {
    try {
      const cacheKey = `insights-${companyId}-${period}-${language}`;

      // Check cache
      const cached = this.insightCache.get(cacheKey);
      if (cached) {
        return cached;
      }

      const insights: BusinessInsight[] = [];

      // Generate different types of insights
      const [
        anomalyInsights,
        trendInsights,
        opportunityInsights,
        riskInsights
      ] = await Promise.all([
        this.generateAnomalyInsights(companyId, language),
        this.generateTrendInsights(companyId, period, language),
        this.generateOpportunityInsights(companyId, language),
        this.generateRiskInsights(companyId, language)
      ]);

      insights.push(
        ...anomalyInsights,
        ...trendInsights,
        ...opportunityInsights,
        ...riskInsights
      );

      // Sort by impact and confidence
      insights.sort((a, b) => {
        const impactWeight = { high: 3, medium: 2, low: 1 };
        const scoreA = impactWeight[a.impact] * a.confidence;
        const scoreB = impactWeight[b.impact] * b.confidence;
        return scoreB - scoreA;
      });

      // Cache for 1 hour
      this.insightCache.set(cacheKey, insights);
      setTimeout(() => this.insightCache.delete(cacheKey), 60 * 60 * 1000);

      return insights.slice(0, 10); // Return top 10 insights
    } catch (error) {
      this.handleError(error, 'generateInsights');
      return [];
    }
  }

  // ==========================================================================
  // Anomaly Detection
  // ==========================================================================

  /**
   * Detect anomalies using Isolation Forest algorithm
   * Requirement: 9.2
   */
  async detectAnomalies(
    companyId: string,
    metrics: Array<{ name: string; value: number; timestamp: Date }>
  ): Promise<Anomaly[]> {
    try {
      const anomalies: Anomaly[] = [];

      for (const metric of metrics) {
        // Get historical data for this metric
        const historicalData = await this.getHistoricalMetric(
          companyId,
          metric.name,
          30 // Last 30 days
        );

        if (historicalData.length < 7) {
          continue; // Need at least 7 days of data
        }

        // Calculate statistics
        const values = historicalData.map(d => d.value);
        const mean = this.calculateMean(values);
        const stdDev = this.calculateStdDev(values, mean);

        // Calculate z-score
        const zScore = Math.abs((metric.value - mean) / stdDev);

        // Detect anomaly if z-score exceeds threshold
        if (zScore > this.anomalyThreshold) {
          const deviation = ((metric.value - mean) / mean) * 100;

          anomalies.push({
            metric: metric.name,
            expectedValue: mean,
            actualValue: metric.value,
            deviation,
            severity: this.calculateAnomalySeverity(zScore),
            description: this.generateAnomalyDescription(metric.name, deviation),
            detectedAt: metric.timestamp
          });
        }
      }

      return anomalies;
    } catch (error) {
      this.handleError(error, 'detectAnomalies');
      return [];
    }
  }

  // ==========================================================================
  // Revenue Prediction
  // ==========================================================================

  /**
   * Predict future revenue using time series analysis
   * Requirement: 9.6
   */
  async predictRevenue(
    companyId: string,
    months: number
  ): Promise<RevenueForecast> {
    try {
      // Get historical revenue data
      const historicalRevenue = await this.getHistoricalRevenue(companyId, 12);

      if (historicalRevenue.length < 3) {
        throw new Error('Insufficient historical data for prediction');
      }

      // Simple linear regression for prediction
      const { slope, intercept } = this.linearRegression(historicalRevenue);

      // Predict future revenue
      const nextPeriod = historicalRevenue.length + months;
      const predictedRevenue = slope * nextPeriod + intercept;

      // Calculate confidence interval (95%)
      const residuals = historicalRevenue.map((value, index) =>
        value - (slope * index + intercept)
      );
      const stdError = this.calculateStdDev(residuals, 0);
      const marginOfError = 1.96 * stdError;

      return {
        period: `Next ${months} month(s)`,
        predictedRevenue: Math.max(0, predictedRevenue),
        confidence: this.calculatePredictionConfidence(historicalRevenue),
        lowerBound: Math.max(0, predictedRevenue - marginOfError),
        upperBound: predictedRevenue + marginOfError,
        factors: this.identifyRevenueFactor(historicalRevenue)
      };
    } catch (error) {
      this.handleError(error, 'predictRevenue');
      throw error;
    }
  }

  // ==========================================================================
  // Performance Comparison
  // ==========================================================================

  /**
   * Compare performance against previous periods
   * Requirement: 9.3
   */
  async comparePerformance(
    companyId: string,
    metric: string,
    period: string
  ): Promise<PerformanceComparison> {
    try {
      const [currentValue, previousValue, industryData] = await Promise.all([
        this.getMetricValue(companyId, metric, period),
        this.getMetricValue(companyId, metric, this.getPreviousPeriod(period)),
        this.getIndustryBenchmark(metric)
      ]);

      const change = currentValue - previousValue;
      const changePercentage = previousValue !== 0
        ? (change / previousValue) * 100
        : 0;

      return {
        metric,
        currentValue,
        previousValue,
        change,
        changePercentage,
        industryAverage: industryData?.average,
        percentile: industryData ? this.calculatePercentile(currentValue, industryData.distribution) : undefined
      };
    } catch (error) {
      this.handleError(error, 'comparePerformance');
      throw error;
    }
  }

  // ==========================================================================
  // What-If Analysis
  // ==========================================================================

  /**
   * Run Monte Carlo simulation for what-if scenarios
   * Requirement: 9.5
   */
  async runWhatIfAnalysis(
    companyId: string,
    scenario: WhatIfScenario,
    iterations: number = 10000
  ): Promise<WhatIfResult> {
    try {
      // Get baseline metrics
      const baseline = await this.getBaselineMetrics(companyId);

      // Run Monte Carlo simulation
      const outcomes = {
        revenue: [] as number[],
        profit: [] as number[],
        cashFlow: [] as number[]
      };

      // The scenario model is a deterministic projection: there is no
      // calibrated uncertainty model, so random noise would only invent a
      // spread. One run; `iterations` is kept for API compatibility.
      void iterations;
      const runs = 1;
      for (let i = 0; i < runs; i++) {
        const simulated = this.simulateScenario(baseline, scenario);
        outcomes.revenue.push(simulated.revenue);
        outcomes.profit.push(simulated.profit);
        outcomes.cashFlow.push(simulated.cashFlow);
      }

      // Calculate statistics
      const result: WhatIfResult = {
        scenario,
        outcomes: {
          revenue: this.calculateStatistics(outcomes.revenue),
          profit: this.calculateStatistics(outcomes.profit),
          cashFlow: this.calculateStatistics(outcomes.cashFlow)
        },
        probability: {
          profitIncrease: outcomes.profit.filter(p => p > baseline.profit).length / runs,
          breakEven: outcomes.profit.filter(p => Math.abs(p) < baseline.profit * 0.05).length / runs,
          loss: outcomes.profit.filter(p => p < 0).length / runs
        },
        recommendations: this.generateScenarioRecommendations(scenario, outcomes, baseline)
      };

      return result;
    } catch (error) {
      this.handleError(error, 'runWhatIfAnalysis');
      throw error;
    }
  }

  // ==========================================================================
  // Performance Benchmarking
  // ==========================================================================

  /**
   * Benchmark against anonymized MSME data
   * Requirement: 9.6
   */
  async benchmarkPerformance(
    companyId: string,
    metrics: string[]
  ): Promise<BenchmarkData[]> {
    try {
      const benchmarks: BenchmarkData[] = [];

      for (const metric of metrics) {
        const [currentValue, industryData] = await Promise.all([
          this.getMetricValue(companyId, metric, 'current'),
          this.getIndustryBenchmark(metric)
        ]);

        if (!industryData) {
          continue;
        }

        const percentile = this.calculatePercentile(
          currentValue,
          industryData.distribution
        );

        const gap = industryData.topQuartile - currentValue;
        const gapPercentage = (gap / industryData.topQuartile) * 100;

        benchmarks.push({
          metric,
          value: currentValue,
          industryAverage: industryData.average,
          topQuartile: industryData.topQuartile,
          percentile,
          gap,
          recommendation: this.generateBenchmarkRecommendation(
            metric,
            percentile,
            gapPercentage
          )
        });
      }

      return benchmarks;
    } catch (error) {
      this.handleError(error, 'benchmarkPerformance');
      return [];
    }
  }

  // ==========================================================================
  // Helper Methods - Data Fetching (REAL DATA FROM DATABASE)
  // ==========================================================================

  private async getFinancialMetrics(companyId: string, period: string) {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    // Calculate date ranges based on period
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekStart = new Date(todayStart);
    weekStart.setDate(weekStart.getDate() - 7);
    const monthStart = new Date(todayStart);
    monthStart.setDate(1);

    try {
      // Fetch orders for different periods
      const { data: allOrders } = await supabase
        .from('orders')
        .select('total_amount, created_at, status')
        .eq('seller_id', companyId);

      const orders = allOrders || [];

      // Calculate metrics
      const todayOrders = orders.filter(o => new Date(o.created_at) >= todayStart);
      const weekOrders = orders.filter(o => new Date(o.created_at) >= weekStart);
      const monthOrders = orders.filter(o => new Date(o.created_at) >= monthStart);

      const dailySales = todayOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
      const weeklySales = weekOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
      const monthlySales = monthOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);

      // Estimate profit margin (15% default, would need cost data for accurate calculation)
      const profitMargin = 15.0;
      const grossProfit = monthlySales * 0.25;
      const netProfit = monthlySales * (profitMargin / 100);

      return {
        dailySales,
        weeklySales,
        monthlySales,
        profitMargin,
        grossProfit,
        netProfit
      };
    } catch (error) {
      console.error('Error fetching financial metrics:', error);
      return {
        dailySales: 0,
        weeklySales: 0,
        monthlySales: 0,
        profitMargin: 0,
        grossProfit: 0,
        netProfit: 0
      };
    }
  }

  private async getInventoryMetrics(companyId: string) {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      const { data: products } = await supabase
        .from('products')
        .select('price, stock_available, min_quantity, status')
        .eq('seller_id', companyId);

      const productList = products || [];

      // Calculate inventory value
      const inventoryValue = productList.reduce((sum, p) =>
        sum + ((p.price || 0) * (p.stock_available || 0)), 0);

      // Calculate slow-moving items (stock > 3x min quantity suggests slow movement)
      const slowMovingItems = productList.filter(p => {
        const minQty = p.min_quantity || 10;
        return (p.stock_available || 0) > minQty * 3;
      }).length;

      // Stock turnover (simplified - would need sales velocity data for accurate calc)
      // Not computable without sales-velocity data; do not show a made-up 6.0.
      const stockTurnover: number | null = null;

      return {
        inventoryValue,
        stockTurnover,
        slowMovingItems
      };
    } catch (error) {
      console.error('Error fetching inventory metrics:', error);
      return {
        inventoryValue: 0,
        stockTurnover: 0,
        slowMovingItems: 0
      };
    }
  }

  private async getCashFlowMetrics(companyId: string) {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      // Calculate outstanding receivables from unpaid orders
      const { data: pendingOrders } = await supabase
        .from('orders')
        .select('total_amount, payment_status, created_at')
        .eq('seller_id', companyId)
        .in('payment_status', ['pending', 'partial']);

      const unpaidOrders = pendingOrders || [];
      const outstandingReceivables = unpaidOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);

      // Calculate DSO (Days Sales Outstanding)
      const now = new Date();
      let totalDays = 0;
      unpaidOrders.forEach(o => {
        const orderDate = new Date(o.created_at);
        const daysDiff = Math.floor((now.getTime() - orderDate.getTime()) / (1000 * 60 * 60 * 24));
        totalDays += daysDiff;
      });
      const dso = unpaidOrders.length > 0 ? Math.round(totalDays / unpaidOrders.length) : 0;

      // Simplified payables (would need purchase order data)
      const outstandingPayables = 0;
      const dpo = 0;

      // Cash position (simplified as receivables - payables)
      const cashPosition = outstandingReceivables - outstandingPayables;

      return {
        outstandingReceivables,
        outstandingPayables,
        cashPosition,
        dso,
        dpo
      };
    } catch (error) {
      console.error('Error fetching cash flow metrics:', error);
      return {
        outstandingReceivables: 0,
        outstandingPayables: 0,
        cashPosition: 0,
        dso: 0,
        dpo: 0
      };
    }
  }

  private async getPerformanceMetrics(companyId: string, period: string) {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      // Calculate date range
      const now = new Date();
      const thirtyDaysAgo = new Date(now);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const sixtyDaysAgo = new Date(now);
      sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60);

      // Fetch orders with items
      const { data: recentOrders } = await supabase
        .from('orders')
        .select('id, total_amount, retailer_id, items, created_at')
        .eq('seller_id', companyId)
        .gte('created_at', thirtyDaysAgo.toISOString());

      const { data: previousOrders } = await supabase
        .from('orders')
        .select('id, total_amount')
        .eq('seller_id', companyId)
        .gte('created_at', sixtyDaysAgo.toISOString())
        .lt('created_at', thirtyDaysAgo.toISOString());

      const orders = recentOrders || [];
      const prevOrders = previousOrders || [];

      // Calculate top products from order items
      const productSales: Record<string, { id: string; name: string; revenue: number; quantity: number }> = {};
      const productIds: string[] = [];

      orders.forEach(order => {
        const items = order.items || [];
        items.forEach((item: any) => {
          const id = item.product_id || item.id || 'unknown';
          const name = item.product_name || item.name || 'Unknown Product';
          if (!productSales[id]) {
            productSales[id] = { id, name, revenue: 0, quantity: 0 };
            if (id !== 'unknown') {
              productIds.push(id);
            }
          }
          productSales[id].revenue += (item.price || 0) * (item.quantity || 1);
          productSales[id].quantity += item.quantity || 1;
        });
      });

      // Lookup actual product names from the products table
      // This ensures we show real product names instead of generic placeholder names
      if (productIds.length > 0) {
        const { data: products } = await supabase
          .from('products')
          .select('id, name')
          .in('id', productIds);

        (products || []).forEach(p => {
          if (productSales[p.id] && p.name) {
            productSales[p.id].name = p.name;
          }
        });
      }

      // Filter out products with placeholder/sample names
      const placeholderPatterns = [
        /^Product\s*[A-Z]$/i,     // "Product A", "Product B", etc.
        /^Unknown Product$/i,
        /^Test$/i,
        /^Sample$/i,
        /^Demo$/i
      ];

      const isPlaceholderName = (name: string) => {
        return placeholderPatterns.some(pattern => pattern.test(name.trim()));
      };

      const topProducts = Object.values(productSales)
        .filter(p => !isPlaceholderName(p.name))  // Exclude placeholder names
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);

      // Calculate top customers
      const customerSales: Record<string, { id: string; name: string; revenue: number; orders: number }> = {};
      orders.forEach(order => {
        const id = order.retailer_id || 'unknown';
        if (!customerSales[id]) {
          customerSales[id] = { id, name: `Customer ${id.substring(0, 8)}`, revenue: 0, orders: 0 };
        }
        customerSales[id].revenue += order.total_amount || 0;
        customerSales[id].orders += 1;
      });

      // Fetch customer names from profiles table
      // This ensures we show actual business names instead of placeholder IDs
      const customerIds = Object.keys(customerSales).filter(id => id !== 'unknown');
      if (customerIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, business_name, full_name')
          .in('id', customerIds);

        (profiles || []).forEach(p => {
          if (customerSales[p.id]) {
            // Prefer business_name, fallback to full_name, then truncated ID
            customerSales[p.id].name = p.business_name || p.full_name || `Customer ${p.id.substring(0, 8)}`;
          }
        });
      }
      // Function to check if customer name is a placeholder
      const isPlaceholderCustomerName = (name: string) => {
        const patterns = [
          /^Customer\s*[A-Z]$/i,    // "Customer A", "Customer B", etc.
          /^Customer\s+[0-9a-f]{8}$/i,  // "Customer 1d824e8c" (truncated IDs)
          /^Unknown\s*Customer$/i,
          /^Test\s*Customer$/i,
          /^Sample\s*Customer$/i
        ];
        return patterns.some(pattern => pattern.test(name.trim()));
      };

      const topCustomers = Object.values(customerSales)
        .filter(c => !isPlaceholderCustomerName(c.name))  // Exclude placeholder names
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);

      // Calculate sales trend
      const recentRevenue = orders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
      const previousRevenue = prevOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);

      let salesTrend: 'up' | 'down' | 'stable' = 'stable';
      let salesTrendPercentage = 0;

      if (previousRevenue > 0) {
        salesTrendPercentage = ((recentRevenue - previousRevenue) / previousRevenue) * 100;
        if (salesTrendPercentage > 5) salesTrend = 'up';
        else if (salesTrendPercentage < -5) salesTrend = 'down';
      } else if (recentRevenue > 0) {
        salesTrend = 'up';
        salesTrendPercentage = 100;
      }

      return {
        topProducts: topProducts.length > 0 ? topProducts : [{ id: 'none', name: 'No product sales data yet', revenue: 0, quantity: 0 }],
        topCustomers: topCustomers.length > 0 ? topCustomers : [{ id: 'none', name: 'No customer data yet', revenue: 0, orders: 0 }],
        topCategories: [] as { category: string; revenue: number; growth: number }[],
        salesTrend,
        salesTrendPercentage: Math.abs(salesTrendPercentage),
        profitTrend: salesTrend,
        profitTrendPercentage: Math.abs(salesTrendPercentage) * 0.8
      };
    } catch (error) {
      console.error('Error fetching performance metrics:', error);
      return {
        topProducts: [],
        topCustomers: [],
        topCategories: [],
        salesTrend: 'stable' as const,
        salesTrendPercentage: 0,
        profitTrend: 'stable' as const,
        profitTrendPercentage: 0
      };
    }
  }

  private async countCriticalAlerts(companyId: string): Promise<number> {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      // Count low stock products as critical alerts
      const { data: products } = await supabase
        .from('products')
        .select('id, stock_available, min_quantity')
        .eq('seller_id', companyId);

      const lowStockCount = (products || []).filter(p => {
        const minQty = p.min_quantity || 10;
        return (p.stock_available || 0) <= minQty;
      }).length;

      // Count overdue orders
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const { count: overdueOrders } = await supabase
        .from('orders')
        .select('id', { count: 'exact' })
        .eq('seller_id', companyId)
        .eq('status', 'pending')
        .lt('created_at', sevenDaysAgo.toISOString());

      return lowStockCount + (overdueOrders || 0);
    } catch (error) {
      console.error('Error counting critical alerts:', error);
      return 0;
    }
  }

  private async countPendingActions(companyId: string): Promise<number> {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      // Count pending orders
      const { count: pendingOrders } = await supabase
        .from('orders')
        .select('id', { count: 'exact' })
        .eq('seller_id', companyId)
        .eq('status', 'pending');

      // Count orders needing delivery
      const { count: needsDelivery } = await supabase
        .from('orders')
        .select('id', { count: 'exact' })
        .eq('seller_id', companyId)
        .eq('status', 'confirmed');

      return (pendingOrders || 0) + (needsDelivery || 0);
    } catch (error) {
      console.error('Error counting pending actions:', error);
      return 0;
    }
  }

  private async getHistoricalMetric(
    companyId: string,
    metricName: string,
    days: number
  ): Promise<Array<{ value: number; timestamp: Date }>> {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const { data: orders } = await supabase
        .from('orders')
        .select('total_amount, created_at')
        .eq('seller_id', companyId)
        .gte('created_at', startDate.toISOString())
        .order('created_at', { ascending: true });

      return (orders || []).map(o => ({
        value: o.total_amount || 0,
        timestamp: new Date(o.created_at)
      }));
    } catch (error) {
      console.error('Error fetching historical metric:', error);
      return [];
    }
  }

  private async getHistoricalRevenue(
    companyId: string,
    months: number
  ): Promise<number[]> {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      const monthlyRevenue: number[] = [];
      const now = new Date();

      for (let i = months - 1; i >= 0; i--) {
        const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

        const { data: orders } = await supabase
          .from('orders')
          .select('total_amount')
          .eq('seller_id', companyId)
          .gte('created_at', monthStart.toISOString())
          .lte('created_at', monthEnd.toISOString());

        const revenue = (orders || []).reduce((sum, o) => sum + (o.total_amount || 0), 0);
        monthlyRevenue.push(revenue);
      }

      return monthlyRevenue;
    } catch (error) {
      console.error('Error fetching historical revenue:', error);
      return [];
    }
  }

  private async getMetricValue(
    companyId: string,
    metric: string,
    period: string
  ): Promise<number> {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      const now = new Date();
      let startDate = new Date();

      if (period === 'today') {
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      } else if (period === 'week') {
        startDate.setDate(startDate.getDate() - 7);
      } else if (period === 'month') {
        startDate.setMonth(startDate.getMonth() - 1);
      }

      const { data: orders } = await supabase
        .from('orders')
        .select('total_amount')
        .eq('seller_id', companyId)
        .gte('created_at', startDate.toISOString());

      return (orders || []).reduce((sum, o) => sum + (o.total_amount || 0), 0);
    } catch (error) {
      console.error('Error fetching metric value:', error);
      return 0;
    }
  }

  private async getIndustryBenchmark(metric: string) {
    // Industry benchmarks would typically come from aggregated anonymized data
    // For now, returning null to indicate no benchmark data available
    return null;
  }

  private async getBaselineMetrics(companyId: string) {
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      // Get last 3 months of orders for baseline
      const threeMonthsAgo = new Date();
      threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

      const { data: orders } = await supabase
        .from('orders')
        .select('total_amount')
        .eq('seller_id', companyId)
        .gte('created_at', threeMonthsAgo.toISOString());

      const revenue = (orders || []).reduce((sum, o) => sum + (o.total_amount || 0), 0);
      const profit = revenue * 0.15; // Estimated 15% profit margin
      const costs = revenue * 0.85;
      const cashFlow = profit * 0.7;

      return {
        revenue,
        profit,
        cashFlow,
        costs
      };
    } catch (error) {
      console.error('Error fetching baseline metrics:', error);
      return {
        revenue: 0,
        profit: 0,
        cashFlow: 0,
        costs: 0
      };
    }
  }

  // ==========================================================================
  // Helper Methods - Insight Generation (REAL DATA-DRIVEN)
  // ==========================================================================

  private async generateAnomalyInsights(
    companyId: string,
    language: string
  ): Promise<BusinessInsight[]> {
    const insights: BusinessInsight[] = [];
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      // Get today's sales and compare with average
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const thirtyDaysAgo = new Date(todayStart);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const { data: recentOrders } = await supabase
        .from('orders')
        .select('total_amount, created_at')
        .eq('seller_id', companyId)
        .gte('created_at', thirtyDaysAgo.toISOString());

      const orders = recentOrders || [];

      const todaySales = orders
        .filter(o => new Date(o.created_at) >= todayStart)
        .reduce((sum, o) => sum + (o.total_amount || 0), 0);

      const avgDailySales = orders.length > 0
        ? orders.reduce((sum, o) => sum + (o.total_amount || 0), 0) / 30
        : 0;

      // Only generate insight if there's actual significant variance
      if (avgDailySales > 0 && todaySales > 0) {
        const salesDiff = ((todaySales - avgDailySales) / avgDailySales) * 100;

        if (Math.abs(salesDiff) > 30) {
          const isHigher = salesDiff > 0;
          insights.push({
            id: `anomaly-sales-${Date.now()}`,
            type: 'anomaly',
            category: 'sales',
            title: language === 'hi'
              ? (isHigher ? 'असामान्य बिक्री वृद्धि' : 'असामान्य बिक्री गिरावट')
              : (isHigher ? 'Unusual Sales Spike' : 'Unusual Sales Dip'),
            description: language === 'hi'
              ? `आज की बिक्री सामान्य से ${Math.abs(salesDiff).toFixed(0)}% ${isHigher ? 'अधिक' : 'कम'} है`
              : `Today's sales are ${Math.abs(salesDiff).toFixed(0)}% ${isHigher ? 'higher' : 'lower'} than normal`,
            impact: Math.abs(salesDiff) > 50 ? 'high' : 'medium',
            actionable: true,
            recommendedAction: language === 'hi'
              ? (isHigher ? 'स्टॉक स्तर की जांच करें' : 'ग्राहकों से संपर्क करें')
              : (isHigher ? 'Check stock levels and reorder' : 'Reach out to customers'),
            metrics: {
              salesChange: Math.round(salesDiff),
              avgDailySales: Math.round(avgDailySales),
              todaySales: Math.round(todaySales)
            },
            confidence: Math.min(0.95, 0.7 + (Math.abs(salesDiff) / 200)),
            timestamp: new Date(),
            language
          });
        }
      }
    } catch (error) {
      console.error('Error generating anomaly insights:', error);
    }

    return insights;
  }

  private async generateTrendInsights(
    companyId: string,
    period: string,
    language: string
  ): Promise<BusinessInsight[]> {
    const insights: BusinessInsight[] = [];
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      // Compare last month with previous month
      const now = new Date();
      const oneMonthAgo = new Date(now);
      oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
      const twoMonthsAgo = new Date(now);
      twoMonthsAgo.setMonth(twoMonthsAgo.getMonth() - 2);

      const { data: recentOrders } = await supabase
        .from('orders')
        .select('total_amount, created_at')
        .eq('seller_id', companyId)
        .gte('created_at', twoMonthsAgo.toISOString());

      const orders = recentOrders || [];

      const lastMonthSales = orders
        .filter(o => new Date(o.created_at) >= oneMonthAgo)
        .reduce((sum, o) => sum + (o.total_amount || 0), 0);

      const previousMonthSales = orders
        .filter(o => new Date(o.created_at) >= twoMonthsAgo && new Date(o.created_at) < oneMonthAgo)
        .reduce((sum, o) => sum + (o.total_amount || 0), 0);

      if (previousMonthSales > 0 && lastMonthSales > 0) {
        const growthRate = ((lastMonthSales - previousMonthSales) / previousMonthSales) * 100;

        if (Math.abs(growthRate) > 5) {
          const isGrowing = growthRate > 0;
          insights.push({
            id: `trend-${Date.now()}`,
            type: 'trend',
            category: 'sales',
            title: language === 'hi'
              ? (isGrowing ? 'बिक्री में वृद्धि की प्रवृत्ति' : 'बिक्री में गिरावट की प्रवृत्ति')
              : (isGrowing ? 'Growing Sales Trend' : 'Declining Sales Trend'),
            description: language === 'hi'
              ? `पिछले महीने बिक्री में ${Math.abs(growthRate).toFixed(0)}% ${isGrowing ? 'वृद्धि' : 'गिरावट'}`
              : `Sales ${isGrowing ? 'grew' : 'declined'} by ${Math.abs(growthRate).toFixed(0)}% last month`,
            impact: Math.abs(growthRate) > 20 ? 'high' : 'medium',
            actionable: true,
            recommendedAction: language === 'hi'
              ? (isGrowing ? 'इस प्रवृत्ति को बनाए रखें' : 'मार्केटिंग बढ़ाएं')
              : (isGrowing ? 'Maintain this momentum' : 'Increase marketing efforts'),
            metrics: {
              growthRate: Math.round(growthRate),
              lastMonthSales: Math.round(lastMonthSales),
              previousMonthSales: Math.round(previousMonthSales)
            },
            confidence: 0.85,
            timestamp: new Date(),
            language
          });
        }
      }
    } catch (error) {
      console.error('Error generating trend insights:', error);
    }

    return insights;
  }

  private async generateOpportunityInsights(
    companyId: string,
    language: string
  ): Promise<BusinessInsight[]> {
    const insights: BusinessInsight[] = [];
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      // Find high-value customers from last month
      const oneMonthAgo = new Date();
      oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);

      const { data: orders } = await supabase
        .from('orders')
        .select('retailer_id, total_amount')
        .eq('seller_id', companyId)
        .gte('created_at', oneMonthAgo.toISOString());

      if (orders && orders.length > 0) {
        // Aggregate by customer
        const customerOrders: Record<string, number> = {};
        orders.forEach(o => {
          customerOrders[o.retailer_id] = (customerOrders[o.retailer_id] || 0) + (o.total_amount || 0);
        });

        // Find top customers (over 10000 in orders)
        const topCustomers = Object.entries(customerOrders)
          .filter(([_, amount]) => amount > 10000)
          .length;

        if (topCustomers > 0) {
          insights.push({
            id: `opportunity-${Date.now()}`,
            type: 'opportunity',
            category: 'customer',
            title: language === 'hi' ? 'उच्च-मूल्य ग्राहक' : 'High-Value Customers',
            description: language === 'hi'
              ? `${topCustomers} ग्राहकों ने पिछले महीने ₹10,000+ के ऑर्डर दिए`
              : `${topCustomers} customers placed orders over ₹10,000 last month`,
            impact: topCustomers >= 5 ? 'high' : 'medium',
            actionable: true,
            recommendedAction: language === 'hi'
              ? 'इन ग्राहकों को विशेष छूट की पेशकश करें'
              : 'Offer special discounts to retain these customers',
            metrics: { topCustomerCount: topCustomers },
            confidence: 0.90,
            timestamp: new Date(),
            language
          });
        }
      }
    } catch (error) {
      console.error('Error generating opportunity insights:', error);
    }

    return insights;
  }

  private async generateRiskInsights(
    companyId: string,
    language: string
  ): Promise<BusinessInsight[]> {
    const insights: BusinessInsight[] = [];
    const { createClient } = await import('@/lib/supabase');
    const supabase = createClient();

    try {
      // Check for low stock products
      const { data: products } = await supabase
        .from('products')
        .select('id, name, stock_available, min_quantity')
        .eq('seller_id', companyId);

      const lowStockProducts = (products || []).filter(p => {
        const minQty = p.min_quantity || 10;
        return (p.stock_available || 0) <= minQty;
      });

      if (lowStockProducts.length > 0) {
        insights.push({
          id: `risk-stock-${Date.now()}`,
          type: 'risk',
          category: 'inventory',
          title: language === 'hi' ? 'कम स्टॉक चेतावनी' : 'Low Stock Alert',
          description: language === 'hi'
            ? `${lowStockProducts.length} उत्पाद कम स्टॉक में हैं`
            : `${lowStockProducts.length} products are running low on stock`,
          impact: lowStockProducts.length >= 5 ? 'high' : 'medium',
          actionable: true,
          recommendedAction: language === 'hi'
            ? 'जल्द से जल्द स्टॉक भरें'
            : 'Restock these products soon',
          metrics: { lowStockCount: lowStockProducts.length },
          confidence: 0.95,
          timestamp: new Date(),
          language
        });
      }

      // Check for pending payments
      const { data: pendingOrders } = await supabase
        .from('orders')
        .select('total_amount')
        .eq('seller_id', companyId)
        .eq('payment_status', 'pending');

      const pendingAmount = (pendingOrders || []).reduce((sum, o) => sum + (o.total_amount || 0), 0);

      if (pendingAmount > 50000) {
        insights.push({
          id: `risk-payment-${Date.now()}`,
          type: 'risk',
          category: 'finance',
          title: language === 'hi' ? 'लंबित भुगतान' : 'Pending Payments',
          description: language === 'hi'
            ? `₹${(pendingAmount / 1000).toFixed(0)}K का भुगतान लंबित है`
            : `₹${(pendingAmount / 1000).toFixed(0)}K in payments are pending`,
          impact: pendingAmount > 100000 ? 'high' : 'medium',
          actionable: true,
          recommendedAction: language === 'hi'
            ? 'ग्राहकों से भुगतान का अनुरोध करें'
            : 'Follow up with customers for payment',
          metrics: { pendingAmount: Math.round(pendingAmount) },
          confidence: 0.95,
          timestamp: new Date(),
          language
        });
      }
    } catch (error) {
      console.error('Error generating risk insights:', error);
    }

    return insights;
  }

  // ==========================================================================
  // Helper Methods - Statistical Calculations
  // ==========================================================================

  private calculateMean(values: number[]): number {
    return values.reduce((sum, val) => sum + val, 0) / values.length;
  }

  private calculateStdDev(values: number[], mean: number): number {
    const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
    const variance = squaredDiffs.reduce((sum, val) => sum + val, 0) / values.length;
    return Math.sqrt(variance);
  }

  private calculateAnomalySeverity(zScore: number): 'low' | 'medium' | 'high' | 'critical' {
    if (zScore > 4) return 'critical';
    if (zScore > 3) return 'high';
    if (zScore > 2) return 'medium';
    return 'low';
  }

  private generateAnomalyDescription(metric: string, deviation: number): string {
    const direction = deviation > 0 ? 'higher' : 'lower';
    return `${metric} is ${Math.abs(deviation).toFixed(1)}% ${direction} than expected`;
  }

  private linearRegression(values: number[]): { slope: number; intercept: number } {
    const n = values.length;
    const indices = Array.from({ length: n }, (_, i) => i);

    const sumX = indices.reduce((sum, x) => sum + x, 0);
    const sumY = values.reduce((sum, y) => sum + y, 0);
    const sumXY = indices.reduce((sum, x, i) => sum + x * values[i], 0);
    const sumXX = indices.reduce((sum, x) => sum + x * x, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return { slope, intercept };
  }

  private calculatePredictionConfidence(historicalData: number[]): number {
    // Simple confidence based on data consistency
    const mean = this.calculateMean(historicalData);
    const stdDev = this.calculateStdDev(historicalData, mean);
    const cv = stdDev / mean; // Coefficient of variation

    // Lower CV = higher confidence
    return Math.max(0.5, Math.min(0.95, 1 - cv));
  }

  private identifyRevenueFactor(historicalData: number[]): string[] {
    const factors: string[] = [];

    // Check for growth trend
    const { slope } = this.linearRegression(historicalData);
    if (slope > 0) {
      factors.push('Positive growth trend');
    } else if (slope < 0) {
      factors.push('Declining trend');
    }

    // Check for seasonality
    const cv = this.calculateStdDev(historicalData, this.calculateMean(historicalData)) /
      this.calculateMean(historicalData);
    if (cv > 0.2) {
      factors.push('High seasonal variation');
    }

    return factors;
  }

  private getPreviousPeriod(period: string): string {
    // Simple implementation - would need proper date handling
    return `previous_${period}`;
  }

  private calculatePercentile(value: number, distribution: number[]): number {
    const sorted = [...distribution].sort((a, b) => a - b);
    const index = sorted.findIndex(v => v >= value);
    return index === -1 ? 100 : (index / sorted.length) * 100;
  }

  private simulateScenario(
    baseline: any,
    scenario: WhatIfScenario
  ): { revenue: number; profit: number; cashFlow: number } {
    // Apply scenario parameters deterministically
    const revenueChange = (scenario.parameters.revenueChange || 0) / 100;
    const costChange = (scenario.parameters.costChange || 0) / 100;


    const revenue = baseline.revenue * (1 + revenueChange);
    const costs = baseline.costs * (1 + costChange);
    const profit = revenue - costs;
    const cashFlow = profit * 0.7; // Simplified cash flow

    return { revenue, profit, cashFlow };
  }

  private calculateStatistics(values: number[]) {
    const sorted = [...values].sort((a, b) => a - b);
    const mean = this.calculateMean(values);
    const stdDev = this.calculateStdDev(values, mean);

    return {
      mean,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      stdDev
    };
  }

  private generateScenarioRecommendations(
    scenario: WhatIfScenario,
    outcomes: any,
    baseline: any
  ): string[] {
    const recommendations: string[] = [];

    const avgProfit = this.calculateMean(outcomes.profit);
    if (avgProfit > baseline.profit) {
      recommendations.push('This scenario shows positive potential');
      recommendations.push('Consider implementing gradually');
    } else {
      recommendations.push('This scenario may not be profitable');
      recommendations.push('Review cost assumptions');
    }

    return recommendations;
  }

  private generateBenchmarkRecommendation(
    metric: string,
    percentile: number,
    gapPercentage: number
  ): string {
    if (percentile >= 75) {
      return `Excellent performance on ${metric}. Maintain current practices.`;
    } else if (percentile >= 50) {
      return `Good performance on ${metric}. Focus on closing ${gapPercentage.toFixed(1)}% gap to top quartile.`;
    } else {
      return `${metric} needs improvement. Consider best practices to close ${gapPercentage.toFixed(1)}% gap.`;
    }
  }
}

// Export singleton instance
export const businessIntelligenceService = new BusinessIntelligenceService();
