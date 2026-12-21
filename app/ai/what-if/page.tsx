'use client';

/**
 * What-If Analysis Tool
 * 
 * Monte Carlo simulation for scenario testing:
 * - Test different business scenarios
 * - Visualize potential outcomes
 * - Probability distributions
 * - Risk assessment
 * 
 * Requirement: 9.5
 */

import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  businessIntelligenceService,
  type WhatIfScenario,
  type WhatIfResult
} from '@/lib/services/ai/business-intelligence';

export default function WhatIfAnalysisPage() {
  const { user } = useAuth();
  const [scenario, setScenario] = useState<WhatIfScenario>({
    name: '',
    description: '',
    parameters: {
      revenueChange: 0,
      costChange: 0,
      priceChange: 0,
      volumeChange: 0
    }
  });
  
  const [result, setResult] = useState<WhatIfResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState('en');

  const predefinedScenarios: WhatIfScenario[] = [
    {
      name: language === 'hi' ? '10% मूल्य वृद्धि' : '10% Price Increase',
      description: language === 'hi' 
        ? 'सभी उत्पादों की कीमतों में 10% की वृद्धि'
        : 'Increase prices by 10% across all products',
      parameters: { revenueChange: 10, costChange: 0, priceChange: 10, volumeChange: -5 }
    },
    {
      name: language === 'hi' ? '20% लागत में कमी' : '20% Cost Reduction',
      description: language === 'hi'
        ? 'परिचालन लागत में 20% की कमी'
        : 'Reduce operational costs by 20%',
      parameters: { revenueChange: 0, costChange: -20, priceChange: 0, volumeChange: 0 }
    },
    {
      name: language === 'hi' ? '15% बिक्री वृद्धि' : '15% Sales Growth',
      description: language === 'hi'
        ? 'बिक्री मात्रा में 15% की वृद्धि'
        : 'Increase sales volume by 15%',
      parameters: { revenueChange: 15, costChange: 10, priceChange: 0, volumeChange: 15 }
    },
    {
      name: language === 'hi' ? 'नया उत्पाद लॉन्च' : 'New Product Launch',
      description: language === 'hi'
        ? 'नए उत्पाद के साथ 25% राजस्व वृद्धि'
        : '25% revenue increase with new product',
      parameters: { revenueChange: 25, costChange: 15, priceChange: 0, volumeChange: 20 }
    }
  ];

  const handleRunAnalysis = async () => {
    if (!scenario.name) {
      setError(language === 'hi' ? 'कृपया परिदृश्य का नाम दर्ज करें' : 'Please enter a scenario name');
      return;
    }

    if (!user?.id) {
      setError(language === 'hi' ? 'कृपया फिर से साइन इन करें' : 'Please sign in again');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // businessIntelligenceService names this parameter `companyId`, but every query
      // it feeds uses it as `orders.seller_id`, so the signed-in seller's id is the
      // correct value. It was hardcoded to the placeholder 'company-123', which failed
      // with `22P02 invalid input syntax for type uuid`.
      const companyId = user.id;

      const analysisResult = await businessIntelligenceService.runWhatIfAnalysis(
        companyId,
        scenario,
        10000 // 10,000 iterations
      );

      setResult(analysisResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadScenario = (predefined: WhatIfScenario) => {
    setScenario(predefined);
    setResult(null);
  };

  const handleParameterChange = (param: string, value: number) => {
    setScenario({
      ...scenario,
      parameters: {
        ...scenario.parameters,
        [param]: value
      }
    });
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {/* Header */}
      <div className="mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              {language === 'hi' ? 'क्या-अगर विश्लेषण' : 'What-If Analysis'}
            </h1>
            <p className="text-gray-600 mt-1">
              {language === 'hi'
                ? 'विभिन्न व्यावसायिक परिदृश्यों का परीक्षण करें'
                : 'Test different business scenarios with Monte Carlo simulation'}
            </p>
          </div>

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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Panel - Scenario Configuration */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">
              {language === 'hi' ? 'परिदृश्य सेटअप' : 'Scenario Setup'}
            </h2>

            {/* Predefined Scenarios */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {language === 'hi' ? 'पूर्वनिर्धारित परिदृश्य' : 'Predefined Scenarios'}
              </label>
              <div className="space-y-2">
                {predefinedScenarios.map((s, index) => (
                  <button
                    key={index}
                    onClick={() => handleLoadScenario(s)}
                    className="w-full text-left p-3 border border-gray-200 rounded hover:bg-blue-50 hover:border-blue-300 transition-colors"
                  >
                    <p className="font-semibold text-gray-900">{s.name}</p>
                    <p className="text-sm text-gray-600">{s.description}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Scenario */}
            <div className="border-t pt-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {language === 'hi' ? 'परिदृश्य का नाम' : 'Scenario Name'}
              </label>
              <input
                type="text"
                value={scenario.name}
                onChange={(e) => setScenario({ ...scenario, name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder={language === 'hi' ? 'मेरा परिदृश्य' : 'My Scenario'}
              />

              <label className="block text-sm font-medium text-gray-700 mt-4 mb-2">
                {language === 'hi' ? 'विवरण' : 'Description'}
              </label>
              <textarea
                value={scenario.description}
                onChange={(e) => setScenario({ ...scenario, description: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                rows={3}
                placeholder={language === 'hi' ? 'परिदृश्य का विवरण...' : 'Scenario description...'}
              />

              {/* Parameters */}
              <div className="mt-6 space-y-4">
                <ParameterSlider
                  label={language === 'hi' ? 'राजस्व परिवर्तन (%)' : 'Revenue Change (%)'}
                  value={scenario.parameters.revenueChange || 0}
                  onChange={(v) => handleParameterChange('revenueChange', v)}
                  min={-50}
                  max={100}
                />

                <ParameterSlider
                  label={language === 'hi' ? 'लागत परिवर्तन (%)' : 'Cost Change (%)'}
                  value={scenario.parameters.costChange || 0}
                  onChange={(v) => handleParameterChange('costChange', v)}
                  min={-50}
                  max={100}
                />

                <ParameterSlider
                  label={language === 'hi' ? 'मूल्य परिवर्तन (%)' : 'Price Change (%)'}
                  value={scenario.parameters.priceChange || 0}
                  onChange={(v) => handleParameterChange('priceChange', v)}
                  min={-50}
                  max={100}
                />

                <ParameterSlider
                  label={language === 'hi' ? 'मात्रा परिवर्तन (%)' : 'Volume Change (%)'}
                  value={scenario.parameters.volumeChange || 0}
                  onChange={(v) => handleParameterChange('volumeChange', v)}
                  min={-50}
                  max={100}
                />
              </div>

              <button
                onClick={handleRunAnalysis}
                disabled={loading}
                className="w-full mt-6 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 font-semibold"
              >
                {loading 
                  ? (language === 'hi' ? 'विश्लेषण चल रहा है...' : 'Running Analysis...')
                  : (language === 'hi' ? 'विश्लेषण चलाएं' : 'Run Analysis')}
              </button>

              {error && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
                  {error}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Panel - Results */}
        <div className="lg:col-span-2">
          {!result ? (
            <div className="bg-white rounded-lg shadow p-12 text-center">
              <div className="text-6xl mb-4">📊</div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                {language === 'hi' ? 'परिदृश्य का चयन करें' : 'Select a Scenario'}
              </h3>
              <p className="text-gray-600">
                {language === 'hi'
                  ? 'एक पूर्वनिर्धारित परिदृश्य चुनें या अपना खुद का बनाएं'
                  : 'Choose a predefined scenario or create your own to see the analysis'}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Scenario Info */}
              <div className="bg-white rounded-lg shadow p-6">
                <h2 className="text-2xl font-bold text-gray-900 mb-2">{result.scenario.name}</h2>
                <p className="text-gray-600">{result.scenario.description}</p>
              </div>

              {/* Outcome Statistics */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <OutcomeCard
                  title={language === 'hi' ? 'राजस्व' : 'Revenue'}
                  outcome={result.outcomes.revenue}
                  language={language}
                  color="blue"
                />
                <OutcomeCard
                  title={language === 'hi' ? 'लाभ' : 'Profit'}
                  outcome={result.outcomes.profit}
                  language={language}
                  color="green"
                />
                <OutcomeCard
                  title={language === 'hi' ? 'नकदी प्रवाह' : 'Cash Flow'}
                  outcome={result.outcomes.cashFlow}
                  language={language}
                  color="purple"
                />
              </div>

              {/* Probability Analysis */}
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4">
                  {language === 'hi' ? 'संभावना विश्लेषण' : 'Probability Analysis'}
                </h3>
                <div className="space-y-4">
                  <ProbabilityBar
                    label={language === 'hi' ? 'लाभ वृद्धि' : 'Profit Increase'}
                    probability={result.probability.profitIncrease}
                    color="green"
                  />
                  <ProbabilityBar
                    label={language === 'hi' ? 'ब्रेक-ईवन' : 'Break Even'}
                    probability={result.probability.breakEven}
                    color="yellow"
                  />
                  <ProbabilityBar
                    label={language === 'hi' ? 'हानि' : 'Loss'}
                    probability={result.probability.loss}
                    color="red"
                  />
                </div>
              </div>

              {/* Recommendations */}
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4">
                  {language === 'hi' ? '💡 सिफारिशें' : '💡 Recommendations'}
                </h3>
                <ul className="space-y-2">
                  {result.recommendations.map((rec, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <span className="text-blue-600 mt-1">•</span>
                      <span className="text-gray-700">{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Visual Distribution (Simplified) */}
              <div className="bg-white rounded-lg shadow p-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4">
                  {language === 'hi' ? 'परिणाम वितरण' : 'Outcome Distribution'}
                </h3>
                <div className="space-y-6">
                  <DistributionChart
                    title={language === 'hi' ? 'लाभ वितरण' : 'Profit Distribution'}
                    min={result.outcomes.profit.min}
                    mean={result.outcomes.profit.mean}
                    max={result.outcomes.profit.max}
                    language={language}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Parameter Slider Component
// ============================================================================

interface ParameterSliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
}

function ParameterSlider({ label, value, onChange, min, max }: ParameterSliderProps) {
  return (
    <div>
      <div className="flex justify-between items-center mb-2">
        <label className="text-sm font-medium text-gray-700">{label}</label>
        <span className="text-sm font-bold text-blue-600">{value > 0 ? '+' : ''}{value}%</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
      />
      <div className="flex justify-between text-xs text-gray-500 mt-1">
        <span>{min}%</span>
        <span>{max}%</span>
      </div>
    </div>
  );
}

// ============================================================================
// Outcome Card Component
// ============================================================================

interface OutcomeCardProps {
  title: string;
  outcome: { mean: number; min: number; max: number; stdDev: number };
  language: string;
  color: 'blue' | 'green' | 'purple';
}

function OutcomeCard({ title, outcome, language, color }: OutcomeCardProps) {
  const colorClasses = {
    blue: 'bg-blue-50 border-blue-200',
    green: 'bg-green-50 border-green-200',
    purple: 'bg-purple-50 border-purple-200'
  };

  return (
    <div className={`${colorClasses[color]} border rounded-lg p-4`}>
      <h4 className="text-sm font-medium text-gray-600 mb-2">{title}</h4>
      <p className="text-2xl font-bold text-gray-900 mb-3">
        ₹{formatNumber(outcome.mean)}
      </p>
      <div className="space-y-1 text-sm text-gray-600">
        <div className="flex justify-between">
          <span>{language === 'hi' ? 'न्यूनतम:' : 'Min:'}</span>
          <span className="font-semibold">₹{formatNumber(outcome.min)}</span>
        </div>
        <div className="flex justify-between">
          <span>{language === 'hi' ? 'अधिकतम:' : 'Max:'}</span>
          <span className="font-semibold">₹{formatNumber(outcome.max)}</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Probability Bar Component
// ============================================================================

interface ProbabilityBarProps {
  label: string;
  probability: number;
  color: 'green' | 'yellow' | 'red';
}

function ProbabilityBar({ label, probability, color }: ProbabilityBarProps) {
  const colorClasses = {
    green: 'bg-green-500',
    yellow: 'bg-yellow-500',
    red: 'bg-red-500'
  };

  const percentage = Math.round(probability * 100);

  return (
    <div>
      <div className="flex justify-between items-center mb-2">
        <span className="text-sm font-medium text-gray-700">{label}</span>
        <span className="text-sm font-bold text-gray-900">{percentage}%</span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-3">
        <div
          className={`${colorClasses[color]} h-3 rounded-full transition-all duration-500`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

// ============================================================================
// Distribution Chart Component (Simplified)
// ============================================================================

interface DistributionChartProps {
  title: string;
  min: number;
  mean: number;
  max: number;
  language: string;
}

function DistributionChart({ title, min, mean, max, language }: DistributionChartProps) {
  return (
    <div>
      <h4 className="text-sm font-medium text-gray-700 mb-3">{title}</h4>
      <div className="relative h-24 bg-gradient-to-r from-red-100 via-yellow-100 to-green-100 rounded-lg">
        {/* Min marker */}
        <div className="absolute left-0 top-0 bottom-0 flex flex-col justify-center">
          <div className="w-1 h-full bg-red-500"></div>
          <span className="text-xs text-gray-600 mt-1">
            {language === 'hi' ? 'न्यूनतम' : 'Min'}<br/>₹{formatNumber(min)}
          </span>
        </div>
        
        {/* Mean marker */}
        <div className="absolute left-1/2 top-0 bottom-0 flex flex-col justify-center -ml-0.5">
          <div className="w-2 h-full bg-blue-600"></div>
          <span className="text-xs text-gray-600 mt-1 -ml-8">
            {language === 'hi' ? 'औसत' : 'Mean'}<br/>₹{formatNumber(mean)}
          </span>
        </div>
        
        {/* Max marker */}
        <div className="absolute right-0 top-0 bottom-0 flex flex-col justify-center">
          <div className="w-1 h-full bg-green-500"></div>
          <span className="text-xs text-gray-600 mt-1 text-right">
            {language === 'hi' ? 'अधिकतम' : 'Max'}<br/>₹{formatNumber(max)}
          </span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Helper Functions
// ============================================================================

function formatNumber(num: number): string {
  if (num >= 10000000) {
    return `${(num / 10000000).toFixed(2)}Cr`;
  } else if (num >= 100000) {
    return `${(num / 100000).toFixed(2)}L`;
  } else if (num >= 1000) {
    return `${(num / 1000).toFixed(1)}K`;
  }
  return num.toFixed(0);
}
