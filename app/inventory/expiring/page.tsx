// @ts-nocheck
'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Alert,
  AlertTitle,
  CircularProgress,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Tabs,
  Tab,
  Button,
  IconButton,
  Tooltip,
} from '@mui/material'
import {
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  Refresh as RefreshIcon,
  Download as DownloadIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { ExpiryAlertsService, ExpiringItem, ExpiryStatistics } from '@/lib/services/expiry-alerts'
import { WarehouseService } from '@/lib/services/warehouse'
import { Warehouse } from '@/types/erp'
import { formatCurrency, formatDate } from '@/lib/utils/formatting'
import { createClient } from '@/lib/supabase'

interface TabPanelProps {
  children?: React.ReactNode
  index: number
  value: number
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`expiry-tabpanel-${index}`}
      aria-labelledby={`expiry-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

export default function ExpiringItemsPage() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [statistics, setStatistics] = useState<ExpiryStatistics | null>(null)
  const [expiringItems, setExpiringItems] = useState<ExpiringItem[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>('all')
  const [tabValue, setTabValue] = useState(0)
  const [refreshing, setRefreshing] = useState(false)

  const supabase = createClient()
  const expiryService = new ExpiryAlertsService(supabase)
  const warehouseService = new WarehouseService()

  useEffect(() => {
    if (user?.company_id) {
      loadData()
    }
  }, [user?.company_id, selectedWarehouse, tabValue])

  const loadData = async () => {
    if (!user?.company_id) return

    try {
      setLoading(true)

      // Load warehouses
      const warehousesData = await warehouseService.getByCompany(user.company_id)
      setWarehouses(warehousesData as Warehouse[])

      // Load statistics
      const stats = await expiryService.getExpiryStatistics(
        user.company_id,
        selectedWarehouse === 'all' ? undefined : selectedWarehouse
      )
      setStatistics(stats)

      // Load items based on selected tab
      let items: ExpiringItem[] = []
      const warehouseFilter = selectedWarehouse === 'all' ? undefined : selectedWarehouse

      switch (tabValue) {
        case 0: // 30 days
          items = await expiryService.getItemsExpiring30Days(user.company_id, warehouseFilter)
          break
        case 1: // 15 days
          items = await expiryService.getItemsExpiring15Days(user.company_id, warehouseFilter)
          break
        case 2: // 7 days
          items = await expiryService.getItemsExpiring7Days(user.company_id, warehouseFilter)
          break
        case 3: // Expired
          items = await expiryService.getExpiredItems(user.company_id, warehouseFilter)
          break
      }

      setExpiringItems(items)
    } catch (error) {
      console.error('Error loading expiring items:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadData()
    setRefreshing(false)
  }

  const handleExport = () => {
    // Create CSV content
    const headers = ['Product SKU', 'Product Name', 'Warehouse', 'Batch Number', 'Quantity', 'Expiry Date', 'Days Until Expiry']
    const rows = expiringItems.map(item => [
      item.product_sku,
      item.product_name,
      item.warehouse_name,
      item.batch_number,
      item.quantity.toString(),
      formatDate(item.expiry_date),
      item.days_until_expiry.toString(),
    ])

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n')

    // Download CSV
    const blob = new Blob([csvContent], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `expiring-items-${new Date().toISOString().split('T')[0]}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
  }

  const getExpiryChipColor = (daysUntilExpiry: number) => {
    if (daysUntilExpiry < 0) return 'error'
    if (daysUntilExpiry <= 7) return 'error'
    if (daysUntilExpiry <= 15) return 'warning'
    return 'info'
  }

  const getExpiryChipLabel = (daysUntilExpiry: number) => {
    if (daysUntilExpiry < 0) return `Expired ${Math.abs(daysUntilExpiry)} days ago`
    if (daysUntilExpiry === 0) return 'Expires today'
    if (daysUntilExpiry === 1) return 'Expires tomorrow'
    return `${daysUntilExpiry} days`
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1">
          Expiring Items Dashboard
        </Typography>
        <Box display="flex" gap={2}>
          <FormControl size="small" sx={{ minWidth: 200 }}>
            <InputLabel>Warehouse</InputLabel>
            <Select
              value={selectedWarehouse}
              label="Warehouse"
              onChange={(e) => setSelectedWarehouse(e.target.value)}
            >
              <MenuItem value="all">All Warehouses</MenuItem>
              {warehouses.map((warehouse) => (
                <MenuItem key={warehouse.id} value={warehouse.id}>
                  {warehouse.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Tooltip title="Refresh">
            <IconButton onClick={handleRefresh} disabled={refreshing}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
          <Button
            variant="outlined"
            startIcon={<DownloadIcon />}
            onClick={handleExport}
            disabled={expiringItems.length === 0}
          >
            Export
          </Button>
        </Box>
      </Box>

      {/* Alert Banner */}
      {statistics && statistics.expired > 0 && (
        <Alert severity="error" sx={{ mb: 3 }}>
          <AlertTitle>Expired Items Alert</AlertTitle>
          You have {statistics.expired} expired item(s) that need immediate attention.
        </Alert>
      )}

      {statistics && statistics.expiring_7_days > 0 && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          <AlertTitle>Urgent Expiry Warning</AlertTitle>
          {statistics.expiring_7_days} item(s) will expire within 7 days.
        </Alert>
      )}

      {/* Statistics Cards */}
      <Grid container spacing={3} mb={3}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={1} mb={1}>
                <InfoIcon color="info" />
                <Typography variant="subtitle2" color="text.secondary">
                  30 Days
                </Typography>
              </Box>
              <Typography variant="h4">{statistics?.expiring_30_days || 0}</Typography>
              <Typography variant="body2" color="text.secondary">
                Items expiring
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={1} mb={1}>
                <WarningIcon color="warning" />
                <Typography variant="subtitle2" color="text.secondary">
                  15 Days
                </Typography>
              </Box>
              <Typography variant="h4">{statistics?.expiring_15_days || 0}</Typography>
              <Typography variant="body2" color="text.secondary">
                Items expiring
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={1} mb={1}>
                <ErrorIcon color="error" />
                <Typography variant="subtitle2" color="text.secondary">
                  7 Days
                </Typography>
              </Box>
              <Typography variant="h4">{statistics?.expiring_7_days || 0}</Typography>
              <Typography variant="body2" color="text.secondary">
                Items expiring
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" gap={1} mb={1}>
                <ErrorIcon color="error" />
                <Typography variant="subtitle2" color="text.secondary">
                  Expired
                </Typography>
              </Box>
              <Typography variant="h4">{statistics?.expired || 0}</Typography>
              <Typography variant="body2" color="text.secondary">
                Items expired
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs */}
      <Card>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tabValue} onChange={(e, newValue) => setTabValue(newValue)}>
            <Tab label={`30 Days (${statistics?.expiring_30_days || 0})`} />
            <Tab label={`15 Days (${statistics?.expiring_15_days || 0})`} />
            <Tab label={`7 Days (${statistics?.expiring_7_days || 0})`} />
            <Tab label={`Expired (${statistics?.expired || 0})`} />
          </Tabs>
        </Box>

        {/* Tab Panels */}
        {[0, 1, 2, 3].map((index) => (
          <TabPanel key={index} value={tabValue} index={index}>
            {expiringItems.length === 0 ? (
              <Box textAlign="center" py={4}>
                <Typography variant="body1" color="text.secondary">
                  No items found in this category
                </Typography>
              </Box>
            ) : (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Product SKU</TableCell>
                      <TableCell>Product Name</TableCell>
                      <TableCell>Warehouse</TableCell>
                      <TableCell>Batch Number</TableCell>
                      <TableCell align="right">Quantity</TableCell>
                      <TableCell>Expiry Date</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {expiringItems.map((item) => (
                      <TableRow key={item.id} hover>
                        <TableCell>{item.product_sku}</TableCell>
                        <TableCell>{item.product_name}</TableCell>
                        <TableCell>{item.warehouse_name}</TableCell>
                        <TableCell>{item.batch_number}</TableCell>
                        <TableCell align="right">{item.quantity}</TableCell>
                        <TableCell>{formatDate(item.expiry_date)}</TableCell>
                        <TableCell>
                          <Chip
                            label={getExpiryChipLabel(item.days_until_expiry)}
                            color={getExpiryChipColor(item.days_until_expiry)}
                            size="small"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </TabPanel>
        ))}
      </Card>
    </Box>
  )
}
