'use client'

import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  TextField,
  Chip,
  Box,
  Typography,
  Alert,
  CircularProgress,
  IconButton,
  Tooltip,
} from '@mui/material'
import {
  Info as InfoIcon,
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon,
} from '@mui/icons-material'
import { BatchTracking } from '@/types/erp'
import { BatchTrackingService } from '@/lib/services/batch-tracking'
import { createClient } from '@/lib/supabase'
import { formatDate } from '@/lib/utils/formatting'

interface BatchAllocation {
  batch_id: string
  batch_number: string
  quantity: number
}

interface BatchSelectorProps {
  open: boolean
  onClose: () => void
  onSelect: (allocations: BatchAllocation[]) => void
  companyId: string
  productId: string
  productName: string
  warehouseId: string
  requiredQuantity: number
  mode?: 'auto' | 'manual' // auto = FEFO allocation, manual = user selection
}

export default function BatchSelector({
  open,
  onClose,
  onSelect,
  companyId,
  productId,
  productName,
  warehouseId,
  requiredQuantity,
  mode = 'auto',
}: BatchSelectorProps) {
  const [batches, setBatches] = useState<BatchTracking[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [manualAllocations, setManualAllocations] = useState<Map<string, number>>(new Map())
  const [autoAllocations, setAutoAllocations] = useState<BatchAllocation[]>([])

  const supabase = createClient()
  const batchService = new BatchTrackingService(supabase)

  useEffect(() => {
    if (open) {
      loadBatches()
    }
  }, [open, productId, warehouseId])

  const loadBatches = async () => {
    try {
      setLoading(true)
      setError(null)

      const availableBatches = await batchService.getAvailableBatches(
        companyId,
        productId,
        warehouseId
      )

      setBatches(availableBatches)

      // If auto mode, calculate allocations
      if (mode === 'auto') {
        try {
          const allocations = await batchService.allocateBatches(
            companyId,
            productId,
            warehouseId,
            requiredQuantity
          )
          setAutoAllocations(allocations)
        } catch (err: any) {
          setError(err.message || 'Failed to allocate batches')
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load batches')
    } finally {
      setLoading(false)
    }
  }

  const handleManualQuantityChange = (batchId: string, quantity: number) => {
    const newAllocations = new Map(manualAllocations)
    if (quantity > 0) {
      newAllocations.set(batchId, quantity)
    } else {
      newAllocations.delete(batchId)
    }
    setManualAllocations(newAllocations)
  }

  const getTotalAllocated = () => {
    if (mode === 'auto') {
      return autoAllocations.reduce((sum, a) => sum + a.quantity, 0)
    } else {
      return Array.from(manualAllocations.values()).reduce((sum, q) => sum + q, 0)
    }
  }

  const handleConfirm = () => {
    if (mode === 'auto') {
      onSelect(autoAllocations)
    } else {
      const allocations: BatchAllocation[] = []
      manualAllocations.forEach((quantity, batchId) => {
        const batch = batches.find(b => b.id === batchId)
        if (batch) {
          allocations.push({
            batch_id: batchId,
            batch_number: batch.batch_number,
            quantity,
          })
        }
      })
      onSelect(allocations)
    }
    onClose()
  }

  const isExpiringWithin30Days = (expiryDate?: string) => {
    if (!expiryDate) return false
    const expiry = new Date(expiryDate)
    const today = new Date()
    const daysUntilExpiry = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    return daysUntilExpiry <= 30 && daysUntilExpiry > 0
  }

  const isExpired = (expiryDate?: string) => {
    if (!expiryDate) return false
    return new Date(expiryDate) < new Date()
  }

  const totalAllocated = getTotalAllocated()
  const isValid = totalAllocated === requiredQuantity

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        Select Batches for {productName}
        <Typography variant="body2" color="text.secondary">
          Required Quantity: {requiredQuantity}
        </Typography>
      </DialogTitle>

      <DialogContent>
        {loading ? (
          <Box display="flex" justifyContent="center" alignItems="center" minHeight={200}>
            <CircularProgress />
          </Box>
        ) : error ? (
          <Alert severity="error">{error}</Alert>
        ) : batches.length === 0 ? (
          <Alert severity="warning">
            No batches available for this product in the selected warehouse.
          </Alert>
        ) : (
          <>
            {mode === 'auto' && autoAllocations.length > 0 && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Batches have been automatically allocated using FEFO (First Expiry First Out) logic.
              </Alert>
            )}

            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" color="text.secondary">
                Total Allocated: {totalAllocated} / {requiredQuantity}
              </Typography>
              {!isValid && (
                <Typography variant="body2" color="error">
                  {totalAllocated < requiredQuantity
                    ? `Need ${requiredQuantity - totalAllocated} more`
                    : `Allocated ${totalAllocated - requiredQuantity} too many`}
                </Typography>
              )}
            </Box>

            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Batch Number</TableCell>
                    <TableCell align="right">Available</TableCell>
                    <TableCell>Expiry Date</TableCell>
                    <TableCell>Mfg Date</TableCell>
                    <TableCell align="right">
                      {mode === 'auto' ? 'Allocated' : 'Allocate'}
                    </TableCell>
                    <TableCell align="center">Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {batches.map((batch) => {
                    const allocated =
                      mode === 'auto'
                        ? autoAllocations.find(a => a.batch_id === batch.id)?.quantity || 0
                        : manualAllocations.get(batch.id) || 0

                    const expiring = isExpiringWithin30Days(batch.expiry_date)
                    const expired = isExpired(batch.expiry_date)

                    return (
                      <TableRow key={batch.id}>
                        <TableCell>
                          <Box display="flex" alignItems="center" gap={1}>
                            {batch.batch_number}
                            {batch.notes && (
                              <Tooltip title={batch.notes}>
                                <IconButton size="small">
                                  <InfoIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Box>
                        </TableCell>
                        <TableCell align="right">{batch.quantity}</TableCell>
                        <TableCell>
                          {batch.expiry_date ? (
                            <Box display="flex" alignItems="center" gap={1}>
                              {formatDate(batch.expiry_date)}
                              {expiring && !expired && (
                                <Chip
                                  label="Expiring Soon"
                                  size="small"
                                  color="warning"
                                  icon={<WarningIcon />}
                                />
                              )}
                              {expired && (
                                <Chip
                                  label="Expired"
                                  size="small"
                                  color="error"
                                />
                              )}
                            </Box>
                          ) : (
                            '-'
                          )}
                        </TableCell>
                        <TableCell>
                          {batch.manufacturing_date
                            ? formatDate(batch.manufacturing_date)
                            : '-'}
                        </TableCell>
                        <TableCell align="right">
                          {mode === 'auto' ? (
                            <Box display="flex" alignItems="center" justifyContent="flex-end" gap={1}>
                              <Typography variant="body2" fontWeight="bold">
                                {allocated}
                              </Typography>
                              {allocated > 0 && (
                                <CheckCircleIcon color="success" fontSize="small" />
                              )}
                            </Box>
                          ) : (
                            <TextField
                              type="number"
                              size="small"
                              value={allocated || ''}
                              onChange={(e) =>
                                handleManualQuantityChange(
                                  batch.id,
                                  parseFloat(e.target.value) || 0
                                )
                              }
                              inputProps={{
                                min: 0,
                                max: batch.quantity,
                                step: 1,
                              }}
                              sx={{ width: 100 }}
                            />
                          )}
                        </TableCell>
                        <TableCell align="center">
                          <Chip
                            label={batch.status}
                            size="small"
                            color={batch.status === 'active' ? 'success' : 'default'}
                          />
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          disabled={!isValid || batches.length === 0}
        >
          Confirm Selection
        </Button>
      </DialogActions>
    </Dialog>
  )
}
