'use client';

/**
 * AI Costs Admin Dashboard
 * 
 * Comprehensive dashboard for monitoring and managing AWS AI service costs
 */

import { useState, useEffect } from 'react';

interface CostMetrics {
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

interface BudgetStatus {
  daily: {
    spent: number;
    budget: number;
    remaining: number;
    percentage: number;
    status: 'healthy' | 'warning' | 'critical' | 'exceeded';
  };
  monthly: {
    spent: number;
    budget: number;
    remaining: number;
    percentage: number;
    status: 'healthy' | 'warning' | 'critical' | 'exceeded';
  };
  alerts: Array<{
    level: string;
    message: string;
    timestamp: number;
  }>;
}

interface CachingMetrics {
  hitRate: number;
  totalRequests: number;
  cachedRequests: number;
  uncachedRequests: number;
  costSaved: number;
  potentialSavings: number;
  byService: Record<string, { hitRate: number; saved: number }>;
  targetHitRate: number;
  meetsTarget: boolean;
}

export default function AICostsDashboard() {
  const [metrics, setMetrics] = useState<CostMetrics | null>(null);
  const [budgetStatus, setBudgetStatus] = useState<BudgetStatus | null>(null);
  const [cachingMetrics, setCachingMetrics] = useState<CachingMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Distinguishes "not signed in" and "not an administrator" from a genuine failure. */
  const [accessState, setAccessState] = useState<'unauthenticated' | 'forbidden' | null>(null);

  useEffect(() => {
    loadDashboardData();

    // Refresh every 30 seconds
    const interval = setInterval(loadDashboardData, 30000);
    return () => clearInterval(interval);
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);

      // Fetch all dashboard data
      const [metricsRes, budgetRes, cachingRes] = await Promise.all([
        fetch('/api/admin/ai-costs/metrics'),
        fetch('/api/admin/ai-costs/budget'),
        fetch('/api/admin/ai-costs/caching'),
      ]);

      const responses = [metricsRes, budgetRes, cachingRes];

      // These endpoints are gated to administrators by middleware. Collapsing every
      // non-OK response into "Failed to load dashboard data" showed a signed-in seller
      // a red "Error" box that read like a system fault rather than a permission one.
      // Separate the authorization cases so the page can say what actually happened.
      if (responses.some((r) => r.status === 401)) {
        setAccessState('unauthenticated');
        setError(null);
        return;
      }
      if (responses.some((r) => r.status === 403)) {
        setAccessState('forbidden');
        setError(null);
        return;
      }

      const failed = responses.find((r) => !r.ok);
      if (failed) {
        let detail = '';
        try {
          const body = await failed.clone().json();
          detail = body?.error || body?.message || '';
        } catch {
          // non-JSON body; fall back to the status text
        }
        throw new Error(
          `Request to ${new URL(failed.url).pathname} failed (${failed.status})${detail ? `: ${detail}` : ''}`
        );
      }

      const [metricsData, budgetData, cachingData] = await Promise.all([
        metricsRes.json(),
        budgetRes.json(),
        cachingRes.json(),
      ]);

      setMetrics(metricsData);
      setBudgetStatus(budgetData);
      setCachingMetrics(cachingData);
      setAccessState(null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'text-green-600';
      case 'warning': return 'text-yellow-600';
      case 'critical': return 'text-orange-600';
      case 'exceeded': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  const getStatusBadge = (status: string) => {
    const colors = {
      healthy: 'bg-green-100 text-green-800',
      warning: 'bg-yellow-100 text-yellow-800',
      critical: 'bg-orange-100 text-orange-800',
      exceeded: 'bg-red-100 text-red-800',
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  if (loading && !metrics) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading AI costs dashboard...</p>
        </div>
      </div>
    );
  }

  if (accessState === 'unauthenticated') {
    return (
      <div className="container mx-auto p-6">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 max-w-xl">
          <h3 className="text-blue-900 font-semibold mb-2">Sign in required</h3>
          <p className="text-blue-800 mb-4">
            Your session has expired. Sign in again to view AI cost monitoring.
          </p>
          <a
            href="/login"
            className="inline-block px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Go to sign in
          </a>
        </div>
      </div>
    );
  }

  if (accessState === 'forbidden') {
    return (
      <div className="container mx-auto p-6">
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-6 max-w-xl">
          <h3 className="text-amber-900 font-semibold mb-2">Administrator access required</h3>
          <p className="text-amber-800 mb-4">
            AI cost monitoring is limited to administrator accounts. Your account does not
            have that role, so there is nothing to fix on your side — ask an administrator
            if you need access.
          </p>
          <a
            href="/dashboard"
            className="inline-block px-4 py-2 bg-amber-600 text-white rounded hover:bg-amber-700"
          >
            Back to dashboard
          </a>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 max-w-xl">
          <h3 className="text-red-800 font-semibold mb-2">Could not load AI cost data</h3>
          <p className="text-red-700 mb-4">{error}</p>
          <button
            onClick={loadDashboardData}
            className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">AI Costs Dashboard</h1>
          <p className="text-gray-600 mt-1">Monitor and manage AWS AI service costs</p>
        </div>
        <button
          onClick={loadDashboardData}
          className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
        >
          <span>🔄</span>
          Refresh
        </button>
      </div>

      {/* Budget Alerts */}
      {budgetStatus && budgetStatus.alerts.length > 0 && (
        <div className="space-y-2">
          {budgetStatus.alerts.map((alert, index) => (
            <div
              key={index}
              className={`border rounded-lg p-4 ${alert.level === 'critical' || alert.level === 'exceeded'
                  ? 'bg-red-50 border-red-200'
                  : 'bg-yellow-50 border-yellow-200'
                }`}
            >
              <div className="flex items-start gap-3">
                <span className="text-2xl">⚠️</span>
                <div className="flex-1">
                  <h3 className="font-semibold text-gray-900">{alert.level.toUpperCase()}</h3>
                  <p className="text-gray-700 mt-1">{alert.message}</p>
                  <span className="text-xs text-gray-500 mt-2 block">
                    {new Date(alert.timestamp).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Budget Status Cards */}
      {budgetStatus && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Daily Budget */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold">Daily Budget</h3>
              <span className={`px-2 py-1 rounded text-xs font-medium ${getStatusBadge(budgetStatus.daily.status)}`}>
                {budgetStatus.daily.status}
              </span>
            </div>
            <p className="text-sm text-gray-600 mb-4">Today&apos;s AI service spending</p>

            <div className="space-y-4">
              <div className="flex justify-between items-baseline">
                <span className="text-3xl font-bold text-gray-900">
                  ${budgetStatus.daily.spent.toFixed(2)}
                </span>
                <span className="text-gray-600">
                  of ${budgetStatus.daily.budget.toFixed(2)}
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all ${budgetStatus.daily.status === 'exceeded' ? 'bg-red-600' :
                      budgetStatus.daily.status === 'critical' ? 'bg-orange-600' :
                        budgetStatus.daily.status === 'warning' ? 'bg-yellow-600' :
                          'bg-green-600'
                    }`}
                  style={{ width: `${Math.min(budgetStatus.daily.percentage, 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-sm">
                <span className={getStatusColor(budgetStatus.daily.status)}>
                  {budgetStatus.daily.percentage.toFixed(1)}% used
                </span>
                <span className="text-gray-600">
                  ${budgetStatus.daily.remaining.toFixed(2)} remaining
                </span>
              </div>
            </div>
          </div>

          {/* Monthly Budget */}
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold">Monthly Budget</h3>
              <span className={`px-2 py-1 rounded text-xs font-medium ${getStatusBadge(budgetStatus.monthly.status)}`}>
                {budgetStatus.monthly.status}
              </span>
            </div>
            <p className="text-sm text-gray-600 mb-4">This month&apos;s AI service spending</p>

            <div className="space-y-4">
              <div className="flex justify-between items-baseline">
                <span className="text-3xl font-bold text-gray-900">
                  ${budgetStatus.monthly.spent.toFixed(2)}
                </span>
                <span className="text-gray-600">
                  of ${budgetStatus.monthly.budget.toFixed(2)}
                </span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className={`h-2 rounded-full transition-all ${budgetStatus.monthly.status === 'exceeded' ? 'bg-red-600' :
                      budgetStatus.monthly.status === 'critical' ? 'bg-orange-600' :
                        budgetStatus.monthly.status === 'warning' ? 'bg-yellow-600' :
                          'bg-green-600'
                    }`}
                  style={{ width: `${Math.min(budgetStatus.monthly.percentage, 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-sm">
                <span className={getStatusColor(budgetStatus.monthly.status)}>
                  {budgetStatus.monthly.percentage.toFixed(1)}% used
                </span>
                <span className="text-gray-600">
                  ${budgetStatus.monthly.remaining.toFixed(2)} remaining
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Key Metrics */}
      {metrics && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <p className="text-sm font-medium text-gray-600 mb-2">Today&apos;s Cost</p>
            <div className="text-2xl font-bold text-gray-900">
              ${metrics.current.today.toFixed(2)}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <p className="text-sm font-medium text-gray-600 mb-2">Monthly Projection</p>
            <div className="text-2xl font-bold text-gray-900">
              ${metrics.projected.monthlyProjection.toFixed(2)}
            </div>
            <p className="text-xs text-gray-600 mt-1">
              Avg: ${metrics.projected.dailyAverage.toFixed(2)}/day
            </p>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <p className="text-sm font-medium text-gray-600 mb-2">Cache Hit Rate</p>
            <div className="text-2xl font-bold text-gray-900">
              {(metrics.efficiency.cacheHitRate * 100).toFixed(1)}%
            </div>
            <p className="text-xs text-gray-600 mt-1">Target: 70%</p>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <p className="text-sm font-medium text-gray-600 mb-2">Cost Saved</p>
            <div className="text-2xl font-bold text-green-600">
              ${metrics.efficiency.costSaved.toFixed(2)}
            </div>
            <p className="text-xs text-gray-600 mt-1">From caching</p>
          </div>
        </div>
      )}

      {/* Detailed Sections */}
      <div className="space-y-6">
        {/* Cost by Service */}
        {metrics && (
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-2">Cost by Service</h3>
            <p className="text-sm text-gray-600 mb-4">Breakdown of costs by AWS AI service</p>
            <div className="space-y-3">
              {Object.entries(metrics.breakdown.byService)
                .sort(([, a], [, b]) => b - a)
                .map(([service, cost]) => {
                  const percentage = (cost / metrics.current.thisMonth) * 100;
                  return (
                    <div key={service} className="space-y-1">
                      <div className="flex justify-between items-center">
                        <span className="font-medium capitalize">{service}</span>
                        <span className="text-sm text-gray-600">
                          ${cost.toFixed(2)} ({percentage.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full transition-all"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* Caching Effectiveness */}
        {cachingMetrics && (
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-2">Caching Effectiveness</h3>
            <p className="text-sm text-gray-600 mb-4">Monitor caching performance to optimize costs</p>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div>
                <p className="text-sm text-gray-600 mb-1">Overall Hit Rate</p>
                <p className="text-3xl font-bold text-gray-900">
                  {(cachingMetrics.hitRate * 100).toFixed(1)}%
                </p>
                <span className={`inline-block px-2 py-1 rounded text-xs font-medium mt-2 ${cachingMetrics.meetsTarget ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                  }`}>
                  {cachingMetrics.meetsTarget ? 'Meets Target' : 'Below Target'}
                </span>
              </div>
              <div>
                <p className="text-sm text-gray-600 mb-1">Cost Saved</p>
                <p className="text-3xl font-bold text-green-600">
                  ${cachingMetrics.costSaved.toFixed(2)}
                </p>
                <p className="text-xs text-gray-600 mt-2">
                  Potential: ${cachingMetrics.potentialSavings.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="font-medium text-gray-900">Cache Hit Rate by Service</h4>
              {Object.entries(cachingMetrics.byService).map(([service, stats]) => (
                <div key={service} className="space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="capitalize">{service}</span>
                    <span className="text-sm text-gray-600">
                      {(stats.hitRate * 100).toFixed(1)}% (${stats.saved.toFixed(2)} saved)
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all ${stats.hitRate >= 0.7 ? 'bg-green-600' : 'bg-yellow-600'
                        }`}
                      style={{ width: `${stats.hitRate * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Cost by User */}
        {metrics && (
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-2">Cost by User</h3>
            <p className="text-sm text-gray-600 mb-4">Top users by AI service usage</p>
            {Object.keys(metrics.breakdown.byUser).length > 0 ? (
              <div className="space-y-3">
                {Object.entries(metrics.breakdown.byUser)
                  .sort(([, a], [, b]) => b - a)
                  .slice(0, 10)
                  .map(([userId, cost]) => {
                    const percentage = (cost / metrics.current.thisMonth) * 100;
                    return (
                      <div key={userId} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
                        <span className="font-medium">{userId}</span>
                        <span className="text-sm text-gray-600">
                          ${cost.toFixed(2)} ({percentage.toFixed(1)}%)
                        </span>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <p className="text-gray-600 text-center py-8">
                No user-specific cost data available
              </p>
            )}
          </div>
        )}

        {/* Daily Trends */}
        {metrics && metrics.trends.dailyCosts.length > 0 && (
          <div className="bg-white border border-gray-200 rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-2">Daily Cost Trends</h3>
            <p className="text-sm text-gray-600 mb-4">Cost trends over the past 7 days</p>
            <div className="space-y-2">
              {metrics.trends.dailyCosts.slice(-7).map((day) => (
                <div key={day.date} className="flex justify-between items-center py-2 border-b border-gray-100 last:border-0">
                  <span className="text-sm text-gray-700">{day.date}</span>
                  <span className="font-medium text-gray-900">₹{day.cost.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
