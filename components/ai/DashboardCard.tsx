'use client';

/**
 * Dashboard Card Component for Non-Tech Users
 * 
 * Simple card showing single metric with large fonts and trend indicators.
 * Designed for at-a-glance business insights.
 * 
 * Requirements: 17.3, 17.4
 */

import React from 'react';

export type TrendDirection = 'up' | 'down' | 'neutral';
export type CardColor = 'green' | 'red' | 'blue' | 'orange' | 'purple' | 'gray';

export interface DashboardCardProps {
  /** Card title */
  title: string;
  /** Main metric value (displayed large) */
  value: string | number;
  /** Optional subtitle or description */
  subtitle?: string;
  /** Trend direction */
  trend?: TrendDirection;
  /** Trend percentage or value */
  trendValue?: string;
  /** Trend label (e.g., "vs last month") */
  trendLabel?: string;
  /** Card color theme */
  color?: CardColor;
  /** Icon name */
  icon?: 'money' | 'shopping-bag' | 'truck' | 'users' | 'chart' | 'alert' | 
         'check' | 'clock' | 'box' | 'calendar' | 'phone' | 'message';
  /** Click handler */
  onClick?: () => void;
  /** Loading state */
  loading?: boolean;
  /** Additional CSS classes */
  className?: string;
}

/**
 * Get icon SVG based on icon name
 */
const getIconSVG = (icon: string) => {
  const iconMap: Record<string, JSX.Element> = {
    'money': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    ),
    'shopping-bag': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
    ),
    'truck': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2a1 1 0 001-1m0 0h2a2 2 0 002-2v-3a2 2 0 00-2-2h-2m-4 9a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0z" />
    ),
    'users': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
    ),
    'chart': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    ),
    'alert': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
    ),
    'check': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    ),
    'clock': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
    ),
    'box': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    ),
    'calendar': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    ),
    'phone': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
    ),
    'message': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
    ),
  };

  return iconMap[icon] || null;
};

/**
 * Get color classes based on card color
 */
const getColorClasses = (color: CardColor) => {
  const colorMap: Record<CardColor, { bg: string; icon: string; border: string }> = {
    green: {
      bg: 'bg-green-50 dark:bg-green-900/20',
      icon: 'text-green-600 dark:text-green-400',
      border: 'border-green-200 dark:border-green-800',
    },
    red: {
      bg: 'bg-red-50 dark:bg-red-900/20',
      icon: 'text-red-600 dark:text-red-400',
      border: 'border-red-200 dark:border-red-800',
    },
    blue: {
      bg: 'bg-blue-50 dark:bg-blue-900/20',
      icon: 'text-blue-600 dark:text-blue-400',
      border: 'border-blue-200 dark:border-blue-800',
    },
    orange: {
      bg: 'bg-orange-50 dark:bg-orange-900/20',
      icon: 'text-orange-600 dark:text-orange-400',
      border: 'border-orange-200 dark:border-orange-800',
    },
    purple: {
      bg: 'bg-purple-50 dark:bg-purple-900/20',
      icon: 'text-purple-600 dark:text-purple-400',
      border: 'border-purple-200 dark:border-purple-800',
    },
    gray: {
      bg: 'bg-gray-50 dark:bg-gray-900/20',
      icon: 'text-gray-600 dark:text-gray-400',
      border: 'border-gray-200 dark:border-gray-800',
    },
  };

  return colorMap[color];
};

/**
 * Get trend icon and color
 */
const getTrendIcon = (trend: TrendDirection) => {
  if (trend === 'up') {
    return {
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
      ),
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-100 dark:bg-green-900/30',
    };
  } else if (trend === 'down') {
    return {
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" />
      ),
      color: 'text-red-600 dark:text-red-400',
      bg: 'bg-red-100 dark:bg-red-900/30',
    };
  } else {
    return {
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14" />
      ),
      color: 'text-gray-600 dark:text-gray-400',
      bg: 'bg-gray-100 dark:bg-gray-900/30',
    };
  }
};

/**
 * Dashboard Card Component
 */
export const DashboardCard: React.FC<DashboardCardProps> = ({
  title,
  value,
  subtitle,
  trend,
  trendValue,
  trendLabel,
  color = 'blue',
  icon,
  onClick,
  loading = false,
  className = '',
}) => {
  const colorClasses = getColorClasses(color);
  const trendInfo = trend ? getTrendIcon(trend) : null;
  const isClickable = !!onClick;

  return (
    <div
      onClick={isClickable && !loading ? onClick : undefined}
      className={`
        ${colorClasses.bg}
        ${colorClasses.border}
        border-2
        rounded-2xl
        p-6
        transition-all duration-200
        ${isClickable ? 'cursor-pointer hover:shadow-xl hover:scale-105 active:scale-100' : ''}
        ${loading ? 'animate-pulse' : ''}
        ${className}
      `}
    >
      {/* Header with icon and title */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <h3 className="text-base font-semibold text-gray-700 dark:text-gray-300 mb-1">
            {title}
          </h3>
          {subtitle && (
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {subtitle}
            </p>
          )}
        </div>
        
        {icon && (
          <div className={`${colorClasses.icon} flex-shrink-0 ml-3`}>
            <svg
              className="w-10 h-10"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              {getIconSVG(icon)}
            </svg>
          </div>
        )}
      </div>

      {/* Main value */}
      <div className="mb-3">
        {loading ? (
          <div className="h-12 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />
        ) : (
          <p className="text-4xl font-bold text-gray-900 dark:text-white leading-tight">
            {value}
          </p>
        )}
      </div>

      {/* Trend indicator */}
      {trendInfo && (trendValue || trendLabel) && !loading && (
        <div className="flex items-center gap-2">
          <div className={`${trendInfo.bg} ${trendInfo.color} rounded-full p-1.5`}>
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              {trendInfo.icon}
            </svg>
          </div>
          
          <div className="flex items-baseline gap-1.5">
            {trendValue && (
              <span className={`text-lg font-semibold ${trendInfo.color}`}>
                {trendValue}
              </span>
            )}
            {trendLabel && (
              <span className="text-sm text-gray-500 dark:text-gray-400">
                {trendLabel}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Click indicator */}
      {isClickable && !loading && (
        <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
          <div className="flex items-center justify-between text-sm text-gray-600 dark:text-gray-400">
            <span>View details</span>
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardCard;
