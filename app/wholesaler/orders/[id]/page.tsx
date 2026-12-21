// @ts-nocheck
'use client'
import React, { useState, useEffect } from 'react'
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Button,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Alert,
  Snackbar,
  CircularProgress,
  Divider,
  Paper,
  Stepper,
  Step,
  StepLabel,
  StepContent,
  Avatar,
  TextField
} from '@mui/material'
import {
  Timeline,
  TimelineItem,
  TimelineSeparator,
  TimelineConnector,
  TimelineContent,
  TimelineDot,
  TimelineOppositeContent
} from '@mui/lab'
import {
  ArrowBack,
  CheckCircle,
  Cancel,
  LocalShipping,
  Assignment,
  Phone,
  LocationOn,
  Store,
  Schedule,
  Inventory,
  Receipt,
  Done,
  HourglassEmpty,
  Error as ErrorIcon
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import {
  buyerAddress,
  buyerDisplayName,
  buyerIdOf,
  buyerOwnerName,
  fetchBuyerProfiles,
  orderLineItems,
} from '@/lib/repositories/order-buyers'
import { linkMarketplaceBuyers } from '@/lib/repositories/marketplace-customers'
import { createInvoice } from '@/lib/repositories/invoices-repository'
import { useRouter, useParams } from 'next/navigation'

interface OrderItem {
  id: string
  product_id: string
  quantity: number
  price: number
  product: {
    name: string
    image_url?: string
    unit: string
    description?: string
  }
}

interface Order {
  id: string
  retailer_id: string
  seller_id: string
  status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'rejected'
  // ERP fulfilment sub-status, independent of the customer-facing status above.
  erp_fulfillment_status?: 'unfulfilled' | 'reserved' | 'picking' | 'packed' | 'shipped' | 'delivered' | 'cancelled'
  total_amount: number
  created_at: string
  updated_at: string
  delivery_address: any
  notes?: string
  order_items: OrderItem[]
  retailer: {
    business_details: {
      shopName: string
      address: string
      phone: string
      ownerName?: string
    }
  }
}

interface OrderStatusHistory {
  id: string
  order_id: string
  status: string
  notes?: string
  created_at: string
}

export default function OrderDetails() {
  const { user } = useAuth()
  const router = useRouter()
  const params = useParams()
  const orderId = params.id as string
  
  const [order, setOrder] = useState<Order | null>(null)
  const [statusHistory, setStatusHistory] = useState<OrderStatusHistory[]>([])
  const [loading, setLoading] = useState(true)
  const [statusUpdateDialog, setStatusUpdateDialog] = useState(false)
  const [newStatus, setNewStatus] = useState('')
  const [statusNotes, setStatusNotes] = useState('')
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' | 'info' })
  // ERP fulfilment (reserve / ship / cancel) is driven by the transactional
  // Postgres commands, not by direct table writes, so stock cannot be oversold.
  const [erpBusy, setErpBusy] = useState<null | 'reserve' | 'ship' | 'cancel'>(null)
  // The GST invoice raised for this marketplace order, if any (invoices.source_order_id).
  const [orderInvoice, setOrderInvoice] = useState<{ id: string; invoice_number: string; status: string } | null>(null)
  const [invoicing, setInvoicing] = useState(false)

  const supabase = createClient()

  // Human-readable label for orders.erp_fulfillment_status.
  const erpStatusLabel = (s?: string) => {
    switch (s) {
      case 'reserved': return 'Stock Reserved'
      case 'picking': return 'Picking'
      case 'packed': return 'Packed'
      case 'shipped': return 'Shipped'
      case 'delivered': return 'Delivered'
      case 'cancelled': return 'Fulfilment Cancelled'
      default: return 'Not Started'
    }
  }

  // Map a Postgres SQLSTATE / message from the ERP commands to a friendly line.
  const erpErrorMessage = (error: any): string => {
    const msg = String(error?.message || '')
    if (/Insufficient inventory/i.test(msg)) return 'Not enough stock to reserve this order.'
    if (/changed concurrently/i.test(msg)) return 'The order changed while processing. Please retry.'
    if (/no resolvable line items/i.test(msg)) return 'This order has no items that can be fulfilled.'
    if (/Access denied/i.test(msg)) return 'You do not have access to this order.'
    // Strip the PL/pgSQL CONTEXT block for anything else.
    return msg.split('\nCONTEXT:')[0].replace(/^ERROR:\s*/, '') || 'The operation could not be completed.'
  }

  const runErpCommand = async (
    action: 'reserve' | 'ship' | 'cancel',
    fn: string,
    args: Record<string, any>,
    successMessage: string
  ) => {
    if (!order || !user?.id) return
    setErpBusy(action)
    try {
      const { error } = await supabase.rpc(fn, args)
      if (error) {
        setSnackbar({ open: true, message: erpErrorMessage(error), severity: 'error' })
        return
      }
      setSnackbar({ open: true, message: successMessage, severity: 'success' })
      await fetchOrderDetails()
    } catch (e: any) {
      setSnackbar({ open: true, message: erpErrorMessage(e), severity: 'error' })
    } finally {
      setErpBusy(null)
    }
  }

  const handleReserve = () =>
    runErpCommand('reserve', 'erp_reserve_order',
      { p_seller_id: user?.id, p_order_id: order?.id, p_user_id: user?.id },
      'Stock reserved for this order.')

  const handleShip = () =>
    runErpCommand('ship', 'erp_ship_order',
      { p_seller_id: user?.id, p_order_id: order?.id, p_user_id: user?.id },
      'Order shipped and stock deducted.')

  const handleCancelFulfillment = () =>
    runErpCommand('cancel', 'erp_cancel_order_fulfillment',
      { p_seller_id: user?.id, p_order_id: order?.id, p_user_id: user?.id },
      'Fulfilment cancelled and reserved stock released.')

  useEffect(() => {
    if (!orderId || !user?.id) return
    fetchOrderDetails()
    fetchStatusHistory()
    fetchOrderInvoice()
  }, [orderId, user?.id])

  const fetchOrderInvoice = async () => {
    const { data } = await supabase
      .from('invoices')
      .select('id, invoice_number, status')
      .eq('seller_id', user?.id)
      .eq('source_order_id', orderId)
      .is('reverses_invoice_id', null)
      .neq('status', 'cancelled')
      .order('created_at', { ascending: false })
      .limit(1)
    setOrderInvoice((data && data[0]) || null)
  }

  // Bill a DukaaOn marketplace order in the ERP: links the buyer to an ERP customer,
  // then erp_create_invoice with source_order_id, so the order, the customer ledger and
  // GST reports all point at one invoice. Stock: if the order was shipped through ERP
  // fulfilment it was already deducted, so the invoice must not deduct it again.
  const handleCreateInvoice = async () => {
    if (!order || !user?.id) return
    setInvoicing(true)
    try {
      const buyerId = buyerIdOf(order as any)
      let customerId: string | null = null
      if (buyerId) {
        const linked = await linkMarketplaceBuyers(supabase as any, user.id, [buyerId])
        customerId = linked.customerIdByBuyer.get(buyerId) ?? null
      }
      const raw: any[] = Array.isArray((order as any).items) ? (order as any).items : []
      const lines = orderLineItems(order).map((item, i) => ({
        product_id: raw[i]?.product_id || null,
        description: item.name,
        quantity: item.quantity,
        unit_price: item.price ?? 0,
        unit: raw[i]?.unit || null,
      })).filter((l) => l.quantity > 0)
      if (lines.length === 0) throw new Error('This order has no billable items.')
      const shipped = ['shipped', 'delivered'].includes(String(order.erp_fulfillment_status || ''))
      const { invoice } = await createInvoice({
        seller_id: user.id,
        created_by: user.id,
        customer_id: customerId,
        source_order_id: order.id,
        apply_stock_movement: !shipped,
        lines,
        notes: `DukaaOn order ${(order as any).order_number || order.id}`,
        request_id: `invoice-from-order:${order.id}`,
      })
      setSnackbar({ open: true, message: `Invoice ${invoice.invoice_number} created`, severity: 'success' })
      await Promise.all([fetchOrderInvoice(), fetchOrderDetails()])
    } catch (e: any) {
      setSnackbar({ open: true, message: erpErrorMessage(e), severity: 'error' })
    } finally {
      setInvoicing(false)
    }
  }

  const fetchOrderDetails = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .eq('seller_id', user?.id)
        .single()

      if (error) {
        console.error('Error fetching order details:', error)
        setSnackbar({
          open: true,
          message: 'Error fetching order details',
          severity: 'error'
        })
        return
      }

      // The buyer is orders.user_id (retailer_id only on a few legacy rows) and the
      // line items are the orders.items JSONB. The old retailer_id embed and
      // order_items field showed "Unknown Shop" and "Order Items (0)" for every
      // marketplace order.
      const buyers = await fetchBuyerProfiles(supabase, [data])
      const buyerId = buyerIdOf(data)
      const profile = buyerId ? buyers.get(buyerId) : undefined
      const rawItems = Array.isArray((data as any).items) ? (data as any).items : []
      setOrder({
        ...(data as any),
        retailer: {
          business_details: {
            shopName: profile ? buyerDisplayName(profile) : (data as any).delivery_contact_name || null,
            ownerName: buyerOwnerName(profile) || (data as any).delivery_contact_name || null,
            address: buyerAddress(profile) || (data as any).delivery_address || null,
            phone: profile?.phone_number || (data as any).delivery_contact_phone || null,
          },
        },
        order_items: orderLineItems(data).map((item, i) => ({
          id: rawItems[i]?.product_id || String(i),
          name: item.name,
          quantity: item.quantity,
          price: item.price ?? 0,
          unit: rawItems[i]?.unit,
        })),
      })
    } catch (error) {
      console.error('Error in fetchOrderDetails:', error)
    } finally {
      setLoading(false)
    }
  }

  // order_status_history does not exist in the deployed schema (every read 404'd and
  // every write failed), so there is no per-order timeline yet. Status changes are
  // still visible to the buyer through notifications. Restore this when the table (or
  // an audit-backed equivalent) exists.
  const fetchStatusHistory = async () => {
    setStatusHistory([])
  }


  const handleStatusUpdate = async () => {
    if (!order || !newStatus) return

    try {
      // Update order status
      const { error: orderError } = await supabase
        .from('orders')
        .update({
          status: newStatus,
          updated_at: new Date().toISOString(),
          // Same field the retailer app shows the buyer for a declined order.
          ...(newStatus === 'rejected' || newStatus === 'cancelled'
            ? { cancellation_reason: statusNotes || (newStatus === 'rejected' ? 'Rejected by seller' : 'Cancelled by seller') }
            : {}),
        })
        .eq('id', order.id)

      if (orderError) {
        console.error('Error updating order status:', orderError)
        setSnackbar({
          open: true,
          message: 'Error updating order status',
          severity: 'error'
        })
        return
      }

      // Tell the buyer, in the same shape the retailer app's seller screens use. The
      // buyer is user_id; retailer_id is empty on almost every order, which used to
      // send this notice to nobody (and so, via the seller_id default, to the seller).
      const buyerId = buyerIdOf(order as any)
      if (buyerId) {
        const ref = (order as any).order_number ? ` #${(order as any).order_number}` : ''
        const { error: notifyError } = await supabase
          .from('notifications')
          .insert({
            user_id: buyerId,
            title: 'Order Status Updated',
            message: `Your order${ref} has been ${newStatus}${statusNotes ? `: ${statusNotes}` : ''}`,
            type: 'order_update',
            category: 'order',
            reference_type: 'order',
            reference_id: order.id,
            data: { order_id: order.id, order_number: (order as any).order_number ?? null, status: newStatus },
          })
        if (notifyError) console.warn('Could not notify the buyer:', notifyError.message)
      }

      setSnackbar({
        open: true,
        message: 'Order status updated successfully',
        severity: 'success'
      })
      
      fetchOrderDetails()
      fetchStatusHistory()
      setStatusUpdateDialog(false)
      setNewStatus('')
      setStatusNotes('')
    } catch (error) {
      console.error('Error in handleStatusUpdate:', error)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'warning'
      case 'confirmed': return 'info'
      case 'shipped': return 'primary'
      case 'delivered': return 'success'
      case 'cancelled': return 'error'
      case 'rejected': return 'error'
      default: return 'default'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'pending': return <HourglassEmpty />
      case 'confirmed': return <CheckCircle />
      case 'shipped': return <LocalShipping />
      case 'delivered': return <Done />
      case 'cancelled': return <ErrorIcon />
      default: return <Schedule />
    }
  }

  const getOrderTotal = (orderItems: OrderItem[]) => {
    return orderItems.reduce((total, item) => total + (item.price * item.quantity), 0)
  }

  const formatAddress = (address: any) => {
    if (typeof address === 'string') return address
    if (typeof address === 'object' && address) {
      return `${address.street || ''}, ${address.city || ''}, ${address.state || ''} ${address.pincode || ''}`.replace(/^,\s*|,\s*$|,\s*,/g, '').trim()
    }
    return 'Address not provided'
  }

  if (loading) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <CircularProgress />
        <Typography sx={{ mt: 2 }}>Loading order details...</Typography>
      </Box>
    )
  }

  if (!order) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="error">Order not found</Typography>
        <Button onClick={() => router.back()} sx={{ mt: 2 }}>
          Go Back
        </Button>
      </Box>
    )
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <IconButton onClick={() => router.back()} sx={{ mr: 2 }}>
          <ArrowBack />
        </IconButton>
        <Typography variant="h4" sx={{ flexGrow: 1 }}>
          Order #{(order as any).order_number || order.id.slice(-8)}
        </Typography>
        <Chip 
          label={order.status.toUpperCase()}
          color={getStatusColor(order.status) as any}
          icon={getStatusIcon(order.status)}
        />
      </Box>

      <Grid container spacing={3}>
        {/* Order Information */}
        <Grid item xs={12} md={8}>
          {/* Retailer Information */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Retailer Information
              </Typography>
              <Grid container spacing={2}>
                <Grid item>
                  <Avatar sx={{ bgcolor: 'primary.main' }}>
                    <Store />
                  </Avatar>
                </Grid>
                <Grid item xs>
                  <Typography variant="subtitle1">
                    {order.retailer?.business_details?.shopName || 'Unknown Shop'}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    {order.retailer?.business_details?.ownerName || 'Owner'}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}>
                    <LocationOn fontSize="small" color="action" />
                    <Typography variant="body2" color="text.secondary">
                      {order.retailer?.business_details?.address || 'Address not provided'}
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Phone fontSize="small" color="action" />
                    <Typography variant="body2" color="text.secondary">
                      {order.retailer?.business_details?.phone || 'Phone not provided'}
                    </Typography>
                  </Box>
                </Grid>
              </Grid>
            </CardContent>
          </Card>

          {/* Order Items */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Order Items ({order.order_items?.length || 0})
              </Typography>
              {order.order_items?.map((item: any, index: number) => (
                <Box key={item.id}>
                  <Grid container spacing={2} alignItems="center" sx={{ py: 2 }}>
                    <Grid item>
                      <Avatar 
                        sx={{ width: 56, height: 56 }}
                      >
                        <Inventory />
                      </Avatar>
                    </Grid>
                    <Grid item xs>
                      <Typography variant="subtitle1">
                        {item.name || 'Unknown Product'}
                      </Typography>
                      <Typography variant="body2">
                        Quantity: {item.quantity} {item.unit || 'units'}
                      </Typography>
                      <Typography variant="body2">
                        Price: ₹{item.price} per {item.unit || 'unit'}
                      </Typography>
                    </Grid>
                    <Grid item>
                      <Typography variant="h6" color="primary">
                        ₹{(item.price * item.quantity).toLocaleString()}
                      </Typography>
                    </Grid>
                  </Grid>
                  {index < (order.order_items?.length || 0) - 1 && <Divider />}
                </Box>
              ))}
              
              <Divider sx={{ my: 2 }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="h6">
                  Total Amount:
                </Typography>
                <Typography variant="h5" color="primary">
                  ₹{order.total_amount?.toLocaleString() || getOrderTotal(order.order_items || []).toLocaleString()}
                </Typography>
              </Box>
            </CardContent>
          </Card>

          {/* Delivery Address */}
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Delivery Address
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                <LocationOn color="action" sx={{ mt: 0.5 }} />
                <Typography variant="body1">
                  {formatAddress(order.delivery_address)}
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Order Status & Actions */}
        <Grid item xs={12} md={4}>
          {/* Order Summary */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Order Summary
              </Typography>
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Order Date
                </Typography>
                <Typography variant="body1">
                  {new Date(order.created_at).toLocaleDateString()} at {new Date(order.created_at).toLocaleTimeString()}
                </Typography>
              </Box>
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Last Updated
                </Typography>
                <Typography variant="body1">
                  {new Date(order.updated_at).toLocaleDateString()} at {new Date(order.updated_at).toLocaleTimeString()}
                </Typography>
              </Box>
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Current Status
                </Typography>
                <Chip 
                  label={order.status.toUpperCase()}
                  color={getStatusColor(order.status) as any}
                  icon={getStatusIcon(order.status)}
                  sx={{ mt: 1 }}
                />
              </Box>
              {order.notes && (
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Notes
                  </Typography>
                  <Typography variant="body1">
                    {order.notes}
                  </Typography>
                </Box>
              )}
            </CardContent>
          </Card>

          {/* ERP Fulfilment (transactional: reserve -> ship, or cancel) */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                ERP Fulfilment
              </Typography>
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Fulfilment Status
                </Typography>
                <Chip
                  label={erpStatusLabel(order.erp_fulfillment_status)}
                  color={
                    order.erp_fulfillment_status === 'shipped' || order.erp_fulfillment_status === 'delivered'
                      ? 'success'
                      : order.erp_fulfillment_status === 'cancelled'
                        ? 'error'
                        : order.erp_fulfillment_status && order.erp_fulfillment_status !== 'unfulfilled'
                          ? 'info'
                          : 'default'
                  }
                  sx={{ mt: 1 }}
                />
              </Box>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {/* GST invoice for this order (ERP billing of a marketplace order). */}
                {orderInvoice ? (
                  <Box>
                    <Typography variant="body2" color="text.secondary">GST invoice</Typography>
                    <Button
                      variant="text"
                      sx={{ px: 0 }}
                      onClick={() => window.open(`/api/invoices/${encodeURIComponent(orderInvoice.id)}/pdf`, '_blank', 'noopener')}
                    >
                      {orderInvoice.invoice_number} · {orderInvoice.status}
                    </Button>
                  </Box>
                ) : ['confirmed', 'shipped', 'delivered'].includes(order.status) && (
                  <>
                    <Button
                      fullWidth
                      variant="outlined"
                      startIcon={invoicing ? <CircularProgress size={18} color="inherit" /> : undefined}
                      disabled={invoicing || erpBusy !== null || ['reserved', 'picking', 'packed'].includes(order.erp_fulfillment_status)}
                      onClick={handleCreateInvoice}
                    >
                      Create GST invoice
                    </Button>
                    <Typography variant="caption" color="text.secondary">
                      {['reserved', 'picking', 'packed'].includes(order.erp_fulfillment_status)
                        ? 'Ship the order first: its stock is reserved.'
                        : ['shipped', 'delivered'].includes(String(order.erp_fulfillment_status || ''))
                          ? 'Stock was already deducted when the order shipped.'
                          : 'Deducts the items from stock and adds the bill to the buyer\'s ERP ledger.'}
                    </Typography>
                  </>
                )}

                {/* Reserve: only before any fulfilment has started, and not once the order
                    has been invoiced (the invoice already took the stock). */}
                {!orderInvoice && (!order.erp_fulfillment_status || order.erp_fulfillment_status === 'unfulfilled') && (
                  <Button
                    fullWidth
                    variant="contained"
                    startIcon={erpBusy === 'reserve' ? <CircularProgress size={18} color="inherit" /> : <Inventory />}
                    disabled={erpBusy !== null}
                    onClick={handleReserve}
                  >
                    Reserve Stock
                  </Button>
                )}

                {/* Ship: once reserved (or picking/packed), before shipping. */}
                {['reserved', 'picking', 'packed'].includes(order.erp_fulfillment_status) && (
                  <Button
                    fullWidth
                    variant="contained"
                    color="primary"
                    startIcon={erpBusy === 'ship' ? <CircularProgress size={18} color="inherit" /> : <LocalShipping />}
                    disabled={erpBusy !== null}
                    onClick={handleShip}
                  >
                    Ship Order
                  </Button>
                )}

                {/* Cancel fulfilment: releases reserved stock. Not after shipping. */}
                {['reserved', 'picking', 'packed'].includes(order.erp_fulfillment_status) && (
                  <Button
                    fullWidth
                    variant="outlined"
                    color="error"
                    startIcon={erpBusy === 'cancel' ? <CircularProgress size={18} color="inherit" /> : <Cancel />}
                    disabled={erpBusy !== null}
                    onClick={handleCancelFulfillment}
                  >
                    Release Reservation
                  </Button>
                )}

                {order.erp_fulfillment_status === 'shipped' && (
                  <Typography variant="body2" color="text.secondary">
                    Stock has been deducted and the order marked shipped.
                  </Typography>
                )}
              </Box>
            </CardContent>
          </Card>

          {/* Actions */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Actions
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {order.status === 'pending' && (
                  <>
                    <Button
                      fullWidth
                      variant="contained"
                      color="success"
                      startIcon={<CheckCircle />}
                      onClick={() => {
                        setNewStatus('confirmed')
                        setStatusUpdateDialog(true)
                      }}
                    >
                      Accept Order
                    </Button>
                    <Button
                      fullWidth
                      variant="outlined"
                      color="error"
                      startIcon={<Cancel />}
                      onClick={() => {
                        setNewStatus('cancelled')
                        setStatusUpdateDialog(true)
                      }}
                    >
                      Reject Order
                    </Button>
                  </>
                )}
                <Button
                  fullWidth
                  variant="outlined"
                  startIcon={<Assignment />}
                  onClick={() => setStatusUpdateDialog(true)}
                >
                  Update Status
                </Button>
                <Button
                  fullWidth
                  variant="outlined"
                  startIcon={<Receipt />}
                  onClick={() => window.print()}
                >
                  Print Order
                </Button>
              </Box>
            </CardContent>
          </Card>

          {/* Status History */}
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Status History
              </Typography>
              {statusHistory.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No status updates yet
                </Typography>
              ) : (
                <Timeline>
                  {statusHistory.map((history, index) => (
                    <TimelineItem key={history.id}>
                      <TimelineOppositeContent sx={{ flex: 0.3 }}>
                        <Typography variant="caption" color="text.secondary">
                          {new Date(history.created_at).toLocaleDateString()}
                        </Typography>
                        <br />
                        <Typography variant="caption" color="text.secondary">
                          {new Date(history.created_at).toLocaleTimeString()}
                        </Typography>
                      </TimelineOppositeContent>
                      <TimelineSeparator>
                        <TimelineDot color={getStatusColor(history.status) as any}>
                          {getStatusIcon(history.status)}
                        </TimelineDot>
                        {index < statusHistory.length - 1 && <TimelineConnector />}
                      </TimelineSeparator>
                      <TimelineContent>
                        <Typography variant="subtitle2">
                          {history.status.toUpperCase()}
                        </Typography>
                        {history.notes && (
                          <Typography variant="body2" color="text.secondary">
                            {history.notes}
                          </Typography>
                        )}
                      </TimelineContent>
                    </TimelineItem>
                  ))}
                </Timeline>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Status Update Dialog */}
      <Dialog open={statusUpdateDialog} onClose={() => setStatusUpdateDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Update Order Status</DialogTitle>
        <DialogContent>
          <FormControl fullWidth sx={{ mt: 2, mb: 2 }}>
            <InputLabel>New Status</InputLabel>
            <Select
              value={newStatus}
              label="New Status"
              onChange={(e: any) => setNewStatus(e.target.value)}
            >
              <MenuItem value="confirmed">Confirmed</MenuItem>
              <MenuItem value="rejected">Rejected (decline the order)</MenuItem>
              <MenuItem value="shipped">Shipped</MenuItem>
              <MenuItem value="delivered">Delivered</MenuItem>
              <MenuItem value="cancelled">Cancelled</MenuItem>
            </Select>
          </FormControl>
          <TextField
            fullWidth
            multiline
            rows={3}
            label="Notes (Optional)"
            value={statusNotes}
            onChange={(e: any) => setStatusNotes(e.target.value)}
            placeholder="Add any notes about this status update..."
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setStatusUpdateDialog(false)
            setNewStatus('')
            setStatusNotes('')
          }}>
            Cancel
          </Button>
          <Button onClick={handleStatusUpdate} variant="contained" disabled={!newStatus}>
            Update Status
          </Button>
        </DialogActions>
      </Dialog>

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
      >
        <Alert 
          onClose={() => setSnackbar({ ...snackbar, open: false })} 
          severity={snackbar.severity}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  )
}