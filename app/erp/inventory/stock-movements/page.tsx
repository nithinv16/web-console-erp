// @ts-nocheck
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
  MenuItem
} from '@mui/material'
import {
  Add,
  Search,
  Edit,
  Delete,
  Visibility,
  TrendingUp,
  TrendingDown,
  SwapHoriz,
  Inventory,
  FilterList
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from 'react-hot-toast'

interface StockMovement {
  id: string
  product_name: string
  product_code: string
  movement_type: 'in' | 'out' | 'transfer' | 'adjustment'
  quantity: number
  unit: string
  from_warehouse?: string
  to_warehouse?: string
  reference_number: string
  reference_type: 'purchase' | 'sale' | 'transfer' | 'adjustment' | 'return'
  date: string
  time: string
  user: string
  notes?: string
  cost_per_unit?: number
  total_value?: number
}



const getMovementTypeIcon = (type: string) => {
  switch (type) {
    case 'in': return <TrendingUp color="success" />
    case 'out': return <TrendingDown color="error" />
    case 'transfer': return <SwapHoriz color="info" />
    case 'adjustment': return <Edit color="warning" />
    default: return <Inventory />
  }
}

const getMovementTypeColor = (type: string) => {
  switch (type) {
    case 'in': return 'success'
    case 'out': return 'error'
    case 'transfer': return 'info'
    case 'adjustment': return 'warning'
    default: return 'default'
  }
}

const getReferenceTypeColor = (type: string) => {
  switch (type) {
    case 'purchase': return 'primary'
    case 'sale': return 'success'
    case 'transfer': return 'info'
    case 'adjustment': return 'warning'
    case 'return': return 'error'
    default: return 'default'
  }
}

export default function StockMovementsPage() {
  const { user } = useAuth()
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [movementTypeFilter, setMovementTypeFilter] = useState('')
  const [referenceTypeFilter, setReferenceTypeFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    if (user) fetchMovements()
  }, [user])

  const fetchMovements = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('stock_movements')
        .select('*')
        .order('date', { ascending: false })
      if (error) throw error
      setMovements(data || [])
    } catch (error: any) {
      console.error('Error fetching stock movements:', error)
      toast.error('Failed to load stock movements')
    } finally {
      setLoading(false)
    }
  }

  const filteredMovements = movements.filter(movement => {
    const matchesSearch = movement.product_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         movement.product_code.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         movement.reference_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         movement.user.toLowerCase().includes(searchTerm.toLowerCase())
    
    const matchesMovementType = !movementTypeFilter || movement.movement_type === movementTypeFilter
    const matchesReferenceType = !referenceTypeFilter || movement.reference_type === referenceTypeFilter
    
    return matchesSearch && matchesMovementType && matchesReferenceType
  })

  const handleCreateMovement = () => {
    router.push('/erp/inventory/stock-movements/new')
  }

  // Calculate summary statistics
  const totalInbound = movements.filter(m => m.movement_type === 'in').reduce((sum, m) => sum + m.quantity, 0)
  const totalOutbound = movements.filter(m => m.movement_type === 'out').reduce((sum, m) => sum + Math.abs(m.quantity), 0)
  const totalTransfers = movements.filter(m => m.movement_type === 'transfer').length
  const totalAdjustments = movements.filter(m => m.movement_type === 'adjustment').length

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          Stock Movements
        </Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={handleCreateMovement}
        >
          Add Movement
        </Button>
      </Box>

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'success.main', mx: 'auto', mb: 1 }}>
                <TrendingUp />
              </Avatar>
              <Typography variant="h4">{totalInbound}</Typography>
              <Typography variant="body2" color="textSecondary">
                Total Inbound
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'error.main', mx: 'auto', mb: 1 }}>
                <TrendingDown />
              </Avatar>
              <Typography variant="h4">{totalOutbound}</Typography>
              <Typography variant="body2" color="textSecondary">
                Total Outbound
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'info.main', mx: 'auto', mb: 1 }}>
                <SwapHoriz />
              </Avatar>
              <Typography variant="h4">{totalTransfers}</Typography>
              <Typography variant="body2" color="textSecondary">
                Total Transfers
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'warning.main', mx: 'auto', mb: 1 }}>
                <Edit />
              </Avatar>
              <Typography variant="h4">{totalAdjustments}</Typography>
              <Typography variant="body2" color="textSecondary">
                Total Adjustments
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
            placeholder="Search movements..."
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
            <InputLabel>Movement Type</InputLabel>
            <Select
              value={movementTypeFilter}
              label="Movement Type"
              onChange={(e) => setMovementTypeFilter(e.target.value)}
            >
              <MenuItem value="">All Types</MenuItem>
              <MenuItem value="in">Inbound</MenuItem>
              <MenuItem value="out">Outbound</MenuItem>
              <MenuItem value="transfer">Transfer</MenuItem>
              <MenuItem value="adjustment">Adjustment</MenuItem>
            </Select>
          </FormControl>
        </Grid>
        <Grid item xs={12} md={4}>
          <FormControl fullWidth>
            <InputLabel>Reference Type</InputLabel>
            <Select
              value={referenceTypeFilter}
              label="Reference Type"
              onChange={(e) => setReferenceTypeFilter(e.target.value)}
            >
              <MenuItem value="">All References</MenuItem>
              <MenuItem value="purchase">Purchase</MenuItem>
              <MenuItem value="sale">Sale</MenuItem>
              <MenuItem value="transfer">Transfer</MenuItem>
              <MenuItem value="adjustment">Adjustment</MenuItem>
              <MenuItem value="return">Return</MenuItem>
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
                  <TableCell>Product</TableCell>
                  <TableCell>Movement</TableCell>
                  <TableCell>Quantity</TableCell>
                  <TableCell>Warehouse</TableCell>
                  <TableCell>Reference</TableCell>
                  <TableCell>Date & Time</TableCell>
                  <TableCell>User</TableCell>
                  <TableCell>Value</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredMovements.map((movement) => (
                  <TableRow key={movement.id}>
                    <TableCell>
                      <Box>
                        <Typography variant="subtitle2">{movement.product_name}</Typography>
                        <Typography variant="caption" color="textSecondary">
                          {movement.product_code}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        {getMovementTypeIcon(movement.movement_type)}
                        <Chip
                          label={movement.movement_type.toUpperCase()}
                          color={getMovementTypeColor(movement.movement_type) as any}
                          size="small"
                        />
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Typography 
                        variant="body2" 
                        color={movement.quantity >= 0 ? 'success.main' : 'error.main'}
                        fontWeight="bold"
                      >
                        {movement.quantity >= 0 ? '+' : ''}{movement.quantity} {movement.unit}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Box>
                        {movement.from_warehouse && (
                          <Typography variant="caption" color="textSecondary">
                            From: {movement.from_warehouse}
                          </Typography>
                        )}
                        {movement.to_warehouse && (
                          <Typography variant="caption" color="textSecondary" display="block">
                            To: {movement.to_warehouse}
                          </Typography>
                        )}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Box>
                        <Typography variant="body2">{movement.reference_number}</Typography>
                        <Chip
                          label={movement.reference_type.toUpperCase()}
                          color={getReferenceTypeColor(movement.reference_type) as any}
                          size="small"
                          variant="outlined"
                        />
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Box>
                        <Typography variant="body2">{movement.date}</Typography>
                        <Typography variant="caption" color="textSecondary">
                          {movement.time}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>{movement.user}</TableCell>
                    <TableCell>
                      {movement.total_value && (
                        <Typography 
                          variant="body2" 
                          color={movement.total_value >= 0 ? 'success.main' : 'error.main'}
                          fontWeight="bold"
                        >
                          ₹{Math.abs(movement.total_value).toLocaleString()}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <IconButton size="small" title="View">
                        <Visibility />
                      </IconButton>
                      <IconButton size="small" title="Edit">
                        <Edit />
                      </IconButton>
                      <IconButton size="small" title="Delete">
                        <Delete />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {filteredMovements.length === 0 && (
            <Alert severity="info" sx={{ mt: 2 }}>
              No stock movements found matching your criteria.
            </Alert>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}