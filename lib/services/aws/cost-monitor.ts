// @ts-nocheck
/**
 * Cost Monitor
 * 
 * Real-time cost monitoring and tracking for AWS AI services
 * Provides detailed analytics and cost breakdowns
 */

import { getCostTracker, CostEntry, CostSummary } from './ai-cost-tracker';
import { getCostControlSettings } from '@/lib/config/aws-config';

export interface CostMetrics {
  current: {
    today: number;
    thisWeek: number;
    thisMonth: number;
  };
  projected: {
    dailyAverage: number;
    monthlyProjection: number;
  };
  breakdown: {
    byService: Record<string, number>;
    byOperation: Record<string, number>;
    byUser: Record<string, number>;
    byTenant: Record<string, number>;
  };
  efficiency: {
    cacheHitRate: number;
    costSaved: number;
    averageCostPerRequest: number;
  };
  trends: {
    dailyCosts: Array<{ date: string; cost: number }>;
    serviceTrends: Record<string, Array<{ date: string; cost: number }>>;
  };
}

export interface CostPerUser {
  userId: string;
  totalCost: number;
  requestCount: number;
  averageCostPerRequest: number;
  topServices: Array<{ service: string; cost: number }>;
}

export interface CostPerTransaction {
  transactionType: string;
  averageCost: number;
  totalTransactions: number;
  totalCost: number;
  costTrend: 'increasing' | 'decreasing' | 'stable';
}

/**
 * Real-time cost monitoring service
 */
export class CostMonitor {
  private costTracker = getCostTracker();
  private costControlSettings = getCostControlSettings();

  /**
   * Get comprehensive cost metrics
   */
  getCostMetrics(): CostMetrics {
    const now = Date.now();
    const todayStart = this.getStartOfDay(now);
    const weekStart = this.getStartOfWeek(now);
    const monthStart = this.getStartOfMonth(now);

    // Current costs
    const todaySummary = this.costTracker.getCostSummary(todayStart, now);
    const weekSummary = this.costTracker.getCostSummary(weekStart, now);
    const monthSummary = this.costTracker.getCostSummary(monthStart, now);

    // Calculate projections
    const daysInMonth = this.getDaysInMonth(now);
    const dayOfMonth = new Date(now).getDate();
    const dailyAverage = monthSummary.totalCost / dayOfMonth;
    const monthlyProjection = dailyAverage * daysInMonth;

    // Get breakdown by user and tenant
    const allCosts = this.costTracker.exportCosts(monthStart, now);
    const byUser: Record<string, number> = {};
    const byTenant: Record<string, number> = {};

    allCosts.forEach(entry => {
      if (entry.userId) {
        byUser[entry.userId] = (byUser[entry.userId] || 0) + entry.cost;
      }
      if (entry.tenantId) {
        byTenant[entry.tenantId] = (byTenant[entry.tenantId] || 0) + entry.cost;
      }
    });

    // Calculate trends
    const dailyCosts = this.calculateDailyTrends(monthStart, now);
    const serviceTrends = this.calculateServiceTrends(monthStart, now);

    return {
      current: {
        today: todaySummary.totalCost,
        thisWeek: weekSummary.totalCost,
        thisMonth: monthSummary.totalCost,
      },
      projected: {
        dailyAverage,
        monthlyProjection,
      },
      breakdown: {
        byService: monthSummary.costByService,
        byOperation: monthSummary.costByOperation,
        byUser,
        byTenant,
      },
      efficiency: {
        cacheHitRate: monthSummary.cacheHitRate,
        costSaved: monthSummary.costSaved,
        averageCostPerRequest: allCosts.length > 0 
          ? monthSummary.totalCost / allCosts.length 
          : 0,
      },
      trends: {
        dailyCosts,
        serviceTrends,
      },
    };
  }

  /**
   * Get cost per user metrics
   */
  getCostPerUser(startTime?: number, endTime?: number): CostPerUser[] {
    const start = startTime || this.getStartOfMonth(Date.now());
    const end = endTime || Date.now();
    const costs = this.costTracker.exportCosts(start, end);

    const userCosts = new Map<string, CostEntry[]>();
    
    costs.forEach(entry => {
      if (entry.userId) {
        if (!userCosts.has(entry.userId)) {
          userCosts.set(entry.userId, []);
        }
        userCosts.get(entry.userId)!.push(entry);
      }
    });

    const result: CostPerUser[] = [];

    userCosts.forEach((entries, userId) => {
      const totalCost = entries.reduce((sum, e) => sum + e.cost, 0);
      const requestCount = entries.length;
      
      // Calculate top services for this user
      const serviceCosts = new Map<string, number>();
      entries.forEach(entry => {
        serviceCosts.set(
          entry.service,
          (serviceCosts.get(entry.service) || 0) + entry.cost
        );
      });

      const topServices = Array.from(serviceCosts.entries())
        .map(([service, cost]) => ({ service, cost }))
        .sort((a, b) => b.cost - a.cost)
        .slice(0, 5);

      result.push({
        userId,
        totalCost,
        requestCount,
        averageCostPerRequest: totalCost / requestCount,
        topServices,
      });
    });

    return result.sort((a, b) => b.totalCost - a.totalCost);
  }

  /**
   * Get cost per transaction type
   */
  getCostPerTransaction(): CostPerTransaction[] {
    const monthStart = this.getStartOfMonth(Date.now());
    const now = Date.now();
    const costs = this.costTracker.exportCosts(monthStart, now);

    const transactionCosts = new Map<string, CostEntry[]>();
    
    costs.forEach(entry => {
      const key = `${entry.service}:${entry.operation}`;
      if (!transactionCosts.has(key)) {
        transactionCosts.set(key, []);
      }
      transactionCosts.get(key)!.push(entry);
    });

    const result: CostPerTransaction[] = [];

    transactionCosts.forEach((entries, transactionType) => {
      const totalCost = entries.reduce((sum, e) => sum + e.cost, 0);
      const totalTransactions = entries.length;
      const averageCost = totalCost / totalTransactions;

      // Calculate trend (compare first half vs second half of month)
      const midpoint = monthStart + (now - monthStart) / 2;
      const firstHalf = entries.filter(e => e.timestamp < midpoint);
      const secondHalf = entries.filter(e => e.timestamp >= midpoint);

      const firstHalfAvg = firstHalf.length > 0
        ? firstHalf.reduce((sum, e) => sum + e.cost, 0) / firstHalf.length
        : 0;
      const secondHalfAvg = secondHalf.length > 0
        ? secondHalf.reduce((sum, e) => sum + e.cost, 0) / secondHalf.length
        : 0;

      let costTrend: 'increasing' | 'decreasing' | 'stable' = 'stable';
      if (secondHalfAvg > firstHalfAvg * 1.1) {
        costTrend = 'increasing';
      } else if (secondHalfAvg < firstHalfAvg * 0.9) {
        costTrend = 'decreasing';
      }

      result.push({
        transactionType,
        averageCost,
        totalTransactions,
        totalCost,
        costTrend,
      });
    });

    return result.sort((a, b) => b.totalCost - a.totalCost);
  }

  /**
   * Get caching effectiveness metrics
   */
  getCachingMetrics() {
    const monthStart = this.getStartOfMonth(Date.now());
    const now = Date.now();
    const summary = this.costTracker.getCostSummary(monthStart, now);
    const costs = this.costTracker.exportCosts(monthStart, now);

    const cacheStats = {
      hitRate: summary.cacheHitRate,
      totalRequests: costs.length,
      cachedRequests: costs.filter(e => e.cached).length,
      uncachedRequests: costs.filter(e => !e.cached).length,
      costSaved: summary.costSaved,
      potentialSavings: costs.filter(e => !e.cached).reduce((sum, e) => sum + e.cost, 0),
    };

    // Calculate cache hit rate by service
    const byService: Record<string, { hitRate: number; saved: number }> = {};
    
    const serviceGroups = new Map<string, CostEntry[]>();
    costs.forEach(entry => {
      if (!serviceGroups.has(entry.service)) {
        serviceGroups.set(entry.service, []);
      }
      serviceGroups.get(entry.service)!.push(entry);
    });

    serviceGroups.forEach((entries, service) => {
      const cached = entries.filter(e => e.cached).length;
      const total = entries.length;
      const saved = entries.filter(e => e.cached).reduce((sum, e) => sum + e.cost, 0);
      
      byService[service] = {
        hitRate: total > 0 ? cached / total : 0,
        saved,
      };
    });

    return {
      ...cacheStats,
      byService,
      targetHitRate: 0.7, // 70% target
      meetsTarget: cacheStats.hitRate >= 0.7,
    };
  }

  /**
   * Get budget status
   */
  getBudgetStatus() {
    const todayCost = this.costTracker.getTodayCost();
    const monthCost = this.costTracker.getMonthCost();

    const dailyPercentage = (todayCost / this.costControlSettings.dailyBudget) * 100;
    const monthlyPercentage = (monthCost / this.costControlSettings.monthlyBudget) * 100;

    return {
      daily: {
        spent: todayCost,
        budget: this.costControlSettings.dailyBudget,
        remaining: Math.max(0, this.costControlSettings.dailyBudget - todayCost),
        percentage: dailyPercentage,
        status: this.getBudgetStatusLevel(dailyPercentage),
      },
      monthly: {
        spent: monthCost,
        budget: this.costControlSettings.monthlyBudget,
        remaining: Math.max(0, this.costControlSettings.monthlyBudget - monthCost),
        percentage: monthlyPercentage,
        status: this.getBudgetStatusLevel(monthlyPercentage),
      },
      alerts: this.costTracker.getAlerts(Date.now() - 86400000), // Last 24 hours
    };
  }

  /**
   * Check if throttling should be enabled
   */
  shouldThrottle(): boolean {
    const todayCost = this.costTracker.getTodayCost();
    const monthCost = this.costTracker.getMonthCost();

    const dailyPercentage = (todayCost / this.costControlSettings.dailyBudget) * 100;
    const monthlyPercentage = (monthCost / this.costControlSettings.monthlyBudget) * 100;

    // Throttle if either daily or monthly budget exceeds critical threshold
    return dailyPercentage >= this.costControlSettings.criticalThreshold ||
           monthlyPercentage >= this.costControlSettings.criticalThreshold;
  }

  /**
   * Get throttling recommendations
   */
  getThrottlingRecommendations() {
    const metrics = this.getCostMetrics();
    const recommendations: string[] = [];

    // Check if caching can be improved
    if (metrics.efficiency.cacheHitRate < 0.7) {
      recommendations.push(
        `Improve caching: Current hit rate is ${(metrics.efficiency.cacheHitRate * 100).toFixed(1)}%, target is 70%`
      );
    }

    // Check for expensive services
    const sortedServices = Object.entries(metrics.breakdown.byService)
      .sort(([, a], [, b]) => b - a);

    if (sortedServices.length > 0) {
      const [topService, topCost] = sortedServices[0];
      const totalCost = metrics.current.thisMonth;
      const percentage = (topCost / totalCost) * 100;

      if (percentage > 50) {
        recommendations.push(
          `${topService} accounts for ${percentage.toFixed(1)}% of costs. Consider optimizing usage.`
        );
      }
    }

    // Check for high-cost users
    const userCosts = this.getCostPerUser();
    if (userCosts.length > 0 && userCosts[0].totalCost > metrics.current.thisMonth * 0.2) {
      recommendations.push(
        `Top user accounts for ${((userCosts[0].totalCost / metrics.current.thisMonth) * 100).toFixed(1)}% of costs`
      );
    }

    // Check projected costs
    if (metrics.projected.monthlyProjection > this.costControlSettings.monthlyBudget) {
      const overage = metrics.projected.monthlyProjection - this.costControlSettings.monthlyBudget;
      recommendations.push(
        `Projected to exceed monthly budget by $${overage.toFixed(2)}`
      );
    }

    return recommendations;
  }

  /**
   * Calculate daily cost trends
   */
  private calculateDailyTrends(startTime: number, endTime: number) {
    const costs = this.costTracker.exportCosts(startTime, endTime);
    const dailyMap = new Map<string, number>();

    costs.forEach(entry => {
      const date = new Date(entry.timestamp).toISOString().split('T')[0];
      dailyMap.set(date, (dailyMap.get(date) || 0) + entry.cost);
    });

    return Array.from(dailyMap.entries())
      .map(([date, cost]) => ({ date, cost }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Calculate service-specific trends
   */
  private calculateServiceTrends(startTime: number, endTime: number) {
    const costs = this.costTracker.exportCosts(startTime, endTime);
    const serviceTrends: Record<string, Map<string, number>> = {};

    costs.forEach(entry => {
      if (!serviceTrends[entry.service]) {
        serviceTrends[entry.service] = new Map();
      }
      const date = new Date(entry.timestamp).toISOString().split('T')[0];
      const current = serviceTrends[entry.service].get(date) || 0;
      serviceTrends[entry.service].set(date, current + entry.cost);
    });

    const result: Record<string, Array<{ date: string; cost: number }>> = {};

    Object.entries(serviceTrends).forEach(([service, dateMap]) => {
      result[service] = Array.from(dateMap.entries())
        .map(([date, cost]) => ({ date, cost }))
        .sort((a, b) => a.date.localeCompare(b.date));
    });

    return result;
  }

  /**
   * Get budget status level
   */
  private getBudgetStatusLevel(percentage: number): 'healthy' | 'warning' | 'critical' | 'exceeded' {
    if (percentage >= 100) return 'exceeded';
    if (percentage >= this.costControlSettings.criticalThreshold) return 'critical';
    if (percentage >= this.costControlSettings.warningThreshold) return 'warning';
    return 'healthy';
  }

  /**
   * Get start of day timestamp
   */
  private getStartOfDay(timestamp: number): number {
    const date = new Date(timestamp);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  }

  /**
   * Get start of week timestamp
   */
  private getStartOfWeek(timestamp: number): number {
    const date = new Date(timestamp);
    const day = date.getDay();
    const diff = date.getDate() - day;
    date.setDate(diff);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  }

  /**
   * Get start of month timestamp
   */
  private getStartOfMonth(timestamp: number): number {
    const date = new Date(timestamp);
    date.setDate(1);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  }

  /**
   * Get number of days in current month
   */
  private getDaysInMonth(timestamp: number): number {
    const date = new Date(timestamp);
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  }
}

/**
 * Singleton instance
 */
let costMonitorInstance: CostMonitor | null = null;

/**
 * Get singleton cost monitor instance
 */
export function getCostMonitor(): CostMonitor {
  if (!costMonitorInstance) {
    costMonitorInstance = new CostMonitor();
  }
  return costMonitorInstance;
}

/**
 * Reset cost monitor (useful for testing)
 */
export function resetCostMonitor(): void {
  costMonitorInstance = null;
}
