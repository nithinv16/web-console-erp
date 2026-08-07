// @ts-nocheck
'use client';

/**
 * Quick Barcode Scanner Component
 * 
 * Provides rapid barcode scanning for product entry
 * Requirements: 26.6
 */

import { useState, useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase';
import { searchProductByBarcode } from '@/services/barcodeService';

interface ScannedProduct {
  id: string;
  sku: string;
  name: string;
  barcode: string;
  selling_price: number;
  quantity: number;
}

interface QuickBarcodeScannerProps {
  companyId: string;
  onProductScanned: (product: ScannedProduct) => void;
  onClose: () => void;
  autoFocus?: boolean;
}

export default function QuickBarcodeScanner({
  companyId,
  onProductScanned,
  onClose,
  autoFocus = true,
}: QuickBarcodeScannerProps) {
  const supabase = createClient();
  const [barcode, setBarcode] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scannedProducts, setScannedProducts] = useState<ScannedProduct[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scanTimeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const handleBarcodeInput = async (value: string) => {
    setBarcode(value);
    setError(null);

    // Clear previous timeout
    if (scanTimeoutRef.current) {
      clearTimeout(scanTimeoutRef.current);
    }

    // Auto-scan after 500ms of no input (simulates barcode scanner behavior)
    scanTimeoutRef.current = setTimeout(async () => {
      if (value.length >= 8) { // Minimum barcode length
        await scanBarcode(value);
      }
    }, 500);
  };

  const scanBarcode = async (code: string) => {
    setIsScanning(true);
    setError(null);

    try {
      const { products, error: searchError } = await searchProductByBarcode(
        supabase,
        code,
        companyId
      );

      if (searchError) throw searchError;

      if (!products || products.length === 0) {
        setError(`Product not found for barcode: ${code}`);
        setBarcode('');
        return;
      }

      const product = products[0];
      const scannedProduct: ScannedProduct = {
        id: product.id,
        sku: product.sku,
        name: product.name,
        barcode: code,
        selling_price: product.selling_price || 0,
        quantity: 1,
      };

      // Add to scanned products list
      setScannedProducts(prev => {
        const existing = prev.find(p => p.id === product.id);
        if (existing) {
          return prev.map(p =>
            p.id === product.id
              ? { ...p, quantity: p.quantity + 1 }
              : p
          );
        }
        return [...prev, scannedProduct];
      });

      // Notify parent
      onProductScanned(scannedProduct);

      // Clear input for next scan
      setBarcode('');
      
      // Play success sound (optional)
      playSuccessSound();
    } catch (err: any) {
      setError(err.message || 'Failed to scan barcode');
    } finally {
      setIsScanning(false);
    }
  };

  const playSuccessSound = () => {
    // Simple beep sound
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.value = 800;
    oscillator.type = 'sine';

    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.1);
  };

  const handleManualScan = () => {
    if (barcode.length >= 8) {
      scanBarcode(barcode);
    }
  };

  const handleRemoveProduct = (productId: string) => {
    setScannedProducts(prev => prev.filter(p => p.id !== productId));
  };

  const handleClearAll = () => {
    setScannedProducts([]);
    setBarcode('');
    setError(null);
  };

  return (
    <div className="bg-white rounded-lg shadow-lg border border-gray-200 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="material-icons text-blue-600">qr_code_scanner</span>
          <h3 className="text-lg font-semibold text-gray-900">Quick Barcode Scanner</h3>
        </div>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600"
        >
          <span className="material-icons">close</span>
        </button>
      </div>

      {/* Scanner Input */}
      <div className="mb-4">
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <input
              ref={inputRef}
              type="text"
              value={barcode}
              onChange={(e) => handleBarcodeInput(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handleManualScan();
                }
              }}
              placeholder="Scan or enter barcode..."
              className="w-full px-4 py-3 pr-10 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              disabled={isScanning}
            />
            {isScanning && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
              </div>
            )}
          </div>
          <button
            onClick={handleManualScan}
            disabled={isScanning || barcode.length < 8}
            className="px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="material-icons">search</span>
          </button>
        </div>

        {error && (
          <div className="mt-2 flex items-center gap-2 text-red-600 text-sm">
            <span className="material-icons text-sm">error</span>
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Scanned Products */}
      {scannedProducts.length > 0 && (
        <div className="border-t border-gray-200 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-medium text-gray-900">
              Scanned Products ({scannedProducts.length})
            </h4>
            <button
              onClick={handleClearAll}
              className="text-sm text-red-600 hover:text-red-700"
            >
              Clear All
            </button>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {scannedProducts.map((product) => (
              <div
                key={product.id}
                className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-gray-900 truncate">
                    {product.name}
                  </div>
                  <div className="text-sm text-gray-500">
                    {product.sku} • ₹{product.selling_price.toFixed(2)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-700">
                    Qty: {product.quantity}
                  </span>
                  <button
                    onClick={() => handleRemoveProduct(product.id)}
                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                  >
                    <span className="material-icons text-sm">close</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Instructions */}
      <div className="mt-4 p-3 bg-blue-50 rounded-lg">
        <div className="flex gap-2 text-sm text-blue-800">
          <span className="material-icons text-sm">info</span>
          <div>
            <p className="font-medium">Quick Scan Tips:</p>
            <ul className="mt-1 space-y-1 text-xs">
              <li>• Use a barcode scanner for fastest entry</li>
              <li>• Or type barcode and press Enter</li>
              <li>• Scan multiple products rapidly</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
