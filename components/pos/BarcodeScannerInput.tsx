'use client';

/**
 * Barcode Scanner Input Component
 * Handles both manual input and barcode scanner device input
 * Auto-adds products to cart when barcode is scanned
 * 
 * Requirements: 8.2
 */

import { useState, useEffect, useRef } from 'react';
import {
  TextField,
  Box,
  CircularProgress,
  Alert,
  Chip,
  List,
  ListItem,
  ListItemText,
  ListItemButton,
  Paper
} from '@mui/material';
import {
  QrCodeScanner as ScannerIcon,
  CheckCircle as SuccessIcon,
  Error as ErrorIcon
} from '@mui/icons-material';
import { barcodeScannerPOSService, BarcodeScanResult } from '@/lib/services/barcode-scanner-pos';

interface BarcodeScannerInputProps {
  onProductScanned: (productId: string) => void;
  autoFocus?: boolean;
}

export default function BarcodeScannerInput({ onProductScanned, autoFocus = true }: BarcodeScannerInputProps) {
  const [barcode, setBarcode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<BarcodeScanResult | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scanBufferRef = useRef('');
  const scanTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Handle barcode scanner device input
  useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent) => {
      // Ignore if user is typing in another input
      if (
        document.activeElement?.tagName === 'INPUT' &&
        document.activeElement !== inputRef.current
      ) {
        return;
      }

      // Handle Enter key (end of barcode scan)
      if (event.key === 'Enter') {
        if (scanBufferRef.current.length > 0) {
          handleScan(scanBufferRef.current);
          scanBufferRef.current = '';
        }
        return;
      }

      // Ignore special keys
      if (event.key.length > 1) {
        return;
      }

      // Add character to buffer
      scanBufferRef.current += event.key;

      // Clear existing timeout
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
      }

      // Set timeout to clear buffer
      // Barcode scanners send all characters within 100ms
      scanTimeoutRef.current = setTimeout(() => {
        scanBufferRef.current = '';
      }, 200);
    };

    window.addEventListener('keypress', handleKeyPress);

    return () => {
      window.removeEventListener('keypress', handleKeyPress);
      if (scanTimeoutRef.current) {
        clearTimeout(scanTimeoutRef.current);
      }
    };
  }, []);

  // Handle manual scan
  const handleScan = async (barcodeValue: string) => {
    if (!barcodeValue.trim()) {
      return;
    }

    setScanning(true);
    setScanResult(null);
    setShowSuggestions(false);

    try {
      const result = await barcodeScannerPOSService.scanBarcode(barcodeValue);
      setScanResult(result);

      if (result.success && result.product) {
        // Auto-add to cart
        onProductScanned(result.product.id);
        
        // Clear input after successful scan
        setBarcode('');
        
        // Show success briefly
        setTimeout(() => {
          setScanResult(null);
        }, 2000);
      } else if (result.suggestions && result.suggestions.length > 0) {
        // Show suggestions
        setShowSuggestions(true);
      }
    } catch (error) {
      setScanResult({
        success: false,
        error: 'Failed to scan barcode'
      });
    } finally {
      setScanning(false);
    }
  };

  // Handle manual input
  const handleInputChange = (value: string) => {
    setBarcode(value);
    setScanResult(null);
    setShowSuggestions(false);
  };

  // Handle Enter key in input
  const handleKeyPress = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      handleScan(barcode);
    }
  };

  // Handle suggestion selection
  const handleSelectSuggestion = (productId: string) => {
    onProductScanned(productId);
    setBarcode('');
    setScanResult(null);
    setShowSuggestions(false);
  };

  return (
    <Box>
      <TextField
        fullWidth
        inputRef={inputRef}
        label="Scan barcode or enter product code"
        value={barcode}
        onChange={(e) => handleInputChange(e.target.value)}
        onKeyPress={handleKeyPress}
        autoFocus={autoFocus}
        disabled={scanning}
        InputProps={{
          startAdornment: (
            <ScannerIcon sx={{ mr: 1, color: 'action.active' }} />
          ),
          endAdornment: scanning ? (
            <CircularProgress size={20} />
          ) : scanResult?.success ? (
            <SuccessIcon color="success" />
          ) : scanResult?.error ? (
            <ErrorIcon color="error" />
          ) : null
        }}
        sx={{ mb: 1 }}
      />

      {/* Scan Result */}
      {scanResult && !scanResult.success && !showSuggestions && (
        <Alert severity="error" sx={{ mb: 1 }}>
          {scanResult.error}
        </Alert>
      )}

      {scanResult && scanResult.success && scanResult.product && (
        <Alert severity="success" icon={<SuccessIcon />} sx={{ mb: 1 }}>
          Added: {scanResult.product.name} - ₹{scanResult.product.sellingPrice}
        </Alert>
      )}

      {/* Suggestions */}
      {showSuggestions && scanResult?.suggestions && scanResult.suggestions.length > 0 && (
        <Paper sx={{ mb: 1, maxHeight: 300, overflow: 'auto' }}>
          <Box sx={{ p: 1, bgcolor: 'warning.light' }}>
            <Chip
              label={`${scanResult.suggestions.length} similar products found`}
              size="small"
              color="warning"
            />
          </Box>
          <List dense>
            {scanResult.suggestions.map((product) => (
              <ListItemButton
                key={product.id}
                onClick={() => handleSelectSuggestion(product.id)}
              >
                <ListItemText
                  primary={product.name}
                  secondary={
                    <>
                      Barcode: {product.barcode} | ₹{product.sellingPrice} | 
                      Stock: {product.quantityOnHand}
                    </>
                  }
                />
              </ListItemButton>
            ))}
          </List>
        </Paper>
      )}

      {/* Barcode Format Info */}
      {barcode && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Chip
            label={`Length: ${barcode.length}`}
            size="small"
            variant="outlined"
          />
          {barcode.length === 13 && (
            <Chip label="EAN-13" size="small" color="primary" variant="outlined" />
          )}
          {barcode.length === 8 && (
            <Chip label="EAN-8" size="small" color="primary" variant="outlined" />
          )}
          {barcode.length === 12 && (
            <Chip label="UPC-A" size="small" color="primary" variant="outlined" />
          )}
        </Box>
      )}
    </Box>
  );
}
