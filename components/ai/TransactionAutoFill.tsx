'use client';

/**
 * Transaction Auto-Fill Component
 * 
 * Remembers last 10 transactions per customer and provides quick auto-fill.
 * Auto-calculates totals and taxes, fills GST rates from HSN codes.
 * 
 * Requirements: 20.5, 20.6
 */

import React, { useState, useEffect } from 'react';
import { getSmartDefaultsService, AutoFillData } from '@/lib/services/ai/smart-defaults';

// Simple icon components
const ZapIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
  </svg>
);

const CalculatorIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
  </svg>
);

const AlertCircleIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const CheckCircleIcon = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

// ============================================================================
// Types
// ============================================================================

interface TransactionAutoFillProps {
  customerId: string;
  onAutoFill: (data: AutoFillData) => void;
  className?: string;
}

interface TransactionItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  gstRate: number;
  total: number;
}

interface CalculatedTotals {
  subtotal: number;
  discount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

// ============================================================================
// Component
// ============================================================================

export default function TransactionAutoFill({
  customerId,
  onAutoFill,
  className = ''
}: TransactionAutoFillProps) {
  const [autoFillData, setAutoFillData] = useState<AutoFillData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  
  const smartDefaults = getSmartDefaultsService();

  // ==========================================================================
  // Load Auto-Fill Data
  // ==========================================================================

  useEffect(() => {
    if (!customerId) {
      setAutoFillData(null);
      return;
    }

    loadAutoFillData();
  }, [customerId]);

  const loadAutoFillData = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const data = await smartDefaults.autoFillTransaction(customerId);
      setAutoFillData(data);
    } catch (err) {
      console.error('Error loading auto-fill data:', err);
      setError('Failed to load auto-fill suggestions');
    } finally {
      setIsLoading(false);
    }
  };

  // ==========================================================================
  // Handlers
  // ==========================================================================

  const handleAutoFill = () => {
    if (autoFillData) {
      onAutoFill(autoFillData);
      setShowPreview(false);
    }
  };

  // ==========================================================================
  // Render Loading State
  // ==========================================================================

  if (isLoading) {
    return (
      <div className={`bg-white rounded-lg border border-gray-200 p-4 ${className}`}>
        <div className="flex items-center gap-3">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500" />
          <span className="text-sm text-gray-600">Loading auto-fill data...</span>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // Render Error State
  // ==========================================================================

  if (error) {
    return (
      <div className={`bg-red-50 rounded-lg border border-red-200 p-4 ${className}`}>
        <div className="flex items-start gap-3">
          <div className="text-red-600 flex-shrink-0 mt-0.5">
            <AlertCircleIcon />
          </div>
          <div className="flex-1">
            <p className="text-sm text-red-800">{error}</p>
            <button
              onClick={loadAutoFillData}
              className="mt-2 text-sm text-red-600 hover:text-red-800 underline"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // Render Empty State
  // ==========================================================================

  if (!autoFillData || Object.keys(autoFillData).length === 0) {
    return null;
  }

  // ==========================================================================
  // Render Auto-Fill Suggestion
  // ==========================================================================

  return (
    <div className={`bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-200 ${className}`}>
      {/* Header */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 mt-1 text-blue-600">
              <ZapIcon />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">
                Quick Auto-Fill Available
              </h3>
              <p className="text-sm text-gray-600 mt-1">
                Based on customer&apos;s recent transactions
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowPreview(!showPreview)}
            className="text-sm text-blue-600 hover:text-blue-800 font-medium"
          >
            {showPreview ? 'Hide' : 'Preview'}
          </button>
        </div>

        {/* Quick Stats */}
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
          {autoFillData.products && autoFillData.products.length > 0 && (
            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <div className="text-xs text-gray-600">Products</div>
              <div className="text-lg font-semibold text-gray-900 mt-1">
                {autoFillData.products.length}
              </div>
            </div>
          )}

          {autoFillData.paymentTerms !== undefined && (
            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <div className="text-xs text-gray-600">Payment Terms</div>
              <div className="text-lg font-semibold text-gray-900 mt-1">
                {autoFillData.paymentTerms} days
              </div>
            </div>
          )}

          {autoFillData.discount !== undefined && autoFillData.discount > 0 && (
            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <div className="text-xs text-gray-600">Discount</div>
              <div className="text-lg font-semibold text-gray-900 mt-1">
                {autoFillData.discount}%
              </div>
            </div>
          )}

          {autoFillData.shippingMethod && (
            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <div className="text-xs text-gray-600">Shipping</div>
              <div className="text-lg font-semibold text-gray-900 mt-1 capitalize">
                {autoFillData.shippingMethod.replace('_', ' ')}
              </div>
            </div>
          )}
        </div>

        {/* Auto-Fill Button */}
        <button
          onClick={handleAutoFill}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 active:bg-blue-800 transition-colors duration-150"
        >
          <ZapIcon />
          Auto-Fill Transaction
        </button>
      </div>

      {/* Preview */}
      {showPreview && (
        <div className="border-t border-blue-200 bg-white">
          <div className="p-4">
            <h4 className="font-medium text-gray-900 mb-3">Preview</h4>

            {/* Customer Details */}
            {autoFillData.customer && (
              <div className="mb-4 p-3 bg-gray-50 rounded-lg">
                <div className="text-xs font-medium text-gray-700 mb-2">
                  Customer Details
                </div>
                <div className="space-y-1 text-sm">
                  {autoFillData.customer.name && (
                    <div className="flex justify-between">
                      <span className="text-gray-600">Name:</span>
                      <span className="font-medium">{autoFillData.customer.name}</span>
                    </div>
                  )}
                  {autoFillData.customer.phone && (
                    <div className="flex justify-between">
                      <span className="text-gray-600">Phone:</span>
                      <span className="font-medium">{autoFillData.customer.phone}</span>
                    </div>
                  )}
                  {autoFillData.customer.gstin && (
                    <div className="flex justify-between">
                      <span className="text-gray-600">GSTIN:</span>
                      <span className="font-mono text-xs">{autoFillData.customer.gstin}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Products */}
            {autoFillData.products && autoFillData.products.length > 0 && (
              <div className="mb-4">
                <div className="text-xs font-medium text-gray-700 mb-2">
                  Suggested Products
                </div>
                <div className="space-y-2">
                  {autoFillData.products.map((product, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-2 bg-gray-50 rounded"
                    >
                      <div className="flex-1">
                        <div className="text-sm font-medium text-gray-900">
                          {product.name}
                        </div>
                        {product.sku && (
                          <div className="text-xs text-gray-500 font-mono">
                            {product.sku}
                          </div>
                        )}
                      </div>
                      {product.price && (
                        <div className="text-sm font-semibold text-gray-900">
                          ₹{product.price.toLocaleString('en-IN')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Transaction Details */}
            <div className="space-y-2 text-sm">
              {autoFillData.paymentTerms !== undefined && (
                <div className="flex items-center justify-between p-2 bg-gray-50 rounded">
                  <span className="text-gray-600">Payment Terms:</span>
                  <span className="font-medium">
                    {autoFillData.paymentTerms === 0 
                      ? 'Immediate' 
                      : `${autoFillData.paymentTerms} days`}
                  </span>
                </div>
              )}

              {autoFillData.discount !== undefined && autoFillData.discount > 0 && (
                <div className="flex items-center justify-between p-2 bg-gray-50 rounded">
                  <span className="text-gray-600">Discount:</span>
                  <span className="font-medium text-green-600">
                    {autoFillData.discount}%
                  </span>
                </div>
              )}

              {autoFillData.shippingMethod && (
                <div className="flex items-center justify-between p-2 bg-gray-50 rounded">
                  <span className="text-gray-600">Shipping Method:</span>
                  <span className="font-medium capitalize">
                    {autoFillData.shippingMethod.replace('_', ' ')}
                  </span>
                </div>
              )}

              {autoFillData.notes && (
                <div className="p-2 bg-gray-50 rounded">
                  <div className="text-gray-600 mb-1">Notes:</div>
                  <div className="text-gray-900">{autoFillData.notes}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// GST Rate Auto-Fill Component
// ============================================================================

interface GSTRateAutoFillProps {
  hsnCode: string;
  onRateFound: (rate: number) => void;
  className?: string;
}

export function GSTRateAutoFill({
  hsnCode,
  onRateFound,
  className = ''
}: GSTRateAutoFillProps) {
  const [gstRate, setGstRate] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  
  const smartDefaults = getSmartDefaultsService();

  useEffect(() => {
    if (!hsnCode || hsnCode.length < 4) {
      setGstRate(null);
      return;
    }

    const fetchGSTRate = async () => {
      setIsLoading(true);
      try {
        const rate = await smartDefaults.autoFillGSTRate(hsnCode);
        setGstRate(rate);
        onRateFound(rate);
      } catch (error) {
        console.error('Error fetching GST rate:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchGSTRate();
  }, [hsnCode]);

  if (!hsnCode || isLoading) return null;

  if (gstRate === null) return null;

  return (
    <div className={`inline-flex items-center gap-2 px-3 py-1.5 bg-green-50 border border-green-200 rounded-lg ${className}`}>
      <div className="text-green-600">
        <CheckCircleIcon />
      </div>
      <span className="text-sm text-green-900">
        GST Rate: <span className="font-semibold">{gstRate}%</span>
      </span>
    </div>
  );
}

// ============================================================================
// Auto-Calculate Totals Component
// ============================================================================

interface AutoCalculateTotalsProps {
  items: TransactionItem[];
  discount?: number;
  isInterstate?: boolean;
  className?: string;
}

export function AutoCalculateTotals({
  items,
  discount = 0,
  isInterstate = false,
  className = ''
}: AutoCalculateTotalsProps) {
  const [totals, setTotals] = useState<CalculatedTotals>({
    subtotal: 0,
    discount: 0,
    taxableAmount: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    total: 0
  });

  useEffect(() => {
    calculateTotals();
  }, [items, discount, isInterstate]);

  const calculateTotals = () => {
    // Calculate subtotal
    const subtotal = items.reduce((sum, item) => {
      return sum + (item.quantity * item.price);
    }, 0);

    // Calculate discount amount
    const discountAmount = (subtotal * discount) / 100;

    // Calculate taxable amount
    const taxableAmount = subtotal - discountAmount;

    // Calculate taxes
    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    items.forEach(item => {
      const itemTotal = item.quantity * item.price;
      const itemTaxable = itemTotal - (itemTotal * discount / 100);
      const taxAmount = (itemTaxable * item.gstRate) / 100;

      if (isInterstate) {
        igst += taxAmount;
      } else {
        cgst += taxAmount / 2;
        sgst += taxAmount / 2;
      }
    });

    // Calculate total
    const total = taxableAmount + cgst + sgst + igst;

    setTotals({
      subtotal,
      discount: discountAmount,
      taxableAmount,
      cgst,
      sgst,
      igst,
      total
    });
  };

  return (
    <div className={`bg-gray-50 rounded-lg border border-gray-200 p-4 ${className}`}>
      <div className="flex items-center gap-2 mb-3">
        <div className="text-gray-600">
          <CalculatorIcon />
        </div>
        <h4 className="font-semibold text-gray-900">Calculated Totals</h4>
      </div>

      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-gray-600">Subtotal:</span>
          <span className="font-medium">
            ₹{totals.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>

        {totals.discount > 0 && (
          <div className="flex justify-between text-sm text-green-600">
            <span>Discount ({discount}%):</span>
            <span className="font-medium">
              -₹{totals.discount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        )}

        <div className="flex justify-between text-sm border-t border-gray-300 pt-2">
          <span className="text-gray-600">Taxable Amount:</span>
          <span className="font-medium">
            ₹{totals.taxableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>

        {isInterstate ? (
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">IGST:</span>
            <span className="font-medium">
              ₹{totals.igst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        ) : (
          <>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">CGST:</span>
              <span className="font-medium">
                ₹{totals.cgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">SGST:</span>
              <span className="font-medium">
                ₹{totals.sgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </>
        )}

        <div className="flex justify-between text-lg font-bold border-t-2 border-gray-300 pt-2 mt-2">
          <span className="text-gray-900">Total:</span>
          <span className="text-blue-600">
            ₹{totals.total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>
    </div>
  );
}
