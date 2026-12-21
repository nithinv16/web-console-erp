'use client';

/**
 * Bulk Operation Dialog Component
 * 
 * Provides confirmation dialogs for bulk operations
 * Requirements: 26.7
 */

import { useState } from 'react';
import { 
  bulkOperationsService, 
  BulkOperationResult, 
  BulkOperationProgress 
} from '@/lib/services/ai/bulk-operations';

interface BulkOperationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  operation: 'mark-paid' | 'send-reminders' | 'update-prices' | 'delete';
  itemIds: string[];
  itemType: string;
  onComplete?: (result: BulkOperationResult) => void;
}

export default function BulkOperationDialog({
  isOpen,
  onClose,
  operation,
  itemIds,
  itemType,
  onComplete,
}: BulkOperationDialogProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<BulkOperationProgress | null>(null);
  const [result, setResult] = useState<BulkOperationResult | null>(null);

  // Operation-specific state
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [reminderType, setReminderType] = useState<'email' | 'sms' | 'whatsapp'>('email');
  const [priceAdjustmentType, setPriceAdjustmentType] = useState<'percentage' | 'fixed'>('percentage');
  const [priceAdjustmentValue, setPriceAdjustmentValue] = useState(0);

  const handleConfirm = async () => {
    setIsProcessing(true);
    setProgress(null);
    setResult(null);

    let operationResult: BulkOperationResult;

    try {
      switch (operation) {
        case 'mark-paid':
          operationResult = await bulkOperationsService.markAllAsPaid(
            itemIds,
            new Date(paymentDate),
            paymentMethod,
            'Bulk payment operation',
            setProgress
          );
          break;

        case 'send-reminders':
          operationResult = await bulkOperationsService.sendRemindersToAll(
            itemIds,
            reminderType,
            undefined,
            setProgress
          );
          break;

        case 'update-prices':
          operationResult = await bulkOperationsService.updateProductPrices(
            itemIds,
            { type: priceAdjustmentType, value: priceAdjustmentValue },
            setProgress
          );
          break;

        case 'delete':
          operationResult = await bulkOperationsService.bulkDelete(
            itemType,
            itemIds,
            setProgress
          );
          break;

        default:
          throw new Error('Unknown operation');
      }

      setResult(operationResult);
      
      if (onComplete) {
        onComplete(operationResult);
      }
    } catch (error: any) {
      setResult({
        success: false,
        totalItems: itemIds.length,
        successCount: 0,
        failureCount: itemIds.length,
        errors: [{ itemId: 'all', error: error.message }],
        message: `Operation failed: ${error.message}`,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClose = () => {
    if (!isProcessing) {
      setProgress(null);
      setResult(null);
      onClose();
    }
  };

  const getOperationTitle = () => {
    switch (operation) {
      case 'mark-paid':
        return 'Mark All as Paid';
      case 'send-reminders':
        return 'Send Reminders to All';
      case 'update-prices':
        return 'Update Prices';
      case 'delete':
        return 'Delete Items';
      default:
        return 'Bulk Operation';
    }
  };

  const getOperationDescription = () => {
    switch (operation) {
      case 'mark-paid':
        return `Mark ${itemIds.length} invoice(s) as paid`;
      case 'send-reminders':
        return `Send payment reminders to ${itemIds.length} customer(s)`;
      case 'update-prices':
        return `Update prices for ${itemIds.length} product(s)`;
      case 'delete':
        return `Delete ${itemIds.length} ${itemType}(s)`;
      default:
        return '';
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={handleClose}
      />

      {/* Dialog */}
      <div className="relative bg-white rounded-xl shadow-2xl max-w-md w-full">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">
              {getOperationTitle()}
            </h2>
            {!isProcessing && (
              <button
                onClick={handleClose}
                className="text-gray-400 hover:text-gray-600"
              >
                <span className="material-icons">close</span>
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="px-6 py-4">
          {!result ? (
            <>
              <p className="text-gray-600 mb-4">
                {getOperationDescription()}
              </p>

              {/* Operation-specific inputs */}
              {operation === 'mark-paid' && (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="bulk-payment-date" className="block text-sm font-medium text-gray-700 mb-1">
                      Payment Date
                    </label>
                    <input
                      id="bulk-payment-date"
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      disabled={isProcessing}
                    />
                  </div>
                  <div>
                    <label htmlFor="bulk-payment-method" className="block text-sm font-medium text-gray-700 mb-1">
                      Payment Method
                    </label>
                    <select
                      id="bulk-payment-method"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      disabled={isProcessing}
                    >
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="cheque">Cheque</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                    </select>
                  </div>
                </div>
              )}

              {operation === 'send-reminders' && (
                <div>
                  <label htmlFor="bulk-reminder-type" className="block text-sm font-medium text-gray-700 mb-1">
                    Reminder Type
                  </label>
                  <select
                    id="bulk-reminder-type"
                    value={reminderType}
                    onChange={(e) => setReminderType(e.target.value as any)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    disabled={isProcessing}
                  >
                    <option value="email">Email</option>
                    <option value="sms">SMS</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                </div>
              )}

              {operation === 'update-prices' && (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="bulk-adjustment-type" className="block text-sm font-medium text-gray-700 mb-1">
                      Adjustment Type
                    </label>
                    <select
                      id="bulk-adjustment-type"
                      value={priceAdjustmentType}
                      onChange={(e) => setPriceAdjustmentType(e.target.value as any)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      disabled={isProcessing}
                    >
                      <option value="percentage">Percentage</option>
                      <option value="fixed">Fixed Amount</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="bulk-adjustment-value" className="block text-sm font-medium text-gray-700 mb-1">
                      Adjustment Value
                    </label>
                    <input
                      id="bulk-adjustment-value"
                      type="number"
                      value={priceAdjustmentValue}
                      onChange={(e) => setPriceAdjustmentValue(parseFloat(e.target.value))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      disabled={isProcessing}
                      placeholder={priceAdjustmentType === 'percentage' ? 'e.g., 10 for 10%' : 'e.g., 100'}
                    />
                  </div>
                </div>
              )}

              {operation === 'delete' && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <div className="flex gap-3">
                    <span className="material-icons text-red-600">warning</span>
                    <div>
                      <p className="font-medium text-red-900">Warning</p>
                      <p className="text-sm text-red-700 mt-1">
                        This action cannot be undone. All selected items will be permanently deleted.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Progress */}
              {progress && (
                <div className="mt-4">
                  <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
                    <span>Processing...</span>
                    <span>{progress.current} / {progress.total}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${progress.percentage}%` }}
                    />
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Result */
            <div className="space-y-4">
              <div className={`flex items-start gap-3 p-4 rounded-lg ${
                result.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
              }`}>
                <span className={`material-icons ${result.success ? 'text-green-600' : 'text-red-600'}`}>
                  {result.success ? 'check_circle' : 'error'}
                </span>
                <div className="flex-1">
                  <p className={`font-medium ${result.success ? 'text-green-900' : 'text-red-900'}`}>
                    {result.message}
                  </p>
                  <div className="mt-2 text-sm text-gray-600">
                    <p>Success: {result.successCount}</p>
                    {result.failureCount > 0 && (
                      <p>Failed: {result.failureCount}</p>
                    )}
                  </div>
                </div>
              </div>

              {result.errors.length > 0 && (
                <div className="max-h-40 overflow-y-auto">
                  <p className="text-sm font-medium text-gray-700 mb-2">Errors:</p>
                  <div className="space-y-1">
                    {result.errors.map((error, index) => (
                      <div key={index} className="text-sm text-red-600 bg-red-50 p-2 rounded">
                        {error.error}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
          {!result ? (
            <>
              <button
                onClick={handleClose}
                disabled={isProcessing}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirm}
                disabled={isProcessing}
                className={`px-4 py-2 text-white rounded-lg transition-colors disabled:opacity-50 ${
                  operation === 'delete' 
                    ? 'bg-red-600 hover:bg-red-700' 
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isProcessing ? 'Processing...' : 'Confirm'}
              </button>
            </>
          ) : (
            <button
              onClick={handleClose}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
