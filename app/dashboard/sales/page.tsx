'use client'

/**
 * Sales Analytics Dashboard
 * 
 * Provides comprehensive sales analytics including:
 * - Sales by product analysis
 * - Sales by customer analysis
 * - Sales by region visualization
 * - Sales rep performance metrics
 * - Sales trend forecasting
 * 
 * Requirements: 11.2
 */

import { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Grid,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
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
  LinearProgress,
} from '@mui/material'
import {
  TrendingUp,
  TrendingDown,
  ShoppingCart,
  People,
  CurrencyRupee,
  Assessment,
} from '@mui/icons-material'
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
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  AreaChart,
} from 'recharts'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { SalesAnalyticsService } from '@/lib/services/sales-analytics'
import { createClient } from '@/lib/supabase'
import { formatCurrency, formatNumber } from '@/lib/utils/formatting'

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
      id={`sales-tabpanel-${index}`}
      aria-labelledby={`sales-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D', '#FFC658', '#FF6B9D']

export default function SalesAnalyticsDashboard() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tabValue, setTabValue] = useState(0)
  const [dateRange, setDateRange] = useState('30')
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day')

  // Analytics data
  const [salesTrends, setSalesTrends] = useState<any[]>([])
  const [topProducts, setTopProducts] = useState<any[]>([])
  const [topCustomers, setTopCustomers] = useState<any[]>([])
  const [customerSegments, setCustomerSegments] = useState<any[]>([])
  const [repPerformance, setRepPerformance] = useState<any[]>([])
  const [salesForecast, setSalesForecast] = useState<any[]>([])
  const [conversionMetrics, setConversionMetrics] = useState<any>(null)
  const [pipeline, setPipeline] = useState<any[]>([])

  useEffect(() => {
    if (sellerId) {
      loadAnalytics()
    }
  }, [sellerId, dateRange, granularity])

  const loadAnalytics = async () => {
    if (!sellerId) return

    try {
      setLoading(true)
      setError(null)

      const supabase = createClient()
      const service = new SalesAnalyticsService(supabase)

      // Calculate date range
      const endDate = new Date()
      const startDate = new Date()
      startDate.setDate(startDate.getDate() - parseInt(dateRange))

      const filters = {
        start_date: startDate.toISOString().split('T')[0],
        end_date: endDate.toISOString().split('T')[0],
      }

      // Load all analytics in parallel
      const [
        trendsData,
        productsData,
        customersData,
        segmentsData,
        repsData,
        forecastData,
        conversionData,
        pipelineData,
      ] = await Promise.all([
        service.getSalesTrends(sellerId, { ...filters, granularity }),
        service.getTopProducts(sellerId, { ...filters, limit: 10 }),
        service.getTopProducts(sellerId, { ...filters, limit: 10 }), // Will be replaced with customer query
        service.getCustomerSegments(sellerId, filters),
        service.getSalesRepPerformance(sellerId, filters),
        service.getSalesForecast(sellerId, 6),
        service.getConversionMetrics(sellerId, filters),
        service.getSalesPipeline(sellerId, filters),
      ])

      setSalesTrends(trendsData)
      setTopProducts(productsData)
      setTopCustomers(customersData) // Placeholder
      setCustomerSegments(segmentsData)
      setRepPerformance(repsData)
      setSalesForecast(forecastData)
      setConversionMetrics(conversionData)
      setPipeline(pipelineData)
    } catch (err: any) {
      console.error('Error loading sales analytics:', err)
      setError(err.message || 'Failed to load sales analytics')
    } finally {
      setLoading(false)
    }
  }

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue)
  }

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <CircularProgress />
      </Box>
    )
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">{error}</Alert>
      </Box>
    )
  }

  // Calculate summary metrics
  const totalRevenue = salesTrends.reduce((sum, t) => sum + t.total_value, 0)
  const totalOrders = salesTrends.reduce((sum, t) => sum + t.orders_count, 0)
  const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0
  const revenueGrowth = salesTrends.length >= 2
    ? ((salesTrends[salesTrends.length - 1].total_value - salesTrends[0].total_value) / salesTrends[0].total_value) * 100
    : 0

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          Sales Analytics Dashboard
        </Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Period</InputLabel>
            <Select
              value={dateRange}
              label="Period"
              onChange={(e) => setDateRange(e.target.value)}
            >
              <MenuItem value="7">Last 7 Days</MenuItem>
              <MenuItem value="30">Last 30 Days</MenuItem>
              <MenuItem value="90">Last 90 Days</MenuItem>
              <MenuItem value="180">Last 6 Months</MenuItem>
              <MenuItem value="365">Last Year</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Granularity</InputLabel>
            <Select
              value={granularity}
              label="Granularity"
              onChange={(e) => setGranularity(e.target.value as any)}
            >
              <MenuItem value="day">Daily</MenuItem>
              <MenuItem value="week">Weekly</MenuItem>
              <MenuItem value="month">Monthly</MenuItem>
            </Select>
          </FormControl>
        </Box>
      </Box>

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="textSecondary" gutterBottom variant="body2">
                    Total Revenue
                  </Typography>
                  <Typography variant="h5">
                    {formatCurrency(totalRevenue)}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
                    {revenueGrowth >= 0 ? (
                      <TrendingUp color="success" fontSize="small" />
                    ) : (
                      <TrendingDown color="error" fontSize="small" />
                    )}
                    <Typography
                      variant="body2"
                      color={revenueGrowth >= 0 ? 'success.main' : 'error.main'}
                      sx={{ ml: 0.5 }}
                    >
                      {Math.abs(revenueGrowth).toFixed(1)}%
                    </Typography>
                  </Box>
                </Box>
                <CurrencyRupee sx={{ fontSize: 48, color: 'primary.main', opacity: 0.3 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="textSecondary" gutterBottom variant="body2">
                    Total Orders
                  </Typography>
                  <Typography variant="h5">
                    {formatNumber(totalOrders)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
                    {salesTrends.length} periods
                  </Typography>
                </Box>
                <ShoppingCart sx={{ fontSize: 48, color: 'success.main', opacity: 0.3 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="textSecondary" gutterBottom variant="body2">
                    Avg Order Value
                  </Typography>
                  <Typography variant="h5">
                    {formatCurrency(avgOrderValue)}
                  </Typography>
                  <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
                    Per order
                  </Typography>
                </Box>
                <Assessment sx={{ fontSize: 48, color: 'info.main', opacity: 0.3 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                  <Typography color="textSecondary" gutterBottom variant="body2">
                    Conversion Rate
                  </Typography>
                  <Typography variant="h5">
                    {conversionMetrics?.overall_conversion.toFixed(1)}%
                  </Typography>
                  <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
                    Overall
                  </Typography>
                </Box>
                <People sx={{ fontSize: 48, color: 'warning.main', opacity: 0.3 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs */}
      <Card>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="sales analytics tabs">
            <Tab label="Sales Trends" />
            <Tab label="Products" />
            <Tab label="Customers" />
            <Tab label="Sales Reps" />
            <Tab label="Forecast" />
            <Tab label="Pipeline" />
          </Tabs>
        </Box>

        {/* Sales Trends Tab */}
        <TabPanel value={tabValue} index={0}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Sales Trends Over Time
            </Typography>
            <ResponsiveContainer width="100%" height={400}>
              <AreaChart data={salesTrends}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis yAxisId="left" />
                <YAxis yAxisId="right" orientation="right" />
                <Tooltip
                  formatter={(value: any, name: string) => {
                    if (name === 'total_value') return [formatCurrency(value), 'Revenue']
                    if (name === 'orders_count') return [formatNumber(value), 'Orders']
                    if (name === 'average_order_value') return [formatCurrency(value), 'Avg Order']
                    return [value, name]
                  }}
                />
                <Legend />
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="total_value"
                  stroke="#8884d8"
                  fill="#8884d8"
                  fillOpacity={0.6}
                  name="Revenue"
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="orders_count"
                  stroke="#82ca9d"
                  name="Orders"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </TabPanel>

        {/* Products Tab */}
        <TabPanel value={tabValue} index={1}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Top Performing Products
            </Typography>
            <Grid container spacing={3}>
              <Grid item xs={12} md={8}>
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Product</TableCell>
                        <TableCell>SKU</TableCell>
                        <TableCell align="right">Quantity Sold</TableCell>
                        <TableCell align="right">Revenue</TableCell>
                        <TableCell align="right">Orders</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {topProducts.map((product, index) => (
                        <TableRow key={product.product_id}>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                              <Chip
                                label={index + 1}
                                size="small"
                                color={index < 3 ? 'primary' : 'default'}
                                sx={{ mr: 1 }}
                              />
                              {product.product_name}
                            </Box>
                          </TableCell>
                          <TableCell>{product.sku}</TableCell>
                          <TableCell align="right">{formatNumber(product.quantity_sold)}</TableCell>
                          <TableCell align="right">{formatCurrency(product.total_value)}</TableCell>
                          <TableCell align="right">{formatNumber(product.order_count)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Grid>
              <Grid item xs={12} md={4}>
                <Typography variant="subtitle2" gutterBottom>
                  Revenue Distribution
                </Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={topProducts.slice(0, 5)}
                      dataKey="total_value"
                      nameKey="product_name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label={(entry) => `${entry.product_name.substring(0, 15)}...`}
                    >
                      {topProducts.slice(0, 5).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: any) => formatCurrency(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </Grid>
            </Grid>
          </CardContent>
        </TabPanel>

        {/* Customers Tab */}
        <TabPanel value={tabValue} index={2}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Customer Analysis
            </Typography>
            <Grid container spacing={3}>
              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" gutterBottom>
                  Customer Segments
                </Typography>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={customerSegments}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="segment" />
                    <YAxis />
                    <Tooltip
                      formatter={(value: any, name: string) => {
                        if (name === 'total_value') return [formatCurrency(value), 'Revenue']
                        return [formatNumber(value), name]
                      }}
                    />
                    <Legend />
                    <Bar dataKey="total_value" fill="#8884d8" name="Revenue" />
                    <Bar dataKey="customer_count" fill="#82ca9d" name="Customers" />
                  </BarChart>
                </ResponsiveContainer>
              </Grid>
              <Grid item xs={12} md={6}>
                <Typography variant="subtitle2" gutterBottom>
                  Segment Metrics
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Segment</TableCell>
                        <TableCell align="right">Customers</TableCell>
                        <TableCell align="right">Avg Order Value</TableCell>
                        <TableCell align="right">Total Revenue</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {customerSegments.map((segment) => (
                        <TableRow key={segment.segment}>
                          <TableCell>
                            <Chip label={segment.segment} size="small" />
                          </TableCell>
                          <TableCell align="right">{formatNumber(segment.customer_count)}</TableCell>
                          <TableCell align="right">{formatCurrency(segment.average_order_value)}</TableCell>
                          <TableCell align="right">{formatCurrency(segment.total_value)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Grid>
            </Grid>
          </CardContent>
        </TabPanel>

        {/* Sales Reps Tab */}
        <TabPanel value={tabValue} index={3}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Sales Rep Performance
            </Typography>
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Sales Rep</TableCell>
                    <TableCell align="right">Orders</TableCell>
                    <TableCell align="right">Total Revenue</TableCell>
                    <TableCell align="right">Avg Order Value</TableCell>
                    <TableCell align="right">Conversion Rate</TableCell>
                    <TableCell>Performance</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {repPerformance.map((rep, index) => (
                    <TableRow key={rep.rep_id}>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <Chip
                            label={index + 1}
                            size="small"
                            color={index < 3 ? 'primary' : 'default'}
                            sx={{ mr: 1 }}
                          />
                          {rep.rep_name}
                        </Box>
                      </TableCell>
                      <TableCell align="right">{formatNumber(rep.total_orders)}</TableCell>
                      <TableCell align="right">{formatCurrency(rep.total_value)}</TableCell>
                      <TableCell align="right">{formatCurrency(rep.average_order_value)}</TableCell>
                      <TableCell align="right">{rep.conversion_rate.toFixed(1)}%</TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', width: 150 }}>
                          <LinearProgress
                            variant="determinate"
                            value={Math.min(rep.conversion_rate, 100)}
                            sx={{ flexGrow: 1, mr: 1 }}
                          />
                          <Typography variant="body2" color="textSecondary">
                            {rep.conversion_rate.toFixed(0)}%
                          </Typography>
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </TabPanel>

        {/* Forecast Tab */}
        <TabPanel value={tabValue} index={4}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Sales Forecast (Next 6 Periods)
            </Typography>
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={salesForecast}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="period" />
                <YAxis />
                <Tooltip formatter={(value: any) => formatCurrency(value)} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="forecasted_value"
                  stroke="#8884d8"
                  strokeDasharray="5 5"
                  name="Forecast"
                />
                <Line
                  type="monotone"
                  dataKey="actual_value"
                  stroke="#82ca9d"
                  name="Actual"
                />
              </LineChart>
            </ResponsiveContainer>
            <Box sx={{ mt: 3 }}>
              <Typography variant="subtitle2" gutterBottom>
                Forecast Details
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Period</TableCell>
                      <TableCell align="right">Forecasted</TableCell>
                      <TableCell align="right">Actual</TableCell>
                      <TableCell align="right">Variance</TableCell>
                      <TableCell align="right">Variance %</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {salesForecast.map((forecast) => (
                      <TableRow key={forecast.period}>
                        <TableCell>{forecast.period}</TableCell>
                        <TableCell align="right">{formatCurrency(forecast.forecasted_value)}</TableCell>
                        <TableCell align="right">
                          {forecast.actual_value > 0 ? formatCurrency(forecast.actual_value) : '-'}
                        </TableCell>
                        <TableCell align="right">
                          {forecast.actual_value > 0 ? formatCurrency(forecast.variance) : '-'}
                        </TableCell>
                        <TableCell align="right">
                          {forecast.actual_value > 0 ? (
                            <Chip
                              label={`${forecast.variance_percentage.toFixed(1)}%`}
                              size="small"
                              color={forecast.variance_percentage >= 0 ? 'success' : 'error'}
                            />
                          ) : (
                            '-'
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          </CardContent>
        </TabPanel>

        {/* Pipeline Tab */}
        <TabPanel value={tabValue} index={5}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Sales Pipeline
            </Typography>
            <Grid container spacing={3}>
              <Grid item xs={12} md={8}>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={pipeline} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" />
                    <YAxis dataKey="stage" type="category" width={100} />
                    <Tooltip
                      formatter={(value: any, name: string) => {
                        if (name === 'value') return [formatCurrency(value), 'Value']
                        return [formatNumber(value), name]
                      }}
                    />
                    <Legend />
                    <Bar dataKey="value" fill="#8884d8" name="Value" />
                    <Bar dataKey="count" fill="#82ca9d" name="Count" />
                  </BarChart>
                </ResponsiveContainer>
              </Grid>
              <Grid item xs={12} md={4}>
                <Typography variant="subtitle2" gutterBottom>
                  Conversion Funnel
                </Typography>
                <Box sx={{ mt: 2 }}>
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="body2" color="textSecondary">
                      Draft → Confirmed
                    </Typography>
                    <LinearProgress
                      variant="determinate"
                      value={conversionMetrics?.draft_to_confirmed || 0}
                      sx={{ mt: 1 }}
                    />
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      {conversionMetrics?.draft_to_confirmed.toFixed(1)}%
                    </Typography>
                  </Box>
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="body2" color="textSecondary">
                      Confirmed → Shipped
                    </Typography>
                    <LinearProgress
                      variant="determinate"
                      value={conversionMetrics?.confirmed_to_shipped || 0}
                      sx={{ mt: 1 }}
                    />
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      {conversionMetrics?.confirmed_to_shipped.toFixed(1)}%
                    </Typography>
                  </Box>
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="body2" color="textSecondary">
                      Shipped → Delivered
                    </Typography>
                    <LinearProgress
                      variant="determinate"
                      value={conversionMetrics?.shipped_to_delivered || 0}
                      sx={{ mt: 1 }}
                    />
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      {conversionMetrics?.shipped_to_delivered.toFixed(1)}%
                    </Typography>
                  </Box>
                  <Box sx={{ p: 2, bgcolor: 'primary.light', borderRadius: 1 }}>
                    <Typography variant="body2" color="primary.contrastText">
                      Overall Conversion
                    </Typography>
                    <Typography variant="h4" color="primary.contrastText">
                      {conversionMetrics?.overall_conversion.toFixed(1)}%
                    </Typography>
                  </Box>
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </TabPanel>
      </Card>
    </Box>
  )
}
