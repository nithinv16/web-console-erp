'use client';

import React from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Card, CardContent, Typography } from '@mui/material';

interface InteractiveChartProps {
  data: any[];
  type: 'bar' | 'line' | 'pie';
  xKey?: string;
  yKey?: string;
  title?: string;
  onDataPointClick?: (data: any) => void;
  colors?: string[];
}

const DEFAULT_COLORS = [
  '#3b82f6', // blue
  '#10b981', // green
  '#f59e0b', // amber
  '#ef4444', // red
  '#8b5cf6', // purple
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316', // orange
];

export function InteractiveChart({
  data,
  type,
  xKey = 'name',
  yKey = 'value',
  title,
  onDataPointClick,
  colors = DEFAULT_COLORS,
}: InteractiveChartProps) {
  const handleClick = (data: any) => {
    if (onDataPointClick) {
      onDataPointClick(data);
    }
  };

  const renderChart = () => {
    switch (type) {
      case 'bar':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={xKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar
                dataKey={yKey}
                fill={colors[0]}
                onClick={handleClick}
                cursor="pointer"
              />
            </BarChart>
          </ResponsiveContainer>
        );

      case 'line':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={xKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey={yKey}
                stroke={colors[0]}
                strokeWidth={2}
                onClick={handleClick}
                cursor="pointer"
              />
            </LineChart>
          </ResponsiveContainer>
        );

      case 'pie':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={data}
                dataKey={yKey}
                nameKey={xKey}
                cx="50%"
                cy="50%"
                outerRadius={100}
                label
                onClick={handleClick}
                cursor="pointer"
              >
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        );

      default:
        return null;
    }
  };

  return (
    <Card>
      <CardContent>
        {title && (
          <Typography variant="h6" gutterBottom>
            {title}
          </Typography>
        )}
        {renderChart()}
      </CardContent>
    </Card>
  );
}

// Multi-series chart component
interface MultiSeriesChartProps {
  data: any[];
  type: 'bar' | 'line';
  xKey: string;
  series: Array<{
    key: string;
    name: string;
    color?: string;
  }>;
  title?: string;
  onDataPointClick?: (data: any, seriesKey: string) => void;
}

export function MultiSeriesChart({
  data,
  type,
  xKey,
  series,
  title,
  onDataPointClick,
}: MultiSeriesChartProps) {
  const handleClick = (data: any, seriesKey: string) => {
    if (onDataPointClick) {
      onDataPointClick(data, seriesKey);
    }
  };

  const renderChart = () => {
    switch (type) {
      case 'bar':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={xKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              {series.map((s, index) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.name}
                  fill={s.color || DEFAULT_COLORS[index % DEFAULT_COLORS.length]}
                  onClick={(data) => handleClick(data, s.key)}
                  cursor="pointer"
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        );

      case 'line':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={xKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              {series.map((s, index) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color || DEFAULT_COLORS[index % DEFAULT_COLORS.length]}
                  strokeWidth={2}
                  onClick={(data) => handleClick(data, s.key)}
                  cursor="pointer"
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        );

      default:
        return null;
    }
  };

  return (
    <Card>
      <CardContent>
        {title && (
          <Typography variant="h6" gutterBottom>
            {title}
          </Typography>
        )}
        {renderChart()}
      </CardContent>
    </Card>
  );
}
