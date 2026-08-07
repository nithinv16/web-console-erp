'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Paper,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Alert,
  CircularProgress,
  Chip,
  IconButton,
  Grid,
} from '@mui/material';
import {
  CheckCircle as CheckIcon,
  Print as PrintIcon,
  CameraAlt as CameraIcon,
  QrCodeScanner as ScanIcon,
} from '@mui/icons-material';
import BarcodeScanner from '@/components/barcode/BarcodeScanner';
import { formatDate } from '@/lib/utils/formatting';

interface PurchaseOrder {
  id: string;
  po_number: string;
  supplier_id: string;
  warehouse_id: string;
  order_date: string;
  expected_delivery_date?: string;
  status: string;
  items: PurchaseOrderItem[];
}

interface PurchaseOrderItem {
  id: string;
  product_id: string;
  quantity: number;
  received_quantity: number;
  unit_price: number;
}

interface Product {
  id: string;
  sku: string;
  name: string;
  barcode?: string;
  tracking_method?: 'none' | 'batch' | 'serial' | 'expiry';
  unit_of_measure: string;
}

interface GoodsReceivingProps {
  purchaseOrder: PurchaseOrder;
  products: Product[];
  onComplete: (receivedItems: ReceivedItem[]) => Promise<void>;
  onCancel: () => void;
  enableBarcodeScanning?: boolean;
}

export interface ReceivedItem {
  purchase_order_item_id: string;
  product_id: string;
  quantity_received: number;
  batch_number?: string;
  serial_numbers?: string[];
  expiry_date?: string;
  location?: string;
  notes?: string;
}

interface ItemReceivingState {
  purchase_order_item_id: string;
  product_id: string;
  quantity_ordered: number;
  quantity_already_received: number;
  quantity_receiving: number;
  batch_number?: string;
  serial_numbers: string[];
  expiry_date?: string;
  location?: string;
  notes?: string;
}

export default function GoodsReceiving({
  purchaseOrder,
  products,
  onComplete,
  onCancel,
  enableBarcodeScanning = true,
}: GoodsReceivingProps) {
  const [receivingState, setReceivingState] = useState<ItemReceivingState[]>([]);
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false);
  const [currentScanItem, setCurrentScanItem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Initialize receiving state
  useEffect(() => {
    const initialState: ItemReceivingState[] = purchaseOrder.items.map((item) => ({
      purchase_order_item_id: item.id,
      product_id: item.product_id,
      quantity_ordered: item.quantity,
      quantity_already_received: item.received_quantity || 0,
      quantity_receiving: 0,
      serial_numbers: [],
    }));
    setReceivingState(initialState);
  }, [purchaseOrder]);

  const getProduct = (productId: string) => {
    return products.find((p) => p.id === productId);
  };

  const handleQuantityChange = (itemId: string, quantity: number) => {
    setReceivingState((prev) =>
      prev.map((item) => {
        if (item.purchase_order_item_id === itemId) {
          const maxReceivable = item.quantity_ordered - item.quantity_already_received;
          return {
            ...item,
            quantity_receiving: Math.max(0, Math.min(quantity, maxReceivable)),
          };
        }
        return item;
      })
    );
  };

  const handleBatchChange = (itemId: string, batchNumber: string) => {
    setReceivingState((prev) =>
      prev.map((item) =>
        item.purchase_order_item_id === itemId
          ? { ...item, batch_number: batchNumber }
          : item
      )
    );
  };

  const handleExpiryChange = (itemId: string, expiryDate: string) => {
    setReceivingState((prev) =>
      prev.map((item) =>
        item.purchase_order_item_id === itemId
          ? { ...item, expiry_date: expiryDate }
          : item
      )
    );
  };

  const handleLocationChange = (itemId: string, location: string) => {
    setReceivingState((prev) =>
      prev.map((item) =>
        item.purchase_order_item_id === itemId ? { ...item, location } : item
      )
    );
  };

  const handleNotesChange = (itemId: string, notes: string) => {
    setReceivingState((prev) =>
      prev.map((item) =>
        item.purchase_order_item_id === itemId ? { ...item, notes } : item
      )
    );
  };

  const handleOpenBarcodeScanner = (itemId: string) => {
    setCurrentScanItem(itemId);
    setBarcodeScannerOpen(true);
  };

  const handleBarcodeScan = (barcode: string) => {
    if (!currentScanItem) return;

    const item = receivingState.find((i) => i.purchase_order_item_id === currentScanItem);
    if (!item) return;

    const product = getProduct(item.product_id);
    if (!product) return;

    // Verify scanned code matches product
    if (
      product.barcode === barcode ||
      product.sku === barcode
    ) {
      // For serial tracked items, add to serial numbers
      if (product.tracking_method === 'serial') {
        setReceivingState((prev) =>
          prev.map((i) => {
            if (i.purchase_order_item_id === currentScanItem) {
              const newSerialNumbers = [...i.serial_numbers, barcode];
              const newQuantity = newSerialNumbers.length;
              const maxReceivable = i.quantity_ordered - i.quantity_already_received;
              return {
                ...i,
                serial_numbers: newSerialNumbers,
                quantity_receiving: Math.min(newQuantity, maxReceivable),
              };
            }
            return i;
          })
        );
      } else {
        // For other items, increment quantity
        handleQuantityChange(currentScanItem, item.quantity_receiving + 1);
      }

      setError(null);
    } else {
      setError('Scanned code does not match product');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSubmit = async () => {
    try {
      setError(null);
      setSubmitting(true);

      // Validate at least one item is being received
      const itemsWithQuantity = receivingState.filter((item) => item.quantity_receiving > 0);
      if (itemsWithQuantity.length === 0) {
        setError('Please receive at least one item');
        return;
      }

      // Validate batch/serial/expiry for tracked items
      for (const item of itemsWithQuantity) {
        const product = getProduct(item.product_id);
        if (!product) continue;

        if (
          (product.tracking_method === 'batch' || product.tracking_method === 'expiry') &&
          !item.batch_number
        ) {
          setError(`Batch number required for ${product.name}`);
          return;
        }

        if (product.tracking_method === 'expiry' && !item.expiry_date) {
          setError(`Expiry date required for ${product.name}`);
          return;
        }

        if (
          product.tracking_method === 'serial' &&
          item.serial_numbers.length !== item.quantity_receiving
        ) {
          setError(`Serial numbers required for all units of ${product.name}`);
          return;
        }
      }

      // Prepare received items data
      const receivedItems: ReceivedItem[] = itemsWithQuantity.map((item) => ({
        purchase_order_item_id: item.purchase_order_item_id,
        product_id: item.product_id,
        quantity_received: item.quantity_receiving,
        batch_number: item.batch_number,
        serial_numbers: item.serial_numbers.length > 0 ? item.serial_numbers : undefined,
        expiry_date: item.expiry_date,
        location: item.location,
        notes: item.notes,
      }));

      await onComplete(receivedItems);
    } catch (err: any) {
      setError(err.message || 'Failed to complete receiving');
    } finally {
      setSubmitting(false);
    }
  };

  const totalItems = receivingState.length;
  const receivingItems = receivingState.filter((item) => item.quantity_receiving > 0).length;

  return (
    <Box>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Paper sx={{ p: 3, mb: 3 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h5">Goods Receiving</Typography>
          <Box display="flex" gap={1}>
            <Chip
              label={`${receivingItems} / ${totalItems} Items`}
              color={receivingItems > 0 ? 'primary' : 'default'}
            />
            <IconButton onClick={handlePrint} title="Print Receiving Note">
              <PrintIcon />
            </IconButton>
          </Box>
        </Box>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} md={6}>
            <Typography variant="body2" color="text.secondary">
              Purchase Order: <strong>{purchaseOrder.po_number}</strong>
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Order Date: {formatDate(purchaseOrder.order_date)}
            </Typography>
          </Grid>
          <Grid item xs={12} md={6}>
            <Typography variant="body2" color="text.secondary">
              Status: <Chip label={purchaseOrder.status} size="small" />
            </Typography>
            {purchaseOrder.expected_delivery_date && (
              <Typography variant="body2" color="text.secondary">
                Expected: {formatDate(purchaseOrder.expected_delivery_date)}
              </Typography>
            )}
          </Grid>
        </Grid>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Product</TableCell>
                <TableCell>SKU</TableCell>
                <TableCell align="right">Ordered</TableCell>
                <TableCell align="right">Already Received</TableCell>
                <TableCell align="right">Receiving Now</TableCell>
                <TableCell>Batch/Serial</TableCell>
                <TableCell>Expiry</TableCell>
                <TableCell>Location</TableCell>
                <TableCell>Notes</TableCell>
                {enableBarcodeScanning && <TableCell align="center">Scan</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {receivingState.map((item) => {
                const product = getProduct(item.product_id);
                const maxReceivable = item.quantity_ordered - item.quantity_already_received;

                return (
                  <TableRow
                    key={item.purchase_order_item_id}
                    sx={{
                      backgroundColor:
                        item.quantity_receiving > 0 ? 'action.hover' : 'inherit',
                    }}
                  >
                    <TableCell>
                      <Typography variant="body2">{product?.name}</Typography>
                    </TableCell>
                    <TableCell>{product?.sku}</TableCell>
                    <TableCell align="right">{item.quantity_ordered}</TableCell>
                    <TableCell align="right">{item.quantity_already_received}</TableCell>
                    <TableCell align="right">
                      <TextField
                        type="number"
                        size="small"
                        value={item.quantity_receiving}
                        onChange={(e) =>
                          handleQuantityChange(
                            item.purchase_order_item_id,
                            parseInt(e.target.value) || 0
                          )
                        }
                        inputProps={{
                          min: 0,
                          max: maxReceivable,
                          step: 1,
                        }}
                        sx={{ width: 80 }}
                        disabled={maxReceivable === 0}
                      />
                    </TableCell>
                    <TableCell>
                      {product?.tracking_method === 'batch' ||
                      product?.tracking_method === 'expiry' ? (
                        <TextField
                          size="small"
                          placeholder="Batch #"
                          value={item.batch_number || ''}
                          onChange={(e) =>
                            handleBatchChange(item.purchase_order_item_id, e.target.value)
                          }
                          sx={{ width: 120 }}
                          required={item.quantity_receiving > 0}
                        />
                      ) : product?.tracking_method === 'serial' ? (
                        <Box>
                          <Typography variant="caption">
                            {item.serial_numbers.length} scanned
                          </Typography>
                          {item.serial_numbers.length > 0 && (
                            <Typography variant="caption" display="block">
                              {item.serial_numbers.slice(0, 3).join(', ')}
                              {item.serial_numbers.length > 3 && '...'}
                            </Typography>
                          )}
                        </Box>
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          N/A
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      {product?.tracking_method === 'expiry' ? (
                        <TextField
                          type="date"
                          size="small"
                          value={item.expiry_date || ''}
                          onChange={(e) =>
                            handleExpiryChange(item.purchase_order_item_id, e.target.value)
                          }
                          sx={{ width: 150 }}
                          required={item.quantity_receiving > 0}
                          InputLabelProps={{ shrink: true }}
                        />
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          N/A
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        placeholder="Location"
                        value={item.location || ''}
                        onChange={(e) =>
                          handleLocationChange(item.purchase_order_item_id, e.target.value)
                        }
                        sx={{ width: 100 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        placeholder="Notes"
                        value={item.notes || ''}
                        onChange={(e) =>
                          handleNotesChange(item.purchase_order_item_id, e.target.value)
                        }
                        sx={{ width: 150 }}
                      />
                    </TableCell>
                    {enableBarcodeScanning && (
                      <TableCell align="center">
                        <IconButton
                          size="small"
                          onClick={() =>
                            handleOpenBarcodeScanner(item.purchase_order_item_id)
                          }
                          color="primary"
                          title="Scan with camera"
                          disabled={maxReceivable === 0}
                        >
                          <CameraIcon />
                        </IconButton>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Box display="flex" justifyContent="flex-end" gap={2}>
        <Button onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={receivingItems === 0 || submitting}
          startIcon={submitting ? <CircularProgress size={20} /> : <CheckIcon />}
        >
          {submitting ? 'Processing...' : 'Complete Receiving'}
        </Button>
      </Box>

      {/* Barcode Scanner with Camera */}
      <BarcodeScanner
        open={barcodeScannerOpen}
        onClose={() => setBarcodeScannerOpen(false)}
        onScan={handleBarcodeScan}
        title="Scan Product Barcode"
        allowManualEntry={true}
      />
    </Box>
  );
}
