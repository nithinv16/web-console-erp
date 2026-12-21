'use client'

import React, { useState } from 'react'
import {
  Box,
  Button,
  Paper,
  Typography,
  TextField,
  Grid,
  Alert,
  CircularProgress,
  Stepper,
  Step,
  StepLabel,
  StepContent,
  Chip,
  Divider,
} from '@mui/material'
import {
  LocalShipping as ShippingIcon,
  CheckCircle as CheckIcon,
} from '@mui/icons-material'
import { SalesOrder } from '@/types/erp'
import { formatDate, formatDateTime } from '@/lib/utils/formatting'
import { ShipmentData } from '@/lib/services/order-fulfillment'
import { useDocumentNumber, documentNumberErrorMessage } from '@/hooks/useDocumentNumber'

interface ShipmentTrackingProps {
  salesOrder: SalesOrder
  onCreateShipment: (shipmentData: ShipmentData) => Promise<void>
  onCancel: () => void
}

export default function ShipmentTracking({
  salesOrder,
  onCreateShipment,
  onCancel,
}: ShipmentTrackingProps) {
  // Allocated from erp_next_document_number when the shipment is created; never random.
  const {
    documentNumber: shipmentNumber,
    allocating: allocatingNumber,
    ensureDocumentNumber,
  } = useDocumentNumber('shipment', 'SHP')
  const [shipmentData, setShipmentData] = useState<Omit<ShipmentData, 'shipment_number'>>({
    carrier: '',
    tracking_number: '',
    shipment_date: new Date().toISOString().split('T')[0],
    expected_delivery_date: '',
    notes: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [trackingInfo, setTrackingInfo] = useState<any>(null)

  const handleSubmit = async () => {
    try {
      setError(null)
      setSubmitting(true)

      // Validate required fields
      if (!shipmentData.carrier) {
        setError('Carrier is required')
        return
      }

      if (!shipmentData.tracking_number) {
        setError('Tracking number is required')
        return
      }

      let shipment_number: string
      try {
        shipment_number = await ensureDocumentNumber()
      } catch (err) {
        setError(documentNumberErrorMessage('shipment', err))
        return
      }

      await onCreateShipment({ ...shipmentData, shipment_number })
    } catch (err: any) {
      setError(err.message || 'Failed to create shipment')
    } finally {
      setSubmitting(false)
    }
  }

  const handleTrackShipment = async () => {
    // Mock tracking data - in production, this would call carrier APIs
    setTrackingInfo({
      status: 'in_transit',
      current_location: 'Distribution Center, Mumbai',
      estimated_delivery: new Date(
        Date.now() + 2 * 24 * 60 * 60 * 1000
      ).toISOString(),
      tracking_events: [
        {
          timestamp: new Date().toISOString(),
          location: 'Distribution Center, Mumbai',
          status: 'In Transit',
          description: 'Package is on the way to destination',
        },
        {
          timestamp: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
          location: 'Sorting Facility, Mumbai',
          status: 'Processed',
          description: 'Package processed at sorting facility',
        },
        {
          timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
          location: 'Origin Facility',
          status: 'Picked Up',
          description: 'Package picked up from sender',
        },
      ],
    })
  }

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'delivered':
        return 'success'
      case 'in_transit':
      case 'processed':
        return 'primary'
      case 'picked up':
        return 'info'
      case 'exception':
      case 'failed':
        return 'error'
      default:
        return 'default'
    }
  }

  return (
    <Box>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Create Shipment
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Sales Order: <strong>{salesOrder.so_number}</strong>
        </Typography>

        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Shipment Number"
              value={shipmentNumber}
              placeholder="Assigned when the shipment is created"
              InputLabelProps={{ shrink: true }}
              disabled
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Shipment Date"
              type="date"
              value={shipmentData.shipment_date}
              onChange={(e) =>
                setShipmentData({
                  ...shipmentData,
                  shipment_date: e.target.value,
                })
              }
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Carrier"
              value={shipmentData.carrier}
              onChange={(e) =>
                setShipmentData({ ...shipmentData, carrier: e.target.value })
              }
              placeholder="e.g., FedEx, DHL, Blue Dart, Delhivery"
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Tracking Number"
              value={shipmentData.tracking_number}
              onChange={(e) =>
                setShipmentData({
                  ...shipmentData,
                  tracking_number: e.target.value,
                })
              }
              placeholder="Enter carrier tracking number"
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Expected Delivery Date"
              type="date"
              value={shipmentData.expected_delivery_date}
              onChange={(e) =>
                setShipmentData({
                  ...shipmentData,
                  expected_delivery_date: e.target.value,
                })
              }
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              fullWidth
              multiline
              rows={3}
              label="Shipment Notes"
              value={shipmentData.notes}
              onChange={(e) =>
                setShipmentData({ ...shipmentData, notes: e.target.value })
              }
              placeholder="Any special instructions or notes"
            />
          </Grid>
        </Grid>

        <Box display="flex" justifyContent="flex-end" gap={2} sx={{ mt: 3 }}>
          <Button onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleSubmit}
            disabled={submitting || allocatingNumber}
            startIcon={
              submitting ? (
                <CircularProgress size={20} />
              ) : (
                <ShippingIcon />
              )
            }
          >
            {submitting ? 'Creating...' : 'Create Shipment'}
          </Button>
        </Box>
      </Paper>

      {/* Tracking Information */}
      {shipmentData.tracking_number && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Box
            display="flex"
            justifyContent="space-between"
            alignItems="center"
            mb={2}
          >
            <Typography variant="h6">Shipment Tracking</Typography>
            <Button
              variant="outlined"
              onClick={handleTrackShipment}
              startIcon={<ShippingIcon />}
            >
              Track Shipment
            </Button>
          </Box>

          {trackingInfo && (
            <Box>
              <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={12} md={4}>
                  <Typography variant="body2" color="text.secondary">
                    Status
                  </Typography>
                  <Chip
                    label={trackingInfo.status.replace('_', ' ').toUpperCase()}
                    color={getStatusColor(trackingInfo.status)}
                    sx={{ mt: 1 }}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <Typography variant="body2" color="text.secondary">
                    Current Location
                  </Typography>
                  <Typography variant="body1" sx={{ mt: 1 }}>
                    {trackingInfo.current_location}
                  </Typography>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Typography variant="body2" color="text.secondary">
                    Estimated Delivery
                  </Typography>
                  <Typography variant="body1" sx={{ mt: 1 }}>
                    {formatDate(trackingInfo.estimated_delivery)}
                  </Typography>
                </Grid>
              </Grid>

              <Divider sx={{ my: 3 }} />

              <Typography variant="subtitle2" gutterBottom>
                Tracking History
              </Typography>
              <Stepper orientation="vertical" sx={{ mt: 2 }}>
                {trackingInfo.tracking_events.map((event: any, index: number) => (
                  <Step key={index} active completed={index === 0}>
                    <StepLabel
                      StepIconComponent={() => (
                        <CheckIcon
                          color={index === 0 ? 'primary' : 'action'}
                          sx={{ mr: 1 }}
                        />
                      )}
                    >
                      <Box>
                        <Typography variant="body2" fontWeight="bold">
                          {event.status}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {formatDateTime(event.timestamp)}
                        </Typography>
                      </Box>
                    </StepLabel>
                    <StepContent>
                      <Typography variant="body2" color="text.secondary">
                        {event.location}
                      </Typography>
                      <Typography variant="body2">{event.description}</Typography>
                    </StepContent>
                  </Step>
                ))}
              </Stepper>
            </Box>
          )}

          {!trackingInfo && (
            <Alert severity="info">
              Click &quot;Track Shipment&quot; to view real-time tracking information
            </Alert>
          )}
        </Paper>
      )}
    </Box>
  )
}
