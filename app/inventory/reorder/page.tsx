// @ts-nocheck
'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  Tooltip,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  Stack,
  Alert,
  AlertTitle,
  Checkbox,
} from '@mui/material'
import {
  ShoppingCart as ShoppingCartIcon,
  Refresh as RefreshIcon,
  Download as DownloadIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { ReorderService, ReorderItem } from '@/lib/services/reorder'
import { warehouseService } from '@/lib/services/warehouse'
import { createClient } from '@/lib/supabase'
import { formatCurrency, formatDate } from '@/lib/utils/formatting'
import toast from 'react-hot-toast'
import ReorderAlerts from '@/components/inventory/ReorderAlerts'

export default function ReorderManagementPage() {
  const { user } = useAuth()
  const [reorderItems, setReorderItems] = useState<ReorderItem[]>([])
  const [warehouses, setWarehouses] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>('')
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set())
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [requisitionData, setRequisitionData] = useState<{
    product_id: string
    warehouse_id: string
    quantity: number
    estimated_cost: number
    priority: 'low' | 'medium' | 'high' | 'urgent'
    notes: string
  } | null>(null)

  const supabase = createClient()
  const reorderService = new ReorderService(supabase)

  useEffect(() => {
    if (user?.company_id) {
      loadData()
    }
  }, [user?.company_id, selectedWarehouse])

  const loadData = async () => {
    if (!user?.company_id) return
    
    try {
      setLoading(true)

      // Load warehouses
      const warehouseData = await warehouseService.getActiveByCompany(user.company_id)
      setWarehouses(warehouseData)

      // Load reorder items
      const items = await reorderService.getReorderItems(user.company_id, {
        warehouse_id: selectedWarehouse || undefined,
      })
      setReorderItems(items)
    } catch (error: any) {
      toast.error(error.message || 'Failed to load reorder data')
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    await loadData()
    toast.success('Data refreshed')
  }

  const handleSelectItem = (productId: string, warehouseId: string) => {
    const key = `${productId}-${warehouseId}`
    const newSelected = new Set(selectedItems)
    if (newSelected.has(key)) {
      newSelected.delete(key)
    } else {
      newSelected.add(key)
    }
    setSelectedItems(newSelected)
  }

  const handleSelectAll = () => {
    if (selectedItems.size === reorderItems.length) {
      setSelectedItems(new Set())
    } else {
      const allKeys = reorderItems.map(item => `${item.product_id}-${item.warehouse_id}`)
      setSelectedItems(new Set(allKeys))
    }
  }

  const handleCreateRequisition = (item: ReorderItem) => {
    setRequisitionData({
      product_id: item.product_id,
      warehouse_id: item.warehouse_id,
      quantity: item.suggested_order_quantity,
      estimated_cost: item.estimated_order_value,
      priority: item.current_quantity === 0 ? 'urgent' : 'medium',
      notes: '',
    })
    setCreateDialogOpen(true)
  }

  const handleBulkCreateRequisitions = async () => {
    if (!user?.company_id || !user?.id) return
    
    try {
      const selectedReorderItems = reorderItems.filter(item =>
        selectedItems.has(`${item.product_id}-${item.warehouse_id}`)
      )

      const requisitions = selectedReorderItems.map(item => ({
        product_id: item.product_id,
        warehouse_id: item.warehouse_id,
        quantity: item.suggested_order_quantity,
        estimated_cost: item.estimated_order_value,
        priority: (item.current_quantity === 0 ? 'urgent' : 'medium') as 'low' | 'medium' | 'high' | 'urgent',
        notes: 'Auto-generated from reorder management',
      }))

      const result = await reorderService.bulkCreatePurchaseRequisitions(
        user.company_id,
        requisitions,
        user.id
      )

      if (result.success.length > 0) {
        toast.success(`Created ${result.success.length} purchase requisitions`)
      }

      if (result.errors.length > 0) {
        toast.error(`Failed to create ${result.errors.length} requisitions`)
      }

      setSelectedItems(new Set())
      await loadData()
    } catch (error: any) {
      toast.error(error.message || 'Failed to create requisitions')
    }
  }

  const handleSubmitRequisition = async () => {
    if (!requisitionData || !user?.company_id || !user?.id) return

    try {
      await reorderService.createPurchaseRequisition(
        user.company_id,
        requisitionData,
        user.id
      )

      toast.success('Purchase requisition created successfully')
      setCreateDialogOpen(false)
      setRequisitionData(null)
      await loadData()
    } catch (error: any) {
      toast.error(error.message || 'Failed to create purchase requisition')
    }
  }

  const getSeverityColor = (
    currentQty: number,
    reorderPoint: number,
    minStock: number
  ): 'error' | 'warning' | 'info' | 'default' => {
    if (currentQty === 0) return 'error'
    if (currentQty < minStock) return 'warning'
    if (currentQty < reorderPoint * 0.5) return 'info'
    return 'default'
  }

  const exportToCSV = () => {
    const headers = [
      'Product SKU',
      'Product Name',
      'Warehouse',
      'Current Qty',
      'Reorder Point',
      'Suggested Order Qty',
      'Estimated Cost',
      'Supplier',
    ]

    const rows = reorderItems.map(item => [
      item.product_sku,
      item.product_name,
      item.warehouse_name,
      item.current_quantity,
      item.reorder_point,
      item.suggested_order_quantity,
      item.estimated_order_value,
      item.supplier_name || 'N/A',
    ])

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(',')),
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `reorder-items-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box mb={4}>
        <Typography variant="h4" gutterBottom>
          Stock Reorder Management
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Monitor and manage products that need reordering
        </Typography>
      </Box>

      {/* Reorder Alerts */}
      <Box mb={3}>
        <ReorderAlerts
          warehouseId={selectedWarehouse || undefined}
          onCreateRequisition={(productId, warehouseId) => {
            const item = reorderItems.find(
              i => i.product_id === productId && i.warehouse_id === warehouseId
            )
            if (item) {
              handleCreateRequisition(item)
            }
          }}
        />
      </Box>

      {/* Filters and Actions */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap">
            <FormControl sx={{ minWidth: 200 }}>
              <InputLabel>Warehouse</InputLabel>
              <Select
                value={selectedWarehouse}
                onChange={(e) => setSelectedWarehouse(e.target.value)}
                label="Warehouse"
              >
                <MenuItem value="">All Warehouses</MenuItem>
                {warehouses.map((warehouse) => (
                  <MenuItem key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Box flex={1} />

            <Button
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={exportToCSV}
              disabled={reorderItems.length === 0}
            >
              Export CSV
            </Button>

            <Button
              variant="contained"
              startIcon={<ShoppingCartIcon />}
              onClick={handleBulkCreateRequisitions}
              disabled={selectedItems.size === 0}
            >
              Create Requisitions ({selectedItems.size})
            </Button>

            <Tooltip title="Refresh">
              <IconButton onClick={handleRefresh}>
                <RefreshIcon />
              </IconButton>
            </Tooltip>
          </Stack>
        </CardContent>
      </Card>

      {/* Reorder Items Table */}
      <Card>
        <CardContent>
          {reorderItems.length === 0 ? (
            <Alert severity="success">
              <AlertTitle>All Stock Levels Adequate</AlertTitle>
              No products currently need reordering.
            </Alert>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={selectedItems.size === reorderItems.length && reorderItems.length > 0}
                        indeterminate={selectedItems.size > 0 && selectedItems.size < reorderItems.length}
                        onChange={handleSelectAll}
                      />
                    </TableCell>
                    <TableCell>Product</TableCell>
                    <TableCell>Warehouse</TableCell>
                    <TableCell align="right">Current Qty</TableCell>
                    <TableCell align="right">Available</TableCell>
                    <TableCell align="right">Reorder Point</TableCell>
                    <TableCell align="right">Suggested Order</TableCell>
                    <TableCell align="right">Est. Cost</TableCell>
                    <TableCell>Supplier</TableCell>
                    <TableCell>Lead Time</TableCell>
                    <TableCell align="center">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {reorderItems.map((item) => {
                    const itemKey = `${item.product_id}-${item.warehouse_id}`
                    const isSelected = selectedItems.has(itemKey)
                    const severityColor = getSeverityColor(
                      item.current_quantity,
                      item.reorder_point,
                      item.min_stock_level
                    )

                    return (
                      <TableRow
                        key={itemKey}
                        selected={isSelected}
                        hover
                      >
                        <TableCell padding="checkbox">
                          <Checkbox
                            checked={isSelected}
                            onChange={() => handleSelectItem(item.product_id, item.warehouse_id)}
                          />
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight="medium">
                            {item.product_name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            SKU: {item.product_sku}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{item.warehouse_name}</Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Chip
                            label={item.current_quantity}
                            size="small"
                            color={severityColor}
                            variant={item.current_quantity === 0 ? 'filled' : 'outlined'}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2">{item.available_quantity}</Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2">{item.reorder_point}</Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight="medium" color="primary">
                            {item.suggested_order_quantity}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight="medium">
                            {formatCurrency(item.estimated_order_value)}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">
                            {item.supplier_name || 'N/A'}
                          </Typography>
                          {item.last_purchase_date && (
                            <Typography variant="caption" color="text.secondary">
                              Last: {formatDate(item.last_purchase_date)}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">
                            {item.lead_time_days ? `${item.lead_time_days} days` : 'N/A'}
                          </Typography>
                        </TableCell>
                        <TableCell align="center">
                          <Tooltip title="Create Purchase Requisition">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => handleCreateRequisition(item)}
                            >
                              <ShoppingCartIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Create Requisition Dialog */}
      <Dialog open={createDialogOpen} onClose={() => setCreateDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Purchase Requisition</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 2 }}>
            <TextField
              label="Quantity"
              type="number"
              value={requisitionData?.quantity || 0}
              onChange={(e) =>
                setRequisitionData(prev =>
                  prev ? { ...prev, quantity: parseInt(e.target.value) || 0 } : null
                )
              }
              fullWidth
            />

            <TextField
              label="Estimated Cost"
              type="number"
              value={requisitionData?.estimated_cost || 0}
              onChange={(e) =>
                setRequisitionData(prev =>
                  prev ? { ...prev, estimated_cost: parseFloat(e.target.value) || 0 } : null
                )
              }
              fullWidth
              InputProps={{
                startAdornment: '₹',
              }}
            />

            <FormControl fullWidth>
              <InputLabel>Priority</InputLabel>
              <Select
                value={requisitionData?.priority || 'medium'}
                onChange={(e) =>
                  setRequisitionData(prev =>
                    prev ? { ...prev, priority: e.target.value as any } : null
                  )
                }
                label="Priority"
              >
                <MenuItem value="low">Low</MenuItem>
                <MenuItem value="medium">Medium</MenuItem>
                <MenuItem value="high">High</MenuItem>
                <MenuItem value="urgent">Urgent</MenuItem>
              </Select>
            </FormControl>

            <TextField
              label="Notes"
              multiline
              rows={3}
              value={requisitionData?.notes || ''}
              onChange={(e) =>
                setRequisitionData(prev =>
                  prev ? { ...prev, notes: e.target.value } : null
                )
              }
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleSubmitRequisition} variant="contained">
            Create Requisition
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  )
}
