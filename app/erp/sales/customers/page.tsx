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
  Autocomplete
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
  CurrencyRupee,
  ShoppingCart,
  TrendingUp,
  Print,
  AccountCircle,
  Refresh,
  Storefront
} from '@mui/icons-material'
import { createClient } from '@/lib/supabase'
import { syncMarketplaceCustomers } from '@/lib/repositories/marketplace-customers'
import { isStructurallyValidGSTIN } from '@/lib/utils/gstin-validator'
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { UnifiedERPDataService } from '@/lib/services/erp/unified-erp-data'
import MobileTableWrapper from '@/components/common/MobileResponsive'
import { listCustomerGroups, setCustomerGroups } from '@/lib/repositories/price-lists'
import CustomerCreditPanel from '@/components/erp/CustomerCreditPanel'
import RecordCollectionDialog from '@/components/erp/RecordCollectionDialog'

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
  /** Customer groups (customers.tags): price lists can target a group. */
  tags: string[]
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
  const [allGroups, setAllGroups] = useState<string[]>([])
  const [groupDraft, setGroupDraft] = useState<string[]>([])
  const [groupSaving, setGroupSaving] = useState(false)
  const [groupError, setGroupError] = useState<string | null>(null)
  const [collectFor, setCollectFor] = useState<Customer | null>(null)
  const [creditKey, setCreditKey] = useState(0)

  const supabase = createClient()
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()

  useEffect(() => {
    if (!authLoading && user) {
      fetchCustomers()
    }
  }, [page, rowsPerPage, filters, user, authLoading])

  // One list for every channel: `customers` rows (seller-scoped). Marketplace buyers are
  // linked in on load (lib/repositories/marketplace-customers.ts), so shops that order
  // on the DukaaOn app, POS walk-ins saved with a phone, and customers added here all
  // appear once. A seller who does not use the marketplace sees only their own.
  const syncedRef = React.useRef(false)
  const fetchCustomers = async () => {
    if (!user?.id) {
      setError('Please login to view customers')
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      setError(null)
      const sellerId = user.id

      if (!syncedRef.current) {
        syncedRef.current = true
        await syncMarketplaceCustomers(supabase as any, sellerId)
      }

      let query = supabase
        .from('customers')
        .select('id, business_name, owner_name, phone_number, email, address, location_address, customer_type, status, retailer_profile_id, gst_number, tags, created_at', { count: 'exact' })
        .eq('seller_id', sellerId)
      if (filters.search) {
        const safeSearch = sanitizePostgRestFilterValue(filters.search)
        query = query.or(`business_name.ilike.%${safeSearch}%,owner_name.ilike.%${safeSearch}%,phone_number.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%,gst_number.ilike.%${safeSearch}%`)
      }
      if (filters.role) query = query.eq('customer_type', filters.role)

      const { data: rows, error: rowsError, count } = await query
        .order('business_name', { ascending: true })
        .range(page * rowsPerPage, (page + 1) * rowsPerPage - 1)
      if (rowsError) throw rowsError
      setTotalCount(count || 0)

      const ids = (rows || []).map((r: any) => r.id)
      const profileIds = (rows || []).map((r: any) => r.retailer_profile_id).filter(Boolean)

      // Activity from both channels: ERP/POS invoices by customer_id, marketplace
      // orders by the linked buyer profile. Cancelled/rejected orders and credit notes
      // are not money spent.
      const [invRes, ordRes] = await Promise.all([
        ids.length
          ? supabase.from('invoices').select('customer_id, total_amount, status, invoice_date, reverses_invoice_id').eq('seller_id', sellerId).eq('invoice_type', 'sales').in('customer_id', ids)
          : Promise.resolve({ data: [] as any[] }),
        profileIds.length
          ? supabase.from('orders').select('user_id, retailer_id, total_amount, status, created_at').eq('seller_id', sellerId).in('user_id', profileIds)
          : Promise.resolve({ data: [] as any[] }),
      ])
      const stats = new Map<string, { total_orders: number; total_spent: number; last_order_date?: string }>()
      const bump = (key: string, amount: number, date?: string) => {
        const st = stats.get(key) || { total_orders: 0, total_spent: 0, last_order_date: undefined }
        st.total_orders += 1
        st.total_spent += amount
        if (date && (!st.last_order_date || date > st.last_order_date)) st.last_order_date = date
        stats.set(key, st)
      }
      const customerByProfile = new Map((rows || []).filter((r: any) => r.retailer_profile_id).map((r: any) => [r.retailer_profile_id, r.id]))
      for (const inv of (invRes as any).data || []) {
        if (inv.status === 'cancelled' || inv.status === 'draft') continue
        // Credit notes carry a negative total_amount.
        const signed = Number(inv.total_amount) || 0
        if (inv.reverses_invoice_id) {
          const st = stats.get(inv.customer_id)
          if (st) st.total_spent += signed
          continue
        }
        bump(inv.customer_id, signed, inv.invoice_date)
      }
      for (const o of (ordRes as any).data || []) {
        const cid = customerByProfile.get(o.user_id)
        if (!cid) continue
        const spent = ['cancelled', 'rejected'].includes(String(o.status)) ? 0 : Number(o.total_amount) || 0
        bump(cid, spent, o.created_at)
      }

      setCustomers((rows || []).map((r: any) => {
        const st = stats.get(r.id) || { total_orders: 0, total_spent: 0, last_order_date: undefined }
        const addr = r.address && typeof r.address === 'object'
          ? [r.address.street, r.address.city, r.address.state, r.address.pincode].filter(Boolean).join(', ')
          : (typeof r.address === 'string' ? r.address : '')
        return {
          id: r.id,
          phone_number: r.phone_number,
          email: r.email || undefined,
          business_name: r.business_name,
          owner_name: r.owner_name || undefined,
          shop_name: undefined,
          address: addr || r.location_address || undefined,
          role: r.customer_type || 'manual',
          status: r.status,
          created_at: r.created_at,
          total_orders: st.total_orders,
          total_spent: st.total_spent,
          last_order_date: st.last_order_date,
          tags: Array.isArray(r.tags) ? r.tags : [],
        }
      }))
    } catch (err) {
      console.error('Error fetching customers:', err)
      setError('Failed to load customers')
    } finally {
      setLoading(false)
    }
  }

  // Add a direct (non-marketplace) customer: walk-in shops, institutional buyers, etc.
  const emptyDraft = { business_name: '', owner_name: '', phone_number: '', email: '', gst_number: '', street: '', city: '', state: '' }
  const [addOpen, setAddOpen] = useState(false)
  const [draft, setDraft] = useState(emptyDraft)
  const [saving, setSaving] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const draftGstinError = draft.gst_number.trim() && !isStructurallyValidGSTIN(draft.gst_number.trim().toUpperCase()) ? 'Not a valid GSTIN' : null
  const saveCustomer = async () => {
    if (!user?.id || !draft.business_name.trim() || !draft.phone_number.trim() || draftGstinError) return
    setSaving(true)
    setAddError(null)
    try {
      const gst = draft.gst_number.trim().toUpperCase()
      const { error: upsertError } = await supabase.rpc('erp_upsert_customer', {
        p_seller_id: user.id,
        p_customer_id: crypto.randomUUID(),
        p_business_name: draft.business_name.trim(),
        p_phone_number: draft.phone_number.trim(),
        p_owner_name: draft.owner_name.trim() || null,
        p_email: draft.email.trim() || null,
        p_gst_number: gst || null,
        p_address: { street: draft.street.trim() || null, city: draft.city.trim() || null, state: draft.state.trim() || null },
        p_customer_type: 'manual',
        p_request_id: crypto.randomUUID(),
      } as any)
      if (upsertError) throw upsertError
      setAddOpen(false)
      setDraft(emptyDraft)
      fetchCustomers()
    } catch (e: any) {
      setAddError(e?.message || 'Could not save the customer')
    } finally {
      setSaving(false)
    }
  }

  const handleViewCustomer = (customer: Customer) => {
    setSelectedCustomer(customer)
    setGroupDraft(customer.tags)
    setGroupError(null)
    if (user?.id) listCustomerGroups(user.id).then(setAllGroups).catch(() => setAllGroups([]))
    setViewDialogOpen(true)
    setActionMenuAnchor(null)
  }

  const saveGroups = async () => {
    if (!user?.id || !selectedCustomer) return
    setGroupSaving(true)
    setGroupError(null)
    try {
      const tags = await setCustomerGroups(user.id, selectedCustomer.id, groupDraft)
      setSelectedCustomer({ ...selectedCustomer, tags })
      setGroupDraft(tags)
      setCustomers((cs) => cs.map((c) => (c.id === selectedCustomer.id ? { ...c, tags } : c)))
    } catch (e: any) {
      setGroupError(e?.message || 'Could not save the groups')
    } finally {
      setGroupSaving(false)
    }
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
            Shops from the DukaaOn app and your direct customers • {totalCount} customers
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
          <Button variant="contained" onClick={() => { setDraft(emptyDraft); setAddError(null); setAddOpen(true) }}>
            Add Customer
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
                placeholder="Search by name, phone, email or GSTIN..."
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
                  <MenuItem value="">All customers</MenuItem>
                  <MenuItem value="retailer">From the DukaaOn app</MenuItem>
                  <MenuItem value="manual">Direct customers</MenuItem>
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
                            {customer.tags.length > 0 && (
                              <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
                                {customer.tags.map((t) => <Chip key={t} label={t} size="small" variant="outlined" />)}
                              </Box>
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
                          label={customer.role === 'retailer' ? 'DukaaOn app' : 'Direct'}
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
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                  Groups (price lists can give a group its own rates, e.g. an area)
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                  <Autocomplete
                    multiple
                    freeSolo
                    fullWidth
                    size="small"
                    options={allGroups}
                    value={groupDraft}
                    onChange={(_, v) => setGroupDraft(Array.from(new Set(v.map((g) => String(g).trim()).filter(Boolean))))}
                    renderInput={(params) => <TextField {...params} placeholder="Type a group and press Enter" />}
                  />
                  <Button
                    variant="outlined"
                    disabled={groupSaving || JSON.stringify(groupDraft) === JSON.stringify(selectedCustomer.tags)}
                    onClick={saveGroups}
                  >
                    {groupSaving ? 'Saving…' : 'Save groups'}
                  </Button>
                </Box>
                {groupError && <Alert severity="error" sx={{ mt: 1 }}>{groupError}</Alert>}
              </Grid>

              <Grid item xs={12}>
                <Divider sx={{ my: 1 }} />
                <Typography variant="h6" sx={{ mb: 1 }}>Credit</Typography>
                {user?.id && (
                  <CustomerCreditPanel key={`${selectedCustomer.id}:${creditKey}`} sellerId={user.id} customerId={selectedCustomer.id}
                    onCollect={() => setCollectFor(selectedCustomer)} />
                )}
              </Grid>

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
      <RecordCollectionDialog
        open={!!collectFor}
        customerId={collectFor?.id}
        customerName={collectFor ? getCustomerName(collectFor) : null}
        onClose={() => setCollectFor(null)}
        onSaved={() => setCreditKey((k) => k + 1)}
      />
      <Dialog open={addOpen} onClose={() => !saving && setAddOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add customer</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12}><TextField label="Business name" required fullWidth value={draft.business_name} onChange={(e) => setDraft({ ...draft, business_name: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6}><TextField label="Phone" required fullWidth value={draft.phone_number} onChange={(e) => setDraft({ ...draft, phone_number: e.target.value })} helperText="Used to match the same shop across POS and invoices" /></Grid>
            <Grid item xs={12} sm={6}><TextField label="Owner name" fullWidth value={draft.owner_name} onChange={(e) => setDraft({ ...draft, owner_name: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6}><TextField label="GSTIN (for B2B invoices)" fullWidth value={draft.gst_number} onChange={(e) => setDraft({ ...draft, gst_number: e.target.value })} inputProps={{ maxLength: 15, style: { textTransform: 'uppercase' } }} error={!!draftGstinError} helperText={draftGstinError || ' '} /></Grid>
            <Grid item xs={12} sm={6}><TextField label="Email" type="email" fullWidth value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></Grid>
            <Grid item xs={12}><TextField label="Address" fullWidth value={draft.street} onChange={(e) => setDraft({ ...draft, street: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6}><TextField label="City" fullWidth value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} /></Grid>
            <Grid item xs={12} sm={6}><TextField label="State" fullWidth value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value })} /></Grid>
          </Grid>
          {addError && <Alert severity="error" sx={{ mt: 2 }}>{addError}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={saveCustomer} disabled={saving || !draft.business_name.trim() || !draft.phone_number.trim() || !!draftGstinError}>
            {saving ? 'Saving…' : 'Add customer'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
