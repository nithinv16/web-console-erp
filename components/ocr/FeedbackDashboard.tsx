/**
 * OCR Feedback Dashboard Component
 * 
 * Displays correction statistics and model performance metrics.
 * 
 * Task: 21.4 - Implement feedback loop
 * Requirements: 22.3, 30.3
 */

'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  BarChart3,
} from 'lucide-react';

interface CorrectionStats {
  totalCorrections: number;
  correctionsByType: Record<string, number>;
  correctionsByField: Record<string, number>;
  topCorrectedFields: Array<{ field: string; count: number }>;
  averageConfidence: number;
  trend: 'improving' | 'stable' | 'declining';
}

interface ModelVersion {
  version: string;
  accuracy: number;
  improvement: number;
  trainedAt: Date;
  status: string;
}

export function FeedbackDashboard() {
  const [stats, setStats] = useState<CorrectionStats | null>(null);
  const [models, setModels] = useState<ModelVersion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRetraining, setIsRetraining] = useState(false);
  const [retrainStatus, setRetrainStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [retrainMessage, setRetrainMessage] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      // Load correction stats
      const statsResponse = await fetch('/api/ocr/corrections?days=30');
      if (statsResponse.ok) {
        const statsData = await statsResponse.json();
        setStats(statsData);
      }

      // Load model history
      const modelsResponse = await fetch('/api/ocr/models');
      if (modelsResponse.ok) {
        const modelsData = await modelsResponse.json();
        setModels(modelsData.models.map((m: any) => ({
          ...m,
          trainedAt: new Date(m.trainedAt),
        })));
      }
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRetrain = async () => {
    setIsRetraining(true);
    setRetrainStatus('idle');
    setRetrainMessage('');

    try {
      const response = await fetch('/api/ocr/models/retrain', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ days: 30 }),
      });

      const result = await response.json();

      if (result.success) {
        setRetrainStatus('success');
        setRetrainMessage('Model retrained and deployed successfully!');
        await loadData();
      } else {
        setRetrainStatus('error');
        setRetrainMessage(result.message || 'Retraining failed');
      }
    } catch (error) {
      console.error('Error retraining model:', error);
      setRetrainStatus('error');
      setRetrainMessage('Failed to retrain model');
    } finally {
      setIsRetraining(false);
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'improving':
        return <TrendingUp className="h-5 w-5 text-green-600" />;
      case 'declining':
        return <TrendingDown className="h-5 w-5 text-red-600" />;
      default:
        return <Minus className="h-5 w-5 text-gray-600" />;
    }
  };

  const getTrendText = (trend: string) => {
    switch (trend) {
      case 'improving':
        return 'Improving - Fewer corrections needed';
      case 'declining':
        return 'Declining - More corrections needed';
      default:
        return 'Stable - Consistent performance';
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <RefreshCw className="h-6 w-6 animate-spin text-gray-400" />
      </div>
    );
  }

  const activeModel = models.find(m => m.status === 'active');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">OCR Feedback & Model Performance</h2>
          <p className="text-gray-600">
            Track corrections and model improvements over time
          </p>
        </div>
        <Button
          onClick={handleRetrain}
          disabled={isRetraining || (stats?.totalCorrections || 0) < 50}
          className="gap-2"
        >
          <RefreshCw className={`h-4 w-4 ${isRetraining ? 'animate-spin' : ''}`} />
          {isRetraining ? 'Retraining...' : 'Retrain Model'}
        </Button>
      </div>

      {/* Retrain Status */}
      {retrainStatus === 'success' && (
        <Alert className="bg-green-50 border-green-200">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-800">
            {retrainMessage}
          </AlertDescription>
        </Alert>
      )}

      {retrainStatus === 'error' && (
        <Alert className="bg-red-50 border-red-200">
          <AlertCircle className="h-4 w-4 text-red-600" />
          <AlertDescription className="text-red-800">
            {retrainMessage}
          </AlertDescription>
        </Alert>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              Total Corrections (30d)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats?.totalCorrections || 0}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              Average Confidence
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {((stats?.averageConfidence || 0) * 100).toFixed(1)}%
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              Current Model Accuracy
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {((activeModel?.accuracy || 0) * 100).toFixed(1)}%
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              Trend
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              {getTrendIcon(stats?.trend || 'stable')}
              <span className="text-sm font-medium">
                {getTrendText(stats?.trend || 'stable')}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Corrections by Type */}
      <Card>
        <CardHeader>
          <CardTitle>Corrections by Type</CardTitle>
          <CardDescription>
            Distribution of correction types in the last 30 days
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Object.entries(stats?.correctionsByType || {}).map(([type, count]) => (
              <div key={type} className="flex items-center justify-between">
                <span className="text-sm font-medium">{type}</span>
                <div className="flex items-center gap-2">
                  <div className="w-32 bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full"
                      style={{
                        width: `${(count / (stats?.totalCorrections || 1)) * 100}%`,
                      }}
                    />
                  </div>
                  <span className="text-sm text-gray-600 w-12 text-right">{count}</span>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Top Corrected Fields */}
      <Card>
        <CardHeader>
          <CardTitle>Top Corrected Fields</CardTitle>
          <CardDescription>
            Fields that need the most corrections
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {stats?.topCorrectedFields.slice(0, 10).map((field, index) => (
              <div key={field.field} className="flex items-center justify-between py-2 border-b last:border-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-500 w-6">{index + 1}</span>
                  <span className="text-sm font-medium">{field.field}</span>
                </div>
                <span className="text-sm text-gray-600">{field.count} corrections</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Model History */}
      <Card>
        <CardHeader>
          <CardTitle>Model Version History</CardTitle>
          <CardDescription>
            Recent model versions and their performance
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {models.slice(0, 10).map((model) => (
              <div
                key={model.version}
                className="flex items-center justify-between py-3 border-b last:border-0"
              >
                <div className="flex items-center gap-3">
                  <div className={`px-2 py-1 rounded text-xs font-medium ${
                    model.status === 'active'
                      ? 'bg-green-100 text-green-800'
                      : 'bg-gray-100 text-gray-600'
                  }`}>
                    {model.status}
                  </div>
                  <div>
                    <div className="text-sm font-medium">{model.version}</div>
                    <div className="text-xs text-gray-500">
                      {model.trainedAt.toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-medium">
                    {(model.accuracy * 100).toFixed(1)}% accuracy
                  </div>
                  {model.improvement !== 0 && (
                    <div className={`text-xs ${
                      model.improvement > 0 ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {model.improvement > 0 ? '+' : ''}
                      {(model.improvement * 100).toFixed(1)}% improvement
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
