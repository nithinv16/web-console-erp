'use client';

/**
 * Simplified Button Component for Non-Tech Users
 * 
 * Ultra-simple button with large touch targets, color coding, and clear icons.
 * Designed for users with limited technical expertise.
 * 
 * Requirements: 17.1, 17.2, 21.1
 */

import React from 'react';

export type ButtonColor = 'green' | 'red' | 'blue' | 'orange' | 'gray';
export type ButtonSize = 'small' | 'medium' | 'large' | 'xlarge';

export interface SimplifiedButtonProps {
  /** Button label text */
  label: string;
  /** Icon name from daily life metaphors */
  icon?: 'shopping-bag' | 'truck' | 'calculator' | 'money' | 'phone' | 'message' | 
         'check' | 'cross' | 'plus' | 'edit' | 'trash' | 'print' | 'download' | 
         'upload' | 'search' | 'home' | 'user' | 'settings' | 'bell' | 'calendar';
  /** Color coding for action type */
  color?: ButtonColor;
  /** Button size (minimum 48px for touch targets) */
  size?: ButtonSize;
  /** Click handler */
  onClick?: () => void;
  /** Disabled state */
  disabled?: boolean;
  /** Loading state */
  loading?: boolean;
  /** Full width button */
  fullWidth?: boolean;
  /** Additional CSS classes */
  className?: string;
  /** Accessibility label */
  ariaLabel?: string;
}

/**
 * Get icon SVG based on icon name
 */
const getIconSVG = (icon: string) => {
  const iconMap: Record<string, JSX.Element> = {
    'shopping-bag': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
    ),
    'truck': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2a1 1 0 001-1m0 0h2a2 2 0 002-2v-3a2 2 0 00-2-2h-2m-4 9a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0z" />
    ),
    'calculator': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
    ),
    'money': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    ),
    'phone': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
    ),
    'message': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
    ),
    'check': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    ),
    'cross': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    ),
    'plus': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    ),
    'edit': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    ),
    'trash': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    ),
    'print': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
    ),
    'download': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    ),
    'upload': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
    ),
    'search': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    ),
    'home': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    ),
    'user': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    ),
    'settings': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
    ),
    'bell': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    ),
    'calendar': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    ),
  };

  return iconMap[icon] || null;
};

/**
 * Get color classes based on button color
 */
const getColorClasses = (color: ButtonColor, disabled: boolean) => {
  if (disabled) {
    return 'bg-gray-300 text-gray-500 cursor-not-allowed';
  }

  const colorMap: Record<ButtonColor, string> = {
    green: 'bg-green-500 hover:bg-green-600 active:bg-green-700 text-white shadow-green-200',
    red: 'bg-red-500 hover:bg-red-600 active:bg-red-700 text-white shadow-red-200',
    blue: 'bg-blue-500 hover:bg-blue-600 active:bg-blue-700 text-white shadow-blue-200',
    orange: 'bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white shadow-orange-200',
    gray: 'bg-gray-500 hover:bg-gray-600 active:bg-gray-700 text-white shadow-gray-200',
  };

  return colorMap[color];
};

/**
 * Get size classes based on button size
 */
const getSizeClasses = (size: ButtonSize) => {
  const sizeMap: Record<ButtonSize, { button: string; icon: string; text: string }> = {
    small: {
      button: 'min-h-[48px] px-4 py-2',
      icon: 'w-5 h-5',
      text: 'text-sm',
    },
    medium: {
      button: 'min-h-[56px] px-6 py-3',
      icon: 'w-6 h-6',
      text: 'text-base',
    },
    large: {
      button: 'min-h-[64px] px-8 py-4',
      icon: 'w-7 h-7',
      text: 'text-lg',
    },
    xlarge: {
      button: 'min-h-[72px] px-10 py-5',
      icon: 'w-8 h-8',
      text: 'text-xl',
    },
  };

  return sizeMap[size];
};

/**
 * Simplified Button Component
 */
export const SimplifiedButton: React.FC<SimplifiedButtonProps> = ({
  label,
  icon,
  color = 'blue',
  size = 'large',
  onClick,
  disabled = false,
  loading = false,
  fullWidth = false,
  className = '',
  ariaLabel,
}) => {
  const sizeClasses = getSizeClasses(size);
  const colorClasses = getColorClasses(color, disabled || loading);

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={ariaLabel || label}
      className={`
        ${sizeClasses.button}
        ${colorClasses}
        ${fullWidth ? 'w-full' : ''}
        rounded-xl
        font-semibold
        flex items-center justify-center gap-3
        transition-all duration-200
        shadow-lg
        focus:outline-none focus:ring-4 focus:ring-offset-2
        ${disabled || loading ? '' : 'transform active:scale-95'}
        ${className}
      `}
    >
      {/* Loading spinner */}
      {loading && (
        <svg
          className={`${sizeClasses.icon} animate-spin`}
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      )}

      {/* Icon */}
      {!loading && icon && (
        <svg
          className={sizeClasses.icon}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
        >
          {getIconSVG(icon)}
        </svg>
      )}

      {/* Label */}
      <span className={`${sizeClasses.text} leading-tight`}>
        {label}
      </span>
    </button>
  );
};

export default SimplifiedButton;
