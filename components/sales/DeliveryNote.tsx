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
import { useDocumentNumber, documentNumberErrorMessage } from '@/hooks/useDocumentNumber'

interface DeliveryNoteProps {
  salesOrder: SalesOrder
  customer: Customer
  company: Company
  products: Product[]
  shipmentInfo?: {
    carrier: string
    tracking_number: string
    shipment_date: string
  }
  onComplete: (deliveryData: DeliveryNoteData) => Promise<void>
  onCancel: () => void
}

export interface DeliveryNoteData {
  delivery_note_number: string
  delivered_by: string
  delivery_date: string
  received_by?: string
  notes?: string
}

export default function DeliveryNote({
  salesOrder,
  customer,
  company,
  products,
  shipmentInfo,
  onComplete,
  onCancel,
}: DeliveryNoteProps) {
  // Allocated from erp_next_document_number on first print/save; never random.
  const {
    documentNumber: deliveryNoteNumber,
    allocating: allocatingNumber,
    ensureDocumentNumber,
  } = useDocumentNumber('delivery_note', 'DN')
  const [deliveryData, setDeliveryData] = useState<Omit<DeliveryNoteData, 'delivery_note_number'>>({
    delivered_by: '',
    delivery_date: new Date().toISOString().split('T')[0],
    received_by: '',
    notes: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const getProduct = (productId: string) => {
    return products.find((p) => p.id === productId)
  }

  const handlePrint = async () => {
    try {
      setError(null)
      await ensureDocumentNumber()
    } catch (err) {
      setError(documentNumberErrorMessage('delivery note', err))
      return
    }
    window.print()
  }

  const handleSubmit = async () => {
    try {
      setError(null)
      setSubmitting(true)

      // Validate required fields
      if (!deliveryData.delivered_by) {
        setError('Delivered by is required')
        return
      }

      let delivery_note_number: string
      try {
        delivery_note_number = await ensureDocumentNumber()
      } catch (err) {
        setError(documentNumberErrorMessage('delivery note', err))
        return
      }

      await onComplete({ ...deliveryData, delivery_note_number })
    } catch (err: any) {
      setError(err.message || 'Failed to complete delivery')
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

      {/* Delivery Note Document */}
      <Paper sx={{ p: 4, mb: 3 }} className="print-section">
        <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={3}>
          <Box>
            <Typography variant="h4" gutterBottom>
              DELIVERY NOTE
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
              DELIVERED TO:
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
                <strong>Delivery Note #:</strong> {deliveryNoteNumber || 'Assigned when printed or saved'}
              </Typography>
              <Typography variant="body2">
                <strong>Sales Order #:</strong> {salesOrder.so_number}
              </Typography>
              <Typography variant="body2">
                <strong>Order Date:</strong> {formatDate(salesOrder.order_date)}
              </Typography>
              <Typography variant="body2">
                <strong>Delivery Date:</strong> {formatDate(deliveryData.delivery_date)}
              </Typography>
              {shipmentInfo && (
                <>
                  <Typography variant="body2">
                    <strong>Carrier:</strong> {shipmentInfo.carrier}
                  </Typography>
                  <Typography variant="body2">
                    <strong>Tracking #:</strong> {shipmentInfo.tracking_number}
                  </Typography>
                  <Typography variant="body2">
                    <strong>Shipped Date:</strong>{' '}
                    {formatDate(shipmentInfo.shipment_date)}
                  </Typography>
                </>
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
                <TableCell align="right">Quantity Delivered</TableCell>
                <TableCell align="right">Unit Price</TableCell>
                <TableCell align="right">Amount</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {salesOrder.items.map((item, index) => {
                const product = getProduct(item.product_id)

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
                      {item.shipped_quantity || item.quantity}{' '}
                      {product?.unit_of_measure}
                    </TableCell>
                    <TableCell align="right">
                      {formatCurrency(item.unit_price)}
                    </TableCell>
                    <TableCell align="right">
                      {formatCurrency(item.total_amount)}
                    </TableCell>
                  </TableRow>
                )
              })}
              <TableRow>
                <TableCell colSpan={5} align="right">
                  <strong>Subtotal:</strong>
                </TableCell>
                <TableCell align="right">
                  <strong>{formatCurrency(salesOrder.subtotal)}</strong>
                </TableCell>
              </TableRow>
              {salesOrder.discount_amount > 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="right">
                    Discount:
                  </TableCell>
                  <TableCell align="right">
                    -{formatCurrency(salesOrder.discount_amount)}
                  </TableCell>
                </TableRow>
              )}
              <TableRow>
                <TableCell colSpan={5} align="right">
                  Tax:
                </TableCell>
                <TableCell align="right">
                  {formatCurrency(salesOrder.tax_amount)}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell colSpan={5} align="right">
                  <Typography variant="h6">Total:</Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="h6">
                    {formatCurrency(salesOrder.total_amount)}
                  </Typography>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>

        {deliveryData.notes && (
          <Box sx={{ mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>
              Delivery Notes:
            </Typography>
            <Typography variant="body2">{deliveryData.notes}</Typography>
          </Box>
        )}

        <Divider sx={{ my: 3 }} />

        <Box sx={{ mt: 4 }}>
          <Grid container spacing={4}>
            <Grid item xs={6}>
              <Typography variant="body2" gutterBottom>
                Delivered By:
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
                <Typography variant="body2">{deliveryData.delivered_by}</Typography>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Signature & Date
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
                  display: 'flex',
                  alignItems: 'flex-end',
                  pb: 1,
                }}
              >
                <Typography variant="body2">{deliveryData.received_by}</Typography>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Signature & Date
              </Typography>
            </Grid>
          </Grid>
        </Box>

        <Box sx={{ mt: 4, p: 2, bgcolor: 'grey.100', borderRadius: 1 }}>
          <Typography variant="caption" color="text.secondary">
            This delivery note confirms receipt of the goods listed above. Please
            inspect the goods immediately and report any discrepancies within 24
            hours.
          </Typography>
        </Box>
      </Paper>

      {/* Delivery Details Form */}
      <Paper sx={{ p: 3, mb: 3 }} className="no-print">
        <Typography variant="h6" gutterBottom>
          Delivery Details
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Delivered By"
              value={deliveryData.delivered_by}
              onChange={(e) =>
                setDeliveryData({ ...deliveryData, delivered_by: e.target.value })
              }
              placeholder="Driver name or delivery person"
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Delivery Date"
              type="date"
              value={deliveryData.delivery_date}
              onChange={(e) =>
                setDeliveryData({ ...deliveryData, delivery_date: e.target.value })
              }
              InputLabelProps={{ shrink: true }}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Received By"
              value={deliveryData.received_by}
              onChange={(e) =>
                setDeliveryData({ ...deliveryData, received_by: e.target.value })
              }
              placeholder="Customer representative name"
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              fullWidth
              multiline
              rows={3}
              label="Delivery Notes"
              value={deliveryData.notes}
              onChange={(e) =>
                setDeliveryData({ ...deliveryData, notes: e.target.value })
              }
              placeholder="Any special notes about the delivery"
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
          Print Delivery Note
        </Button>
        <Button
          variant="contained"
          onClick={handleSubmit}
          disabled={submitting || allocatingNumber}
          startIcon={
            submitting ? <CircularProgress size={20} /> : <CheckIcon />
          }
        >
          {submitting ? 'Completing...' : 'Confirm Delivery'}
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
