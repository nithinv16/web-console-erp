'use client';

/**
 * Performance Benchmarking Tool
 * 
 * Compare business performance against:
 * - Anonymized MSME data
 * - Industry averages
 * - Percentile rankings
 * - Identify improvement opportunities
 * 
 * Requirement: 9.6
 */

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  businessIntelligenceService,
  type BenchmarkData
} from '@/lib/services/ai/business-intelligence';

export default function PerformanceBenchmarkingPage() {
  const { user } = useAuth();
  const [benchmarks, setBenchmarks] = useState<BenchmarkData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState('en');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'financial' | 'operational' | 'customer'>('all');

  const metricCategories = {
    financial: [
      'revenue_growth',
      'profit_margin',
      'gross_margin',
      'net_profit_ratio',
      'return_on_investment'
    ],
    operational: [
      'inventory_turnover',
      'stock_accuracy',
      'order_fulfillment_time',
      'supplier_lead_time',
      'warehouse_efficiency'
    ],
    customer: [
      'customer_retention',
      'customer_acquisition_cost',
      'average_order_value',
      'repeat_purchase_rate',
      'customer_lifetime_value'
    ]
  };

  useEffect(() => {
    loadBenchmarks();
  }, [selectedCategory, user?.id]);

  const loadBenchmarks = async () => {
    if (!user?.id) return;

    try {
      setLoading(true);
      setError(null);

      // businessIntelligenceService names this parameter `companyId`, but every query
      // it feeds uses it as `orders.seller_id`, so the signed-in seller's id is the
      // correct value. It was hardcoded to the placeholder 'company-123', which failed
      // with `22P02 invalid input syntax for type uuid`.
      const companyId = user.id;

      // Get metrics based on selected category
      let metrics: string[];
      if (selectedCategory === 'all') {
        metrics = [
          ...metricCategories.financial,
          ...metricCategories.operational,
          ...metricCategories.customer
        ];
      } else {
        metrics = metricCategories[selectedCategory];
      }

      const benchmarkData = await businessIntelligenceService.benchmarkPerformance(
        companyId,
        metrics
      );

      setBenchmarks(benchmarkData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load benchmarks');
    } finally {
      setLoading(false);
    }
  };

  const getCategoryBenchmarks = (category: keyof typeof metricCategories) => {
    return benchmarks.filter(b => metricCategories[category].includes(b.metric));
  };

  const getOverallScore = () => {
    if (benchmarks.length === 0) return 0;
    const avgPercentile = benchmarks.reduce((sum, b) => sum + b.percentile, 0) / benchmarks.length;
    return Math.round(avgPercentile);
  };

  const getPerformanceLevel = (percentile: number): { label: string; color: string } => {
    if (percentile >= 75) {
      return {
        label: language === 'hi' ? 'उत्कृष्ट' : 'Excellent',
        color: 'green'
      };
    } else if (percentile >= 50) {
      return {
        label: language === 'hi' ? 'अच्छा' : 'Good',
        color: 'blue'
      };
    } else if (percentile >= 25) {
      return {
        label: language === 'hi' ? 'औसत' : 'Average',
        color: 'yellow'
      };
    } else {
      return {
        label: language === 'hi' ? 'सुधार की आवश्यकता' : 'Needs Improvement',
        color: 'red'
      };
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">
            {language === 'hi' ? 'बेंचमार्क लोड हो रहे हैं...' : 'Loading benchmarks...'}
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="text-red-600 text-xl mb-4">⚠️ Error</div>
          <p className="text-gray-600">{error}</p>
          <button
            onClick={loadBenchmarks}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            {language === 'hi' ? 'पुनः प्रयास करें' : 'Retry'}
          </button>
        </div>
      </div>
    );
  }

  const overallScore = getOverallScore();
  const performanceLevel = getPerformanceLevel(overallScore);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              {language === 'hi' ? 'प्रदर्शन बेंचमार्किंग' : 'Performance Benchmarking'}
            </h1>
            <p className="text-gray-600 mt-1">
              {language === 'hi'
                ? 'उद्योग मानकों के साथ अपने प्रदर्शन की तुलना करें'
                : 'Compare your performance against industry standards'}
            </p>
          </div>

          <div className="flex gap-4">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as any)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">{language === 'hi' ? 'सभी' : 'All Categories'}</option>
              <option value="financial">{language === 'hi' ? 'वित्तीय' : 'Financial'}</option>
              <option value="operational">{language === 'hi' ? 'परिचालन' : 'Operational'}</option>
              <option value="customer">{language === 'hi' ? 'ग्राहक' : 'Customer'}</option>
            </select>

            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
            </select>
          </div>
        </div>
      </div>

      {/* Overall Score Card */}
      <div className="mb-6">
        <div className="bg-white rounded-lg shadow p-8">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                {language === 'hi' ? 'समग्र प्रदर्शन स्कोर' : 'Overall Performance Score'}
              </h2>
              <p className="text-gray-600">
                {language === 'hi'
                  ? 'सभी मेट्रिक्स में आपकी औसत परसेंटाइल रैंकिंग'
                  : 'Your average percentile ranking across all metrics'}
              </p>
            </div>
            
            <div className="text-center">
              <div className={`text-6xl font-bold mb-2 ${
                performanceLevel.color === 'green' ? 'text-green-600' :
                performanceLevel.color === 'blue' ? 'text-blue-600' :
                performanceLevel.color === 'yellow' ? 'text-yellow-600' :
                'text-red-600'
              }`}>
                {overallScore}
              </div>
              <div className="text-sm text-gray-600">
                {language === 'hi' ? 'परसेंटाइल' : 'Percentile'}
              </div>
              <div className={`mt-2 px-4 py-1 rounded-full text-sm font-semibold ${
                performanceLevel.color === 'green' ? 'bg-green-100 text-green-800' :
                performanceLevel.color === 'blue' ? 'bg-blue-100 text-blue-800' :
                performanceLevel.color === 'yellow' ? 'bg-yellow-100 text-yellow-800' :
                'bg-red-100 text-red-800'
              }`}>
                {performanceLevel.label}
              </div>
            </div>
          </div>

          {/* Percentile Explanation */}
          <div className="mt-6 p-4 bg-blue-50 rounded-lg">
            <p className="text-sm text-blue-900">
              {language === 'hi'
                ? `आप ${overallScore}वें परसेंटाइल में हैं, जिसका अर्थ है कि आप ${overallScore}% MSMEs से बेहतर प्रदर्शन कर रहे हैं।`
                : `You are in the ${overallScore}th percentile, meaning you perform better than ${overallScore}% of MSMEs.`}
            </p>
          </div>
        </div>
      </div>

      {/* Category Sections */}
      <div className="space-y-6">
        {/* Financial Metrics */}
        {(selectedCategory === 'all' || selectedCategory === 'financial') && (
          <BenchmarkSection
            title={language === 'hi' ? 'वित्तीय मेट्रिक्स' : 'Financial Metrics'}
            icon="💰"
            benchmarks={getCategoryBenchmarks('financial')}
            language={language}
          />
        )}

        {/* Operational Metrics */}
        {(selectedCategory === 'all' || selectedCategory === 'operational') && (
          <BenchmarkSection
            title={language === 'hi' ? 'परिचालन मेट्रिक्स' : 'Operational Metrics'}
            icon="⚙️"
            benchmarks={getCategoryBenchmarks('operational')}
            language={language}
          />
        )}

        {/* Customer Metrics */}
        {(selectedCategory === 'all' || selectedCategory === 'customer') && (
          <BenchmarkSection
            title={language === 'hi' ? 'ग्राहक मेट्रिक्स' : 'Customer Metrics'}
            icon="👥"
            benchmarks={getCategoryBenchmarks('customer')}
            language={language}
          />
        )}
      </div>

      {/* Top Improvement Opportunities */}
      <div className="mt-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            {language === 'hi' ? '🎯 शीर्ष सुधार अवसर' : '🎯 Top Improvement Opportunities'}
          </h2>
          <div className="space-y-3">
            {benchmarks
              .filter(b => b.percentile < 50)
              .sort((a, b) => a.percentile - b.percentile)
              .slice(0, 5)
              .map((benchmark, index) => (
                <div key={benchmark.metric} className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-lg font-bold text-orange-600">#{index + 1}</span>
                        <h4 className="font-semibold text-gray-900">
                          {formatMetricName(benchmark.metric, language)}
                        </h4>
                      </div>
                      <p className="text-sm text-gray-700 mb-2">{benchmark.recommendation}</p>
                      <div className="flex items-center gap-4 text-sm">
                        <span className="text-gray-600">
                          {language === 'hi' ? 'आपका:' : 'Your:'} <strong>{formatValue(benchmark.value, benchmark.metric)}</strong>
                        </span>
                        <span className="text-gray-600">
                          {language === 'hi' ? 'शीर्ष 25%:' : 'Top 25%:'} <strong>{formatValue(benchmark.topQuartile, benchmark.metric)}</strong>
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-orange-600">
                        {Math.round(benchmark.percentile)}
                      </div>
                      <div className="text-xs text-gray-600">
                        {language === 'hi' ? 'परसेंटाइल' : 'Percentile'}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Benchmark Section Component
// ============================================================================

interface BenchmarkSectionProps {
  title: string;
  icon: string;
  benchmarks: BenchmarkData[];
  language: string;
}

function BenchmarkSection({ title, icon, benchmarks, language }: BenchmarkSectionProps) {
  if (benchmarks.length === 0) return null;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center gap-3 mb-6">
        <span className="text-3xl">{icon}</span>
        <h2 className="text-2xl font-bold text-gray-900">{title}</h2>
      </div>

      <div className="space-y-4">
        {benchmarks.map((benchmark) => (
          <BenchmarkCard key={benchmark.metric} benchmark={benchmark} language={language} />
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// Benchmark Card Component
// ============================================================================

interface BenchmarkCardProps {
  benchmark: BenchmarkData;
  language: string;
}

function BenchmarkCard({ benchmark, language }: BenchmarkCardProps) {
  const getPerformanceColor = (percentile: number) => {
    if (percentile >= 75) return 'green';
    if (percentile >= 50) return 'blue';
    if (percentile >= 25) return 'yellow';
    return 'red';
  };

  const color = getPerformanceColor(benchmark.percentile);
  const colorClasses = {
    green: 'bg-green-100 text-green-800 border-green-300',
    blue: 'bg-blue-100 text-blue-800 border-blue-300',
    yellow: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    red: 'bg-red-100 text-red-800 border-red-300'
  };

  return (
    <div className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <h4 className="font-semibold text-gray-900 mb-1">
            {formatMetricName(benchmark.metric, language)}
          </h4>
          <div className="flex items-center gap-4 text-sm text-gray-600">
            <span>
              {language === 'hi' ? 'आपका:' : 'Your:'}{' '}
              <strong className="text-gray-900">{formatValue(benchmark.value, benchmark.metric)}</strong>
            </span>
            <span>
              {language === 'hi' ? 'उद्योग औसत:' : 'Industry Avg:'}{' '}
              <strong className="text-gray-900">{formatValue(benchmark.industryAverage, benchmark.metric)}</strong>
            </span>
            <span>
              {language === 'hi' ? 'शीर्ष 25%:' : 'Top 25%:'}{' '}
              <strong className="text-gray-900">{formatValue(benchmark.topQuartile, benchmark.metric)}</strong>
            </span>
          </div>
        </div>
        
        <div className={`px-3 py-1 rounded-full text-sm font-semibold border ${colorClasses[color]}`}>
          {Math.round(benchmark.percentile)}{language === 'hi' ? 'वां' : 'th'}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mb-3">
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className={`h-2 rounded-full transition-all duration-500 ${
              color === 'green' ? 'bg-green-500' :
              color === 'blue' ? 'bg-blue-500' :
              color === 'yellow' ? 'bg-yellow-500' :
              'bg-red-500'
            }`}
            style={{ width: `${benchmark.percentile}%` }}
          />
        </div>
        <div className="flex justify-between text-xs text-gray-500 mt-1">
          <span>0</span>
          <span>25</span>
          <span>50</span>
          <span>75</span>
          <span>100</span>
        </div>
      </div>

      {/* Gap Analysis */}
      {benchmark.gap > 0 && (
        <div className="p-3 bg-gray-50 rounded text-sm">
          <p className="text-gray-700">
            <strong>{language === 'hi' ? 'अंतर:' : 'Gap:'}</strong>{' '}
            {formatValue(benchmark.gap, benchmark.metric)}{' '}
            {language === 'hi' ? 'शीर्ष प्रदर्शन करने वालों तक पहुंचने के लिए' : 'to reach top performers'}
          </p>
        </div>
      )}

      {/* Recommendation */}
      <div className="mt-3 p-3 bg-blue-50 rounded">
        <p className="text-sm text-blue-900">
          <strong>💡 {language === 'hi' ? 'सिफारिश:' : 'Recommendation:'}</strong>{' '}
          {benchmark.recommendation}
        </p>
      </div>
    </div>
  );
}

// ============================================================================
// Helper Functions
// ============================================================================

function formatMetricName(metric: string, language: string): string {
  const names: Record<string, { en: string; hi: string }> = {
    revenue_growth: { en: 'Revenue Growth', hi: 'राजस्व वृद्धि' },
    profit_margin: { en: 'Profit Margin', hi: 'लाभ मार्जिन' },
    gross_margin: { en: 'Gross Margin', hi: 'सकल मार्जिन' },
    net_profit_ratio: { en: 'Net Profit Ratio', hi: 'शुद्ध लाभ अनुपात' },
    return_on_investment: { en: 'Return on Investment', hi: 'निवेश पर रिटर्न' },
    inventory_turnover: { en: 'Inventory Turnover', hi: 'इन्वेंटरी टर्नओवर' },
    stock_accuracy: { en: 'Stock Accuracy', hi: 'स्टॉक सटीकता' },
    order_fulfillment_time: { en: 'Order Fulfillment Time', hi: 'ऑर्डर पूर्ति समय' },
    supplier_lead_time: { en: 'Supplier Lead Time', hi: 'आपूर्तिकर्ता लीड समय' },
    warehouse_efficiency: { en: 'Warehouse Efficiency', hi: 'गोदाम दक्षता' },
    customer_retention: { en: 'Customer Retention', hi: 'ग्राहक प्रतिधारण' },
    customer_acquisition_cost: { en: 'Customer Acquisition Cost', hi: 'ग्राहक अधिग्रहण लागत' },
    average_order_value: { en: 'Average Order Value', hi: 'औसत ऑर्डर मूल्य' },
    repeat_purchase_rate: { en: 'Repeat Purchase Rate', hi: 'दोहराव खरीद दर' },
    customer_lifetime_value: { en: 'Customer Lifetime Value', hi: 'ग्राहक जीवनकाल मूल्य' }
  };

  const metricName = names[metric];
  if (metricName) {
    return language === 'hi' ? metricName.hi : metricName.en;
  }
  return metric.replace(/_/g, ' ');
}

function formatValue(value: number, metric: string): string {
  // Percentage metrics
  if (metric.includes('margin') || metric.includes('growth') || 
      metric.includes('rate') || metric.includes('ratio') || 
      metric.includes('accuracy') || metric.includes('efficiency') ||
      metric.includes('retention')) {
    return `${value.toFixed(1)}%`;
  }
  
  // Currency metrics
  if (metric.includes('value') || metric.includes('cost')) {
    if (value >= 10000000) {
      return `₹${(value / 10000000).toFixed(2)}Cr`;
    } else if (value >= 100000) {
      return `₹${(value / 100000).toFixed(2)}L`;
    } else if (value >= 1000) {
      return `₹${(value / 1000).toFixed(1)}K`;
    }
    return `₹${value.toFixed(0)}`;
  }
  
  // Time metrics (days)
  if (metric.includes('time') || metric.includes('lead')) {
    return `${value.toFixed(0)} days`;
  }
  
  // Turnover and other ratios
  return value.toFixed(2);
}
