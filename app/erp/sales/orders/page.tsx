// @ts-nocheck
'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Paper,
  Chip,
  TextField,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Alert,
  Fab,
  Menu,
  ListItemIcon,
  ListItemText,
  Divider,
  Avatar,
  LinearProgress,
  Tooltip,
  Tabs,
  Tab
} from '@mui/material'
import {
  Add,
  Search,
  FilterList,
  Delete,
  MoreVert,
  ShoppingCart,
  Person,
  CalendarToday,
  LocalShipping,
  CheckCircle,
  Cancel,
  Pending,
  Print,
  Email,
  Download,
  ReceiptLong
} from '@mui/icons-material'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention'
import { downloadCsv } from '@/lib/utils/csv'
import { localDate } from '@/lib/services/print-document'
import toast from 'react-hot-toast'
import { Database, ERPSalesOrder, ERPCustomer } from '@/types/database'
import { fetchCustomersOnline } from '@/lib/repositories/customers-repository'
import { canInvoiceSalesOrder, fetchSalesOrderById } from '@/lib/repositories/sales-orders-repository'
import InvoiceSalesOrderDialog, { invoiceHref } from '@/components/sales/InvoiceSalesOrderDialog'
import Link from 'next/link'
import { printSalesOrder } from '@/lib/services/sales-order-print'
import { useAuth } from '@/contexts/AuthContext'
import MarketplaceOrdersTable from '@/components/erp/MarketplaceOrdersTable'
import { useRouter } from 'next/navigation'

interface SalesOrderWithCustomer extends ERPSalesOrder {
  customer?: ERPCustomer
  items_count?: number
  total_amount?: number
}

interface OrderFilters {
  search: string
  status: string
  customer: string
  dateFrom: string
  dateTo: string
}

/** mailto: link with the order summary, for the seller's own email app. */
function orderMailto(order: any): string {
  const money = (n: unknown) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const lines = [
    `Dear ${order.customer?.owner_name || order.customer?.business_name || 'Customer'},`,
    '',
    `Your order ${order.so_number} dated ${order.order_date} is ${order.status}.`,
    `Order value: ${money(order.total_amount)}`,
    order.delivery_date ? `Expected delivery: ${order.delivery_date}` : '',
    '',
    'Thank you.',
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '')
  return `mailto:${encodeURIComponent(order.customer.email)}?subject=${encodeURIComponent(`Order ${order.so_number}`)}&body=${encodeURIComponent(lines.join('\n'))}`
}

export default function SalesOrdersPage() {
  const [orders, setOrders] = useState<SalesOrderWithCustomer[]>([])
  const [customers, setCustomers] = useState<ERPCustomer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [totalCount, setTotalCount] = useState(0)
  const [filters, setFilters] = useState<OrderFilters>({
    search: '',
    status: '',
    customer: '',
    dateFrom: '',
    dateTo: ''
  })
  const [selectedOrder, setSelectedOrder] = useState<SalesOrderWithCustomer | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [actionMenuAnchor, setActionMenuAnchor] = useState<null | HTMLElement>(null)
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const [invoiceTarget, setInvoiceTarget] = useState<SalesOrderWithCustomer | null>(null)
  const [channel, setChannel] = useState<'direct' | 'marketplace'>('direct')
  // invoice_id -> invoice_number for the orders on this page.
  const [invoiceNumbers, setInvoiceNumbers] = useState<Record<string, string>>({})
  
  const supabase = createClientComponentClient<Database>()
  const router = useRouter()
  const { user, sellerDetails } = useAuth()

  // Fetch the full order (with its line items) and open the print dialog. The list row
  // only carries the header + customer, not the lines, so the order is re-fetched here.
  const handlePrintOrder = async (orderId: string) => {
    try {
      if (!user?.id) {
        setError('You must be signed in to print an order.')
        return
      }
      const order = await fetchSalesOrderById(orderId, user.id)
      if (!order) {
        setError('Could not load the order to print.')
        return
      }
      const ok = printSalesOrder(order, {
        business_name: sellerDetails?.business_name ?? null,
        gst_number: sellerDetails?.gst_number ?? null,
        address: sellerDetails?.address ?? null,
      })
      if (!ok) {
        setError('The print window was blocked. Allow pop-ups for this site and try again.')
      }
    } catch (err) {
      console.error('Error printing sales order:', err)
      setError('Failed to print the sales order.')
    }
  }

  useEffect(() => {
    fetchOrders()
    fetchCustomers()
  }, [page, rowsPerPage, filters])

  // The tenant is the seller (seller_id = auth.uid()), not a company. The previous
  // version read an unowned `companies` row with `.limit(1).single()` and filtered
  // sales_orders by `company_id` — a table and column that did not exist in the
  // deployed schema (the table is created in 20260916000012 keyed on seller_id). The
  // customer join reads business_name/phone_number; there is no `name` column.
  // Every list filter, applied to the query. Shared by the list, its count and export.
  const applyListFilters = (q: any) => {
    if (filters.search) {
      const safe = sanitizePostgRestFilterValue(filters.search)
      q = q.or(`so_number.ilike.%${safe}%,reference_number.ilike.%${safe}%`)
    }
    if (filters.status) q = q.eq('status', filters.status)
    if (filters.customer) q = q.eq('customer_id', filters.customer)
    if (filters.dateFrom) q = q.gte('order_date', filters.dateFrom)
    if (filters.dateTo) q = q.lte('order_date', filters.dateTo)
    return q
  }

  // CSV of every order matching the current filters (not just the visible page).
  const [exporting, setExporting] = useState(false)
  const handleExport = async () => {
    if (exporting) return
    setExporting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { toast.error('You must be signed in'); return }
      const rows: any[] = []
      const pageSize = 1000
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await applyListFilters(
          supabase.from('sales_orders').select('*, customer:customers(business_name, phone_number)').eq('seller_id', user.id)
        ).order('created_at', { ascending: false }).range(from, from + pageSize - 1)
        if (error) throw error
        rows.push(...(data || []))
        if (!data || data.length < pageSize) break
      }
      if (rows.length === 0) { toast('No orders match the current filters'); return }
      const header = ['SO number', 'Reference', 'Order date', 'Delivery date', 'Customer', 'Customer phone', 'Status', 'Subtotal', 'Discount', 'Tax', 'Total', 'Invoiced']
      const body = rows.map((o) => [o.so_number, o.reference_number ?? '', o.order_date, o.delivery_date ?? '', o.customer?.business_name ?? 'Walk-in', o.customer?.phone_number ?? '', o.status, Number(o.subtotal || 0), Number(o.discount_amount || 0), Number(o.tax_amount || 0), Number(o.total_amount || 0), o.invoice_id ? 'yes' : 'no'])
      downloadCsv(`sales_orders_${localDate()}.csv`, [header, ...body])
    } catch (err: any) {
      console.error('Export failed:', err)
      toast.error(err?.message || 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  const fetchOrders = async () => {
    try {
      setLoading(true)

      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setError('You must be signed in to view sales orders.')
        return
      }

      const query = applyListFilters(
        supabase.from('sales_orders').select(`
          *,
          customer:customers(*)
        `).eq('seller_id', user.id)
      )
      // Same filters for the count (it used to search fewer columns than the list).
      const countQuery = applyListFilters(
        supabase.from('sales_orders').select('*', { count: 'exact', head: true }).eq('seller_id', user.id)
      )
      const { count } = await countQuery
      setTotalCount(count || 0)

      // Get paginated results
      const { data, error } = await query
        .range(page * rowsPerPage, (page + 1) * rowsPerPage - 1)
        .order('created_at', { ascending: false })

      if (error) throw error

      setOrders(data || [])

      // Invoice numbers for orders already invoiced. A separate query rather than an
      // embed: invoices and sales_orders reference each other both ways, which makes a
      // PostgREST embed ambiguous.
      const invoiceIds = Array.from(new Set((data || []).map((o: any) => o.invoice_id).filter(Boolean)))
      if (invoiceIds.length > 0) {
        const { data: linked, error: linkedError } = await supabase
          .from('invoices')
          .select('id, invoice_number')
          .eq('seller_id', user.id)
          .in('id', invoiceIds)
        if (linkedError) {
          console.warn('Could not load linked invoice numbers:', linkedError)
        } else {
          setInvoiceNumbers(Object.fromEntries((linked || []).map((i: any) => [i.id, i.invoice_number])))
        }
      } else {
        setInvoiceNumbers({})
      }

    } catch (err) {
      console.error('Error fetching orders:', err)
      setError('Failed to load sales orders')
    } finally {
      setLoading(false)
    }
  }
  
  // There is no company concept in the deployed schema. The tenant is the seller, and
  // seller_id = auth.uid(). The previous version fetched an unowned `companies` row with
  // `.limit(1).single()` (a cross-tenant read) and then filtered `customers` by
  // `company_id` and ordered by `name` — neither column exists on the deployed
  // `customers` table (real columns: seller_id, status, business_name). PostgREST
  // returned an empty `{}` error and the customer list was always empty.
  //
  // fetchCustomersOnline reuses the offline-aware repository helper that queries by
  // seller_id and orders by business_name, matching app/erp/accounting/invoices/new.
  const fetchCustomers = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const rows = await fetchCustomersOnline(user.id)
      setCustomers(rows as unknown as ERPCustomer[])
    } catch (err) {
      console.error('Error fetching customers:', err)
    }
  }
  
  const handleDeleteOrder = async () => {
    if (!selectedOrder) return
    
    try {
      const { error } = await supabase
        .from('sales_orders')
        .delete()
        .eq('id', selectedOrder.id)
      
      if (error) throw error
      
      setDeleteDialogOpen(false)
      setSelectedOrder(null)
      fetchOrders()
      
    } catch (err) {
      console.error('Error deleting order:', err)
      setError('Failed to delete order')
    }
  }
  
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'default'
      case 'confirmed': return 'info'
      case 'processing': return 'warning'
      case 'shipped': return 'primary'
      case 'delivered': return 'success'
      case 'cancelled': return 'error'
      default: return 'default'
    }
  }
  
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'draft': return <Pending />
      case 'confirmed': return <CheckCircle />
      case 'processing': return <ShoppingCart />
      case 'shipped': return <LocalShipping />
      case 'delivered': return <CheckCircle />
      case 'cancelled': return <Cancel />
      default: return <Pending />
    }
  }
  
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(amount)
  }
  
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }
  
  const handleFilterChange = (key: keyof OrderFilters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }))
    setPage(0)
  }
  
  const clearFilters = () => {
    setFilters({
      search: '',
      status: '',
      customer: '',
      dateFrom: '',
      dateTo: ''
    })
    setPage(0)
  }

  if (loading && orders.length === 0) {
    return (
      <Box>
        <Typography variant="h4" gutterBottom>Sales Orders</Typography>
        <LinearProgress />
        <Typography sx={{ mt: 2 }}>Loading sales orders...</Typography>
      </Box>
    )
  }

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Sales Orders
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage customer orders and track sales
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<Download />}
            onClick={handleExport}
            disabled={exporting}
          >
            Export
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => router.push('/erp/sales/orders/new')}
          >
            New Order
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* Two sales channels, one module: the seller's own sales orders, and orders
          retailers placed on the DukaaOn app (owned by the retailer app's `orders`). */}
      <Tabs value={channel} onChange={(_, v) => setChannel(v)} sx={{ mb: 2 }}>
        <Tab value="direct" label="Sales orders" />
        <Tab value="marketplace" label="DukaaOn app orders" />
      </Tabs>
      {channel === 'marketplace' && user?.id && <MarketplaceOrdersTable sellerId={user.id} />}
      {channel === 'direct' && (
      <>
      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                placeholder="Search orders..."
                value={filters.search}
                onChange={(e) => handleFilterChange('search', e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search />
                    </InputAdornment>
                  )
                }}
              />
            </Grid>
            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={filters.status}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                  label="Status"
                >
                  <MenuItem value="">All Status</MenuItem>
                  <MenuItem value="draft">Draft</MenuItem>
                  <MenuItem value="confirmed">Confirmed</MenuItem>
                  <MenuItem value="processing">Processing</MenuItem>
                  <MenuItem value="shipped">Shipped</MenuItem>
                  <MenuItem value="delivered">Delivered</MenuItem>
                  <MenuItem value="cancelled">Cancelled</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Customer</InputLabel>
                <Select
                  value={filters.customer}
                  onChange={(e) => handleFilterChange('customer', e.target.value)}
                  label="Customer"
                >
                  <MenuItem value="">All Customers</MenuItem>
                  {customers.map((customer) => (
                    <MenuItem key={customer.id} value={customer.id}>
                      {(customer as any).business_name ?? (customer as any).name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <TextField
                fullWidth
                label="From Date"
                type="date"
                value={filters.dateFrom}
                onChange={(e) => handleFilterChange('dateFrom', e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={2}>
              <TextField
                fullWidth
                label="To Date"
                type="date"
                value={filters.dateTo}
                onChange={(e) => handleFilterChange('dateTo', e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={1}>
              <Button
                variant="outlined"
                startIcon={<FilterList />}
                onClick={clearFilters}
                fullWidth
              >
                Clear
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Orders Table */}
      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Order #</TableCell>
                <TableCell>Customer</TableCell>
                <TableCell>Date</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Amount</TableCell>
                <TableCell>Due Date</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {orders.map((order) => (
                <TableRow key={order.id} hover>
                  <TableCell>
                    <Box>
                      <Typography variant="subtitle2">
                        {order.so_number}
                      </Typography>
                      {(order as any).reference_number && (
                        <Typography variant="body2" color="text.secondary">
                          Ref: {(order as any).reference_number}
                        </Typography>
                      )}
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ mr: 2, bgcolor: 'primary.light' }}>
                        <Person />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2">
                          {(order.customer as any)?.business_name || (order.customer_id ? 'Unknown customer' : 'Walk-in customer')}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {(order.customer as any)?.phone_number || (order.customer as any)?.email}
                        </Typography>
                      </Box>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <CalendarToday sx={{ mr: 1, fontSize: 16, color: 'text.secondary' }} />
                      <Typography variant="body2">
                        {formatDate(order.order_date)}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={order.status}
                      size="small"
                      color={getStatusColor(order.status) as any}
                      icon={getStatusIcon(order.status)}
                      sx={{ textTransform: 'capitalize' }}
                    />
                    {order.invoice_id && (
                      <Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}>
                        Invoiced:{' '}
                        {invoiceNumbers[order.invoice_id] ? (
                          <Link href={invoiceHref(invoiceNumbers[order.invoice_id])}>
                            {invoiceNumbers[order.invoice_id]}
                          </Link>
                        ) : (
                          'yes'
                        )}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Typography variant="subtitle2">
                        {formatCurrency(order.total_amount || 0)}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    {order.delivery_date ? (
                      <Typography variant="body2">
                        {formatDate(order.delivery_date)}
                      </Typography>
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        No due date
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      onClick={(e) => {
                        setActionMenuAnchor(e.currentTarget)
                        setSelectedOrderId(order.id)
                        setSelectedOrder(order)
                      }}
                    >
                      <MoreVert />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        
        <TablePagination
          component="div"
          count={totalCount}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10))
            setPage(0)
          }}
          rowsPerPageOptions={[5, 10, 25, 50]}
        />
      </Card>

      </>
      )}
      {/* Action Menu */}
      <Menu
        anchorEl={actionMenuAnchor}
        open={Boolean(actionMenuAnchor)}
        onClose={() => setActionMenuAnchor(null)}
      >
        {/* View Details / Edit Order opened pages that do not exist (404); Print shows
            the full order. */}
        {selectedOrder && canInvoiceSalesOrder(selectedOrder) && (
          <MenuItem
            onClick={() => {
              setInvoiceTarget(selectedOrder)
              setActionMenuAnchor(null)
            }}
          >
            <ListItemIcon><ReceiptLong /></ListItemIcon>
            <ListItemText>Create invoice</ListItemText>
          </MenuItem>
        )}
        {selectedOrder?.invoice_id && invoiceNumbers[selectedOrder.invoice_id] && (
          <MenuItem
            onClick={() => {
              router.push(invoiceHref(invoiceNumbers[selectedOrder.invoice_id]))
              setActionMenuAnchor(null)
            }}
          >
            <ListItemIcon><ReceiptLong /></ListItemIcon>
            <ListItemText>View invoice {invoiceNumbers[selectedOrder.invoice_id]}</ListItemText>
          </MenuItem>
        )}
        <MenuItem
          onClick={() => {
            if (selectedOrderId) void handlePrintOrder(selectedOrderId)
            setActionMenuAnchor(null)
          }}
        >
          <ListItemIcon><Print /></ListItemIcon>
          <ListItemText>Print Order</ListItemText>
        </MenuItem>
        {/* Opens the seller's own email app addressed to the customer with the order
            summary. The console has no email-sending service, so nothing is sent from
            here; shown only when the customer has an email address. */}
        {selectedOrder?.customer?.email && (
          <MenuItem
            component="a"
            href={orderMailto(selectedOrder)}
            onClick={() => setActionMenuAnchor(null)}
          >
            <ListItemIcon><Email /></ListItemIcon>
            <ListItemText>Email customer</ListItemText>
          </MenuItem>
        )}
        <Divider />
        <MenuItem
          onClick={() => {
            setDeleteDialogOpen(true)
            setActionMenuAnchor(null)
          }}
          sx={{ color: 'error.main' }}
        >
          <ListItemIcon><Delete color="error" /></ListItemIcon>
          <ListItemText>Delete Order</ListItemText>
        </MenuItem>
      </Menu>

      <InvoiceSalesOrderDialog
        open={Boolean(invoiceTarget)}
        order={invoiceTarget ? { id: invoiceTarget.id, so_number: invoiceTarget.so_number } : null}
        onClose={() => setInvoiceTarget(null)}
        onInvoiced={() => fetchOrders()}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete Sales Order</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete order &quot;{selectedOrder?.so_number}&quot;? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleDeleteOrder} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Floating Action Button */}
      <Fab
        color="primary"
        sx={{ position: 'fixed', bottom: 16, right: 16 }}
        onClick={() => router.push('/erp/sales/orders/new')}
      >
        <Add />
      </Fab>
    </Box>
  )
}