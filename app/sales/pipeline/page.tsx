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
  Tabs,
  Tab,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
} from '@mui/material'
import {
  TrendingUp,
  People,
  ShoppingCart,
  AttachMoney,
  Timeline,
  Assessment,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { SalesAnalyticsService } from '@/lib/services/sales-analytics'
import { createClient } from '@/lib/supabase'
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
  FunnelChart,
  Funnel,
  LabelList,
} from 'recharts'
import { formatCurrency } from '@/lib/utils/formatting'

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
      id={`pipeline-tabpanel-${index}`}
      aria-labelledby={`pipeline-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D']

export default function SalesPipelinePage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tabValue, setTabValue] = useState(0)
  const [dateRange, setDateRange] = useState('30')
  
  // Data states
  const [pipeline, setPipeline] = useState<any[]>([])
  const [conversionMetrics, setConversionMetrics] = useState<any>(null)
  const [forecast, setForecast] = useState<any[]>([])
  const [repPerformance, setRepPerformance] = useState<any[]>([])
  const [trends, setTrends] = useState<any[]>([])
  const [topProducts, setTopProducts] = useState<any[]>([])
  const [customerSegments, setCustomerSegments] = useState<any[]>([])

  const supabase = createClient()
  const analyticsService = new SalesAnalyticsService(supabase)

  useEffect(() => {
    if (sellerId) {
      loadData()
    }
  }, [sellerId, dateRange])

  const loadData = async () => {
    if (!sellerId) return

    try {
      setLoading(true)
      setError(null)

      const endDate = new Date()
      const startDate = new Date()
      startDate.setDate(startDate.getDate() - parseInt(dateRange))

      const filters = {
        start_date: startDate.toISOString().split('T')[0],
        end_date: endDate.toISOString().split('T')[0],
      }

      // Load all data in parallel
      const [
        pipelineData,
        conversionData,
        forecastData,
        repData,
        trendsData,
        productsData,
        segmentsData,
      ] = await Promise.all([
        analyticsService.getSalesPipeline(sellerId, filters),
        analyticsService.getConversionMetrics(sellerId, filters),
        analyticsService.getSalesForecast(sellerId, 6),
        analyticsService.getSalesRepPerformance(sellerId, filters),
        analyticsService.getSalesTrends(sellerId, {
          ...filters,
          granularity: parseInt(dateRange) > 90 ? 'month' : 'day',
        }),
        analyticsService.getTopProducts(sellerId, { ...filters, limit: 10 }),
        analyticsService.getCustomerSegments(sellerId, filters),
      ])

      setPipeline(pipelineData)
      setConversionMetrics(conversionData)
      setForecast(forecastData)
      setRepPerformance(repData)
      setTrends(trendsData)
      setTopProducts(productsData)
      setCustomerSegments(segmentsData)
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

  const handleDateRangeChange = (event: any) => {
    setDateRange(event.target.value)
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

  // Calculate summary metrics
  const totalPipelineValue = pipeline.reduce((sum, stage) => sum + stage.value, 0)
  const totalOrders = pipeline.reduce((sum, stage) => sum + stage.count, 0)
  const avgOrderValue = totalOrders > 0 ? totalPipelineValue / totalOrders : 0

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1">
          Sales Pipeline & Analytics
        </Typography>
        <Box display="flex" gap={2}>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Date Range</InputLabel>
            <Select value={dateRange} onChange={handleDateRangeChange} label="Date Range">
              <MenuItem value="7">Last 7 Days</MenuItem>
              <MenuItem value="30">Last 30 Days</MenuItem>
              <MenuItem value="90">Last 90 Days</MenuItem>
              <MenuItem value="180">Last 6 Months</MenuItem>
              <MenuItem value="365">Last Year</MenuItem>
            </Select>
          </FormControl>
          <Button variant="outlined" onClick={loadData}>
            Refresh
          </Button>
        </Box>
      </Box>

      {/* Summary Cards */}
      <Grid container spacing={3} mb={3}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" variant="body2">
                    Total Pipeline Value
                  </Typography>
                  <Typography variant="h5">
                    {formatCurrency(totalPipelineValue)}
                  </Typography>
                </Box>
                <AttachMoney color="primary" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" variant="body2">
                    Total Orders
                  </Typography>
                  <Typography variant="h5">{totalOrders}</Typography>
                </Box>
                <ShoppingCart color="primary" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" variant="body2">
                    Avg Order Value
                  </Typography>
                  <Typography variant="h5">
                    {formatCurrency(avgOrderValue)}
                  </Typography>
                </Box>
                <TrendingUp color="primary" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" variant="body2">
                    Conversion Rate
                  </Typography>
                  <Typography variant="h5">
                    {conversionMetrics?.overall_conversion.toFixed(1)}%
                  </Typography>
                </Box>
                <Assessment color="primary" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="sales analytics tabs">
          <Tab label="Pipeline" icon={<Timeline />} iconPosition="start" />
          <Tab label="Forecast" icon={<TrendingUp />} iconPosition="start" />
          <Tab label="Performance" icon={<People />} iconPosition="start" />
          <Tab label="Products" icon={<ShoppingCart />} iconPosition="start" />
        </Tabs>
      </Paper>

      {/* Pipeline Tab */}
      <TabPanel value={tabValue} index={0}>
        <Grid container spacing={3}>
          {/* Sales Funnel */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Sales Funnel
              </Typography>
              <ResponsiveContainer width="100%" height={400}>
                <FunnelChart>
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                  <Funnel
                    dataKey="value"
                    data={pipeline.filter(s => s.count > 0)}
                    isAnimationActive
                  >
                    <LabelList position="right" fill="#000" stroke="none" dataKey="stage" />
                    {pipeline.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Funnel>
                </FunnelChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          {/* Pipeline by Stage */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Pipeline by Stage
              </Typography>
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={pipeline}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="stage" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                  <Legend />
                  <Bar dataKey="value" fill="#8884d8" />
                  <Bar dataKey="count" fill="#82ca9d" />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>
        </Grid>
      </TabPanel>
    </Container>
  )
}