'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  TextField,
  Grid,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Paper,
  MenuItem,
  Alert,
  CircularProgress,
  Tooltip,
} from '@mui/material'
import {
  Add as AddIcon,
  Visibility as ViewIcon,
  Edit as EditIcon,
  CheckCircle as ConfirmIcon,
  Cancel as CancelIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { SalesOrderService, CreateSalesOrderData } from '@/lib/services/sales-order'
import { ProductService } from '@/lib/services/product'
import { WarehouseService } from '@/lib/services/warehouse'
import { SalesOrder, SalesOrderStatus, Customer, Product, Warehouse } from '@/types/erp'
import { formatCurrency, formatDate } from '@/lib/utils/formatting'
import SalesOrderForm from '@/components/sales/SalesOrderForm'
import { createClient } from '@/lib/supabase'

const statusColors: Record<SalesOrderStatus, 'default' | 'primary' | 'secondary' | 'error' | 'warning' | 'info' | 'success'> = {
  draft: 'default',
  confirmed: 'primary',
  picking: 'info',
  packed: 'info',
  shipped: 'warning',
  delivered: 'success',
  cancelled: 'error',
}

export default function SalesOrdersPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const supabase = createClient()

  const [orders, setOrders] = useState<SalesOrder[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // Pagination
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [totalCount, setTotalCount] = useState(0)

  // Filters
  const [statusFilter, setStatusFilter] = useState<SalesOrderStatus | ''>('')
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'pending' | 'partial' | 'paid' | ''>('')
  const [searchQuery, setSearchQuery] = useState('')

  // Dialogs
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [viewDialogOpen, setViewDialogOpen] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null)

  // Services
  const [salesOrderService, setSalesOrderService] = useState<SalesOrderService | null>(null)
  const [productService, setProductService] = useState<ProductService | null>(null)
  const [warehouseService, setWarehouseService] = useState<WarehouseService | null>(null)

  useEffect(() => {
    if (supabase) {
      setSalesOrderService(new SalesOrderService(supabase))
      setProductService(new ProductService(supabase))
      setWarehouseService(new WarehouseService())
    }
  }, [supabase])

  useEffect(() => {
    if (salesOrderService && sellerId) {
      loadOrders()
      loadCustomers()
      loadProducts()
      loadWarehouses()
    }
  }, [salesOrderService, sellerId, page, rowsPerPage, statusFilter, paymentStatusFilter, searchQuery])

  const loadOrders = async () => {
    if (!salesOrderService || !sellerId) return

    try {
      setLoading(true)
      setError(null)

      const filters: any = {}
      if (statusFilter) filters.status = statusFilter
      if (paymentStatusFilter) filters.payment_status = paymentStatusFilter
      if (searchQuery) filters.search = searchQuery

      const { orders: fetchedOrders, total } = await salesOrderService.getSalesOrders(
        sellerId,
        filters,
        {
          limit: rowsPerPage,
          offset: page * rowsPerPage,
        }
      )

      setOrders(fetchedOrders)
      setTotalCount(total)
    } catch (err: any) {
      setError(err.message || 'Failed to load sales orders')
    } finally {
      setLoading(false)
    }
  }

  const loadCustomers = async () => {
    if (!sellerId) return

    try {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('company_id', sellerId)
        .eq('status', 'active')
        .order('name')

      if (error) throw error
      setCustomers(data || [])
    } catch (err: any) {
      console.error('Failed to load customers:', err)
    }
  }

  const loadProducts = async () => {
    if (!productService || !sellerId) return

    try {
      const { products: fetchedProducts } = await productService.getProducts(
        { company_id: sellerId, status: 'active' }
      )
      setProducts(fetchedProducts)
    } catch (err: any) {
      console.error('Failed to load products:', err)
    }
  }

  const loadWarehouses = async () => {
    if (!warehouseService || !sellerId) return

    try {
      const fetchedWarehouses = await warehouseService.getActiveByCompany(sellerId)
      setWarehouses(fetchedWarehouses as Warehouse[])
    } catch (err: any) {
      console.error('Failed to load warehouses:', err)
    }
  }

  const handleCreateOrder = async (data: CreateSalesOrderData) => {
    if (!salesOrderService || !sellerId || !user?.id) return

    try {
      await salesOrderService.createSalesOrder(sellerId, data, user.id)
      setSuccess('Sales order created successfully')
      setCreateDialogOpen(false)
      loadOrders()
    } catch (err: any) {
      throw err
    }
  }

  const handleConfirmOrder = async (orderId: string) => {
    if (!salesOrderService || !sellerId || !user?.id) return

    try {
      setError(null)
      await salesOrderService.confirmSalesOrder(sellerId, orderId, user.id)
      setSuccess('Sales order confirmed and inventory reserved')
      loadOrders()
    } catch (err: any) {
      setError(err.message || 'Failed to confirm sales order')
    }
  }

  const handleCancelOrder = async (orderId: string) => {
    if (!salesOrderService || !sellerId || !user?.id) return

    if (!confirm('Are you sure you want to cancel this order?')) return

    try {
      setError(null)
      await salesOrderService.cancelSalesOrder(sellerId, orderId, user.id)
      setSuccess('Sales order cancelled and inventory released')
      loadOrders()
    } catch (err: any) {
      setError(err.message || 'Failed to cancel sales order')
    }
  }

  const handleViewOrder = async (orderId: string) => {
    if (!salesOrderService || !sellerId) return

    try {
      const order = await salesOrderService.getSalesOrderById(sellerId, orderId)
      if (order) {
        setSelectedOrder(order)
        setViewDialogOpen(true)
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load order details')
    }
  }

  const handleChangePage = (_: unknown, newPage: number) => {
    setPage(newPage)
  }

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10))
    setPage(0)
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Sales Orders</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setCreateDialogOpen(true)}
        >
          Create Sales Order
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess(null)}>
          {success}
        </Alert>
      )}

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                label="Search"
                placeholder="Search by SO number"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                size="small"
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                select
                label="Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as SalesOrderStatus | '')}
                size="small"
              >
                <MenuItem value="">All</MenuItem>
                <MenuItem value="draft">Draft</MenuItem>
                <MenuItem value="confirmed">Confirmed</MenuItem>
                <MenuItem value="picking">Picking</MenuItem>
                <MenuItem value="packed">Packed</MenuItem>
                <MenuItem value="shipped">Shipped</MenuItem>
                <MenuItem value="delivered">Delivered</MenuItem>
                <MenuItem value="cancelled">Cancelled</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                select
                label="Payment Status"
                value={paymentStatusFilter}
                onChange={(e) => setPaymentStatusFilter(e.target.value as any)}
                size="small"
              >
                <MenuItem value="">All</MenuItem>
                <MenuItem value="pending">Pending</MenuItem>
                <MenuItem value="partial">Partial</MenuItem>
                <MenuItem value="paid">Paid</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} md={3}>
              <Button
                fullWidth
                variant="outlined"
                startIcon={<RefreshIcon />}
                onClick={loadOrders}
              >
                Refresh
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>SO Number</TableCell>
              <TableCell>Customer</TableCell>
              <TableCell>Order Date</TableCell>
              <TableCell>Delivery Date</TableCell>
              <TableCell align="right">Total Amount</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Payment</TableCell>
              <TableCell align="center">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  <CircularProgress />
                </TableCell>
              </TableRow>
            ) : orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  No sales orders found
                </TableCell>
              </TableRow>
            ) : (
              orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell>{order.so_number}</TableCell>
                  <TableCell>
                    {(order as any).customer?.name || 'Unknown'}
                  </TableCell>
                  <TableCell>{formatDate(order.order_date)}</TableCell>
                  <TableCell>
                    {order.delivery_date ? formatDate(order.delivery_date) : '-'}
                  </TableCell>
                  <TableCell align="right">
                    {formatCurrency(order.total_amount)}
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={order.status}
                      color={statusColors[order.status]}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={order.payment_status}
                      color={
                        order.payment_status === 'paid'
                          ? 'success'
                          : order.payment_status === 'partial'
                          ? 'warning'
                          : 'default'
                      }
                      size="small"
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Tooltip title="View">
                      <IconButton
                        size="small"
                        onClick={() => handleViewOrder(order.id)}
                      >
                        <ViewIcon />
                      </IconButton>
                    </Tooltip>
                    {order.status === 'draft' && (
                      <Tooltip title="Confirm">
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() => handleConfirmOrder(order.id)}
                        >
                          <ConfirmIcon />
                        </IconButton>
                      </Tooltip>
                    )}
                    {!['cancelled', 'delivered', 'shipped'].includes(order.status) && (
                      <Tooltip title="Cancel">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => handleCancelOrder(order.id)}
                        >
                          <CancelIcon />
                        </IconButton>
                      </Tooltip>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={totalCount}
          page={page}
          onPageChange={handleChangePage}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          rowsPerPageOptions={[5, 10, 25, 50]}
        />
      </TableContainer>

      {/* Create Order Dialog */}
      <Dialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle>Create Sales Order</DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <SalesOrderForm
              onSubmit={handleCreateOrder}
              onCancel={() => setCreateDialogOpen(false)}
              customers={customers}
              products={products}
              warehouses={warehouses}
            />
          </Box>
        </DialogContent>
      </Dialog>

      {/* View Order Dialog */}
      <Dialog
        open={viewDialogOpen}
        onClose={() => setViewDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Sales Order Details</DialogTitle>
        <DialogContent>
          {selectedOrder && (
            <Box sx={{ mt: 2 }}>
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    SO Number
                  </Typography>
                  <Typography variant="body1">{selectedOrder.so_number}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Status
                  </Typography>
                  <Chip
                    label={selectedOrder.status}
                    color={statusColors[selectedOrder.status]}
                    size="small"
                  />
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Order Date
                  </Typography>
                  <Typography variant="body1">
                    {formatDate(selectedOrder.order_date)}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Delivery Date
                  </Typography>
                  <Typography variant="body1">
                    {selectedOrder.delivery_date
                      ? formatDate(selectedOrder.delivery_date)
                      : '-'}
                  </Typography>
                </Grid>
              </Grid>

              <Typography variant="h6" sx={{ mt: 3, mb: 2 }}>
                Items
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Product</TableCell>
                      <TableCell align="right">Quantity</TableCell>
                      <TableCell align="right">Unit Price</TableCell>
                      <TableCell align="right">Total</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {selectedOrder.items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>{item.description}</TableCell>
                        <TableCell align="right">{item.quantity}</TableCell>
                        <TableCell align="right">
                          {formatCurrency(item.unit_price)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(item.total_amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>

              <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end' }}>
                <Box sx={{ minWidth: 250 }}>
                  <Box display="flex" justifyContent="space-between" mb={1}>
                    <Typography>Subtotal:</Typography>
                    <Typography>{formatCurrency(selectedOrder.subtotal)}</Typography>
                  </Box>
                  <Box display="flex" justifyContent="space-between" mb={1}>
                    <Typography>Discount:</Typography>
                    <Typography>
                      -{formatCurrency(selectedOrder.discount_amount)}
                    </Typography>
                  </Box>
                  <Box display="flex" justifyContent="space-between" mb={1}>
                    <Typography>Tax:</Typography>
                    <Typography>{formatCurrency(selectedOrder.tax_amount)}</Typography>
                  </Box>
                  <Box display="flex" justifyContent="space-between">
                    <Typography variant="h6">Total:</Typography>
                    <Typography variant="h6">
                      {formatCurrency(selectedOrder.total_amount)}
                    </Typography>
                  </Box>
                </Box>
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewDialogOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
