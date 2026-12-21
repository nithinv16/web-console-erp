'use client'

import React, { useState } from 'react'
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
  Grid,
  Divider,
  TextField,
  Alert,
  CircularProgress,
  IconButton,
} from '@mui/material'
import {
  Print as PrintIcon,
  CheckCircle as CheckIcon,
} from '@mui/icons-material'
import { SalesOrder, Product, Customer, Company } from '@/types/erp'
import { formatDate, formatCurrency } from '@/lib/utils/formatting'
import { PickedItem } from './PickingList'
import { useDocumentNumber, documentNumberErrorMessage } from '@/hooks/useDocumentNumber'

interface PackingSlipProps {
  salesOrder: SalesOrder
  customer: Customer
  company: Company
  products: Product[]
  pickedItems: PickedItem[]
  onComplete: (packingData: PackingData) => Promise<void>
  onCancel: () => void
}

export interface PackingData {
  packing_slip_number: string
  packed_by: string
  packing_date: string
  number_of_boxes: number
  total_weight?: number
  carrier?: string
  tracking_number?: string
  notes?: string
}

export default function PackingSlip({
  salesOrder,
  customer,
  company,
  products,
  pickedItems,
  onComplete,
  onCancel,
}: PackingSlipProps) {
  // Allocated from erp_next_document_number on first print/save; never random.
  const {
    documentNumber: packingSlipNumber,
    allocating: allocatingNumber,
    ensureDocumentNumber,
  } = useDocumentNumber('packing_slip', 'PS')
  const [packingData, setPackingData] = useState<Omit<PackingData, 'packing_slip_number'>>({
    packed_by: '',
    packing_date: new Date().toISOString().split('T')[0],
    number_of_boxes: 1,
    total_weight: undefined,
    carrier: '',
    tracking_number: '',
    notes: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const getProduct = (productId: string) => {
    return products.find((p) => p.id === productId)
  }

  const getPickedItem = (itemId: string) => {
    return pickedItems.find((p) => p.sales_order_item_id === itemId)
  }

  const handlePrint = async () => {
    try {
      setError(null)
      await ensureDocumentNumber()
    } catch (err) {
      setError(documentNumberErrorMessage('packing slip', err))
      return
    }
    window.print()
  }

  const handleSubmit = async () => {
    try {
      setError(null)
      setSubmitting(true)

      // Validate required fields
      if (!packingData.packed_by) {
        setError('Packed by is required')
        return
      }

      if (packingData.number_of_boxes < 1) {
        setError('Number of boxes must be at least 1')
        return
      }

      let packing_slip_number: string
      try {
        packing_slip_number = await ensureDocumentNumber()
      } catch (err) {
        setError(documentNumberErrorMessage('packing slip', err))
        return
      }

      await onComplete({ ...packingData, packing_slip_number })
    } catch (err: any) {
      setError(err.message || 'Failed to complete packing')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Box>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Packing Slip Document */}
      <Paper sx={{ p: 4, mb: 3 }} className="print-section">
        <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={3}>
          <Box>
            <Typography variant="h4" gutterBottom>
              PACKING SLIP
            </Typography>
            <Typography variant="h6" color="primary">
              {company.name}
            </Typography>
            {company.address && (
              <Typography variant="body2" color="text.secondary">
                {company.address.street}
                <br />
                {company.address.city}, {company.address.state}{' '}
                {company.address.postal_code}
                <br />
                {company.address.country}
              </Typography>
            )}
            {company.phone && (
              <Typography variant="body2" color="text.secondary">
                Phone: {company.phone}
              </Typography>
            )}
            {company.email && (
              <Typography variant="body2" color="text.secondary">
                Email: {company.email}
              </Typography>
            )}
            {company.gst_number && (
              <Typography variant="body2" color="text.secondary">
                GST: {company.gst_number}
              </Typography>
            )}
          </Box>
          <Box textAlign="right">
            <IconButton onClick={handlePrint} className="no-print">
              <PrintIcon />
            </IconButton>
          </Box>
        </Box>

        <Divider sx={{ my: 3 }} />

        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} md={6}>
            <Typography variant="subtitle2" gutterBottom>
              SHIP TO:
            </Typography>
            <Typography variant="body1" fontWeight="bold">
              {customer.name}
            </Typography>
            {customer.contact_person && (
              <Typography variant="body2">
                Attn: {customer.contact_person}
              </Typography>
            )}
            {salesOrder.shipping_address && (
              <Typography variant="body2">
                {salesOrder.shipping_address.street}
                <br />
                {salesOrder.shipping_address.city},{' '}
                {salesOrder.shipping_address.state}{' '}
                {salesOrder.shipping_address.postal_code}
                <br />
                {salesOrder.shipping_address.country}
              </Typography>
            )}
            {customer.phone && (
              <Typography variant="body2">Phone: {customer.phone}</Typography>
            )}
          </Grid>
          <Grid item xs={12} md={6}>
            <Box>
              <Typography variant="body2">
                <strong>Packing Slip #:</strong> {packingSlipNumber || 'Assigned when printed or saved'}
              </Typography>
              <Typography variant="body2">
                <strong>Sales Order #:</strong> {salesOrder.so_number}
              </Typography>
              <Typography variant="body2">
                <strong>Order Date:</strong> {formatDate(salesOrder.order_date)}
              </Typography>
              <Typography variant="body2">
                <strong>Packing Date:</strong> {formatDate(packingData.packing_date)}
              </Typography>
              {salesOrder.delivery_date && (
                <Typography variant="body2">
                  <strong>Expected Delivery:</strong>{' '}
                  {formatDate(salesOrder.delivery_date)}
                </Typography>
              )}
            </Box>
          </Grid>
        </Grid>

        <TableContainer sx={{ mb: 3 }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Item #</TableCell>
                <TableCell>Product</TableCell>
                <TableCell>SKU</TableCell>
                <TableCell align="right">Quantity</TableCell>
                <TableCell>Batch/Serial</TableCell>
                <TableCell>Location</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {salesOrder.items.map((item, index) => {
                const product = getProduct(item.product_id)
                const pickedItem = getPickedItem(item.id)

                return (
                  <TableRow key={item.id}>
                    <TableCell>{index + 1}</TableCell>
                    <TableCell>
                      <Typography variant="body2">{product?.name}</Typography>
                      {item.description && (
                        <Typography variant="caption" color="text.secondary">
                          {item.description}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{product?.sku}</TableCell>
                    <TableCell align="right">
                      {pickedItem?.quantity_picked || item.quantity}{' '}
                      {product?.unit_of_measure}
                    </TableCell>
                    <TableCell>
                      {pickedItem?.batch_number && (
                        <Typography variant="caption">
                          Batch: {pickedItem.batch_number}
                        </Typography>
                      )}
                      {pickedItem?.serial_numbers &&
                        pickedItem.serial_numbers.length > 0 && (
                          <Typography variant="caption" display="block">
                            Serial: {pickedItem.serial_numbers.join(', ')}
                          </Typography>
                        )}
                    </TableCell>
                    <TableCell>
                      {pickedItem?.location && (
                        <Typography variant="caption">
                          {pickedItem.location}
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </TableContainer>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} md={6}>
            <Typography variant="body2">
              <strong>Number of Boxes:</strong> {packingData.number_of_boxes}
            </Typography>
            {packingData.total_weight && (
              <Typography variant="body2">
                <strong>Total Weight:</strong> {packingData.total_weight} kg
              </Typography>
            )}
            {packingData.carrier && (
              <Typography variant="body2">
                <strong>Carrier:</strong> {packingData.carrier}
              </Typography>
            )}
            {packingData.tracking_number && (
              <Typography variant="body2">
                <strong>Tracking #:</strong> {packingData.tracking_number}
              </Typography>
            )}
          </Grid>
          <Grid item xs={12} md={6}>
            {packingData.notes && (
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Notes:
                </Typography>
                <Typography variant="body2">{packingData.notes}</Typography>
              </Box>
            )}
          </Grid>
        </Grid>

        <Divider sx={{ my: 3 }} />

        <Box sx={{ mt: 4 }}>
          <Grid container spacing={4}>
            <Grid item xs={6}>
              <Typography variant="body2" gutterBottom>
                Packed By:
              </Typography>
              <Box
                sx={{
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  minHeight: 40,
                  display: 'flex',
                  alignItems: 'flex-end',
                  pb: 1,
                }}
              >
                <Typography variant="body2">{packingData.packed_by}</Typography>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Signature
              </Typography>
            </Grid>
            <Grid item xs={6}>
              <Typography variant="body2" gutterBottom>
                Received By:
              </Typography>
              <Box
                sx={{
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  minHeight: 40,
                }}
              />
              <Typography variant="caption" color="text.secondary">
                Signature & Date
              </Typography>
            </Grid>
          </Grid>
        </Box>

        <Box sx={{ mt: 4, p: 2, bgcolor: 'grey.100', borderRadius: 1 }}>
          <Typography variant="caption" color="text.secondary">
            This is a packing slip and not an invoice. Please verify the contents
            upon receipt. For any discrepancies, contact us immediately.
          </Typography>
        </Box>
      </Paper>

      {/* Packing Details Form */}
      <Paper sx={{ p: 3, mb: 3 }} className="no-print">
        <Typography variant="h6" gutterBottom>
          Packing Details
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Packed By"
              value={packingData.packed_by}
              onChange={(e) =>
                setPackingData({ ...packingData, packed_by: e.target.value })
              }
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Packing Date"
              type="date"
              value={packingData.packing_date}
              onChange={(e) =>
                setPackingData({ ...packingData, packing_date: e.target.value })
              }
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Number of Boxes"
              type="number"
              value={packingData.number_of_boxes}
              onChange={(e) =>
                setPackingData({
                  ...packingData,
                  number_of_boxes: parseInt(e.target.value) || 1,
                })
              }
              inputProps={{ min: 1, step: 1 }}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Total Weight (kg)"
              type="number"
              value={packingData.total_weight || ''}
              onChange={(e) =>
                setPackingData({
                  ...packingData,
                  total_weight: parseFloat(e.target.value) || undefined,
                })
              }
              inputProps={{ min: 0, step: 0.01 }}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Carrier"
              value={packingData.carrier}
              onChange={(e) =>
                setPackingData({ ...packingData, carrier: e.target.value })
              }
              placeholder="e.g., FedEx, DHL, Blue Dart"
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Tracking Number"
              value={packingData.tracking_number}
              onChange={(e) =>
                setPackingData({
                  ...packingData,
                  tracking_number: e.target.value,
                })
              }
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              fullWidth
              multiline
              rows={3}
              label="Packing Notes"
              value={packingData.notes}
              onChange={(e) =>
                setPackingData({ ...packingData, notes: e.target.value })
              }
              placeholder="Any special instructions or notes"
            />
          </Grid>
        </Grid>
      </Paper>

      <Box display="flex" justifyContent="flex-end" gap={2} className="no-print">
        <Button onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button
          variant="outlined"
          onClick={handlePrint}
          disabled={allocatingNumber}
          startIcon={<PrintIcon />}
        >
          Print Packing Slip
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting || allocatingNumber}
          startIcon={
            submitting ? <CircularProgress size={20} /> : <CheckIcon />
          }
        >
          {submitting ? 'Completing...' : 'Complete Packing'}
        </Button>
      </Box>

      <style jsx global>{`
        @media print {
          .no-print {
            display: none !important;
          }
          .print-section {
            box-shadow: none !important;
            margin: 0 !important;
            padding: 20px !important;
          }
        }
      `}</style>
    </Box>
  )
}
