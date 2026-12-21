'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Alert,
  AlertTitle,
  Chip,
  IconButton,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Tooltip,
  CircularProgress,
  Stack,
  Badge,
} from '@mui/material'
import {
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  CheckCircle as CheckCircleIcon,
  Refresh as RefreshIcon,
  ShoppingCart as ShoppingCartIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { ReorderService, ReorderAlert } from '@/lib/services/reorder'
import { createClient } from '@/lib/supabase'
import toast from 'react-hot-toast'

interface ReorderAlertsProps {
  warehouseId?: string
  onCreateRequisition?: (productId: string, warehouseId: string) => void
}

export default function ReorderAlerts({ warehouseId, onCreateRequisition }: ReorderAlertsProps) {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [alerts, setAlerts] = useState<ReorderAlert[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unacknowledged'>('unacknowledged')

  const supabase = createClient()
  const reorderService = new ReorderService(supabase)

  useEffect(() => {
    if (sellerId) {
      loadAlerts()
    }
  }, [sellerId, warehouseId, filter])

  const loadAlerts = async () => {
    if (!sellerId) return
    
    try {
      setLoading(true)
      const data = await reorderService.getReorderAlerts(sellerId, {
        warehouse_id: warehouseId,
        is_acknowledged: filter === 'unacknowledged' ? false : undefined,
      })
      setAlerts(data)
    } catch (error: any) {
      toast.error(error.message || 'Failed to load reorder alerts')
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    if (!sellerId) return
    
    try {
      setRefreshing(true)
      const count = await reorderService.generateReorderAlerts(sellerId)
      toast.success(`Generated ${count} reorder alerts`)
      await loadAlerts()
    } catch (error: any) {
      toast.error(error.message || 'Failed to refresh alerts')
    } finally {
      setRefreshing(false)
    }
  }

  const handleAcknowledge = async (alertId: string) => {
    try {
      await reorderService.acknowledgeAlert(alertId, user!.id)
      toast.success('Alert acknowledged')
      await loadAlerts()
    } catch (error: any) {
      toast.error(error.message || 'Failed to acknowledge alert')
    }
  }

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical':
        return <ErrorIcon color="error" />
      case 'high':
        return <WarningIcon color="warning" />
      case 'medium':
        return <InfoIcon color="info" />
      default:
        return <InfoIcon color="action" />
    }
  }

  const getSeverityColor = (severity: string): 'error' | 'warning' | 'info' | 'default' => {
    switch (severity) {
      case 'critical':
        return 'error'
      case 'high':
        return 'warning'
      case 'medium':
        return 'info'
      default:
        return 'default'
    }
  }

  const getAlertTypeLabel = (alertType: string) => {
    switch (alertType) {
      case 'out_of_stock':
        return 'Out of Stock'
      case 'below_min_stock':
        return 'Below Min Stock'
      case 'below_reorder_point':
        return 'Below Reorder Point'
      default:
        return alertType
    }
  }

  const unacknowledgedCount = alerts.filter(a => !a.is_acknowledged).length

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={200}>
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Card>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Box display="flex" alignItems="center" gap={2}>
            <Typography variant="h6">Reorder Alerts</Typography>
            <Badge badgeContent={unacknowledgedCount} color="error">
              <WarningIcon />
            </Badge>
          </Box>
          <Box display="flex" gap={1}>
            <Button
              size="small"
              variant={filter === 'all' ? 'contained' : 'outlined'}
              onClick={() => setFilter('all')}
            >
              All
            </Button>
            <Button
              size="small"
              variant={filter === 'unacknowledged' ? 'contained' : 'outlined'}
              onClick={() => setFilter('unacknowledged')}
            >
              Unacknowledged
            </Button>
            <Tooltip title="Refresh alerts">
              <IconButton onClick={handleRefresh} disabled={refreshing}>
                <RefreshIcon />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>

        {alerts.length === 0 ? (
          <Alert severity="success">
            <AlertTitle>No Reorder Alerts</AlertTitle>
            All products are adequately stocked.
          </Alert>
        ) : (
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Severity</TableCell>
                  <TableCell>Product</TableCell>
                  <TableCell>Warehouse</TableCell>
                  <TableCell>Alert Type</TableCell>
                  <TableCell align="right">Current Qty</TableCell>
                  <TableCell align="right">Threshold</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {alerts.map((alert) => (
                  <TableRow
                    key={alert.id}
                    sx={{
                      backgroundColor: alert.is_acknowledged ? 'transparent' : 'action.hover',
                    }}
                  >
                    <TableCell>
                      <Tooltip title={alert.severity}>
                        {getSeverityIcon(alert.severity)}
                      </Tooltip>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">
                        Product ID: {alert.product_id.substring(0, 8)}...
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {alert.warehouse_id.substring(0, 8)}...
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={getAlertTypeLabel(alert.alert_type)}
                        size="small"
                        color={getSeverityColor(alert.severity)}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Typography
                        variant="body2"
                        color={alert.current_quantity === 0 ? 'error' : 'text.primary'}
                        fontWeight={alert.current_quantity === 0 ? 'bold' : 'normal'}
                      >
                        {alert.current_quantity}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2">{alert.threshold_quantity}</Typography>
                    </TableCell>
                    <TableCell>
                      {alert.is_acknowledged ? (
                        <Chip
                          icon={<CheckCircleIcon />}
                          label="Acknowledged"
                          size="small"
                          color="success"
                          variant="outlined"
                        />
                      ) : (
                        <Chip label="Pending" size="small" color="warning" variant="outlined" />
                      )}
                    </TableCell>
                    <TableCell align="center">
                      <Stack direction="row" spacing={1} justifyContent="center">
                        {!alert.is_acknowledged && (
                          <Tooltip title="Acknowledge">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => handleAcknowledge(alert.id)}
                            >
                              <CheckCircleIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {onCreateRequisition && (
                          <Tooltip title="Create Purchase Requisition">
                            <IconButton
                              size="small"
                              color="secondary"
                              onClick={() =>
                                onCreateRequisition(alert.product_id, alert.warehouse_id)
                              }
                            >
                              <ShoppingCartIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>
    </Card>
  )
}
