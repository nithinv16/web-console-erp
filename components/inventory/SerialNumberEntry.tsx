'use client'

import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  Alert,
  Chip,
  IconButton,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Paper,
  Divider,
  CircularProgress,
  Autocomplete,
} from '@mui/material'
import {
  Delete as DeleteIcon,
  Add as AddIcon,
  QrCodeScanner as ScanIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
} from '@mui/icons-material'
import { SerialTracking } from '@/types/erp'
import { BatchTrackingService } from '@/lib/services/batch-tracking'
import { createClient } from '@/lib/supabase'

interface SerialNumberEntryProps {
  open: boolean
  onClose: () => void
  onConfirm: (serialNumbers: string[]) => void
  companyId: string
  productId: string
  productName: string
  warehouseId: string
  requiredQuantity: number
  mode?: 'select' | 'create' // select = choose from existing, create = enter new
  batchNumber?: string // Optional batch number to associate with serials
}

interface SerialValidation {
  serialNumber: string
  valid: boolean
  error?: string
  serial?: SerialTracking
}

export default function SerialNumberEntry({
  open,
  onClose,
  onConfirm,
  companyId,
  productId,
  productName,
  warehouseId,
  requiredQuantity,
  mode = 'select',
  batchNumber,
}: SerialNumberEntryProps) {
  const [serialNumbers, setSerialNumbers] = useState<string[]>([])
  const [currentSerial, setCurrentSerial] = useState('')
  const [availableSerials, setAvailableSerials] = useState<SerialTracking[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [validations, setValidations] = useState<Map<string, SerialValidation>>(new Map())
  const [validating, setValidating] = useState(false)

  const supabase = createClient()
  const batchService = new BatchTrackingService(supabase)

  useEffect(() => {
    if (open && mode === 'select') {
      loadAvailableSerials()
    }
  }, [open, productId, warehouseId, mode])

  const loadAvailableSerials = async () => {
    try {
      setLoading(true)
      setError(null)

      const serials = await batchService.getAvailableSerials(
        companyId,
        productId,
        warehouseId
      )

      setAvailableSerials(serials)
    } catch (err: any) {
      setError(err.message || 'Failed to load available serial numbers')
    } finally {
      setLoading(false)
    }
  }

  const validateSerialNumber = async (serialNumber: string): Promise<SerialValidation> => {
    try {
      if (mode === 'select') {
        // Validate that serial exists and is available
        const result = await batchService.validateSerial(
          companyId,
          productId,
          warehouseId,
          serialNumber
        )

        return {
          serialNumber,
          valid: result.valid,
          error: result.error,
          serial: result.serial,
        }
      } else {
        // Validate that serial doesn't already exist
        const existing = await batchService.searchSerial(companyId, serialNumber)

        if (existing) {
          return {
            serialNumber,
            valid: false,
            error: 'Serial number already exists',
          }
        }

        return {
          serialNumber,
          valid: true,
        }
      }
    } catch (err: any) {
      return {
        serialNumber,
        valid: false,
        error: err.message || 'Validation error',
      }
    }
  }

  const handleAddSerial = async () => {
    const trimmedSerial = currentSerial.trim()

    if (!trimmedSerial) {
      return
    }

    // Check if already added
    if (serialNumbers.includes(trimmedSerial)) {
      setError('Serial number already added')
      return
    }

    // Validate serial number
    setValidating(true)
    const validation = await validateSerialNumber(trimmedSerial)
    setValidating(false)

    if (!validation.valid) {
      setError(validation.error || 'Invalid serial number')
      return
    }

    // Add to list
    setSerialNumbers([...serialNumbers, trimmedSerial])
    setValidations(new Map(validations.set(trimmedSerial, validation)))
    setCurrentSerial('')
    setError(null)
  }

  const handleRemoveSerial = (serialNumber: string) => {
    setSerialNumbers(serialNumbers.filter(s => s !== serialNumber))
    const newValidations = new Map(validations)
    newValidations.delete(serialNumber)
    setValidations(newValidations)
  }

  const handleSelectFromAvailable = (serial: SerialTracking) => {
    if (!serialNumbers.includes(serial.serial_number)) {
      setSerialNumbers([...serialNumbers, serial.serial_number])
      setValidations(
        new Map(
          validations.set(serial.serial_number, {
            serialNumber: serial.serial_number,
            valid: true,
            serial,
          })
        )
      )
    }
  }

  const handleAutoSelect = async () => {
    try {
      setLoading(true)
      const allocations = await batchService.allocateSerials(
        companyId,
        productId,
        warehouseId,
        requiredQuantity
      )

      const selectedSerials = allocations.map(a => a.serial_number)
      setSerialNumbers(selectedSerials)

      // Set validations
      const newValidations = new Map<string, SerialValidation>()
      selectedSerials.forEach(sn => {
        const serial = availableSerials.find(s => s.serial_number === sn)
        newValidations.set(sn, {
          serialNumber: sn,
          valid: true,
          serial,
        })
      })
      setValidations(newValidations)
    } catch (err: any) {
      setError(err.message || 'Failed to auto-select serial numbers')
    } finally {
      setLoading(false)
    }
  }

  const handleConfirm = () => {
    if (serialNumbers.length !== requiredQuantity) {
      setError(`Please ${mode === 'select' ? 'select' : 'enter'} exactly ${requiredQuantity} serial numbers`)
      return
    }

    onConfirm(serialNumbers)
    onClose()
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleAddSerial()
    }
  }

  const isValid = serialNumbers.length === requiredQuantity

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        {mode === 'select' ? 'Select' : 'Enter'} Serial Numbers for {productName}
        <Typography variant="body2" color="text.secondary">
          Required Quantity: {requiredQuantity}
        </Typography>
      </DialogTitle>

      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Box sx={{ mb: 2 }}>
          <Typography variant="body2" color="text.secondary">
            {mode === 'select' ? 'Selected' : 'Entered'}: {serialNumbers.length} / {requiredQuantity}
          </Typography>
        </Box>

        {/* Serial Number Input */}
        <Box sx={{ mb: 3 }}>
          {mode === 'select' ? (
            <Box display="flex" gap={1}>
              <Autocomplete
                fullWidth
                options={availableSerials.filter(
                  s => !serialNumbers.includes(s.serial_number)
                )}
                getOptionLabel={(option) => option.serial_number}
                renderOption={(props, option) => (
                  <li {...props}>
                    <Box>
                      <Typography variant="body2">{option.serial_number}</Typography>
                      {option.batch_number && (
                        <Typography variant="caption" color="text.secondary">
                          Batch: {option.batch_number}
                        </Typography>
                      )}
                    </Box>
                  </li>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Search Serial Number"
                    placeholder="Type to search..."
                  />
                )}
                onChange={(_, value) => {
                  if (value) {
                    handleSelectFromAvailable(value)
                  }
                }}
                loading={loading}
              />
              <Button
                variant="outlined"
                onClick={handleAutoSelect}
                disabled={loading || availableSerials.length < requiredQuantity}
              >
                Auto Select
              </Button>
            </Box>
          ) : (
            <Box display="flex" gap={1}>
              <TextField
                fullWidth
                label="Serial Number"
                value={currentSerial}
                onChange={(e) => setCurrentSerial(e.target.value)}
                onKeyPress={handleKeyPress}
                placeholder="Enter or scan serial number"
                disabled={validating}
                InputProps={{
                  endAdornment: validating ? <CircularProgress size={20} /> : null,
                }}
              />
              <IconButton
                color="primary"
                onClick={handleAddSerial}
                disabled={!currentSerial.trim() || validating}
              >
                <AddIcon />
              </IconButton>
              <IconButton color="primary" disabled>
                <ScanIcon />
              </IconButton>
            </Box>
          )}
        </Box>

        <Divider sx={{ mb: 2 }} />

        {/* Selected/Entered Serial Numbers List */}
        {loading && mode === 'select' ? (
          <Box display="flex" justifyContent="center" alignItems="center" minHeight={200}>
            <CircularProgress />
          </Box>
        ) : serialNumbers.length === 0 ? (
          <Alert severity="info">
            No serial numbers {mode === 'select' ? 'selected' : 'entered'} yet.
          </Alert>
        ) : (
          <Paper variant="outlined" sx={{ maxHeight: 300, overflow: 'auto' }}>
            <List dense>
              {serialNumbers.map((serialNumber, index) => {
                const validation = validations.get(serialNumber)
                return (
                  <React.Fragment key={serialNumber}>
                    {index > 0 && <Divider />}
                    <ListItem>
                      <ListItemText
                        primary={
                          <Box display="flex" alignItems="center" gap={1}>
                            {validation?.valid ? (
                              <CheckCircleIcon color="success" fontSize="small" />
                            ) : (
                              <ErrorIcon color="error" fontSize="small" />
                            )}
                            <Typography variant="body2">{serialNumber}</Typography>
                            {validation?.serial?.batch_number && (
                              <Chip
                                label={`Batch: ${validation.serial.batch_number}`}
                                size="small"
                                variant="outlined"
                              />
                            )}
                          </Box>
                        }
                        secondary={
                          validation?.serial?.warranty_expiry_date
                            ? `Warranty: ${validation.serial.warranty_expiry_date}`
                            : undefined
                        }
                      />
                      <ListItemSecondaryAction>
                        <IconButton
                          edge="end"
                          onClick={() => handleRemoveSerial(serialNumber)}
                          size="small"
                        >
                          <DeleteIcon />
                        </IconButton>
                      </ListItemSecondaryAction>
                    </ListItem>
                  </React.Fragment>
                )
              })}
            </List>
          </Paper>
        )}

        {mode === 'select' && availableSerials.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="caption" color="text.secondary">
              {availableSerials.length} serial numbers available
            </Typography>
          </Box>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          disabled={!isValid}
        >
          Confirm ({serialNumbers.length}/{requiredQuantity})
        </Button>
      </DialogActions>
    </Dialog>
  )
}
