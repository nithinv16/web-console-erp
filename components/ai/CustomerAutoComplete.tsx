'use client';

/**
 * Customer Auto-Complete Component
 * 
 * Provides intelligent customer search with fuzzy matching, showing recent customers first.
 * Auto-fills customer details when selected.
 * 
 * Requirements: 20.1, 20.3
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getSmartDefaultsService, CustomerSuggestion } from '@/lib/services/ai/smart-defaults';

// Simple icon components
const SearchIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
  </svg>
);

const UserIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
  </svg>
);

const PhoneIcon = () => (
  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
  </svg>
);

const MailIcon = () => (
  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
  </svg>
);

const FileTextIcon = () => (
  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
  </svg>
);

const XIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
  </svg>
);

// ============================================================================
// Types
// ============================================================================

interface CustomerAutoCompleteProps {
  onSelect: (customer: CustomerSuggestion) => void;
  onClear?: () => void;
  placeholder?: string;
  initialValue?: string;
  className?: string;
  disabled?: boolean;
}

interface SelectedCustomer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  gstin?: string;
}

// ============================================================================
// Component
// ============================================================================

export default function CustomerAutoComplete({
  onSelect,
  onClear,
  placeholder = 'Search customer by name or phone...',
  initialValue = '',
  className = '',
  disabled = false
}: CustomerAutoCompleteProps) {
  const [input, setInput] = useState(initialValue);
  const [suggestions, setSuggestions] = useState<CustomerSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [selectedCustomer, setSelectedCustomer] = useState<SelectedCustomer | null>(null);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const smartDefaults = getSmartDefaultsService();
  const debounceTimer = useRef<NodeJS.Timeout>();

  // ==========================================================================
  // Search Handler with Debouncing
  // ==========================================================================

  const searchCustomers = useCallback(async (searchTerm: string) => {
    if (searchTerm.length < 2) {
      setSuggestions([]);
      setShowDropdown(false);
      return;
    }

    setIsLoading(true);
    try {
      const results = await smartDefaults.suggestCustomer(searchTerm, 10);
      setSuggestions(results);
      setShowDropdown(results.length > 0);
      setSelectedIndex(-1);
    } catch (error) {
      console.error('Error searching customers:', error);
      setSuggestions([]);
    } finally {
      setIsLoading(false);
    }
  }, [smartDefaults]);

  // ==========================================================================
  // Input Change Handler
  // ==========================================================================

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setInput(value);
    setSelectedCustomer(null);

    // Clear existing timer
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    // Debounce search
    debounceTimer.current = setTimeout(() => {
      searchCustomers(value);
    }, 300);
  };

  // ==========================================================================
  // Selection Handler
  // ==========================================================================

  const handleSelect = (customer: CustomerSuggestion) => {
    setSelectedCustomer({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      gstin: customer.gstin
    });
    setInput(customer.name);
    setShowDropdown(false);
    setSuggestions([]);
    onSelect(customer);
  };

  // ==========================================================================
  // Clear Handler
  // ==========================================================================

  const handleClear = () => {
    setInput('');
    setSelectedCustomer(null);
    setSuggestions([]);
    setShowDropdown(false);
    if (onClear) onClear();
    inputRef.current?.focus();
  };

  // ==========================================================================
  // Keyboard Navigation
  // ==========================================================================

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown || suggestions.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => prev > 0 ? prev - 1 : -1);
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
          handleSelect(suggestions[selectedIndex]);
        }
        break;
      case 'Escape':
        setShowDropdown(false);
        setSelectedIndex(-1);
        break;
    }
  };

  // ==========================================================================
  // Click Outside Handler
  // ==========================================================================

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ==========================================================================
  // Cleanup
  // ==========================================================================

  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, []);

  // ==========================================================================
  // Render
  // ==========================================================================

  return (
    <div className={`relative ${className}`}>
      {/* Input Field */}
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
          <SearchIcon />
        </div>
        
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (suggestions.length > 0) setShowDropdown(true);
          }}
          placeholder={placeholder}
          disabled={disabled}
          className={`
            block w-full pl-10 pr-10 py-2 border border-gray-300 rounded-lg
            focus:ring-2 focus:ring-blue-500 focus:border-blue-500
            disabled:bg-gray-100 disabled:cursor-not-allowed
            ${selectedCustomer ? 'bg-green-50 border-green-500' : ''}
          `}
        />

        {/* Loading Spinner */}
        {isLoading && (
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500" />
          </div>
        )}

        {/* Clear Button */}
        {input && !isLoading && (
          <button
            onClick={handleClear}
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
            type="button"
          >
            <XIcon />
          </button>
        )}
      </div>

      {/* Selected Customer Info */}
      {selectedCustomer && (
        <div className="mt-2 p-3 bg-green-50 border border-green-200 rounded-lg">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 text-sm font-medium text-green-900">
                <UserIcon />
                {selectedCustomer.name}
              </div>
              <div className="mt-1 space-y-1">
                {selectedCustomer.phone && (
                  <div className="flex items-center gap-2 text-xs text-green-700">
                    <PhoneIcon />
                    {selectedCustomer.phone}
                  </div>
                )}
                {selectedCustomer.email && (
                  <div className="flex items-center gap-2 text-xs text-green-700">
                    <MailIcon />
                    {selectedCustomer.email}
                  </div>
                )}
                {selectedCustomer.gstin && (
                  <div className="flex items-center gap-2 text-xs text-green-700">
                    <FileTextIcon />
                    GSTIN: {selectedCustomer.gstin}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Suggestions Dropdown */}
      {showDropdown && suggestions.length > 0 && (
        <div
          ref={dropdownRef}
          className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg max-h-96 overflow-y-auto"
        >
          {suggestions.map((customer, index) => (
            <button
              key={customer.id}
              onClick={() => handleSelect(customer)}
              className={`
                w-full text-left px-4 py-3 hover:bg-blue-50 border-b border-gray-100 last:border-b-0
                ${index === selectedIndex ? 'bg-blue-50' : ''}
                transition-colors duration-150
              `}
              type="button"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  {/* Customer Name */}
                  <div className="flex items-center gap-2">
                    <div className="text-gray-400 flex-shrink-0">
                      <UserIcon />
                    </div>
                    <span className="font-medium text-gray-900 truncate">
                      {customer.name}
                    </span>
                  </div>

                  {/* Customer Details */}
                  <div className="mt-1 space-y-1">
                    {customer.phone && (
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <PhoneIcon />
                        {customer.phone}
                      </div>
                    )}
                    {customer.email && (
                      <div className="flex items-center gap-2 text-sm text-gray-500 truncate">
                        <MailIcon />
                        {customer.email}
                      </div>
                    )}
                    {customer.gstin && (
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        <FileTextIcon />
                        {customer.gstin}
                      </div>
                    )}
                  </div>
                </div>

                {/* Match Score Badge */}
                <div className="ml-3 flex-shrink-0">
                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`
                        inline-flex items-center px-2 py-1 rounded-full text-xs font-medium
                        ${customer.matchScore >= 0.8 ? 'bg-green-100 text-green-800' :
                          customer.matchScore >= 0.6 ? 'bg-yellow-100 text-yellow-800' :
                          'bg-gray-100 text-gray-800'}
                      `}
                    >
                      {Math.round(customer.matchScore * 100)}%
                    </span>
                    <span className="text-xs text-gray-500">
                      {customer.matchReason}
                    </span>
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* No Results */}
      {showDropdown && !isLoading && suggestions.length === 0 && input.length >= 2 && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-lg shadow-lg p-4 text-center text-gray-500">
          No customers found matching &quot;{input}&quot;
        </div>
      )}
    </div>
  );
}
