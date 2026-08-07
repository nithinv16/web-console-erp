'use client';

/**
 * Simplified Form Components for Non-Tech Users
 * 
 * Form components with minimal fields, inline help, clear validation errors,
 * and voice input support for all fields.
 * 
 * Requirements: 17.5, 17.6, 18.1
 */

import React, { useState, useRef } from 'react';
import { VoiceButton } from './VoiceButton';

export interface FormFieldProps {
  /** Field label */
  label: string;
  /** Field name/id */
  name: string;
  /** Field type */
  type?: 'text' | 'number' | 'email' | 'tel' | 'date' | 'textarea' | 'select';
  /** Field value */
  value: string | number;
  /** Change handler */
  onChange: (value: string | number) => void;
  /** Placeholder text */
  placeholder?: string;
  /** Inline help text */
  helpText?: string;
  /** Error message */
  error?: string;
  /** Required field */
  required?: boolean;
  /** Disabled state */
  disabled?: boolean;
  /** Enable voice input */
  voiceEnabled?: boolean;
  /** Voice language */
  voiceLanguage?: string;
  /** Select options (for type='select') */
  options?: Array<{ value: string | number; label: string }>;
  /** Additional CSS classes */
  className?: string;
}

/**
 * Simplified Form Field Component
 */
export const SimplifiedFormField: React.FC<FormFieldProps> = ({
  label,
  name,
  type = 'text',
  value,
  onChange,
  placeholder,
  helpText,
  error,
  required = false,
  disabled = false,
  voiceEnabled = true,
  voiceLanguage = 'hi-IN',
  options = [],
  className = '',
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(null);

  const handleVoiceTranscript = (transcript: string, isFinal: boolean) => {
    if (isFinal) {
      onChange(transcript);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const newValue = type === 'number' ? parseFloat(e.target.value) || 0 : e.target.value;
    onChange(newValue);
  };

  const baseInputClasses = `
    w-full px-4 py-3 text-base
    border-2 rounded-lg
    transition-all duration-200
    focus:outline-none focus:ring-4
    disabled:bg-gray-100 disabled:cursor-not-allowed
    ${error 
      ? 'border-red-500 focus:border-red-500 focus:ring-red-200 dark:focus:ring-red-900/50' 
      : isFocused
        ? 'border-blue-500 focus:border-blue-500 focus:ring-blue-200 dark:focus:ring-blue-900/50'
        : 'border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:ring-blue-200 dark:focus:ring-blue-900/50'
    }
    bg-white dark:bg-gray-800
    text-gray-900 dark:text-white
  `;

  return (
    <div className={`mb-6 ${className}`}>
      {/* Label */}
      <label htmlFor={name} className="block mb-2">
        <span className="text-base font-semibold text-gray-700 dark:text-gray-300">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </span>
      </label>

      {/* Help text */}
      {helpText && !error && (
        <div className="mb-2 flex items-start gap-2 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <svg
            className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className="text-sm text-blue-700 dark:text-blue-300">{helpText}</p>
        </div>
      )}

      {/* Input field with voice button */}
      <div className="relative flex gap-2">
        {/* Input */}
        <div className="flex-1">
          {type === 'textarea' ? (
            <textarea
              ref={inputRef as React.RefObject<HTMLTextAreaElement>}
              id={name}
              name={name}
              value={value}
              onChange={handleChange}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder={placeholder}
              disabled={disabled}
              required={required}
              rows={4}
              className={baseInputClasses}
            />
          ) : type === 'select' ? (
            <select
              ref={inputRef as React.RefObject<HTMLSelectElement>}
              id={name}
              name={name}
              value={value}
              onChange={handleChange}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              disabled={disabled}
              required={required}
              className={baseInputClasses}
            >
              <option value="">{placeholder || 'Select an option'}</option>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              ref={inputRef as React.RefObject<HTMLInputElement>}
              id={name}
              name={name}
              type={type}
              value={value}
              onChange={handleChange}
              onFocus={() => setIsFocused(true)}
              onBlur={() => setIsFocused(false)}
              placeholder={placeholder}
              disabled={disabled}
              required={required}
              className={baseInputClasses}
            />
          )}
        </div>

        {/* Voice input button */}
        {voiceEnabled && type !== 'select' && type !== 'date' && (
          <div className="flex-shrink-0">
            <VoiceButton
              onTranscript={handleVoiceTranscript}
              language={voiceLanguage}
              size="medium"
              showTranscript={false}
            />
          </div>
        )}
      </div>

      {/* Error message */}
      {error && (
        <div className="mt-2 flex items-start gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
          <svg
            className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
        </div>
      )}
    </div>
  );
};

export interface SimplifiedFormProps {
  /** Form title */
  title?: string;
  /** Form description */
  description?: string;
  /** Form fields */
  children: React.ReactNode;
  /** Submit handler */
  onSubmit: (e: React.FormEvent) => void;
  /** Submit button label */
  submitLabel?: string;
  /** Cancel button label */
  cancelLabel?: string;
  /** Cancel handler */
  onCancel?: () => void;
  /** Loading state */
  loading?: boolean;
  /** Form-level error */
  error?: string;
  /** Success message */
  success?: string;
  /** Additional CSS classes */
  className?: string;
}

/**
 * Simplified Form Container Component
 */
export const SimplifiedForm: React.FC<SimplifiedFormProps> = ({
  title,
  description,
  children,
  onSubmit,
  submitLabel = 'Submit',
  cancelLabel = 'Cancel',
  onCancel,
  loading = false,
  error,
  success,
  className = '',
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(e);
  };

  return (
    <form onSubmit={handleSubmit} className={`max-w-2xl ${className}`}>
      {/* Header */}
      {(title || description) && (
        <div className="mb-8">
          {title && (
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              {title}
            </h2>
          )}
          {description && (
            <p className="text-base text-gray-600 dark:text-gray-400">
              {description}
            </p>
          )}
        </div>
      )}

      {/* Form-level error */}
      {error && (
        <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border-2 border-red-200 dark:border-red-800 rounded-lg">
          <div className="flex items-start gap-3">
            <svg
              className="w-6 h-6 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <div>
              <h3 className="font-semibold text-red-800 dark:text-red-300 mb-1">
                Error
              </h3>
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Success message */}
      {success && (
        <div className="mb-6 p-4 bg-green-50 dark:bg-green-900/20 border-2 border-green-200 dark:border-green-800 rounded-lg">
          <div className="flex items-start gap-3">
            <svg
              className="w-6 h-6 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <div>
              <h3 className="font-semibold text-green-800 dark:text-green-300 mb-1">
                Success
              </h3>
              <p className="text-sm text-green-700 dark:text-green-300">{success}</p>
            </div>
          </div>
        </div>
      )}

      {/* Form fields */}
      <div className="space-y-6 mb-8">
        {children}
      </div>

      {/* Action buttons */}
      <div className="flex gap-4 pt-6 border-t border-gray-200 dark:border-gray-700">
        <button
          type="submit"
          disabled={loading}
          className={`
            flex-1 min-h-[56px] px-6 py-3
            bg-blue-500 hover:bg-blue-600 active:bg-blue-700
            text-white font-semibold text-lg
            rounded-xl shadow-lg
            transition-all duration-200
            focus:outline-none focus:ring-4 focus:ring-blue-200 dark:focus:ring-blue-900/50
            disabled:bg-gray-300 disabled:cursor-not-allowed
            ${loading ? '' : 'transform active:scale-95'}
          `}
        >
          {loading ? (
            <div className="flex items-center justify-center gap-3">
              <svg
                className="w-6 h-6 animate-spin"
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
              <span>Processing...</span>
            </div>
          ) : (
            submitLabel
          )}
        </button>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className={`
              flex-1 min-h-[56px] px-6 py-3
              bg-gray-200 hover:bg-gray-300 active:bg-gray-400
              dark:bg-gray-700 dark:hover:bg-gray-600 dark:active:bg-gray-500
              text-gray-700 dark:text-gray-300 font-semibold text-lg
              rounded-xl shadow-lg
              transition-all duration-200
              focus:outline-none focus:ring-4 focus:ring-gray-200 dark:focus:ring-gray-700
              disabled:opacity-50 disabled:cursor-not-allowed
              ${loading ? '' : 'transform active:scale-95'}
            `}
          >
            {cancelLabel}
          </button>
        )}
      </div>
    </form>
  );
};

export default SimplifiedForm;
