// @ts-nocheck
/**
 * AI Cost Tracker
 * 
 * Tracks and monitors costs for all AWS AI services
 * Implements budget controls and alerts
 */

import { getAWSConfig, getCostControlSettings } from '@/lib/config/aws-config';

export interface CostEntry {
  service: string;
  operation: string;
  cost: number;
  timestamp: number;
  userId?: string;
  tenantId?: string;
  tokensUsed?: number;
  cached: boolean;
}

export interface CostSummary {
  totalCost: number;
  costByService: Record<string, number>;
  costByOperation: Record<string, number>;
  totalTokens: number;
  cacheHitRate: number;
  costSaved: number;
  period: {
    start: number;
    end: number;
  };
}

export interface BudgetAlert {
  level: 'warning' | 'critical' | 'exceeded';
  message: string;
  currentSpend: number;
  budgetLimit: number;
  percentage: number;
  timestamp: number;
}

export interface ServicePricing {
  service: string;
  pricePerToken?: number;
  pricePerRequest?: number;
  pricePerMinute?: number;
  pricePerCharacter?: number;
}

/**
 * Cost tracking and budget management for AI services
 */
export class AICostTracker {
  private costs: CostEntry[];
  private dailyCosts: Map<string, number>; // date -> cost
  private monthlyCosts: Map<string, number>; // month -> cost
  private servicePricing: Map<string, ServicePricing>;
  private budgetAlerts: BudgetAlert[];
  private costControlSettings: ReturnType<typeof getCostControlSettings>;

  constructor() {
    this.costs = [];
    this.dailyCosts = new Map();
    this.monthlyCosts = new Map();
    this.budgetAlerts = [];
    this.costControlSettings = getCostControlSettings();
    this.servicePricing = new Map();
    this.initializePricing();
  }

  /**
   * Initialize pricing for AWS AI services
   * Prices are approximate and should be updated based on actual AWS pricing
   */
  private initializePricing(): void {
    // AWS Bedrock pricing (approximate for GPT-4 equivalent)
    this.servicePricing.set('bedrock', {
      service: 'bedrock',
      pricePerToken: 0.00002, // $0.02 per 1K tokens
    });

    // AWS Translate pricing
    this.servicePricing.set('translate', {
      service: 'translate',
      pricePerCharacter: 0.000015, // $15 per 1M characters
    });

    // AWS Transcribe pricing
    this.servicePricing.set('transcribe', {
      service: 'transcribe',
      pricePerMinute: 0.024, // $0.024 per minute
    });

    // AWS Polly pricing
    this.servicePricing.set('polly', {
      service: 'polly',
      pricePerCharacter: 0.000004, // $4 per 1M characters
    });

    // AWS Comprehend pricing
    this.servicePricing.set('comprehend', {
      service: 'comprehend',
      pricePerRequest: 0.0001, // $0.0001 per request
    });

    // AWS Forecast pricing
    this.servicePricing.set('forecast', {
      service: 'forecast',
      pricePerRequest: 0.60, // $0.60 per 1000 forecasts
    });

    // AWS SageMaker pricing (approximate for real-time inference)
    this.servicePricing.set('sagemaker', {
      service: 'sagemaker',
      pricePerRequest: 0.001, // Varies by instance type
    });
  }

  /**
   * Track a cost entry
   */
  trackCost(entry: CostEntry): void {
    this.costs.push(entry);

    // Update daily costs
    const date = this.getDateKey(entry.timestamp);
    const currentDailyCost = this.dailyCosts.get(date) || 0;
    this.dailyCosts.set(date, currentDailyCost + entry.cost);

    // Update monthly costs
    const month = this.getMonthKey(entry.timestamp);
    const currentMonthlyCost = this.monthlyCosts.get(month) || 0;
    this.monthlyCosts.set(month, currentMonthlyCost + entry.cost);

    // Check budget thresholds
    this.checkBudgetThresholds();
  }

  /**
   * Calculate cost for Bedrock (token-based)
   */
  calculateBedrockCost(tokensUsed: number): number {
    const pricing = this.servicePricing.get('bedrock');
    if (!pricing || !pricing.pricePerToken) return 0;
    return tokensUsed * pricing.pricePerToken;
  }

  /**
   * Calculate cost for Translate (character-based)
   */
  calculateTranslateCost(characters: number): number {
    const pricing = this.servicePricing.get('translate');
    if (!pricing || !pricing.pricePerCharacter) return 0;
    return characters * pricing.pricePerCharacter;
  }

  /**
   * Calculate cost for Transcribe (minute-based)
   */
  calculateTranscribeCost(minutes: number): number {
    const pricing = this.servicePricing.get('transcribe');
    if (!pricing || !pricing.pricePerMinute) return 0;
    return minutes * pricing.pricePerMinute;
  }

  /**
   * Calculate cost for Polly (character-based)
   */
  calculatePollyCost(characters: number): number {
    const pricing = this.servicePricing.get('polly');
    if (!pricing || !pricing.pricePerCharacter) return 0;
    return characters * pricing.pricePerCharacter;
  }

  /**
   * Calculate cost for Comprehend (request-based)
   */
  calculateComprehendCost(requests: number): number {
    const pricing = this.servicePricing.get('comprehend');
    if (!pricing || !pricing.pricePerRequest) return 0;
    return requests * pricing.pricePerRequest;
  }

  /**
   * Calculate cost for Forecast (request-based)
   */
  calculateForecastCost(forecasts: number): number {
    const pricing = this.servicePricing.get('forecast');
    if (!pricing || !pricing.pricePerRequest) return 0;
    return (forecasts / 1000) * pricing.pricePerRequest;
  }

  /**
   * Calculate cost for SageMaker (request-based)
   */
  calculateSageMakerCost(requests: number): number {
    const pricing = this.servicePricing.get('sagemaker');
    if (!pricing || !pricing.pricePerRequest) return 0;
    return requests * pricing.pricePerRequest;
  }

  /**
   * Get cost summary for a time period
   */
  getCostSummary(startTime: number, endTime: number): CostSummary {
    const periodCosts = this.costs.filter(
      entry => entry.timestamp >= startTime && entry.timestamp <= endTime
    );

    const totalCost = periodCosts.reduce((sum, entry) => sum + entry.cost, 0);
    const totalTokens = periodCosts.reduce((sum, entry) => sum + (entry.tokensUsed || 0), 0);
    
    const costByService: Record<string, number> = {};
    const costByOperation: Record<string, number> = {};
    
    let cachedRequests = 0;
    let totalRequests = periodCosts.length;

    periodCosts.forEach(entry => {
      // Cost by service
      costByService[entry.service] = (costByService[entry.service] || 0) + entry.cost;
      
      // Cost by operation
      const key = `${entry.service}:${entry.operation}`;
      costByOperation[key] = (costByOperation[key] || 0) + entry.cost;
      
      // Cache stats
      if (entry.cached) {
        cachedRequests++;
      }
    });

    const cacheHitRate = totalRequests > 0 ? cachedRequests / totalRequests : 0;
    
    // Estimate cost saved from caching (assuming cached requests would have cost the same)
    const costSaved = periodCosts
      .filter(entry => entry.cached)
      .reduce((sum, entry) => sum + entry.cost, 0);

    return {
      totalCost,
      costByService,
      costByOperation,
      totalTokens,
      cacheHitRate,
      costSaved,
      period: {
        start: startTime,
        end: endTime,
      },
    };
  }

  /**
   * Get today's cost
   */
  getTodayCost(): number {
    const today = this.getDateKey(Date.now());
    return this.dailyCosts.get(today) || 0;
  }

  /**
   * Get this month's cost
   */
  getMonthCost(): number {
    const month = this.getMonthKey(Date.now());
    return this.monthlyCosts.get(month) || 0;
  }

  /**
   * Check if daily budget is exceeded
   */
  isDailyBudgetExceeded(): boolean {
    const todayCost = this.getTodayCost();
    return todayCost >= this.costControlSettings.dailyBudget;
  }

  /**
   * Check if monthly budget is exceeded
   */
  isMonthlyBudgetExceeded(): boolean {
    const monthCost = this.getMonthCost();
    return monthCost >= this.costControlSettings.monthlyBudget;
  }

  /**
   * Check budget thresholds and create alerts
   */
  private checkBudgetThresholds(): void {
    const todayCost = this.getTodayCost();
    const monthCost = this.getMonthCost();
    const now = Date.now();

    // Check daily budget
    const dailyPercentage = (todayCost / this.costControlSettings.dailyBudget) * 100;
    if (dailyPercentage >= this.costControlSettings.criticalThreshold) {
      this.addAlert({
        level: 'critical',
        message: `Daily AI cost has reached ${dailyPercentage.toFixed(1)}% of budget`,
        currentSpend: todayCost,
        budgetLimit: this.costControlSettings.dailyBudget,
        percentage: dailyPercentage,
        timestamp: now,
      });
    } else if (dailyPercentage >= this.costControlSettings.warningThreshold) {
      this.addAlert({
        level: 'warning',
        message: `Daily AI cost has reached ${dailyPercentage.toFixed(1)}% of budget`,
        currentSpend: todayCost,
        budgetLimit: this.costControlSettings.dailyBudget,
        percentage: dailyPercentage,
        timestamp: now,
      });
    }

    // Check monthly budget
    const monthlyPercentage = (monthCost / this.costControlSettings.monthlyBudget) * 100;
    if (monthlyPercentage >= this.costControlSettings.criticalThreshold) {
      this.addAlert({
        level: 'critical',
        message: `Monthly AI cost has reached ${monthlyPercentage.toFixed(1)}% of budget`,
        currentSpend: monthCost,
        budgetLimit: this.costControlSettings.monthlyBudget,
        percentage: monthlyPercentage,
        timestamp: now,
      });
    } else if (monthlyPercentage >= this.costControlSettings.warningThreshold) {
      this.addAlert({
        level: 'warning',
        message: `Monthly AI cost has reached ${monthlyPercentage.toFixed(1)}% of budget`,
        currentSpend: monthCost,
        budgetLimit: this.costControlSettings.monthlyBudget,
        percentage: monthlyPercentage,
        timestamp: now,
      });
    }
  }

  /**
   * Add a budget alert
   */
  private addAlert(alert: BudgetAlert): void {
    // Avoid duplicate alerts within 1 hour
    const recentAlert = this.budgetAlerts.find(
      a => a.level === alert.level && 
           a.timestamp > Date.now() - 3600000 // 1 hour
    );

    if (!recentAlert) {
      this.budgetAlerts.push(alert);
      console.warn(`[AICostTracker] ${alert.level.toUpperCase()}: ${alert.message}`);
    }
  }

  /**
   * Get recent budget alerts
   */
  getAlerts(since?: number): BudgetAlert[] {
    if (since) {
      return this.budgetAlerts.filter(alert => alert.timestamp >= since);
    }
    return [...this.budgetAlerts];
  }

  /**
   * Clear old alerts
   */
  clearOldAlerts(olderThan: number = 86400000): void {
    const cutoff = Date.now() - olderThan;
    this.budgetAlerts = this.budgetAlerts.filter(alert => alert.timestamp >= cutoff);
  }

  /**
   * Get date key for daily tracking (YYYY-MM-DD)
   */
  private getDateKey(timestamp: number): string {
    const date = new Date(timestamp);
    return date.toISOString().split('T')[0];
  }

  /**
   * Get month key for monthly tracking (YYYY-MM)
   */
  private getMonthKey(timestamp: number): string {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  /**
   * Export cost data for analysis
   */
  exportCosts(startTime?: number, endTime?: number): CostEntry[] {
    if (startTime && endTime) {
      return this.costs.filter(
        entry => entry.timestamp >= startTime && entry.timestamp <= endTime
      );
    }
    return [...this.costs];
  }

  /**
   * Reset all cost tracking (useful for testing)
   */
  reset(): void {
    this.costs = [];
    this.dailyCosts.clear();
    this.monthlyCosts.clear();
    this.budgetAlerts = [];
  }
}

/**
 * Singleton instance of cost tracker
 */
let costTrackerInstance: AICostTracker | null = null;

/**
 * Get singleton cost tracker instance
 */
export function getCostTracker(): AICostTracker {
  if (!costTrackerInstance) {
    costTrackerInstance = new AICostTracker();
  }
  return costTrackerInstance;
}

/**
 * Reset cost tracker (useful for testing)
 */
export function resetCostTracker(): void {
  costTrackerInstance = null;
}

/**
 * Helper function to track cost for an operation
 */
export function trackOperationCost(
  service: string,
  operation: string,
  cost: number,
  options: {
    userId?: string;
    tenantId?: string;
    tokensUsed?: number;
    cached?: boolean;
  } = {}
): void {
  const tracker = getCostTracker();
  tracker.trackCost({
    service,
    operation,
    cost,
    timestamp: Date.now(),
    userId: options.userId,
    tenantId: options.tenantId,
    tokensUsed: options.tokensUsed,
    cached: options.cached || false,
  });
}
