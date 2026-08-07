'use client';

import React, { useState } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Button,
  Box,
  CircularProgress,
} from '@mui/material';
import {
  ArrowBack as ArrowLeft,
  TrendingUp,
  TrendingDown,
  Remove as Minus,
} from '@mui/icons-material';

interface DrillDownLevel {
  level: number;
  title: string;
  data: any;
  filters: Record<string, any>;
}

interface InteractiveDashboardProps {
  initialData: any;
  onDrillDown?: (level: number, filters: Record<string, any>) => Promise<any>;
  renderChart?: (data: any, level: number) => React.ReactNode;
  renderTable?: (data: any, level: number) => React.ReactNode;
}

export function InteractiveDashboard({
  initialData,
  onDrillDown,
  renderChart,
  renderTable,
}: InteractiveDashboardProps) {
  const [drillDownStack, setDrillDownStack] = useState<DrillDownLevel[]>([
    { level: 0, title: 'Overview', data: initialData, filters: {} },
  ]);
  const [loading, setLoading] = useState(false);

  const currentLevel = drillDownStack[drillDownStack.length - 1];

  const handleDrillDown = async (filters: Record<string, any>, title: string) => {
    if (!onDrillDown) return;

    setLoading(true);
    try {
      const newData = await onDrillDown(currentLevel.level + 1, {
        ...currentLevel.filters,
        ...filters,
      });

      setDrillDownStack([
        ...drillDownStack,
        {
          level: currentLevel.level + 1,
          title,
          data: newData,
          filters: { ...currentLevel.filters, ...filters },
        },
      ]);
    } catch (error) {
      console.error('Drill down failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDrillUp = () => {
    if (drillDownStack.length > 1) {
      setDrillDownStack(drillDownStack.slice(0, -1));
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {/* Breadcrumb Navigation */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        {drillDownStack.length > 1 && (
          <Button
            variant="outlined"
            size="small"
            onClick={handleDrillUp}
            disabled={loading}
            startIcon={<ArrowLeft />}
          >
            Back
          </Button>
        )}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {drillDownStack.map((level, index) => (
            <React.Fragment key={index}>
              {index > 0 && <Typography component="span">/</Typography>}
              <Typography
                component="span"
                variant="body2"
                sx={{
                  fontWeight: index === drillDownStack.length - 1 ? 'bold' : 'normal',
                  cursor: index < drillDownStack.length - 1 ? 'pointer' : 'default',
                  color: index === drillDownStack.length - 1 ? 'text.primary' : 'text.secondary',
                  '&:hover': index < drillDownStack.length - 1 ? { color: 'text.primary' } : {},
                }}
                onClick={() => {
                  if (index < drillDownStack.length - 1) {
                    setDrillDownStack(drillDownStack.slice(0, index + 1));
                  }
                }}
              >
                {level.title}
              </Typography>
            </React.Fragment>
          ))}
        </Box>
      </Box>

      {/* Dashboard Content */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            {currentLevel.title}
          </Typography>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {currentLevel.level === 0
              ? 'Click on any metric to drill down for details'
              : 'Detailed view - click on items to explore further'}
          </Typography>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 256 }}>
              <CircularProgress />
            </Box>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, mt: 2 }}>
              {/* Chart View */}
              {renderChart && (
                <Box sx={{ width: '100%' }}>{renderChart(currentLevel.data, currentLevel.level)}</Box>
              )}

              {/* Table View */}
              {renderTable && (
                <Box sx={{ width: '100%' }}>{renderTable(currentLevel.data, currentLevel.level)}</Box>
              )}

              {/* Default View if no custom renderers */}
              {!renderChart && !renderTable && (
                <Typography variant="body2" color="text.secondary" textAlign="center">
                  No data visualization configured
                </Typography>
              )}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}

// Metric Card Component for Dashboard
interface MetricCardProps {
  title: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  onClick?: () => void;
  clickable?: boolean;
}

export function MetricCard({
  title,
  value,
  change,
  changeLabel,
  onClick,
  clickable = true,
}: MetricCardProps) {
  const getTrendIcon = () => {
    if (change === undefined) return null;
    if (change > 0) return <TrendingUp sx={{ fontSize: 16, color: 'success.main' }} />;
    if (change < 0) return <TrendingDown sx={{ fontSize: 16, color: 'error.main' }} />;
    return <Minus sx={{ fontSize: 16, color: 'text.secondary' }} />;
  };

  const getTrendColor = () => {
    if (change === undefined) return 'text.secondary';
    if (change > 0) return 'success.main';
    if (change < 0) return 'error.main';
    return 'text.secondary';
  };

  return (
    <Card
      sx={{
        cursor: clickable ? 'pointer' : 'default',
        '&:hover': clickable ? { boxShadow: 4 } : {},
        transition: 'box-shadow 0.2s',
      }}
      onClick={clickable ? onClick : undefined}
    >
      <CardContent>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          {title}
        </Typography>
        <Typography variant="h5" fontWeight="bold">{value}</Typography>
        {change !== undefined && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 1, color: getTrendColor() }}>
            {getTrendIcon()}
            <Typography variant="body2">
              {Math.abs(change)}% {changeLabel || 'vs previous period'}
            </Typography>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
