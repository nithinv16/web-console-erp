'use client';

/**
 * Product Suggestions Component
 * 
 * Suggests products based on customer history and frequently bought together patterns.
 * Auto-fills product details when selected.
 * 
 * Requirements: 20.2, 20.4
 */

import React, { useState, useEffect } from 'react';
import { getSmartDefaultsService, ProductSuggestion } from '@/lib/services/ai/smart-defaults';

// Simple icon components
const PackageIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
  </svg>
);

const TrendingUpIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
  </svg>
);

const ShoppingCartIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
  </svg>
);

const PlusIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
  </svg>
);

const CheckIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
  </svg>
);

const PlusIcon3 = () => (
  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
  </svg>
);

const CheckIcon3 = () => (
  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
  </svg>
);

// ============================================================================
// Types
// ============================================================================

interface ProductSuggestionsProps {
  customerId: string;
  context?: 'invoice' | 'quotation' | 'general';
  onSelect: (product: ProductSuggestion) => void;
  selectedProductIds?: string[];
  className?: string;
  maxSuggestions?: number;
}

// ============================================================================
// Component
// ============================================================================

export default function ProductSuggestions({
  customerId,
  context = 'general',
  onSelect,
  selectedProductIds = [],
  className = '',
  maxSuggestions = 10
}: ProductSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<ProductSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const smartDefaults = getSmartDefaultsService();

  // ==========================================================================
  // Load Suggestions
  // ==========================================================================

  useEffect(() => {
    if (!customerId) {
      setSuggestions([]);
      return;
    }

    loadSuggestions();
  }, [customerId, context]);

  const loadSuggestions = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const results = await smartDefaults.suggestProducts(
        customerId,
        context,
        maxSuggestions
      );
      setSuggestions(results);
    } catch (err) {
      console.error('Error loading product suggestions:', err);
      setError('Failed to load product suggestions');
    } finally {
      setIsLoading(false);
    }
  };

  // ==========================================================================
  // Handlers
  // ==========================================================================

  const handleSelect = (product: ProductSuggestion) => {
    onSelect(product);
  };

  const isSelected = (productId: string) => {
    return selectedProductIds.includes(productId);
  };

  // ==========================================================================
  // Render Loading State
  // ==========================================================================

  if (isLoading) {
    return (
      <div className={`bg-white rounded-lg border border-gray-200 p-6 ${className}`}>
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
          <span className="ml-3 text-gray-600">Loading suggestions...</span>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // Render Error State
  // ==========================================================================

  if (error) {
    return (
      <div className={`bg-red-50 rounded-lg border border-red-200 p-6 ${className}`}>
        <p className="text-red-800">{error}</p>
        <button
          onClick={loadSuggestions}
          className="mt-3 text-sm text-red-600 hover:text-red-800 underline"
        >
          Try again
        </button>
      </div>
    );
  }

  // ==========================================================================
  // Render Empty State
  // ==========================================================================

  if (suggestions.length === 0) {
    return (
      <div className={`bg-gray-50 rounded-lg border border-gray-200 p-6 ${className}`}>
        <div className="text-center text-gray-500">
          <div className="text-gray-400 mx-auto mb-3">
            <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          </div>
          <p>No product suggestions available</p>
          <p className="text-sm mt-1">
            Suggestions will appear based on customer purchase history
          </p>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // Render Suggestions
  // ==========================================================================

  return (
    <div className={`bg-white rounded-lg border border-gray-200 ${className}`}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-indigo-50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="text-blue-600">
              <TrendingUpIcon />
            </div>
            <h3 className="font-semibold text-gray-900">
              Suggested Products
            </h3>
          </div>
          <span className="text-sm text-gray-600">
            {suggestions.length} {suggestions.length === 1 ? 'suggestion' : 'suggestions'}
          </span>
        </div>
        <p className="text-xs text-gray-600 mt-1">
          Based on customer purchase history and frequently bought together
        </p>
      </div>

      {/* Suggestions List */}
      <div className="divide-y divide-gray-100">
        {suggestions.map((product) => {
          const selected = isSelected(product.id);
          
          return (
            <div
              key={product.id}
              className={`
                p-4 hover:bg-gray-50 transition-colors duration-150
                ${selected ? 'bg-green-50' : ''}
              `}
            >
              <div className="flex items-start justify-between gap-4">
                {/* Product Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0 mt-1 text-gray-400">
                      <PackageIcon />
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      {/* Product Name */}
                      <h4 className="font-medium text-gray-900 truncate">
                        {product.name}
                      </h4>

                      {/* Product Details */}
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-gray-600">
                        <span className="flex items-center gap-1">
                          <span className="text-gray-500">SKU:</span>
                          <span className="font-mono">{product.sku}</span>
                        </span>
                        
                        <span className="flex items-center gap-1">
                          <span className="text-gray-500">Price:</span>
                          <span className="font-semibold text-gray-900">
                            ₹{product.price.toLocaleString('en-IN')}
                          </span>
                        </span>

                        <span className={`
                          flex items-center gap-1
                          ${product.stock > 10 ? 'text-green-600' : 
                            product.stock > 0 ? 'text-yellow-600' : 
                            'text-red-600'}
                        `}>
                          <span className="text-gray-500">Stock:</span>
                          <span className="font-medium">{product.stock}</span>
                        </span>
                      </div>

                      {/* Match Reason */}
                      <div className="mt-2 flex items-center gap-2">
                        <span className={`
                          inline-flex items-center px-2 py-1 rounded-full text-xs font-medium
                          ${product.matchScore >= 0.7 ? 'bg-green-100 text-green-800' :
                            product.matchScore >= 0.4 ? 'bg-yellow-100 text-yellow-800' :
                            'bg-gray-100 text-gray-800'}
                        `}>
                          {product.matchReason}
                        </span>
                        
                        {product.frequencyScore && product.frequencyScore > 0 && (
                          <span className="text-xs text-gray-500">
                            {Math.round(product.frequencyScore * 100)}% match
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Action Button */}
                <div className="flex-shrink-0">
                  {selected ? (
                    <button
                      disabled
                      className="inline-flex items-center gap-2 px-4 py-2 bg-green-100 text-green-800 rounded-lg font-medium cursor-not-allowed"
                    >
                      <CheckIcon />
                      Added
                    </button>
                  ) : (
                    <button
                      onClick={() => handleSelect(product)}
                      disabled={product.stock === 0}
                      className={`
                        inline-flex items-center gap-2 px-4 py-2 rounded-lg font-medium
                        transition-colors duration-150
                        ${product.stock === 0
                          ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                          : 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800'
                        }
                      `}
                    >
                      <PlusIcon />
                      Add
                    </button>
                  )}
                </div>
              </div>

              {/* Out of Stock Warning */}
              {product.stock === 0 && (
                <div className="mt-3 p-2 bg-red-50 border border-red-200 rounded text-sm text-red-800">
                  Out of stock - Cannot add to transaction
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-gray-200 bg-gray-50">
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-600">
            Click &quot;Add&quot; to include products in your transaction
          </span>
          <button
            onClick={loadSuggestions}
            className="text-blue-600 hover:text-blue-800 font-medium"
          >
            Refresh
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Compact Product Suggestions (Alternative Layout)
// ============================================================================

interface CompactProductSuggestionsProps {
  customerId: string;
  onSelect: (product: ProductSuggestion) => void;
  selectedProductIds?: string[];
  maxSuggestions?: number;
}

export function CompactProductSuggestions({
  customerId,
  onSelect,
  selectedProductIds = [],
  maxSuggestions = 5
}: CompactProductSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<ProductSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  
  const smartDefaults = getSmartDefaultsService();

  useEffect(() => {
    if (!customerId) return;

    const loadSuggestions = async () => {
      setIsLoading(true);
      try {
        const results = await smartDefaults.suggestProducts(
          customerId,
          'invoice',
          maxSuggestions
        );
        setSuggestions(results);
      } catch (error) {
        console.error('Error loading suggestions:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadSuggestions();
  }, [customerId, maxSuggestions]);

  if (isLoading || suggestions.length === 0) return null;

  return (
    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
      <div className="flex items-center gap-2 mb-2">
        <div className="text-blue-600">
          <ShoppingCartIcon />
        </div>
        <span className="text-sm font-medium text-blue-900">
          Frequently Purchased
        </span>
      </div>
      
      <div className="flex flex-wrap gap-2">
        {suggestions.map((product) => {
          const selected = selectedProductIds.includes(product.id);
          
          return (
            <button
              key={product.id}
              onClick={() => onSelect(product)}
              disabled={selected || product.stock === 0}
              className={`
                inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm
                transition-colors duration-150
                ${selected
                  ? 'bg-green-100 text-green-800 cursor-not-allowed'
                  : product.stock === 0
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : 'bg-white text-blue-900 hover:bg-blue-100 border border-blue-300'
                }
              `}
            >
              {selected ? (
                <CheckIcon3 />
              ) : (
                <PlusIcon3 />
              )}
              <span className="font-medium">{product.name}</span>
              <span className="text-xs opacity-75">
                ₹{product.price.toLocaleString('en-IN')}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
