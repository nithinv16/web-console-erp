'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Typography,
  Button,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  TextField,
  InputAdornment,
  Grid,
  Alert,
  Avatar,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Rating
} from '@mui/material'
import {
  Add,
  Search,
  Edit,
  Delete,
  Business,
  Phone,
  Email,
  LocationOn,
  Star,
  TrendingUp
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from 'react-hot-toast'
import { getStateName, isStructurallyValidGSTIN } from '@/lib/utils/gstin-validator'
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material'

interface Supplier {
  id: string
  name: string
  code: string
  contact_person: string
  email: string
  phone: string
  address: string
  city: string
  state: string
  pincode: string
  country: string
  category: string
  status: 'active' | 'inactive' | 'blacklisted'
  rating: number
  total_orders: number
  total_value: number
  payment_terms: string
  tax_id: string
  registration_date: string
  last_order_date?: string
}



const getStatusColor = (status: string) => {
  switch (status) {
    case 'active': return 'success'
    case 'inactive': return 'warning'
    case 'blacklisted': return 'error'
    default: return 'default'
  }
}

const getCategoryColor = (category: string) => {
  switch (category) {
    case 'Electronics': return 'primary'
    case 'Office Supplies': return 'info'
    case 'Machinery': return 'warning'
    case 'Stationery': return 'success'
    default: return 'default'
  }
}

export default function SuppliersPage() {
  const { user } = useAuth()
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    if (user) fetchSuppliers()
  }, [user])

  const fetchSuppliers = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('suppliers')
        .select('*')
        .eq('seller_id', user!.id)
        .order('name', { ascending: true })
      if (error) throw error
      // The deployed table has supplier_code and a JSONB address, not code/city/state/
      // category/rating columns. Map to the shape this page renders; unmapped, the
      // search filter threw on supplier.code.toLowerCase() as soon as one supplier existed.
      setSuppliers(
        (data || []).map((row: any) => {
          const addr = row.address && typeof row.address === 'object' ? row.address : {}
          return {
            id: row.id,
            name: row.name || '',
            code: row.supplier_code || '',
            contact_person: row.contact_person || '',
            email: row.email || '',
            phone: row.phone || '',
            address: addr.street || (typeof row.address === 'string' ? row.address : ''),
            city: addr.city || '',
            state: addr.state || '',
            pincode: addr.pincode || '',
            country: addr.country || 'India',
            category: addr.category || 'General',
            status: row.status || 'active',
            rating: 0,
            total_orders: 0,
            total_value: 0,
            payment_terms: row.payment_terms || '',
            tax_id: row.gst_number || '',
            registration_date: row.created_at,
          } as Supplier
        })
      )
    } catch (error: any) {
      console.error('Error fetching suppliers:', error)
      toast.error('Failed to load suppliers')
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this supplier?')) return
    try {
      const { error } = await supabase.from('suppliers').delete().eq('id', id).eq('seller_id', user!.id)
      if (error) throw error
      toast.success('Supplier deleted')
      fetchSuppliers()
    } catch (error: any) {
      toast.error('Failed to delete supplier')
    }
  }

  const filteredSuppliers = suppliers.filter(supplier => {
    const matchesSearch = supplier.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         supplier.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         supplier.contact_person.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         supplier.city.toLowerCase().includes(searchTerm.toLowerCase())
    
    const matchesStatus = !statusFilter || supplier.status === statusFilter
    const matchesCategory = !categoryFilter || supplier.category === categoryFilter
    
    return matchesSearch && matchesStatus && matchesCategory
  })

  // There is no /erp/purchase/suppliers/new page (it 404'd); create in a dialog.
  const emptyDraft = { name: '', contact_person: '', phone: '', email: '', gst_number: '', city: '', state: '', payment_terms: '' }
  const [createOpen, setCreateOpen] = useState(false)
  const [draft, setDraft] = useState(emptyDraft)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const handleCreateSupplier = () => {
    setEditingId(null)
    setDraft(emptyDraft)
    setCreateOpen(true)
  }
  const handleEditSupplier = (supplier: Supplier) => {
    setEditingId(supplier.id)
    setDraft({
      name: supplier.name,
      contact_person: supplier.contact_person,
      phone: supplier.phone,
      email: supplier.email,
      gst_number: supplier.tax_id,
      city: supplier.city,
      state: supplier.state,
      payment_terms: supplier.payment_terms,
    })
    setCreateOpen(true)
  }
  const gstinError = (() => {
    const g = draft.gst_number.trim().toUpperCase()
    if (!g) return null
    if (!isStructurallyValidGSTIN(g)) return 'Not a valid GSTIN'
    return null
  })()
  const saveSupplier = async () => {
    if (!user || !draft.name.trim() || gstinError) return
    setSaving(true)
    try {
      const gst = draft.gst_number.trim().toUpperCase()
      const values = {
        name: draft.name.trim(),
        contact_person: draft.contact_person.trim() || null,
        phone: draft.phone.trim() || null,
        email: draft.email.trim() || null,
        gst_number: gst || null,
        pan_number: gst ? gst.substring(2, 12) : null,
        payment_terms: draft.payment_terms.trim() || null,
        address: { city: draft.city.trim() || null, state: draft.state.trim() || (gst ? getStateName(gst) : null) },
      }
      const { error } = editingId
        ? await supabase.from('suppliers').update({ ...values, updated_at: new Date().toISOString() }).eq('id', editingId).eq('seller_id', user.id)
        : await supabase.from('suppliers').insert({ ...values, seller_id: user.id, status: 'active' })
      if (error) throw error
      toast.success(editingId ? 'Supplier updated' : 'Supplier added')
      setCreateOpen(false)
      fetchSuppliers()
    } catch (e: any) {
      toast.error(e?.message || 'Could not add the supplier')
    } finally {
      setSaving(false)
    }
  }

  // Calculate summary statistics
  const totalSuppliers = suppliers.length
  const activeSuppliers = suppliers.filter(s => s.status === 'active').length
  const totalValue = suppliers.reduce((sum, s) => sum + s.total_value, 0)
  // suppliers has no rating column; average only the rows that carry one, and show a
  // dash rather than NaN when there are none.
  const rated = suppliers.filter((s) => Number.isFinite(Number(s.rating)) && Number(s.rating) > 0)
  const avgRating = rated.length ? rated.reduce((sum, s) => sum + Number(s.rating), 0) / rated.length : null

  const categories = Array.from(new Set(suppliers.map(s => s.category)))

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          Suppliers
        </Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={handleCreateSupplier}
        >
          Add Supplier
        </Button>
      </Box>

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'primary.main', mx: 'auto', mb: 1 }}>
                <Business />
              </Avatar>
              <Typography variant="h4">{totalSuppliers}</Typography>
              <Typography variant="body2" color="textSecondary">
                Total Suppliers
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'success.main', mx: 'auto', mb: 1 }}>
                <TrendingUp />
              </Avatar>
              <Typography variant="h4">{activeSuppliers}</Typography>
              <Typography variant="body2" color="textSecondary">
                Active Suppliers
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'info.main', mx: 'auto', mb: 1 }}>
                <LocationOn />
              </Avatar>
              <Typography variant="h4">₹{Number(totalValue || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Typography>
              <Typography variant="body2" color="textSecondary">
                Total Business Value
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'warning.main', mx: 'auto', mb: 1 }}>
                <Star />
              </Avatar>
              <Typography variant="h4">{avgRating === null ? '—' : avgRating.toFixed(1)}</Typography>
              <Typography variant="body2" color="textSecondary">
                Average Rating
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Filters */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={4}>
          <TextField
            fullWidth
            placeholder="Search suppliers..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search />
                </InputAdornment>
              ),
            }}
          />
        </Grid>
        <Grid item xs={12} md={4}>
          <FormControl fullWidth>
            <InputLabel>Status</InputLabel>
            <Select
              value={statusFilter}
              label="Status"
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <MenuItem value="">All Status</MenuItem>
              <MenuItem value="active">Active</MenuItem>
              <MenuItem value="inactive">Inactive</MenuItem>
              <MenuItem value="blacklisted">Blacklisted</MenuItem>
            </Select>
          </FormControl>
        </Grid>
        <Grid item xs={12} md={4}>
          <FormControl fullWidth>
            <InputLabel>Category</InputLabel>
            <Select
              value={categoryFilter}
              label="Category"
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <MenuItem value="">All Categories</MenuItem>
              {categories.map(category => (
                <MenuItem key={category} value={category}>{category}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Supplier</TableCell>
                  <TableCell>Contact</TableCell>
                  <TableCell>Location</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Rating</TableCell>
                  <TableCell>Orders</TableCell>
                  <TableCell>Total Value</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredSuppliers.map((supplier) => (
                  <TableRow key={supplier.id}>
                    <TableCell>
                      <Box>
                        <Typography variant="subtitle2" fontWeight="bold">
                          {supplier.name}
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          {supplier.code}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Box>
                        <Typography variant="body2">{supplier.contact_person}</Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                          <Phone sx={{ fontSize: 14 }} color="action" />
                          <Typography variant="caption">{supplier.phone}</Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <Email sx={{ fontSize: 14 }} color="action" />
                          <Typography variant="caption">{supplier.email}</Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Box>
                        <Typography variant="body2">{supplier.city}, {supplier.state}</Typography>
                        <Typography variant="caption" color="textSecondary">
                          {supplier.pincode}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={supplier.category}
                        color={getCategoryColor(supplier.category) as any}
                        size="small"
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Rating value={supplier.rating} readOnly size="small" precision={0.1} />
                        <Typography variant="caption">({supplier.rating})</Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{supplier.total_orders}</Typography>
                      {supplier.last_order_date && (
                        <Typography variant="caption" color="textSecondary" display="block">
                          Last: {supplier.last_order_date}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight="bold">
                        ₹{supplier.total_value.toLocaleString()}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={supplier.status.toUpperCase()}
                        color={getStatusColor(supplier.status) as any}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      {/* These buttons had no onClick at all. View had nothing to show beyond
                          the row, so it is gone; Edit reuses the add dialog. */}
                      <IconButton size="small" title="Edit" onClick={() => handleEditSupplier(supplier)}>
                        <Edit />
                      </IconButton>
                      <Button size="small" onClick={() => router.push(`/erp/purchase/claims?supplier=${supplier.id}`)}>Claims</Button>
                      <IconButton size="small" title="Delete" onClick={() => handleDelete(supplier.id)}>
                        <Delete />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {filteredSuppliers.length === 0 && (
            <Alert severity="info" sx={{ mt: 2 }}>
              No suppliers found matching your criteria.
            </Alert>
          )}
        </CardContent>
      </Card>
      <Dialog open={createOpen} onClose={() => !saving && setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit supplier' : 'Add supplier'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Supplier name" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} fullWidth />
            <TextField label="Contact person" value={draft.contact_person} onChange={(e) => setDraft({ ...draft, contact_person: e.target.value })} fullWidth />
            <Stack direction="row" spacing={2}>
              <TextField label="Phone" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} fullWidth />
              <TextField label="Email" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} fullWidth />
            </Stack>
            <TextField
              label="GSTIN"
              value={draft.gst_number}
              onChange={(e) => setDraft({ ...draft, gst_number: e.target.value })}
              inputProps={{ maxLength: 15, style: { textTransform: 'uppercase' } }}
              error={!!gstinError}
              helperText={gstinError || 'Needed to claim input tax credit on purchases'}
              fullWidth
            />
            <Stack direction="row" spacing={2}>
              <TextField label="City" value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} fullWidth />
              <TextField label="State" value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value })} fullWidth />
            </Stack>
            <TextField label="Payment terms" placeholder="e.g. Net 30" value={draft.payment_terms} onChange={(e) => setDraft({ ...draft, payment_terms: e.target.value })} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={saveSupplier} disabled={saving || !draft.name.trim() || !!gstinError}>
            {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add supplier'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}