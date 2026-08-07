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
  Tooltip
} from '@mui/material'
import {
  Add,
  Search,
  FilterList,
  Edit,
  Delete,
  Visibility,
  MoreVert,
  Person,
  Email,
  Phone,
  Business,
  LocationOn,
  AttachMoney,
  ShoppingCart,
  TrendingUp,
  Print,
  Download,
  AccountCircle,
  Refresh,
  Storefront
} from '@mui/icons-material'
import { createClient } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { UnifiedERPDataService } from '@/lib/services/erp/unified-erp-data'
import MobileTableWrapper from '@/components/common/MobileResponsive'

// Customer interface - using real data from profiles who've placed orders
interface Customer {
  id: string
  phone_number: string
  email?: string
  business_name?: string
  owner_name?: string
  shop_name?: string
  address?: string
  role: string
  status?: string
  created_at: string
  // Order stats
  total_orders: number
  total_spent: number
  last_order_date?: string
}

interface CustomerFilters {
  search: string
  role: string
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [totalCount, setTotalCount] = useState(0)
  const [filters, setFilters] = useState<CustomerFilters>({
    search: '',
    role: ''
  })
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [actionMenuAnchor, setActionMenuAnchor] = useState<null | HTMLElement>(null)
  const [viewDialogOpen, setViewDialogOpen] = useState(false)

  const supabase = createClient()
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()

  useEffect(() => {
    if (!authLoading && user) {
      fetchCustomers()
    }
  }, [page, rowsPerPage, filters, user, authLoading])

  const fetchCustomers = async () => {
    if (!user?.id) {
      setError('Please login to view customers')
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      setError(null)

      // Get unique retailer IDs from orders for this seller
      const { data: ordersData } = await supabase
        .from('orders')
        .select('retailer_id, total_amount, created_at')
        .eq('seller_id', user.id)
        .order('created_at', { ascending: false })

      if (!ordersData || ordersData.length === 0) {
        setCustomers([])
        setTotalCount(0)
        setLoading(false)
        return
      }

      // Aggregate order stats by retailer
      const retailerStats = new Map<string, {
        total_orders: number,
        total_spent: number,
        last_order_date: string
      }>()

      ordersData.forEach(order => {
        const existing = retailerStats.get(order.retailer_id)
        if (existing) {
          existing.total_orders++
          existing.total_spent += order.total_amount || 0
        } else {
          retailerStats.set(order.retailer_id, {
            total_orders: 1,
            total_spent: order.total_amount || 0,
            last_order_date: order.created_at
          })
        }
      })

      const uniqueRetailerIds = Array.from(retailerStats.keys())

      // Fetch profiles for these retailers
      let query = supabase
        .from('profiles')
        .select('*', { count: 'exact' })
        .in('id', uniqueRetailerIds)

      // Apply search filter
      if (filters.search) {
        query = query.or(`phone_number.ilike.%${filters.search}%,business_name.ilike.%${filters.search}%,email.ilike.%${filters.search}%`)
      }

      // Apply role filter
      if (filters.role) {
        query = query.eq('role', filters.role)
      }

      const { data: profiles, error: profilesError, count } = await query
        .order('created_at', { ascending: false })
        .range(page * rowsPerPage, (page + 1) * rowsPerPage - 1)

      if (profilesError) throw profilesError

      setTotalCount(count || 0)

      // Map profiles to customers with order stats
      const customersWithStats: Customer[] = (profiles || []).map(profile => {
        const stats = retailerStats.get(profile.id) || {
          total_orders: 0,
          total_spent: 0,
          last_order_date: undefined
        }

        return {
          id: profile.id,
          phone_number: profile.phone_number,
          email: profile.email || undefined,
          business_name: profile.business_name || profile.business_details?.shopName,
          owner_name: profile.business_details?.ownerName,
          shop_name: profile.business_details?.shopName,
          address: profile.business_details?.address || profile.location_address,
          role: profile.role,
          status: profile.status,
          created_at: profile.created_at || new Date().toISOString(),
          total_orders: stats.total_orders,
          total_spent: stats.total_spent,
          last_order_date: stats.last_order_date
        }
      })

      setCustomers(customersWithStats)

    } catch (err) {
      console.error('Error fetching customers:', err)
      setError('Failed to load customers')
    } finally {
      setLoading(false)
    }
  }

  const handleViewCustomer = (customer: Customer) => {
    setSelectedCustomer(customer)
    setViewDialogOpen(true)
    setActionMenuAnchor(null)
  }

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, customer: Customer) => {
    setActionMenuAnchor(event.currentTarget)
    setSelectedCustomer(customer)
  }

  const handleMenuClose = () => {
    setActionMenuAnchor(null)
    setSelectedCustomer(null)
  }

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'retailer': return 'primary'
      case 'wholesaler': return 'secondary'
      case 'manufacturer': return 'info'
      default: return 'default'
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount)
  }

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Never'
    return new Date(dateString).toLocaleDateString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  const getCustomerName = (customer: Customer) => {
    if (customer.business_name) return customer.business_name
    if (customer.owner_name) return customer.owner_name
    if (customer.shop_name) return customer.shop_name
    return customer.phone_number
  }

  if (loading && customers.length === 0) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography variant="h4" gutterBottom>Customers</Typography>
        <LinearProgress />
        <Typography sx={{ mt: 2 }}>Loading customers...</Typography>
      </Box>
    )
  }

  return (
    <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 } }}>
      {/* Header */}
      <Box sx={{
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        justifyContent: 'space-between',
        alignItems: { xs: 'stretch', sm: 'center' },
        gap: 2,
        mb: 3
      }}>
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: '1.5rem', md: '2.125rem' } }} gutterBottom>
            Customers
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Retailers who have placed orders with you • {totalCount} customers
          </Typography>
        </Box>
        <Box sx={{
          display: 'flex',
          gap: 1,
          flexDirection: { xs: 'column', sm: 'row' },
          '& > *': { flex: { xs: 1, sm: 'none' } }
        }}>
          <Button
            variant="outlined"
            startIcon={<Refresh />}
            onClick={fetchCustomers}
          >
            Refresh
          </Button>
          <Button
            variant="outlined"
            startIcon={<Download />}
            onClick={() => {/* TODO: Implement export */ }}
          >
            Export
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                placeholder="Search by name, phone, or email..."
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search />
                    </InputAdornment>
                  )
                }}
                size="small"
              />
            </Grid>
            <Grid item xs={12} md={4}>
              <FormControl fullWidth size="small">
                <InputLabel>Customer Type</InputLabel>
                <Select
                  value={filters.role}
                  label="Customer Type"
                  onChange={(e) => setFilters({ ...filters, role: e.target.value })}
                >
                  <MenuItem value="">All Types</MenuItem>
                  <MenuItem value="retailer">Retailers</MenuItem>
                  <MenuItem value="wholesaler">Wholesalers</MenuItem>
                  <MenuItem value="manufacturer">Manufacturers</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <Button
                variant="outlined"
                startIcon={<FilterList />}
                onClick={() => setFilters({ search: '', role: '' })}
                fullWidth
                size="small"
              >
                Clear
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Customers Table */}
      <Card>
        <MobileTableWrapper minWidth={700}>
          <TableContainer>
            {loading && <LinearProgress />}
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Customer</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Contact</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Type</TableCell>
                  <TableCell>Orders</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Total Spent</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Last Order</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {customers.length === 0 && !loading ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                      <Storefront sx={{ fontSize: 48, color: 'text.secondary', mb: 2 }} />
                      <Typography variant="h6" color="text.secondary">
                        No customers yet
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Customers who place orders will appear here
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  customers.map((customer) => (
                    <TableRow key={customer.id} hover>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Avatar sx={{ bgcolor: 'primary.main', width: 40, height: 40 }}>
                            {getCustomerName(customer).charAt(0).toUpperCase()}
                          </Avatar>
                          <Box>
                            <Typography variant="body2" fontWeight="medium">
                              {getCustomerName(customer)}
                            </Typography>
                            {customer.owner_name && customer.business_name && (
                              <Typography variant="caption" color="text.secondary">
                                {customer.owner_name}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Box>
                          <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Phone fontSize="small" color="action" />
                            {customer.phone_number}
                          </Typography>
                          {customer.email && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <Email fontSize="small" />
                              {customer.email}
                            </Typography>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={customer.role}
                          size="small"
                          color={getRoleColor(customer.role) as any}
                          sx={{ textTransform: 'capitalize' }}
                        />
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <ShoppingCart fontSize="small" color="action" />
                          <Typography variant="body2" fontWeight="medium">
                            {customer.total_orders}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium" color="success.main">
                          {formatCurrency(customer.total_spent)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {formatDate(customer.last_order_date)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          size="small"
                          onClick={(e) => handleMenuOpen(e, customer)}
                        >
                          <MoreVert />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </MobileTableWrapper>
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
          rowsPerPageOptions={[10, 25, 50, 100]}
          sx={{
            '.MuiTablePagination-selectLabel, .MuiTablePagination-displayedRows': {
              fontSize: { xs: '0.75rem', sm: '0.875rem' }
            }
          }}
        />
      </Card>

      {/* Action Menu */}
      <Menu
        anchorEl={actionMenuAnchor}
        open={Boolean(actionMenuAnchor)}
        onClose={handleMenuClose}
      >
        <MenuItem onClick={() => selectedCustomer && handleViewCustomer(selectedCustomer)}>
          <ListItemIcon>
            <Visibility fontSize="small" />
          </ListItemIcon>
          <ListItemText>View Details</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => {
          if (selectedCustomer) {
            router.push(`/erp/sales/orders?customer=${selectedCustomer.id}`)
          }
          handleMenuClose()
        }}>
          <ListItemIcon>
            <ShoppingCart fontSize="small" />
          </ListItemIcon>
          <ListItemText>View Orders</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => {
          if (selectedCustomer) {
            window.location.href = `tel:${selectedCustomer.phone_number}`
          }
          handleMenuClose()
        }}>
          <ListItemIcon>
            <Phone fontSize="small" />
          </ListItemIcon>
          <ListItemText>Call Customer</ListItemText>
        </MenuItem>
      </Menu>

      {/* View Customer Dialog */}
      <Dialog
        open={viewDialogOpen}
        onClose={() => setViewDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <AccountCircle />
            Customer Details
          </Box>
        </DialogTitle>
        <DialogContent>
          {selectedCustomer && (
            <Grid container spacing={3} sx={{ mt: 1 }}>
              <Grid item xs={12}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
                  <Avatar sx={{ width: 64, height: 64, bgcolor: 'primary.main', fontSize: 28 }}>
                    {getCustomerName(selectedCustomer).charAt(0).toUpperCase()}
                  </Avatar>
                  <Box>
                    <Typography variant="h5">{getCustomerName(selectedCustomer)}</Typography>
                    <Chip
                      label={selectedCustomer.role}
                      size="small"
                      color={getRoleColor(selectedCustomer.role) as any}
                      sx={{ textTransform: 'capitalize', mt: 0.5 }}
                    />
                  </Box>
                </Box>
              </Grid>

              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" color="text.secondary">
                  Phone Number
                </Typography>
                <Typography variant="body1">{selectedCustomer.phone_number}</Typography>
              </Grid>

              {selectedCustomer.email && (
                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Email
                  </Typography>
                  <Typography variant="body1">{selectedCustomer.email}</Typography>
                </Grid>
              )}

              {selectedCustomer.owner_name && (
                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Owner Name
                  </Typography>
                  <Typography variant="body1">{selectedCustomer.owner_name}</Typography>
                </Grid>
              )}

              {selectedCustomer.address && (
                <Grid item xs={12}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Address
                  </Typography>
                  <Typography variant="body1">{selectedCustomer.address}</Typography>
                </Grid>
              )}

              <Grid item xs={12}>
                <Divider sx={{ my: 1 }} />
                <Typography variant="h6" sx={{ mb: 2 }}>Order Statistics</Typography>
              </Grid>

              <Grid item xs={12} md={4}>
                <Card variant="outlined">
                  <CardContent sx={{ textAlign: 'center' }}>
                    <Typography variant="h4" color="primary.main">
                      {selectedCustomer.total_orders}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Total Orders
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} md={4}>
                <Card variant="outlined">
                  <CardContent sx={{ textAlign: 'center' }}>
                    <Typography variant="h4" color="success.main">
                      {formatCurrency(selectedCustomer.total_spent)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Total Spent
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} md={4}>
                <Card variant="outlined">
                  <CardContent sx={{ textAlign: 'center' }}>
                    <Typography variant="h6">
                      {formatDate(selectedCustomer.last_order_date)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Last Order
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewDialogOpen(false)}>Close</Button>
          {selectedCustomer && (
            <Button
              variant="contained"
              onClick={() => {
                setViewDialogOpen(false)
                router.push(`/erp/sales/orders?customer=${selectedCustomer.id}`)
              }}
            >
              View Orders
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  )
}
