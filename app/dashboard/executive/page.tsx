'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Container,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  CircularProgress,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tab,
} from '@mui/material'
import {
  TrendingUp,
  TrendingDown,
  CurrencyRupee,
  ShoppingCart,
  People,
  Inventory,
  AccountBalance,
  Assessment,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { ExecutiveAnalyticsService } from '@/lib/services/executive-analytics'
import { createClient } from '@/lib/supabase'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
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
      id={`executive-tabpanel-${index}`}
      aria-labelledby={`executive-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D']

export default function ExecutiveDashboardPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tabValue, setTabValue] = useState(0)
  const [period, setPeriod] = useState('month')
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('month')
  
  // Data states
  const [kpis, setKpis] = useState<any>(null)
  const [revenueTrends, setRevenueTrends] = useState<any[]>([])
  const [cashFlowTrends, setCashFlowTrends] = useState<any[]>([])
  const [topProducts, setTopProducts] = useState<any[]>([])
  const [topCustomers, setTopCustomers] = useState<any[]>([])
  const [topCategories, setTopCategories] = useState<any[]>([])
  const [departmentPerformance, setDepartmentPerformance] = useState<any[]>([])

  const supabase = createClient()
  const analyticsService = new ExecutiveAnalyticsService(supabase)

  useEffect(() => {
    if (sellerId) {
      loadData()
    }
  }, [sellerId, period, granularity])

  const loadData = async () => {
    if (!sellerId) return

    try {
      setLoading(true)
      setError(null)

      const { currentStart, currentEnd, previousStart, previousEnd } = getDateRanges(period)

      // Load all data in parallel
      const [
        kpisData,
        revenueData,
        cashFlowData,
        productsData,
        customersData,
        categoriesData,
        deptData,
      ] = await Promise.all([
        analyticsService.getExecutiveKPIs(
          sellerId,
          currentStart,
          currentEnd,
          previousStart,
          previousEnd
        ),
        analyticsService.getRevenueTrends(sellerId, currentStart, currentEnd, granularity),
        analyticsService.getCashFlowTrends(sellerId, currentStart, currentEnd, granularity === 'day' ? 'month' : 'month'),
        analyticsService.getTopPerformers(sellerId, currentStart, currentEnd, 'product', 10),
        analyticsService.getTopPerformers(sellerId, currentStart, currentEnd, 'customer', 10),
        analyticsService.getTopPerformers(sellerId, currentStart, currentEnd, 'category', 10),
        analyticsService.getDepartmentPerformance(sellerId, currentStart, currentEnd),
      ])

      setKpis(kpisData)
      setRevenueTrends(revenueData)
      setCashFlowTrends(cashFlowData)
      setTopProducts(productsData)
      setTopCustomers(customersData)
      setTopCategories(categoriesData)
      setDepartmentPerformance(deptData)
    } catch (err: any) {
      console.error('Error loading executive dashboard:', err)
      setError(err.message || 'Failed to load dashboard data')
    } finally {
      setLoading(false)
    }
  }

  const getDateRanges = (period: string) => {
    const currentEnd = new Date()
    const currentStart = new Date()
    const previousEnd = new Date()
    const previousStart = new Date()

    switch (period) {
      case 'week':
        currentStart.setDate(currentEnd.getDate() - 7)
        previousStart.setDate(previousEnd.getDate() - 14)
        previousEnd.setDate(previousEnd.getDate() - 7)
        break
      case 'month':
        currentStart.setMonth(currentEnd.getMonth() - 1)
        previousStart.setMonth(previousEnd.getMonth() - 2)
        previousEnd.setMonth(previousEnd.getMonth() - 1)
        break
      case 'quarter':
        currentStart.setMonth(currentEnd.getMonth() - 3)
        previousStart.setMonth(previousEnd.getMonth() - 6)
        previousEnd.setMonth(previousEnd.getMonth() - 3)
        break
      case 'year':
        currentStart.setFullYear(currentEnd.getFullYear() - 1)
        previousStart.setFullYear(previousEnd.getFullYear() - 2)
        previousEnd.setFullYear(previousEnd.getFullYear() - 1)
        break
    }

    return {
      currentStart: currentStart.toISOString().split('T')[0],
      currentEnd: currentEnd.toISOString().split('T')[0],
      previousStart: previousStart.toISOString().split('T')[0],
      previousEnd: previousEnd.toISOString().split('T')[0],
    }
  }

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue)
  }

  const renderKPICard = (
    title: string,
    current: number,
    previous: number,
    changePercentage: number,
    icon: React.ReactNode,
    format: 'currency' | 'number' = 'currency'
  ) => {
    const isPositive = changePercentage >= 0
    const formattedCurrent = format === 'currency' ? formatCurrency(current) : formatNumber(current)
    const formattedPrevious = format === 'currency' ? formatCurrency(previous) : formatNumber(previous)

    return (
      <Card>
        <CardContent>
          <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
            <Typography color="textSecondary" variant="body2">
              {title}
            </Typography>
            {icon}
          </Box>
          <Typography variant="h4" gutterBottom>
            {formattedCurrent}
          </Typography>
          <Box display="flex" alignItems="center" gap={1}>
            {isPositive ? (
              <TrendingUp color="success" fontSize="small" />
            ) : (
              <TrendingDown color="error" fontSize="small" />
            )}
            <Typography
              variant="body2"
              color={isPositive ? 'success.main' : 'error.main'}
              fontWeight="bold"
            >
              {Math.abs(changePercentage).toFixed(1)}%
            </Typography>
            <Typography variant="body2" color="textSecondary">
              vs {formattedPrevious}
            </Typography>
          </Box>
        </CardContent>
      </Card>
    )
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
      <Container maxWidth="lg" sx={{ mt: 4 }}>
        <Alert severity="error">{error}</Alert>
      </Container>
    )
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1">
          Executive Dashboard
        </Typography>
        <Box display="flex" gap={2}>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Period</InputLabel>
            <Select value={period} onChange={(e) => setPeriod(e.target.value)} label="Period">
              <MenuItem value="week">Last Week</MenuItem>
              <MenuItem value="month">Last Month</MenuItem>
              <MenuItem value="quarter">Last Quarter</MenuItem>
              <MenuItem value="year">Last Year</MenuItem>
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Granularity</InputLabel>
            <Select
              value={granularity}
              onChange={(e) => setGranularity(e.target.value as any)}
              label="Granularity"
            >
              <MenuItem value="day">Daily</MenuItem>
              <MenuItem value="week">Weekly</MenuItem>
              <MenuItem value="month">Monthly</MenuItem>
            </Select>
          </FormControl>
          <Button variant="outlined" onClick={loadData}>
            Refresh
          </Button>
        </Box>
      </Box>

      {/* KPI Cards */}
      <Grid container spacing={3} mb={3}>
        <Grid item xs={12} sm={6} md={4}>
          {kpis && renderKPICard(
            'Revenue',
            kpis.revenue.current,
            kpis.revenue.previous,
            kpis.revenue.change_percentage,
            <CurrencyRupee color="primary" sx={{ fontSize: 40 }} />
          )}
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          {kpis && renderKPICard(
            'Profit',
            kpis.profit.current,
            kpis.profit.previous,
            kpis.profit.change_percentage,
            <Assessment color="success" sx={{ fontSize: 40 }} />
          )}
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          {kpis && renderKPICard(
            'Cash Flow',
            kpis.cash_flow.current,
            kpis.cash_flow.previous,
            kpis.cash_flow.change_percentage,
            <AccountBalance color="info" sx={{ fontSize: 40 }} />
          )}
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          {kpis && renderKPICard(
            'Orders',
            kpis.orders.current,
            kpis.orders.previous,
            kpis.orders.change_percentage,
            <ShoppingCart color="primary" sx={{ fontSize: 40 }} />,
            'number'
          )}
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          {kpis && (
            <Card>
              <CardContent>
                <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
                  <Typography color="textSecondary" variant="body2">
                    Customers
                  </Typography>
                  <People color="primary" sx={{ fontSize: 40 }} />
                </Box>
                <Typography variant="h4" gutterBottom>
                  {formatNumber(kpis.customers.active)}
                </Typography>
                <Box display="flex" alignItems="center" gap={1}>
                  <Chip
                    label={`+${kpis.customers.new} new`}
                    color="success"
                    size="small"
                  />
                  <Typography variant="body2" color="textSecondary">
                    {kpis.customers.change_percentage >= 0 ? '+' : ''}
                    {kpis.customers.change_percentage.toFixed(1)}% growth
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          )}
        </Grid>
        <Grid item xs={12} sm={6} md={4}>
          {kpis && renderKPICard(
            'Inventory Value',
            kpis.inventory_value.current,
            kpis.inventory_value.previous,
            kpis.inventory_value.change_percentage,
            <Inventory color="warning" sx={{ fontSize: 40 }} />
          )}
        </Grid>
      </Grid>

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="executive dashboard tabs">
          <Tab label="Revenue & Profit" />
          <Tab label="Cash Flow" />
          <Tab label="Top Performers" />
          <Tab label="Departments" />
        </Tabs>
      </Paper>

      {/* Revenue & Profit Tab */}
      <TabPanel value={tabValue} index={0}>
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Revenue and Profit Trends
              </Typography>
              <ResponsiveContainer width="100%" height={400}>
                <AreaChart data={revenueTrends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="period" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stackId="1"
                    stroke="#0088FE"
                    fill="#0088FE"
                    name="Revenue"
                  />
                  <Area
                    type="monotone"
                    dataKey="cost"
                    stackId="2"
                    stroke="#FF8042"
                    fill="#FF8042"
                    name="Cost"
                  />
                  <Area
                    type="monotone"
                    dataKey="profit"
                    stroke="#00C49F"
                    fill="#00C49F"
                    name="Profit"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Profit Margin Trend
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={revenueTrends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="period" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => `${value}%`} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="profit_margin"
                    stroke="#8884d8"
                    strokeWidth={2}
                    name="Profit Margin %"
                  />
                </LineChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Revenue vs Cost Comparison
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={revenueTrends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="period" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                  <Legend />
                  <Bar dataKey="revenue" fill="#0088FE" name="Revenue" />
                  <Bar dataKey="cost" fill="#FF8042" name="Cost" />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>
        </Grid>
      </TabPanel>

      {/* Cash Flow Tab */}
      <TabPanel value={tabValue} index={1}>
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Cash Flow Analysis
              </Typography>
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={cashFlowTrends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="period" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                  <Legend />
                  <Bar dataKey="operating" fill="#00C49F" name="Operating Activities" />
                  <Bar dataKey="investing" fill="#0088FE" name="Investing Activities" />
                  <Bar dataKey="financing" fill="#FFBB28" name="Financing Activities" />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Net Cash Flow Trend
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={cashFlowTrends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="period" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="net_cash_flow"
                    stroke="#8884d8"
                    strokeWidth={3}
                    name="Net Cash Flow"
                  />
                </LineChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>
        </Grid>
      </TabPanel>

      {/* Top Performers Tab */}
      <TabPanel value={tabValue} index={2}>
        <Grid container spacing={3}>
          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Top Products
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Product</TableCell>
                      <TableCell align="right">Revenue</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {topProducts.slice(0, 5).map((product, index) => (
                      <TableRow key={product.id}>
                        <TableCell>
                          <Box display="flex" alignItems="center" gap={1}>
                            <Chip label={index + 1} size="small" color="primary" />
                            <Typography variant="body2">{product.name}</Typography>
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight="bold">
                            {formatCurrency(product.revenue)}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Top Customers
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Customer</TableCell>
                      <TableCell align="right">Revenue</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {topCustomers.slice(0, 5).map((customer, index) => (
                      <TableRow key={customer.id}>
                        <TableCell>
                          <Box display="flex" alignItems="center" gap={1}>
                            <Chip label={index + 1} size="small" color="success" />
                            <Typography variant="body2">{customer.name}</Typography>
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight="bold">
                            {formatCurrency(customer.revenue)}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </Grid>

          <Grid item xs={12} md={4}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Top Categories
              </Typography>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={topCategories.slice(0, 5)}
                    dataKey="revenue"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label={(entry) => entry.name}
                  >
                    {topCategories.slice(0, 5).map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                </PieChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>
        </Grid>
      </TabPanel>

      {/* Departments Tab */}
      <TabPanel value={tabValue} index={3}>
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" gutterBottom>
            Department Performance
          </Typography>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Department</TableCell>
                  <TableCell align="right">Revenue</TableCell>
                  <TableCell align="right">Expenses</TableCell>
                  <TableCell align="right">Profit</TableCell>
                  <TableCell align="right">Profit Margin</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {departmentPerformance.map((dept) => (
                  <TableRow key={dept.department}>
                    <TableCell>
                      <Typography variant="body2" fontWeight="bold">
                        {dept.department}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">{formatCurrency(dept.revenue)}</TableCell>
                    <TableCell align="right">{formatCurrency(dept.expenses)}</TableCell>
                    <TableCell align="right">
                      <Typography
                        variant="body2"
                        color={dept.profit >= 0 ? 'success.main' : 'error.main'}
                        fontWeight="bold"
                      >
                        {formatCurrency(dept.profit)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Chip
                        label={`${dept.profit_margin.toFixed(1)}%`}
                        color={dept.profit_margin >= 20 ? 'success' : dept.profit_margin >= 10 ? 'warning' : 'error'}
                        size="small"
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      </TabPanel>
    </Container>
  )
}
