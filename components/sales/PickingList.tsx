'use client'

import React, { useState, useEffect } from 'react'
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
  Checkbox,
  TextField,
  Alert,
  CircularProgress,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
} from '@mui/material'
import {
  QrCodeScanner as ScanIcon,
  CheckCircle as CheckIcon,
  Print as PrintIcon,
  CameraAlt as CameraIcon,
} from '@mui/icons-material'
import { SalesOrder, Product } from '@/types/erp'
import { formatDate } from '@/lib/utils/formatting'
import BarcodeScanner from '@/components/barcode/BarcodeScanner'

interface PickingListProps {
  salesOrder: SalesOrder
  products: Product[]
  onComplete: (pickedItems: PickedItem[]) => Promise<void>
  onCancel: () => void
  enableBarcodeScanning?: boolean
}

export interface PickedItem {
  sales_order_item_id: string
  product_id: string
  quantity_picked: number
  batch_number?: string
  serial_numbers?: string[]
  location?: string
  notes?: string
}

interface ItemPickingState {
  sales_order_item_id: string
  product_id: string
  quantity_ordered: number
  quantity_picked: number
  is_complete: boolean
  batch_number?: string
  serial_numbers: string[]
  location?: string
  notes?: string
}

export default function PickingList({
  salesOrder,
  products,
  onComplete,
  onCancel,
  enableBarcodeScanning = true,
}: PickingListProps) {
  const [pickingState, setPickingState] = useState<ItemPickingState[]>([])
  const [scanDialogOpen, setScanDialogOpen] = useState(false)
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false)
  const [currentScanItem, setCurrentScanItem] = useState<string | null>(null)
  const [scannedCode, setScannedCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Initialize picking state
  useEffect(() => {
    const initialState: ItemPickingState[] = salesOrder.items.map((item) => ({
      sales_order_item_id: item.id,
      product_id: item.product_id,
      quantity_ordered: item.quantity,
      quantity_picked: 0,
      is_complete: false,
      serial_numbers: [],
    }))
    setPickingState(initialState)
  }, [salesOrder])

  const getProduct = (productId: string) => {
    return products.find((p) => p.id === productId)
  }

  const handleQuantityChange = (itemId: string, quantity: number) => {
    setPickingState((prev) =>
      prev.map((item) =>
        item.sales_order_item_id === itemId
          ? {
              ...item,
              quantity_picked: Math.max(0, Math.min(quantity, item.quantity_ordered)),
              is_complete: quantity >= item.quantity_ordered,
            }
          : item
      )
    )
  }

  const handleBatchChange = (itemId: string, batchNumber: string) => {
    setPickingState((prev) =>
      prev.map((item) =>
        item.sales_order_item_id === itemId
          ? { ...item, batch_number: batchNumber }
          : item
      )
    )
  }

  const handleLocationChange = (itemId: string, location: string) => {
    setPickingState((prev) =>
      prev.map((item) =>
        item.sales_order_item_id === itemId ? { ...item, location } : item
      )
    )
  }

  const handleNotesChange = (itemId: string, notes: string) => {
    setPickingState((prev) =>
      prev.map((item) =>
        item.sales_order_item_id === itemId ? { ...item, notes } : item
      )
    )
  }

  const handleToggleComplete = (itemId: string) => {
    setPickingState((prev) =>
      prev.map((item) => {
        if (item.sales_order_item_id === itemId) {
          const newComplete = !item.is_complete
          return {
            ...item,
            is_complete: newComplete,
            quantity_picked: newComplete ? item.quantity_ordered : item.quantity_picked,
          }
        }
        return item
      })
    )
  }

  const handleOpenScanDialog = (itemId: string) => {
    setCurrentScanItem(itemId)
    setScannedCode('')
    setScanDialogOpen(true)
  }

  const handleCloseScanDialog = () => {
    setScanDialogOpen(false)
    setCurrentScanItem(null)
    setScannedCode('')
  }

  const handleOpenBarcodeScanner = (itemId: string) => {
    setCurrentScanItem(itemId)
    setBarcodeScannerOpen(true)
  }

  const handleBarcodeScan = (barcode: string) => {
    if (!currentScanItem) return

    const item = pickingState.find((i) => i.sales_order_item_id === currentScanItem)
    if (!item) return

    const product = getProduct(item.product_id)
    if (!product) return

    // Verify scanned code matches product
    if (
      product.barcode === barcode ||
      product.sku === barcode
    ) {
      // For serial tracked items, add to serial numbers
      if (product.tracking_method === 'serial') {
        setPickingState((prev) =>
          prev.map((i) => {
            if (i.sales_order_item_id === currentScanItem) {
              const newSerialNumbers = [...i.serial_numbers, barcode]
              const newQuantity = newSerialNumbers.length
              return {
                ...i,
                serial_numbers: newSerialNumbers,
                quantity_picked: newQuantity,
                is_complete: newQuantity >= i.quantity_ordered,
              }
            }
            return i
          })
        )
      } else {
        // For other items, increment quantity
        handleQuantityChange(currentScanItem, item.quantity_picked + 1)
      }

      setError(null)
    } else {
      setError('Scanned code does not match product')
    }
  }

  const handleScanSubmit = () => {
    if (!currentScanItem || !scannedCode) return

    const item = pickingState.find((i) => i.sales_order_item_id === currentScanItem)
    if (!item) return

    const product = getProduct(item.product_id)
    if (!product) return

    // Verify scanned code matches product
    if (
      product.barcode === scannedCode ||
      product.sku === scannedCode
    ) {
      // For serial tracked items, add to serial numbers
      if (product.tracking_method === 'serial') {
        setPickingState((prev) =>
          prev.map((i) => {
            if (i.sales_order_item_id === currentScanItem) {
              const newSerialNumbers = [...i.serial_numbers, scannedCode]
              const newQuantity = newSerialNumbers.length
              return {
                ...i,
                serial_numbers: newSerialNumbers,
                quantity_picked: newQuantity,
                is_complete: newQuantity >= i.quantity_ordered,
              }
            }
            return i
          })
        )
      } else {
        // For other items, increment quantity
        handleQuantityChange(currentScanItem, item.quantity_picked + 1)
      }

      setScannedCode('')
      setError(null)
    } else {
      setError('Scanned code does not match product')
    }
  }

  const handlePrint = () => {
    window.print()
  }

  const handleSubmit = async () => {
    try {
      setError(null)
      setSubmitting(true)

      // Validate all items are picked
      const incompleteitems = pickingState.filter((item) => !item.is_complete)
      if (incompleteitems.length > 0) {
        setError(
          `${incompleteitems.length} item(s) not fully picked. Please complete all items or adjust quantities.`
        )
        return
      }

      // Prepare picked items data
      const pickedItems: PickedItem[] = pickingState.map((item) => ({
        sales_order_item_id: item.sales_order_item_id,
        product_id: item.product_id,
        quantity_picked: item.quantity_picked,
        batch_number: item.batch_number,
        serial_numbers: item.serial_numbers.length > 0 ? item.serial_numbers : undefined,
        location: item.location,
        notes: item.notes,
      }))

      await onComplete(pickedItems)
    } catch (err: any) {
      setError(err.message || 'Failed to complete picking')
    } finally {
      setSubmitting(false)
    }
  }

  const allItemsComplete = pickingState.every((item) => item.is_complete)
  const totalItems = pickingState.length
  const completedItems = pickingState.filter((item) => item.is_complete).length

  return (
    <Box>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Paper sx={{ p: 3, mb: 3 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h5">Picking List</Typography>
          <Box display="flex" gap={1}>
            <Chip
              label={`${completedItems} / ${totalItems} Complete`}
              color={allItemsComplete ? 'success' : 'default'}
            />
            <IconButton onClick={handlePrint} title="Print Picking List">
              <PrintIcon />
            </IconButton>
          </Box>
        </Box>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} md={6}>
            <Typography variant="body2" color="text.secondary">
              Sales Order: <strong>{salesOrder.so_number}</strong>
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Order Date: {formatDate(salesOrder.order_date)}
            </Typography>
          </Grid>
          <Grid item xs={12} md={6}>
            <Typography variant="body2" color="text.secondary">
              Status: <Chip label={salesOrder.status} size="small" />
            </Typography>
            {salesOrder.delivery_date && (
              <Typography variant="body2" color="text.secondary">
                Delivery Date: {formatDate(salesOrder.delivery_date)}
              </Typography>
            )}
          </Grid>
        </Grid>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">Done</TableCell>
                <TableCell>Product</TableCell>
                <TableCell>SKU</TableCell>
                <TableCell align="right">Ordered</TableCell>
                <TableCell align="right">Picked</TableCell>
                <TableCell>Batch/Serial</TableCell>
                <TableCell>Location</TableCell>
                <TableCell>Notes</TableCell>
                {enableBarcodeScanning && <TableCell align="center">Scan</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {pickingState.map((item) => {
                const product = getProduct(item.product_id)
                const orderItem = salesOrder.items.find(
                  (i) => i.id === item.sales_order_item_id
                )

                return (
                  <TableRow
                    key={item.sales_order_item_id}
                    sx={{
                      backgroundColor: item.is_complete
                        ? 'success.light'
                        : 'inherit',
                    }}
                  >
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={item.is_complete}
                        onChange={() => handleToggleComplete(item.sales_order_item_id)}
                        color="success"
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{product?.name}</Typography>
                      {orderItem?.description && (
                        <Typography variant="caption" color="text.secondary">
                          {orderItem.description}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{product?.sku}</TableCell>
                    <TableCell align="right">{item.quantity_ordered}</TableCell>
                    <TableCell align="right">
                      <TextField
                        type="number"
                        size="small"
                        value={item.quantity_picked}
                        onChange={(e) =>
                          handleQuantityChange(
                            item.sales_order_item_id,
                            parseInt(e.target.value) || 0
                          )
                        }
                        inputProps={{
                          min: 0,
                          max: item.quantity_ordered,
                          step: 1,
                        }}
                        sx={{ width: 80 }}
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
                            handleBatchChange(item.sales_order_item_id, e.target.value)
                          }
                          sx={{ width: 120 }}
                        />
                      ) : product?.tracking_method === 'serial' ? (
                        <Box>
                          <Typography variant="caption">
                            {item.serial_numbers.length} scanned
                          </Typography>
                          {item.serial_numbers.length > 0 && (
                            <Typography variant="caption" display="block">
                              {item.serial_numbers.join(', ')}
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
                      <TextField
                        size="small"
                        placeholder="Location"
                        value={item.location || ''}
                        onChange={(e) =>
                          handleLocationChange(item.sales_order_item_id, e.target.value)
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
                          handleNotesChange(item.sales_order_item_id, e.target.value)
                        }
                        sx={{ width: 150 }}
                      />
                    </TableCell>
                    {enableBarcodeScanning && (
                      <TableCell align="center">
                        <Box display="flex" gap={0.5}>
                          <IconButton
                            size="small"
                            onClick={() => handleOpenBarcodeScanner(item.sales_order_item_id)}
                            color="primary"
                            title="Scan with camera"
                          >
                            <CameraIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => handleOpenScanDialog(item.sales_order_item_id)}
                            color="primary"
                            title="Manual entry"
                          >
                            <ScanIcon />
                          </IconButton>
                        </Box>
                      </TableCell>
                    )}
                  </TableRow>
                )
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
          disabled={!allItemsComplete || submitting}
          startIcon={
            submitting ? <CircularProgress size={20} /> : <CheckIcon />
          }
        >
          {submitting ? 'Completing...' : 'Complete Picking'}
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

      {/* Manual Barcode Entry Dialog */}
      <Dialog open={scanDialogOpen} onClose={handleCloseScanDialog} maxWidth="sm" fullWidth>
        <DialogTitle>Enter Barcode</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <TextField
              autoFocus
              fullWidth
              label="Barcode / Serial Number"
              value={scannedCode}
              onChange={(e) => setScannedCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleScanSubmit()
                }
              }}
              placeholder="Enter barcode manually"
            />
            {currentScanItem && (
              <Box sx={{ mt: 2 }}>
                {(() => {
                  const item = pickingState.find(
                    (i) => i.sales_order_item_id === currentScanItem
                  )
                  const product = item ? getProduct(item.product_id) : null
                  return (
                    <>
                      <Typography variant="body2" color="text.secondary">
                        Product: {product?.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Expected: {product?.barcode || product?.sku}
                      </Typography>
                      {item && (
                        <Typography variant="body2" color="text.secondary">
                          Picked: {item.quantity_picked} / {item.quantity_ordered}
                        </Typography>
                      )}
                    </>
                  )
                })()}
              </Box>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseScanDialog}>Cancel</Button>
          <Button onClick={handleScanSubmit} variant="contained" disabled={!scannedCode}>
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
