/**
 * Trend Analysis Component
 * 
 * Displays trend comparisons with previous period, last year, and budget
 * Requirements: 16.7
 */

'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Chip,
  CircularProgress,
  Alert,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Stack,
  Divider
} from '@mui/material'
import {
  TrendingUp,
  TrendingDown,
  TrendingFlat,
  CompareArrows
} from '@mui/icons-material'

interface TrendAnalysisProps {
  reportId: string
  companyId: string
  startDate: Date
  endDate: Date
  metrics: string[]
}

interface Variance {
  absolute: number
  percentage: number
  trend: 'up' | 'down' | 'neutral'
}

interface Comparison {
  type: 'previous_period' | 'same_period_last_year' | 'budget'
  data: {
    period: string
    startDate: Date
    endDate: Date
    metrics: Record<string, number>
  }
  variance: Record<string, Variance>
}

interface TrendData {
  current: {
    period: string
    startDate: Date
    endDate: Date
    metrics: Record<string, number>
  }
  comparisons: Comparison[]
  insights: string[]
}

export default function TrendAnalysis({
  reportId,
  companyId,
  startDate,
  endDate,
  metrics
}: TrendAnalysisProps) {
  const [trendData, setTrendData] = useState<TrendData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedComparison, setSelectedComparison] = useState<string>('previous_period')

  useEffect(() => {
    fetchTrendData()
  }, [reportId, companyId, startDate, endDate, metrics])

  const fetchTrendData = async () => {
    try {
      setLoading(true)
      setError(null)

      const response = await fetch('/api/reports/trend-analysis', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          reportId,
          companyId,
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
          comparisonTypes: ['previous_period', 'same_period_last_year', 'budget'],
          metrics
        })
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to fetch trend data')
      }

      const result = await response.json()
      setTrendData(result.data)
    } catch (err) {
      console.error('Error fetching trend data:', err)
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (value: number): string => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(value)
  }

  const formatNumber = (value: number): string => {
    return new Intl.NumberFormat('en-IN').format(value)
  }

  const formatMetricName = (metric: string): string => {
    return metric
      .replace(/_/g, ' ')
      .replace(/\b\w/g, l => l.toUpperCase())
  }

  const getTrendIcon = (trend: 'up' | 'down' | 'neutral') => {
    switch (trend) {
      case 'up':
        return <TrendingUp color="success" />
      case 'down':
        return <TrendingDown color="error" />
      default:
        return <TrendingFlat color="action" />
    }
  }

  const getTrendColor = (trend: 'up' | 'down' | 'neutral') => {
    switch (trend) {
      case 'up':
        return 'success'
      case 'down':
        return 'error'
      default:
        return 'default'
    }
  }

  const getComparisonLabel = (type: string): string => {
    switch (type) {
      case 'previous_period':
        return 'Previous Period'
      case 'same_period_last_year':
        return 'Same Period Last Year'
      case 'budget':
        return 'Budget'
      default:
        return type
    }
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={200}>
        <CircularProgress />
      </Box>
    )
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {error}
      </Alert>
    )
  }

  if (!trendData) {
    return (
      <Alert severity="info" sx={{ mb: 2 }}>
        No trend data available
      </Alert>
    )
  }

  const selectedComparisonData = trendData.comparisons.find(
    c => c.type === selectedComparison
  )

  return (
    <Box>
      {/* Insights */}
      {trendData.insights.length > 0 && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Key Insights
            </Typography>
            <Stack spacing={1}>
              {trendData.insights.map((insight, index) => (
                <Alert key={index} severity="info" icon={<CompareArrows />}>
                  {insight}
                </Alert>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}

      {/* Comparison Selector */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <FormControl fullWidth>
            <InputLabel>Compare With</InputLabel>
            <Select
              value={selectedComparison}
              label="Compare With"
              onChange={(e) => setSelectedComparison(e.target.value)}
            >
              {trendData.comparisons.map((comparison) => (
                <MenuItem key={comparison.type} value={comparison.type}>
                  {getComparisonLabel(comparison.type)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </CardContent>
      </Card>

      {/* Metrics Comparison */}
      {selectedComparisonData && (
        <Grid container spacing={3}>
          {metrics.map((metric) => {
            const currentValue = trendData.current.metrics[metric] || 0
            const comparisonValue = selectedComparisonData.data.metrics[metric] || 0
            const variance = selectedComparisonData.variance[metric]

            return (
              <Grid item xs={12} md={6} lg={4} key={metric}>
                <Card>
                  <CardContent>
                    <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                      {formatMetricName(metric)}
                    </Typography>
                    
                    <Typography variant="h4" gutterBottom>
                      {metric.includes('amount') || metric.includes('sales') || metric.includes('revenue')
                        ? formatCurrency(currentValue)
                        : formatNumber(currentValue)}
                    </Typography>

                    <Divider sx={{ my: 2 }} />

                    <Box display="flex" alignItems="center" justifyContent="space-between">
                      <Typography variant="body2" color="text.secondary">
                        {getComparisonLabel(selectedComparison)}
                      </Typography>
                      <Typography variant="body2">
                        {metric.includes('amount') || metric.includes('sales') || metric.includes('revenue')
                          ? formatCurrency(comparisonValue)
                          : formatNumber(comparisonValue)}
                      </Typography>
                    </Box>

                    {variance && (
                      <Box mt={2} display="flex" alignItems="center" justifyContent="space-between">
                        <Box display="flex" alignItems="center" gap={1}>
                          {getTrendIcon(variance.trend)}
                          <Chip
                            label={`${variance.percentage >= 0 ? '+' : ''}${variance.percentage.toFixed(1)}%`}
                            color={getTrendColor(variance.trend)}
                            size="small"
                          />
                        </Box>
                        <Typography variant="caption" color="text.secondary">
                          {variance.absolute >= 0 ? '+' : ''}
                          {metric.includes('amount') || metric.includes('sales') || metric.includes('revenue')
                            ? formatCurrency(variance.absolute)
                            : formatNumber(variance.absolute)}
                        </Typography>
                      </Box>
                    )}
                  </CardContent>
                </Card>
              </Grid>
            )
          })}
        </Grid>
      )}
    </Box>
  )
}
