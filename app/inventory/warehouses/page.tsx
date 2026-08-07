// @ts-nocheck
'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Dialog,
  IconButton,
  LinearProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Alert,
  Stack,
  Tooltip
} from '@mui/material'
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Warehouse as WarehouseIcon,
  Warning as WarningIcon,
  CheckCircle as CheckCircleIcon
} from '@mui/icons-material'
import { warehouseService, type WarehouseWithUtilization } from '@/lib/services/warehouse'
import { WarehouseForm } from '@/components/warehouse/WarehouseForm'
import { useAuth } from '@/contexts/AuthContext'
import toast from 'react-hot-toast'

export default function WarehousesPage() {
  const { user } = useAuth()
  const [warehouses, setWarehouses] = useState<WarehouseWithUtilization[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [selectedWarehouse, setSelectedWarehouse] = useState<WarehouseWithUtilization | null>(null)
  const [statistics, setStatistics] = useState<any>(null)

  useEffect(() => {
    if (user?.company_id) {
      loadWarehouses()
      loadStatistics()
    }
  }, [user?.company_id])

  const loadWarehouses = async () => {
    if (!user?.company_id) return
    
    try {
      setLoading(true)
      const data = await warehouseService.getByCompany(user.company_id)
      setWarehouses(data)
    } catch (error: any) {
      toast.error(error.message || 'Failed to load warehouses')
    } finally {
      setLoading(false)
    }
  }

  const loadStatistics = async () => {
    if (!user?.company_id) return
    
    try {
      const stats = await warehouseService.getStatistics(user.company_id)
      setStatistics(stats)
    } catch (error: any) {
      console.error('Failed to load statistics:', error)
    }
  }

  const handleCreate = () => {
    setSelectedWarehouse(null)
    setFormOpen(true)
  }

  const handleEdit = (warehouse: WarehouseWithUtilization) => {
    setSelectedWarehouse(warehouse)
    setFormOpen(true)
  }

  const handleDelete = async (warehouse: WarehouseWithUtilization) => {
    if (!confirm(`Are you sure you want to deactivate warehouse "${warehouse.name}"?`)) {
      return
    }

    try {
      await warehouseService.deactivate(warehouse.id)
      toast.success('Warehouse deactivated successfully')
      loadWarehouses()
      loadStatistics()
    } catch (error: any) {
      toast.error(error.message || 'Failed to deactivate warehouse')
    }
  }

  const handleActivate = async (warehouse: WarehouseWithUtilization) => {
    try {
      await warehouseService.activate(warehouse.id)
      toast.success('Warehouse activated successfully')
      loadWarehouses()
      loadStatistics()
    } catch (error: any) {
      toast.error(error.message || 'Failed to activate warehouse')
    }
  }

  const handleFormClose = (saved: boolean) => {
    setFormOpen(false)
    setSelectedWarehouse(null)
    if (saved) {
      loadWarehouses()
      loadStatistics()
    }
  }

  const getStatusColor = (status: string) => {
    return status === 'active' ? 'success' : 'default'
  }

  const getCapacityColor = (percentage: number) => {
    if (percentage >= 95) return 'error'
    if (percentage >= 80) return 'warning'
    return 'success'
  }

  const formatAddress = (warehouse: WarehouseWithUtilization) => {
    const addr = warehouse.address as any
    if (!addr) return 'N/A'
    return `${addr.city || ''}, ${addr.state || ''}`
  }

  if (loading) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <LinearProgress />
      </Container>
    )
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <WarehouseIcon sx={{ fontSize: 40, color: 'primary.main' }} />
            <Typography variant="h4" component="h1">
              Warehouse Management
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleCreate}
          >
            Add Warehouse
          </Button>
        </Box>

        {/* Statistics Cards */}
        {statistics && (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 2, mb: 3 }}>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  Total Warehouses
                </Typography>
                <Typography variant="h4">
                  {statistics.totalWarehouses}
                </Typography>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  Active Warehouses
                </Typography>
                <Typography variant="h4" color="success.main">
                  {statistics.activeWarehouses}
                </Typography>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  Average Utilization
                </Typography>
                <Typography variant="h4">
                  {statistics.averageUtilization.toFixed(1)}%
                </Typography>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  Near Capacity
                </Typography>
                <Typography variant="h4" color={statistics.warehousesNearCapacity > 0 ? 'warning.main' : 'success.main'}>
                  {statistics.warehousesNearCapacity}
                </Typography>
              </CardContent>
            </Card>
          </Box>
        )}

        {/* Capacity Alerts */}
        {warehouses.some(w => w.is_near_capacity) && (
          <Alert severity="warning" sx={{ mb: 3 }} icon={<WarningIcon />}>
            <Typography variant="subtitle2" gutterBottom>
              Capacity Alerts
            </Typography>
            <Typography variant="body2">
              {warehouses.filter(w => w.is_near_capacity).length} warehouse(s) are near or at capacity.
              Consider redistributing inventory or expanding capacity.
            </Typography>
          </Alert>
        )}

        {/* Warehouses Table */}
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Code</TableCell>
                <TableCell>Name</TableCell>
                <TableCell>Location</TableCell>
                <TableCell>Manager</TableCell>
                <TableCell>Capacity</TableCell>
                <TableCell>Utilization</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {warehouses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center">
                    <Box sx={{ py: 4 }}>
                      <WarehouseIcon sx={{ fontSize: 60, color: 'text.disabled', mb: 2 }} />
                      <Typography variant="h6" color="text.secondary">
                        No warehouses found
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Create your first warehouse to get started
                      </Typography>
                    </Box>
                  </TableCell>
                </TableRow>
              ) : (
                warehouses.map((warehouse) => (
                  <TableRow key={warehouse.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        {warehouse.code}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {warehouse.name}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {formatAddress(warehouse)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {warehouse.manager_id || 'N/A'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {warehouse.capacity ? warehouse.capacity.toLocaleString() : 'Unlimited'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box sx={{ flexGrow: 1, minWidth: 100 }}>
                          <LinearProgress
                            variant="determinate"
                            value={Math.min(warehouse.utilization_percentage, 100)}
                            color={getCapacityColor(warehouse.utilization_percentage)}
                            sx={{ height: 8, borderRadius: 1 }}
                          />
                        </Box>
                        <Typography variant="body2" sx={{ minWidth: 50 }}>
                          {warehouse.utilization_percentage.toFixed(1)}%
                        </Typography>
                        {warehouse.is_near_capacity && (
                          <Tooltip title="Near capacity">
                            <WarningIcon color="warning" fontSize="small" />
                          </Tooltip>
                        )}
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={warehouse.status}
                        color={getStatusColor(warehouse.status)}
                        size="small"
                        icon={warehouse.status === 'active' ? <CheckCircleIcon /> : undefined}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={1} justifyContent="flex-end">
                        <Tooltip title="Edit">
                          <IconButton
                            size="small"
                            onClick={() => handleEdit(warehouse)}
                          >
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        {warehouse.status === 'active' ? (
                          <Tooltip title="Deactivate">
                            <IconButton
                              size="small"
                              onClick={() => handleDelete(warehouse)}
                              color="error"
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        ) : (
                          <Tooltip title="Activate">
                            <IconButton
                              size="small"
                              onClick={() => handleActivate(warehouse)}
                              color="success"
                            >
                              <CheckCircleIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      {/* Warehouse Form Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => handleFormClose(false)}
        maxWidth="md"
        fullWidth
      >
        <WarehouseForm
          warehouse={selectedWarehouse}
          onClose={handleFormClose}
        />
      </Dialog>
    </Container>
  )
}
