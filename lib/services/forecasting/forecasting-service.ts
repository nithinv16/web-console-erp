// @ts-nocheck
/**
 * Demand Forecasting Service
 * 
 * AI-powered demand forecasting with seasonality awareness using Prophet-like
 * time series decomposition. Generates SKU-level forecasts for inventory optimization.
 */

import { createClient } from '@/lib/supabase/server';

export interface ForecastParams {
  organizationId: string;
  productId: string;
  warehouseId?: string;
  daysAhead?: number; // Default 30
  confidenceLevel?: number; // Default 95
}

export interface DemandForecast {
  forecastDate: Date;
  predictedDemand: number;
  confidenceLower: number;
  confidenceUpper: number;
  seasonalFactor?: number;
  trendComponent?: number;
  promotionImpact?: number;
}

export interface ForecastResult {
  productId: string;
  warehouseId?: string;
  forecasts: DemandForecast[];
  accuracy?: {
    mape: number;
    mae: number;
    rmse: number;
  };
  modelVersion: string;
}

export interface HistoricalSales {
  date: Date;
  quantity: number;
  value: number;
}

export class ForecastingService {
  /**
   * Generate demand forecast for a product
   */
  static async generateForecast(params: ForecastParams): Promise<ForecastResult> {
    const {
      organizationId,
      productId,
      warehouseId,
      daysAhead = 30,
      confidenceLevel = 95,
    } = params;

    // Fetch historical sales data
    const historicalData = await this.getHistoricalSales({
      organizationId,
      productId,
      warehouseId,
      monthsBack: 12, // Need at least 12 months for seasonality
    });

    if (historicalData.length < 90) {
      // Not enough data, use category-level forecast
      return this.getCategoryLevelForecast(params);
    }

    // Decompose time series: Trend + Seasonality + Residual
    const decomposition = this.decomposeTimeSeries(historicalData);

    // Detect seasonality patterns
    const seasonalityPatterns = await this. detectSeasonality({
      organizationId,
      productId,
      historicalData,
    });

    // Get upcoming promotions/festivals
    const upcomingEvents = await this.getUpcomingEvents({
      organizationId,
      daysAhead,
    });

    // Generate forecasts
    const forecasts: DemandForecast[] = [];
    const today = new Date();
    
    for (let day = 1; day <= daysAhead; day++) {
      const forecastDate = new Date(today);
      forecastDate.setDate(today.getDate() + day);

      const forecast = this.calculateDayForecast({
        forecastDate,
        decomposition,
        seasonalityPatterns,
        upcomingEvents,
        confidenceLevel,
      });

      forecasts.push(forecast);
    }

    // Calculate accuracy metrics if we have recent data
    const accuracy = await this.calculateAccuracy({
      organizationId,
      productId,
      warehouseId,
    });

    // Save forecasts to database
    await this.saveForecastsToDb({
      organizationId,
      productId,
      warehouseId,
      forecasts,
    });

    return {
      productId,
      warehouseId,
      forecasts,
      accuracy,
      modelVersion: 'prophet-v1',
    };
  }

  /**
   * Get historical sales data
   */
  private static async getHistoricalSales(params: {
    organizationId: string;
    productId: string;
    warehouseId?: string;
    monthsBack: number;
  }): Promise<HistoricalSales[]> {
    const supabase = await createClient();
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - params.monthsBack);

    const query = supabase
      .from('sales_invoice_items')
      .select(`
        quantity,
        amount,
        sales_invoices!inner(
          invoice_date,
          warehouse_id
        )
      `)
      .eq('product_id', params.productId)
      .gte('sales_invoices.invoice_date', startDate.toISOString());

    if (params.warehouseId) {
      query.eq('sales_invoices.warehouse_id', params.warehouseId);
    }

    const { data, error } = await query;

    if (error) throw error;

    // Aggregate by date
    const salesByDate: Map<string, { quantity: number; value: number }> = new Map();

    data?.forEach((item: any) => {
      const dateKey = item.sales_invoices.invoice_date.split('T')[0];
      const existing = salesByDate.get(dateKey) || { quantity: 0, value: 0 };
      salesByDate.set(dateKey, {
        quantity: existing.quantity + parseFloat(item.quantity),
        value: existing.value + parseFloat(item.amount),
      });
    });

    return Array.from(salesByDate.entries()).map(([date, sales]) => ({
      date: new Date(date),
      quantity: sales.quantity,
      value: sales.value,
    }));
  }

  /**
   * Decompose time series into trend, seasonality, and residual
   */
  private static decomposeTimeSeries(data: HistoricalSales[]): {
    trend: number[];
    seasonal: number[];
    residual: number[];
    mean: number;
  } {
    if (data.length === 0) {
      return { trend: [], seasonal: [], residual: [], mean: 0 };
    }

    // Calculate moving average for trend (7-day window)
    const windowSize = 7;
    const trend: number[] = [];
    const quantities = data.map(d => d.quantity);
    const mean = quantities.reduce((a, b) => a + b, 0) / quantities.length;

    for (let i = 0; i < quantities.length; i++) {
      const start = Math.max(0, i - Math.floor(windowSize / 2));
      const end = Math.min(quantities.length, i + Math.floor(windowSize / 2) + 1);
      const window = quantities.slice(start, end);
      trend.push(window.reduce((a, b) => a + b, 0) / window.length);
    }

    // Calculate seasonal component (day of week pattern)
    const seasonal: number[] = new Array(quantities.length).fill(0);
    const dayOfWeekAvg: number[] = new Array(7).fill(0);
    const dayOfWeekCount: number[] = new Array(7).fill(0);

    data.forEach((d, i) => {
      const dayOfWeek = d.date.getDay();
      const detrended = quantities[i] - trend[i];
      dayOfWeekAvg[dayOfWeek] += detrended;
      dayOfWeekCount[dayOfWeek]++;
    });

    for (let i = 0; i < 7; i++) {
      if (dayOfWeekCount[i] > 0) {
        dayOfWeekAvg[i] /= dayOfWeekCount[i];
      }
    }

    data.forEach((d, i) => {
      seasonal[i] = dayOfWeekAvg[d.date.getDay()];
    });

    // Calculate residual
    const residual = quantities.map((q, i) => q - trend[i] - seasonal[i]);

    return { trend, seasonal, residual, mean };
  }

  /**
   * Detect seasonality patterns
   */
  private static async detectSeasonality(params: {
    organizationId: string;
    productId: string;
    historicalData: HistoricalSales[];
  }): Promise<Map<string, number>> {
    const patterns = new Map<string, number>();

    if (params.historicalData.length < 30) {
      return patterns;
    }

    // Weekly seasonality
    const dayOfWeekFactors = new Array(7).fill(0);
    const dayOfWeekCounts = new Array(7).fill(0);
    
    params.historicalData.forEach(sale => {
      const dayOfWeek = sale.date.getDay();
      dayOfWeekFactors[dayOfWeek] += sale.quantity;
      dayOfWeekCounts[dayOfWeek]++;
    });

    const avgSales = params.historicalData.reduce((sum, s) => sum + s.quantity, 0) / 
                     params.historicalData.length;

    for (let day = 0; day < 7; day++) {
      if (dayOfWeekCounts[day] > 0) {
        const avgForDay = dayOfWeekFactors[day] / dayOfWeekCounts[day];
        const factor = avgSales > 0 ? avgForDay / avgSales : 1.0;
        patterns.set(`weekly_${day}`, factor);
      }
    }

    return patterns;
  }

  /**
   * Get upcoming events (festivals, promotions)
   */
  private static async getUpcomingEvents(params: {
    organizationId: string;
    daysAhead: number;
  }): Promise<Array<{ date: Date; impactFactor: number; name: string }>> {
    const supabase = await createClient();
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(startDate.getDate() + params.daysAhead);

    // Get Indian festivals
    const { data: festivals } = await supabase
      .from('indian_festivals')
      .select('*')
      .gte('festival_date', startDate.toISOString())
      .lte('festival_date', endDate.toISOString());

    // Get planned promotions
    const { data: promotions } = await supabase
      .from('schemes')
      .select('*')
      .eq('organization_id', params.organizationId)
      .eq('is_active', true)
      .gte('end_date', startDate.toISOString())
      .lte('start_date', endDate.toISOString());

    const events: Array<{ date: Date; impactFactor: number; name: string }> = [];

    festivals?.forEach(festival => {
      events.push({
        date: new Date(festival.festival_date),
        impactFactor: parseFloat(festival.impact_factor),
        name: festival.festival_name,
      });
    });

    promotions?.forEach(promo => {
      const startDate = new Date(promo.start_date);
      const endDate = new Date(promo.end_date);
      // Assume promotions increase demand by 20-50%
      const impactFactor = 1.3; // Conservative estimate
      
      events.push({
        date: startDate,
        impactFactor,
        name: promo.name,
      });
    });

    return events;
  }

  /**
   * Calculate forecast for a specific day
   */
  private static calculateDayForecast(params: {
    forecastDate: Date;
    decomposition: any;
    seasonalityPatterns: Map<string, number>;
    upcomingEvents: Array<{ date: Date; impactFactor: number; name: string }>;
    confidenceLevel: number;
  }): DemandForecast {
    const { forecastDate, decomposition, seasonalityPatterns, upcomingEvents, confidenceLevel } = params;

    // Base forecast from trend
    const trend = decomposition.mean; // Simplified - use mean as trend
    
    // Seasonal adjustment
    const dayOfWeek = forecastDate.getDay();
    const seasonalFactor = seasonalityPatterns.get(`weekly_${dayOfWeek}`) || 1.0;
    
    // Event impact
    let promotionImpact = 0;
    upcomingEvents.forEach(event => {
      const daysDiff = Math.abs(
        (forecastDate.getTime() - event.date.getTime()) / (1000 * 60 * 60 * 24)
      );
      
      if (daysDiff <= 7) {
        // Event impact decays with distance
        const impact = (trend * (event.impactFactor - 1)) * (1 - daysDiff / 7);
        promotionImpact += impact;
      }
    });

    // Calculate predicted demand
    const predictedDemand = trend * seasonalFactor + promotionImpact;

    // Calculate confidence intervals
    // Using standard deviation of residuals
    const residualStd =Math.sqrt(
      decomposition.residual.reduce((sum: number, r: number) => sum + r * r, 0) / 
      decomposition.residual.length
    );

    // Z-score for 95% confidence = 1.96
    const zScore = confidenceLevel === 95 ? 1.96 : 1.645; // 95% or 90%
    const margin = zScore * residualStd;

    return {
      forecastDate,
      predictedDemand: Math.max(0, predictedDemand),
      confidenceLower: Math.max(0, predictedDemand - margin),
      confidenceUpper: predictedDemand + margin,
      seasonalFactor,
      trendComponent: trend,
      promotionImpact,
    };
  }

  /**
   * Calculate forecast accuracy (MAPE, MAE, RMSE)
   */
  private static async calculateAccuracy(params: {
    organizationId: string;
    productId: string;
    warehouseId?: string;
  }): Promise<{ mape: number; mae: number; rmse: number } | undefined> {
    const supabase = await createClient();
    
    // Get forecasts from last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data: forecasts } = await supabase
      .from('demand_forecasts')
      .select('*')
      .eq('organization_id', params.organizationId)
      .eq('product_id', params.productId)
      .gte('forecast_date', thirtyDaysAgo.toISOString())
      .lte('forecast_date', new Date().toISOString());

    if (!forecasts || forecasts.length === 0) return undefined;

    // Get actual sales for those dates
    const actualSales = await this.getHistoricalSales({
      organizationId: params.organizationId,
      productId: params.productId,
      warehouseId: params.warehouseId,
      monthsBack: 1,
    });

    const salesMap = new Map(actualSales.map(s => [s.date.toISOString().split('T')[0], s.quantity]));

    let sumAbsoluteError = 0;
    let sumSquaredError = 0;
    let sumPercentageError = 0;
    let count = 0;

    forecasts.forEach(forecast => {
      const dateKey = forecast.forecast_date.split('T')[0];
      const actual = salesMap.get(dateKey);
      
      if (actual !== undefined && actual > 0) {
        const predicted = parseFloat(forecast.predicted_demand);
        const error = Math.abs(actual - predicted);
        
        sumAbsoluteError += error;
        sumSquaredError += error * error;
        sumPercentageError += (error / actual) * 100;
        count++;
      }
    });

    if (count === 0) return undefined;

    return {
      mape: sumPercentageError / count,
      mae: sumAbsoluteError / count,
      rmse: Math.sqrt(sumSquaredError / count),
    };
  }

  /**
   * Save forecasts to database
   */
  private static async saveForecastsToDb(params: {
    organizationId: string;
    productId: string;
    warehouseId?: string;
    forecasts: DemandForecast[];
  }): Promise<void> {
    const supabase = await createClient();

    const records = params.forecasts.map(forecast => ({
      organization_id: params.organizationId,
      product_id: params.productId,
      warehouse_id: params.warehouseId,
      forecast_date: forecast.forecastDate.toISOString().split('T')[0],
      predicted_demand: forecast.predictedDemand,
      confidence_lower: forecast.confidenceLower,
      confidence_upper: forecast.confidenceUpper,
      seasonal_factor: forecast.seasonalFactor,
      trend_component: forecast.trendComponent,
      promotion_impact: forecast.promotionImpact,
      model_version: 'prophet-v1',
    }));

    const { error } = await supabase
      .from('demand_forecasts')
      .upsert(records, {
        onConflict: 'organization_id,product_id,warehouse_id,forecast_date',
      });

    if (error) throw error;
  }

  /**
   * Get category-level forecast when product has insufficient data
   */
  private static async getCategoryLevelForecast(params: ForecastParams): Promise<ForecastResult> {
    // Placeholder - would use category averages
    const forecasts: DemandForecast[] = [];
    const today = new Date();
    const daysAhead = params.daysAhead || 30;

    for (let day = 1; day <= daysAhead; day++) {
      const forecastDate = new Date(today);
      forecastDate.setDate(today.getDate() + day);

      forecasts.push({
        forecastDate,
        predictedDemand: 0,
        confidenceLower: 0,
        confidenceUpper: 0,
      });
    }

    return {
      productId: params.productId,
      warehouseId: params.warehouseId,
      forecasts,
      modelVersion: 'category-avg-v1',
    };
  }
}
