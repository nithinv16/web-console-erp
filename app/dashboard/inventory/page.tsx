'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Button,
  Tooltip,
} from '@mui/material'
import {
  TrendingUp,
  TrendingDown,
  Inventory2,
  Speed,
  Warning,
  Assessment,
  Timeline,
  Category,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { InventoryAnalyticsService } from '@/lib/services/inventory-analytics'
import { WarehouseService } from '@/lib/services/warehouse'
import { createClient } from '@/lib/supabase'
import { formatCurrency, formatNumber } from '@/lib/utils/formatting'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'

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
      id={`inventory-analytics-tabpanel-${index}`}
      aria-labelledby={`inventory-analytics-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#FF6B9D']

export default function InventoryAnalyticsDashboardPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tabValue, setTabValue] = useState(0)
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>('all')
  const [periodDays, setPeriodDays] = useState(90)
  
  // Data states
  const [summary, setSummary] = useState<any>(null)
  const [turnoverMetrics, setTurnoverMetrics] = useState<any[]>([])
  const [abcAnalysis, setAbcAnalysis] = useState<any>(null)
  const [slowMovingStock, setSlowMovingStock] = useState<any[]>([])
  const [agingAnalysis, setAgingAnalysis] = useState<any>(null)
  const [valuationTrends, setValuationTrends] = useState<any[]>([])
  const [warehouses, setWarehouses] = useState<any[]>([])

  const supabase = createClient()
  const analyticsService = new InventoryAnalyticsService(supabase)
  const warehouseService = new WarehouseService()

  useEffect(() => {
    if (sellerId) {
      loadAnalyticsData()
    }
  }, [sellerId, selectedWarehouse, periodDays])

  const loadAnalyticsData = async () => {
    if (!sellerId) return

    try {
      setLoading(true)
      setError(null)

      const warehouseId = selectedWarehouse === 'all' ? undefined : selectedWarehouse

      // Load warehouses
      const warehousesData = await warehouseService.getByCompany(sellerId)
      setWarehouses(warehousesData)

      // Load all analytics data
      const [
        summaryData,
        turnoverData,
        abcData,
        slowMovingData,
        agingData,
        trendsData,
      ] = await Promise.all([
        analyticsService.getAnalyticsSummary(sellerId, warehouseId),
        analyticsService.getStockTurnoverAnalysis(sellerId, warehouseId, periodDays),
        analyticsService.getABCAnalysis(sellerId, warehouseId),
        analyticsService.getSlowMovingStock(sellerId, warehouseId),
        analyticsService.getInventoryAging(sellerId, warehouseId),
        analyticsService.getValuationTrends(sellerId, warehouseId, 6),
      ])

      setSummary(summaryData)
      setTurnoverMetrics(turnoverData)
      setAbcAnalysis(abcData)
      setSlowMovingStock(slowMovingData)
      setAgingAnalysis(agingData)
      setValuationTrends(trendsData)
    } catch (err: any) {
      console.error('Error loading analytics data:', err)
      setError(err.message || 'Failed to load analytics data')
    } finally {
      setLoading(false)
    }
  }

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue)
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  if (error) {
    return (
      <Box p={3}>
        <Alert severity="error">{error}</Alert>
      </Box>
    )
  }

  return (
    <Box p={3}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1">
          Inventory Analytics Dashboard
        </Typography>
        <Box display="flex" gap={2}>
          <FormControl sx={{ minWidth: 150 }}>
            <InputLabel>Period</InputLabel>
            <Select
              value={periodDays}
              label="Period"
              onChange={(e) => setPeriodDays(Number(e.target.value))}
            >
              <MenuItem value={30}>Last 30 Days</MenuItem>
              <MenuItem value={60}>Last 60 Days</MenuItem>
              <MenuItem value={90}>Last 90 Days</MenuItem>
              <MenuItem value={180}>Last 180 Days</MenuItem>
              <MenuItem value={365}>Last Year</MenuItem>
            </Select>
          </FormControl>
          <FormControl sx={{ minWidth: 200 }}>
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
          <Button variant="outlined" onClick={loadAnalyticsData}>
            Refresh
          </Button>
        </Box>
      </Box>

      {/* Summary KPI Cards */}
      <Grid container spacing={3} mb={3}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" mb={1}>
                <Inventory2 color="primary" />
                <Typography variant="subtitle2" color="text.secondary" ml={1}>
                  Total Products
                </Typography>
              </Box>
              <Typography variant="h4">{formatNumber(summary?.total_products || 0)}</Typography>
              <Typography variant="caption" color="text.secondary">
                Total Value: {formatCurrency(summary?.total_value || 0)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" mb={1}>
                <Speed color="success" />
                <Typography variant="subtitle2" color="text.secondary" ml={1}>
                  Avg Turnover
                </Typography>
              </Box>
              <Typography variant="h4">
                {summary?.average_turnover?.toFixed(2) || '0.00'}x
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Higher is better
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" mb={1}>
                <Warning color="warning" />
                <Typography variant="subtitle2" color="text.secondary" ml={1}>
                  Slow Moving
                </Typography>
              </Box>
              <Typography variant="h4" color="warning.main">
                {formatNumber(summary?.slow_moving_count || 0)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Dead Stock: {formatNumber(summary?.dead_stock_count || 0)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" mb={1}>
                <Timeline color="error" />
                <Typography variant="subtitle2" color="text.secondary" ml={1}>
                  Aging 90+ Days
                </Typography>
              </Box>
              <Typography variant="h4" color="error.main">
                {formatCurrency(summary?.aging_over_90_days_value || 0)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Requires attention
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs for different analytics views */}
      <Card>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tabValue} onChange={handleTabChange} variant="scrollable" scrollButtons="auto">
            <Tab icon={<Speed />} label="Stock Turnover" iconPosition="start" />
            <Tab icon={<Category />} label="ABC Analysis" iconPosition="start" />
            <Tab icon={<Warning />} label="Slow Moving Stock" iconPosition="start" />
            <Tab icon={<Timeline />} label="Inventory Aging" iconPosition="start" />
            <Tab icon={<Assessment />} label="Valuation Trends" iconPosition="start" />
          </Tabs>
        </Box>

        {/* Stock Turnover Analysis Tab */}
        <TabPanel value={tabValue} index={0}>
          <Typography variant="h6" gutterBottom>
            Stock Turnover Analysis ({periodDays} Days)
          </Typography>
          <Typography variant="body2" color="text.secondary" mb={3}>
            Analyze how quickly inventory is sold and replenished. Higher turnover indicates better inventory management.
          </Typography>

          {/* Turnover Distribution Chart */}
          <Grid container spacing={3} mb={3}>
            <Grid item xs={12} md={6}>
              <Typography variant="subtitle1" gutterBottom>
                Turnover Category Distribution
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={[
                      {
                        name: 'Fast Moving',
                        value: turnoverMetrics.filter((m) => m.category === 'fast').length,
                        color: '#00C49F',
                      },
                      {
                        name: 'Medium Moving',
                        value: turnoverMetrics.filter((m) => m.category === 'medium').length,
                        color: '#FFBB28',
                      },
                      {
                        name: 'Slow Moving',
                        value: turnoverMetrics.filter((m) => m.category === 'slow').length,
                        color: '#FF8042',
                      },
                      {
                        name: 'Dead Stock',
                        value: turnoverMetrics.filter((m) => m.category === 'dead').length,
                        color: '#FF0000',
                      },
                    ]}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label={(entry) => `${entry.name}: ${entry.value}`}
                  >
                    {[0, 1, 2, 3].map((index) => (
                      <Cell key={`cell-${index}`} fill={['#00C49F', '#FFBB28', '#FF8042', '#FF0000'][index]} />
                    ))}
                  </Pie>
                  <RechartsTooltip />
                </PieChart>
              </ResponsiveContainer>
            </Grid>

            <Grid item xs={12} md={6}>
              <Typography variant="subtitle1" gutterBottom>
                Top 10 Products by Turnover
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={turnoverMetrics.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="sku" angle={-45} textAnchor="end" height={100} />
                  <YAxis />
                  <RechartsTooltip />
                  <Bar dataKey="turnover_ratio" fill="#0088FE" name="Turnover Ratio" />
                </BarChart>
              </ResponsiveContainer>
            </Grid>
          </Grid>

          {/* Detailed Turnover Table */}
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Product</TableCell>
                  <TableCell>SKU</TableCell>
                  <TableCell align="right">Current Stock</TableCell>
                  <TableCell align="right">Units Sold</TableCell>
                  <TableCell align="right">Turnover Ratio</TableCell>
                  <TableCell align="right">Days to Sell</TableCell>
                  <TableCell>Category</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {turnoverMetrics.slice(0, 20).map((metric) => (
                  <TableRow key={metric.product_id}>
                    <TableCell>{metric.product_name}</TableCell>
                    <TableCell>{metric.sku}</TableCell>
                    <TableCell align="right">{formatNumber(metric.current_stock)}</TableCell>
                    <TableCell align="right">{formatNumber(metric.units_sold)}</TableCell>
                    <TableCell align="right">
                      <Box display="flex" alignItems="center" justifyContent="flex-end">
                        {metric.turnover_ratio > 1 ? (
                          <TrendingUp color="success" fontSize="small" />
                        ) : (
                          <TrendingDown color="error" fontSize="small" />
                        )}
                        <Typography variant="body2" ml={0.5}>
                          {metric.turnover_ratio.toFixed(2)}x
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell align="right">
                      {metric.days_to_sell < 999 ? `${metric.days_to_sell.toFixed(0)} days` : 'N/A'}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={metric.category.toUpperCase()}
                        size="small"
                        color={
                          metric.category === 'fast'
                            ? 'success'
                            : metric.category === 'medium'
                            ? 'warning'
                            : metric.category === 'slow'
                            ? 'error'
                            : 'default'
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>

        {/* ABC Analysis Tab */}
        <TabPanel value={tabValue} index={1}>
          <Typography variant="h6" gutterBottom>
            ABC Analysis
          </Typography>
          <Typography variant="body2" color="text.secondary" mb={3}>
            Categorize inventory based on consumption value. A items (80% of value) require tight control, 
            C items (5% of value) need minimal attention.
          </Typography>

          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Typography variant="subtitle1" gutterBottom>
                ABC Distribution by Value
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={abcAnalysis?.summary || []}
                    dataKey="percentage_of_value"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label={(entry) => `${entry.category}: ${entry.percentage_of_value.toFixed(1)}%`}
                  >
                    {(abcAnalysis?.summary || []).map((_: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip />
                </PieChart>
              </ResponsiveContainer>
            </Grid>

            <Grid item xs={12} md={6}>
              <Typography variant="subtitle1" gutterBottom>
                Category Summary
              </Typography>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Category</TableCell>
                      <TableCell align="right">Products</TableCell>
                      <TableCell align="right">Value</TableCell>
                      <TableCell align="right">% of Value</TableCell>
                      <TableCell align="right">% of Items</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(abcAnalysis?.summary || []).map((item: any) => (
                      <TableRow key={item.category}>
                        <TableCell>
                          <Chip
                            label={`Category ${item.category}`}
                            color={
                              item.category === 'A'
                                ? 'success'
                                : item.category === 'B'
                                ? 'warning'
                                : 'default'
                            }
                            size="small"
                          />
                        </TableCell>
                        <TableCell align="right">{formatNumber(item.product_count)}</TableCell>
                        <TableCell align="right">{formatCurrency(item.total_value)}</TableCell>
                        <TableCell align="right">{item.percentage_of_value.toFixed(1)}%</TableCell>
                        <TableCell align="right">{item.percentage_of_items.toFixed(1)}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <Box mt={2}>
                <Alert severity="info">
                  <Typography variant="body2">
                    <strong>Category A:</strong> High-value items requiring tight inventory control and accurate records.
                  </Typography>
                  <Typography variant="body2">
                    <strong>Category B:</strong> Moderate-value items with moderate control.
                  </Typography>
                  <Typography variant="body2">
                    <strong>Category C:</strong> Low-value items with simple controls and minimal records.
                  </Typography>
                </Alert>
              </Box>
            </Grid>

            <Grid item xs={12}>
              <Typography variant="subtitle1" gutterBottom>
                Top 20 Products by Consumption Value
              </Typography>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Product</TableCell>
                      <TableCell>SKU</TableCell>
                      <TableCell align="right">Quantity</TableCell>
                      <TableCell align="right">Unit Cost</TableCell>
                      <TableCell align="right">Annual Value</TableCell>
                      <TableCell align="right">% of Total</TableCell>
                      <TableCell align="right">Cumulative %</TableCell>
                      <TableCell>Category</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(abcAnalysis?.items || []).slice(0, 20).map((item: any) => (
                      <TableRow key={item.product_id}>
                        <TableCell>{item.product_name}</TableCell>
                        <TableCell>{item.sku}</TableCell>
                        <TableCell align="right">{formatNumber(item.quantity)}</TableCell>
                        <TableCell align="right">{formatCurrency(item.unit_cost)}</TableCell>
                        <TableCell align="right">{formatCurrency(item.annual_consumption_value)}</TableCell>
                        <TableCell align="right">{item.percentage_of_total.toFixed(2)}%</TableCell>
                        <TableCell align="right">{item.cumulative_percentage.toFixed(2)}%</TableCell>
                        <TableCell>
                          <Chip
                            label={item.abc_category}
                            size="small"
                            color={
                              item.abc_category === 'A'
                                ? 'success'
                                : item.abc_category === 'B'
                                ? 'warning'
                                : 'default'
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Slow Moving Stock Tab */}
        <TabPanel value={tabValue} index={2}>
          <Typography variant="h6" gutterBottom>
            Slow Moving & Dead Stock Analysis
          </Typography>
          <Typography variant="body2" color="text.secondary" mb={3}>
            Identify products with low turnover that may require discounting, promotion, or liquidation.
          </Typography>

          {slowMovingStock.length === 0 ? (
            <Alert severity="success">
              No slow-moving stock detected. All products are moving at healthy rates!
            </Alert>
          ) : (
            <>
              <Grid container spacing={2} mb={3}>
                <Grid item xs={12} sm={4}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="subtitle2" color="text.secondary">
                        Total Slow Moving Items
                      </Typography>
                      <Typography variant="h4" color="warning.main">
                        {formatNumber(slowMovingStock.length)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="subtitle2" color="text.secondary">
                        Total Value at Risk
                      </Typography>
                      <Typography variant="h4" color="error.main">
                        {formatCurrency(slowMovingStock.reduce((sum, item) => sum + item.value, 0))}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="subtitle2" color="text.secondary">
                        Avg Days Since Last Sale
                      </Typography>
                      <Typography variant="h4">
                        {slowMovingStock.length > 0
                          ? Math.round(
                              slowMovingStock.reduce((sum, item) => sum + item.days_since_last_sale, 0) /
                                slowMovingStock.length
                            )
                          : 0}{' '}
                        days
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>

              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Product</TableCell>
                      <TableCell>SKU</TableCell>
                      <TableCell align="right">Quantity</TableCell>
                      <TableCell align="right">Value</TableCell>
                      <TableCell align="right">Last Sale</TableCell>
                      <TableCell align="right">Days Since Sale</TableCell>
                      <TableCell align="right">Turnover</TableCell>
                      <TableCell>Recommendation</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {slowMovingStock.map((item) => (
                      <TableRow key={item.product_id}>
                        <TableCell>{item.product_name}</TableCell>
                        <TableCell>{item.sku}</TableCell>
                        <TableCell align="right">{formatNumber(item.quantity)}</TableCell>
                        <TableCell align="right">{formatCurrency(item.value)}</TableCell>
                        <TableCell align="right">
                          {item.last_sale_date
                            ? new Date(item.last_sale_date).toLocaleDateString()
                            : 'Never'}
                        </TableCell>
                        <TableCell align="right">
                          <Chip
                            label={`${item.days_since_last_sale} days`}
                            size="small"
                            color={
                              item.days_since_last_sale > 180
                                ? 'error'
                                : item.days_since_last_sale > 120
                                ? 'warning'
                                : 'default'
                            }
                          />
                        </TableCell>
                        <TableCell align="right">{item.turnover_ratio.toFixed(2)}x</TableCell>
                        <TableCell>
                          <Tooltip title={item.recommendation}>
                            <Chip
                              label={
                                item.days_since_last_sale > 180
                                  ? 'Liquidate'
                                  : item.days_since_last_sale > 120
                                  ? 'Discount'
                                  : 'Monitor'
                              }
                              size="small"
                              color={
                                item.days_since_last_sale > 180
                                  ? 'error'
                                  : item.days_since_last_sale > 120
                                  ? 'warning'
                                  : 'info'
                              }
                            />
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}
        </TabPanel>

        {/* Inventory Aging Tab */}
        <TabPanel value={tabValue} index={3}>
          <Typography variant="h6" gutterBottom>
            Inventory Aging Analysis
          </Typography>
          <Typography variant="body2" color="text.secondary" mb={3}>
            Track how long inventory has been in stock. Older inventory may indicate obsolescence or quality concerns.
          </Typography>

          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Typography variant="subtitle1" gutterBottom>
                Aging Distribution by Value
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={agingAnalysis?.buckets || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="bucket" />
                  <YAxis />
                  <RechartsTooltip formatter={(value: number) => formatCurrency(value)} />
                  <Bar dataKey="value" fill="#8884D8" name="Value">
                    {(agingAnalysis?.buckets || []).map((_: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Grid>

            <Grid item xs={12} md={6}>
              <Typography variant="subtitle1" gutterBottom>
                Aging Buckets Summary
              </Typography>
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Age Range</TableCell>
                      <TableCell align="right">Products</TableCell>
                      <TableCell align="right">Quantity</TableCell>
                      <TableCell align="right">Value</TableCell>
                      <TableCell align="right">% of Total</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(agingAnalysis?.buckets || []).map((bucket: any) => (
                      <TableRow key={bucket.bucket}>
                        <TableCell>
                          <Chip label={bucket.bucket} size="small" />
                        </TableCell>
                        <TableCell align="right">{formatNumber(bucket.product_count)}</TableCell>
                        <TableCell align="right">{formatNumber(bucket.quantity)}</TableCell>
                        <TableCell align="right">{formatCurrency(bucket.value)}</TableCell>
                        <TableCell align="right">
                          <Box display="flex" alignItems="center" justifyContent="flex-end">
                            {bucket.percentage.toFixed(1)}%
                            {bucket.bucket.includes('180+') && bucket.percentage > 10 && (
                              <Warning color="error" fontSize="small" sx={{ ml: 0.5 }} />
                            )}
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              {agingAnalysis?.buckets?.some((b: any) => b.bucket.includes('180+') && b.percentage > 10) && (
                <Box mt={2}>
                  <Alert severity="warning">
                    Over 10% of inventory value is aged 180+ days. Consider reviewing these items for 
                    potential write-offs or liquidation.
                  </Alert>
                </Box>
              )}
            </Grid>

            <Grid item xs={12}>
              <Typography variant="subtitle1" gutterBottom>
                Oldest Inventory Items (Top 20)
              </Typography>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Product</TableCell>
                      <TableCell>SKU</TableCell>
                      <TableCell>Batch</TableCell>
                      <TableCell align="right">Receipt Date</TableCell>
                      <TableCell align="right">Age (Days)</TableCell>
                      <TableCell align="right">Quantity</TableCell>
                      <TableCell align="right">Value</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(agingAnalysis?.products || []).slice(0, 20).map((product: any, index: number) => (
                      <TableRow key={`${product.product_id}-${index}`}>
                        <TableCell>{product.product_name}</TableCell>
                        <TableCell>{product.sku}</TableCell>
                        <TableCell>{product.batch_number || '-'}</TableCell>
                        <TableCell align="right">
                          {new Date(product.receipt_date).toLocaleDateString()}
                        </TableCell>
                        <TableCell align="right">
                          <Chip
                            label={`${product.age_days} days`}
                            size="small"
                            color={
                              product.age_days > 180
                                ? 'error'
                                : product.age_days > 90
                                ? 'warning'
                                : 'default'
                            }
                          />
                        </TableCell>
                        <TableCell align="right">{formatNumber(product.quantity)}</TableCell>
                        <TableCell align="right">{formatCurrency(product.value)}</TableCell>
                        <TableCell>
                          <Chip
                            label={product.aging_bucket}
                            size="small"
                            color={
                              product.aging_bucket.includes('180+')
                                ? 'error'
                                : product.aging_bucket.includes('91-180')
                                ? 'warning'
                                : 'default'
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Valuation Trends Tab */}
        <TabPanel value={tabValue} index={4}>
          <Typography variant="h6" gutterBottom>
            Stock Valuation Trends (Last 6 Months)
          </Typography>
          <Typography variant="body2" color="text.secondary" mb={3}>
            Monitor inventory value trends over time to identify patterns and optimize stock levels.
          </Typography>

          <Grid container spacing={3}>
            <Grid item xs={12}>
              <Typography variant="subtitle1" gutterBottom>
                Inventory Value Trend
              </Typography>
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={valuationTrends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(date) => new Date(date).toLocaleDateString('en-US', { month: 'short' })}
                  />
                  <YAxis yAxisId="left" tickFormatter={(value) => formatCurrency(value)} />
                  <YAxis yAxisId="right" orientation="right" />
                  <RechartsTooltip
                    formatter={(value: number, name: string) => {
                      if (name === 'total_value') return formatCurrency(value)
                      if (name === 'total_quantity') return formatNumber(value)
                      if (name === 'average_cost') return formatCurrency(value)
                      if (name === 'change_percentage') return `${value.toFixed(2)}%`
                      return value
                    }}
                  />
                  <Legend />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="total_value"
                    stroke="#0088FE"
                    strokeWidth={2}
                    name="Total Value"
                    dot={{ r: 4 }}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="total_quantity"
                    stroke="#00C49F"
                    strokeWidth={2}
                    name="Total Quantity"
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </Grid>

            <Grid item xs={12}>
              <Typography variant="subtitle1" gutterBottom>
                Average Cost Trend
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={valuationTrends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(date) => new Date(date).toLocaleDateString('en-US', { month: 'short' })}
                  />
                  <YAxis tickFormatter={(value) => formatCurrency(value)} />
                  <RechartsTooltip formatter={(value: number) => formatCurrency(value)} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="average_cost"
                    stroke="#FFBB28"
                    strokeWidth={2}
                    name="Average Cost per Unit"
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </Grid>

            <Grid item xs={12}>
              <Typography variant="subtitle1" gutterBottom>
                Monthly Valuation Details
              </Typography>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Month</TableCell>
                      <TableCell align="right">Total Value</TableCell>
                      <TableCell align="right">Total Quantity</TableCell>
                      <TableCell align="right">Avg Cost/Unit</TableCell>
                      <TableCell align="right">Change %</TableCell>
                      <TableCell>Trend</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {valuationTrends.map((trend) => (
                      <TableRow key={trend.date}>
                        <TableCell>
                          {new Date(trend.date).toLocaleDateString('en-US', {
                            month: 'long',
                            year: 'numeric',
                          })}
                        </TableCell>
                        <TableCell align="right">{formatCurrency(trend.total_value)}</TableCell>
                        <TableCell align="right">{formatNumber(trend.total_quantity)}</TableCell>
                        <TableCell align="right">{formatCurrency(trend.average_cost)}</TableCell>
                        <TableCell align="right">
                          <Box
                            display="flex"
                            alignItems="center"
                            justifyContent="flex-end"
                            color={trend.change_percentage > 0 ? 'success.main' : 'error.main'}
                          >
                            {trend.change_percentage > 0 ? (
                              <TrendingUp fontSize="small" />
                            ) : trend.change_percentage < 0 ? (
                              <TrendingDown fontSize="small" />
                            ) : null}
                            <Typography variant="body2" ml={0.5}>
                              {trend.change_percentage.toFixed(2)}%
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={
                              trend.change_percentage > 5
                                ? 'Growing'
                                : trend.change_percentage < -5
                                ? 'Declining'
                                : 'Stable'
                            }
                            size="small"
                            color={
                              trend.change_percentage > 5
                                ? 'success'
                                : trend.change_percentage < -5
                                ? 'error'
                                : 'default'
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Grid>
          </Grid>
        </TabPanel>
      </Card>
    </Box>
  )
}
