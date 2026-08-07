'use client';

/**
 * Progress Steps Component for Non-Tech Users
 * 
 * Visual step indicator for multi-step processes with clear current step.
 * Supports multilingual labels and limits to 5-7 steps for simplicity.
 * 
 * Requirements: 19.1, 19.2, 28.1
 */

import React from 'react';

export interface Step {
  /** Step number (1-based) */
  number: number;
  /** Step label */
  label: string;
  /** Optional description */
  description?: string;
  /** Step status */
  status: 'completed' | 'current' | 'upcoming';
  /** Optional icon name */
  icon?: 'check' | 'user' | 'box' | 'money' | 'settings' | 'document' | 'truck';
}

export interface ProgressStepsProps {
  /** Array of steps (max 7 recommended) */
  steps: Step[];
  /** Current step number (1-based) */
  currentStep: number;
  /** Orientation */
  orientation?: 'horizontal' | 'vertical';
  /** Show step descriptions */
  showDescriptions?: boolean;
  /** Show connecting lines */
  showConnectors?: boolean;
  /** Compact mode (smaller size) */
  compact?: boolean;
  /** Additional CSS classes */
  className?: string;
  /** Callback when a completed step is clicked */
  onStepClick?: (stepNumber: number) => void;
}

/**
 * Get icon SVG based on icon name
 */
const getIconSVG = (icon: string) => {
  const iconMap: Record<string, JSX.Element> = {
    'check': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    ),
    'user': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    ),
    'box': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    ),
    'money': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    ),
    'settings': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
    ),
    'document': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    ),
    'truck': (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h2a1 1 0 001-1m0 0h2a2 2 0 002-2v-3a2 2 0 00-2-2h-2m-4 9a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0z" />
    ),
  };

  return iconMap[icon] || null;
};

/**
 * Get step circle classes based on status
 */
const getStepCircleClasses = (status: Step['status'], compact: boolean) => {
  const size = compact ? 'w-10 h-10' : 'w-14 h-14';
  
  const statusClasses = {
    completed: 'bg-green-500 text-white border-green-500',
    current: 'bg-blue-500 text-white border-blue-500 ring-4 ring-blue-200 dark:ring-blue-900/50',
    upcoming: 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-600 border-gray-300 dark:border-gray-700',
  };

  return `${size} ${statusClasses[status]} border-2 rounded-full flex items-center justify-center font-bold transition-all duration-200`;
};

/**
 * Get connector line classes based on status
 */
const getConnectorClasses = (isCompleted: boolean, orientation: 'horizontal' | 'vertical') => {
  const baseClasses = isCompleted 
    ? 'bg-green-500' 
    : 'bg-gray-300 dark:bg-gray-700';
  
  if (orientation === 'vertical') {
    return `${baseClasses} w-0.5 h-full mx-auto`;
  }
  
  return `${baseClasses} h-0.5 w-full`;
};

/**
 * Progress Steps Component
 */
export const ProgressSteps: React.FC<ProgressStepsProps> = ({
  steps,
  currentStep,
  orientation = 'horizontal',
  showDescriptions = true,
  showConnectors = true,
  compact = false,
  className = '',
  onStepClick,
}) => {
  // Validate step count
  if (steps.length > 7) {
    console.warn('ProgressSteps: More than 7 steps detected. Consider breaking into smaller workflows.');
  }

  const handleStepClick = (step: Step) => {
    if (step.status === 'completed' && onStepClick) {
      onStepClick(step.number);
    }
  };

  if (orientation === 'vertical') {
    return (
      <div className={`flex flex-col ${className}`}>
        {steps.map((step, index) => {
          const isClickable = step.status === 'completed' && onStepClick;
          const isLast = index === steps.length - 1;

          return (
            <div key={step.number} className="flex">
              {/* Step indicator column */}
              <div className="flex flex-col items-center mr-4">
                {/* Circle */}
                <button
                  onClick={() => handleStepClick(step)}
                  disabled={!isClickable}
                  className={`
                    ${getStepCircleClasses(step.status, compact)}
                    ${isClickable ? 'cursor-pointer hover:scale-110' : 'cursor-default'}
                  `}
                  aria-label={`Step ${step.number}: ${step.label}`}
                >
                  {step.status === 'completed' ? (
                    step.icon ? (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {getIconSVG(step.icon)}
                      </svg>
                    ) : (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {getIconSVG('check')}
                      </svg>
                    )
                  ) : step.icon ? (
                    <svg className={compact ? 'w-5 h-5' : 'w-6 h-6'} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      {getIconSVG(step.icon)}
                    </svg>
                  ) : (
                    <span className={compact ? 'text-base' : 'text-lg'}>{step.number}</span>
                  )}
                </button>

                {/* Connector line */}
                {!isLast && showConnectors && (
                  <div className={`flex-1 min-h-[40px] ${getConnectorClasses(step.status === 'completed', 'vertical')}`} />
                )}
              </div>

              {/* Content column */}
              <div className={`flex-1 ${isLast ? 'pb-0' : 'pb-8'}`}>
                <div
                  onClick={() => handleStepClick(step)}
                  className={`
                    ${isClickable ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50' : ''}
                    p-3 rounded-lg transition-colors
                  `}
                >
                  <h3 className={`
                    font-semibold
                    ${step.status === 'current' ? 'text-blue-600 dark:text-blue-400 text-lg' : 'text-gray-700 dark:text-gray-300'}
                    ${step.status === 'upcoming' ? 'text-gray-500 dark:text-gray-500' : ''}
                  `}>
                    {step.label}
                  </h3>
                  
                  {showDescriptions && step.description && (
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                      {step.description}
                    </p>
                  )}

                  {step.status === 'current' && (
                    <div className="mt-2 flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400">
                      <div className="w-2 h-2 bg-blue-600 dark:bg-blue-400 rounded-full animate-pulse" />
                      <span>Current step</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Horizontal orientation
  return (
    <div className={`w-full ${className}`}>
      <div className="flex items-start justify-between">
        {steps.map((step, index) => {
          const isClickable = step.status === 'completed' && onStepClick;
          const isLast = index === steps.length - 1;

          return (
            <React.Fragment key={step.number}>
              {/* Step */}
              <div className="flex flex-col items-center flex-1">
                {/* Circle */}
                <button
                  onClick={() => handleStepClick(step)}
                  disabled={!isClickable}
                  className={`
                    ${getStepCircleClasses(step.status, compact)}
                    ${isClickable ? 'cursor-pointer hover:scale-110' : 'cursor-default'}
                  `}
                  aria-label={`Step ${step.number}: ${step.label}`}
                >
                  {step.status === 'completed' ? (
                    step.icon ? (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {getIconSVG(step.icon)}
                      </svg>
                    ) : (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {getIconSVG('check')}
                      </svg>
                    )
                  ) : step.icon ? (
                    <svg className={compact ? 'w-5 h-5' : 'w-6 h-6'} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      {getIconSVG(step.icon)}
                    </svg>
                  ) : (
                    <span className={compact ? 'text-base' : 'text-lg'}>{step.number}</span>
                  )}
                </button>

                {/* Label */}
                <div className="mt-3 text-center">
                  <h3 className={`
                    font-semibold text-sm
                    ${step.status === 'current' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-700 dark:text-gray-300'}
                    ${step.status === 'upcoming' ? 'text-gray-500 dark:text-gray-500' : ''}
                  `}>
                    {step.label}
                  </h3>
                  
                  {showDescriptions && step.description && !compact && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      {step.description}
                    </p>
                  )}

                  {step.status === 'current' && (
                    <div className="mt-2 flex items-center justify-center gap-1 text-xs text-blue-600 dark:text-blue-400">
                      <div className="w-1.5 h-1.5 bg-blue-600 dark:bg-blue-400 rounded-full animate-pulse" />
                      <span>Current</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Connector line */}
              {!isLast && showConnectors && (
                <div className="flex items-center" style={{ marginTop: compact ? '20px' : '28px' }}>
                  <div className={`${getConnectorClasses(step.status === 'completed', 'horizontal')} min-w-[40px]`} />
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

export default ProgressSteps;
