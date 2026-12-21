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
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material'
import {
  TrendingUp,
  People,
  AttachMoney,
  Assessment,
  Speed,
  CheckCircle,
  Cancel,
  Timeline,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { CRMAnalyticsService } from '@/lib/services/crm-analytics'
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
  AreaChart,
  Area,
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
      id={`crm-tabpanel-${index}`}
      aria-labelledby={`crm-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D']

export default function CRMDashboardPage() {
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
  const [salesVelocity, setSalesVelocity] = useState<any>(null)
  const [winLossAnalysis, setWinLossAnalysis] = useState<any>(null)
  const [customerMetrics, setCustomerMetrics] = useState<any>(null)
  const [interactionMetrics, setInteractionMetrics] = useState<any>(null)
  const [supportMetrics, setSupportMetrics] = useState<any>(null)
  const [trends, setTrends] = useState<any[]>([])

  const supabase = createClient()
  const analyticsService = new CRMAnalyticsService(supabase)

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
        velocityData,
        winLossData,
        customerData,
        interactionData,
        supportData,
        trendsData,
      ] = await Promise.all([
        analyticsService.getSalesPipeline(sellerId, filters),
        analyticsService.getConversionMetrics(sellerId, filters),
        analyticsService.getSalesVelocity(sellerId, filters),
        analyticsService.getWinLossAnalysis(sellerId, filters),
        analyticsService.getCustomerMetrics(sellerId, filters),
        analyticsService.getInteractionMetrics(sellerId, filters),
        analyticsService.getSupportMetrics(sellerId, filters),
        analyticsService.getCRMTrends(sellerId, filters),
      ])

      setPipeline(pipelineData)
      setConversionMetrics(conversionData)
      setSalesVelocity(velocityData)
      setWinLossAnalysis(winLossData)
      setCustomerMetrics(customerData)
      setInteractionMetrics(interactionData)
      setSupportMetrics(supportData)
      setTrends(trendsData)
    } catch (err: any) {
      console.error('Error loading CRM analytics:', err)
      setError(err.message || 'Failed to load CRM analytics')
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

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1">
          CRM Dashboard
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
                    {formatCurrency(pipeline.reduce((sum, s) => sum + s.value, 0))}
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
                    Active Customers
                  </Typography>
                  <Typography variant="h5">{customerMetrics?.active_customers || 0}</Typography>
                </Box>
                <People color="primary" sx={{ fontSize: 40 }} />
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
                    {conversionMetrics?.overall_conversion?.toFixed(1) || 0}%
                  </Typography>
                </Box>
                <Assessment color="primary" sx={{ fontSize: 40 }} />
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
                    Sales Velocity
                  </Typography>
                  <Typography variant="h5">
                    {salesVelocity?.velocity_days?.toFixed(1) || 0} days
                  </Typography>
                </Box>
                <Speed color="primary" sx={{ fontSize: 40 }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="crm dashboard tabs">
          <Tab label="Pipeline" icon={<Timeline />} iconPosition="start" />
          <Tab label="Conversion" icon={<TrendingUp />} iconPosition="start" />
          <Tab label="Win/Loss" icon={<Assessment />} iconPosition="start" />
          <Tab label="Customers" icon={<People />} iconPosition="start" />
        </Tabs>
      </Paper>

      {/* Pipeline Tab */}
      <TabPanel value={tabValue} index={0}>
        <Grid container spacing={3}>
          {/* Sales Funnel */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Sales Pipeline Funnel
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
                  <Bar dataKey="value" fill="#8884d8" name="Value" />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          {/* Sales Velocity Metrics */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Sales Velocity Metrics
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Box textAlign="center" p={2}>
                    <Typography variant="h4" color="primary">
                      {salesVelocity?.velocity_days?.toFixed(1) || 0}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      Avg Days to Close
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Box textAlign="center" p={2}>
                    <Typography variant="h4" color="primary">
                      {formatCurrency(salesVelocity?.avg_deal_size || 0)}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      Avg Deal Size
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Box textAlign="center" p={2}>
                    <Typography variant="h4" color="primary">
                      {salesVelocity?.deals_in_pipeline || 0}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      Deals in Pipeline
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Box textAlign="center" p={2}>
                    <Typography variant="h4" color="primary">
                      {formatCurrency(salesVelocity?.daily_velocity || 0)}
                    </Typography>
                    <Typography variant="body2" color="textSecondary">
                      Daily Velocity
                    </Typography>
                  </Box>
                </Grid>
              </Grid>
            </Paper>
          </Grid>

          {/* Trend Chart */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Sales Trend
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => formatCurrency(value)} />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="total_value"
                    stroke="#8884d8"
                    fill="#8884d8"
                    name="Sales Value"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>
        </Grid>
      </TabPanel>

      {/* Conversion Tab */}
      <TabPanel value={tabValue} index={1}>
        <Grid container spacing={3}>
          {/* Conversion Funnel */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Conversion Rates
              </Typography>
              <Box mt={3}>
                {conversionMetrics && (
                  <>
                    <Box mb={3}>
                      <Box display="flex" justifyContent="space-between" mb={1}>
                        <Typography variant="body2">Draft → Confirmed</Typography>
                        <Typography variant="body2" fontWeight="bold">
                          {conversionMetrics.draft_to_confirmed?.toFixed(1)}%
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          height: 8,
                          bgcolor: 'grey.200',
                          borderRadius: 1,
                          overflow: 'hidden',
                        }}
                      >
                        <Box
                          sx={{
                            height: '100%',
                            width: `${conversionMetrics.draft_to_confirmed}%`,
                            bgcolor: 'primary.main',
                          }}
                        />
                      </Box>
                    </Box>
                    <Box mb={3}>
                      <Box display="flex" justifyContent="space-between" mb={1}>
                        <Typography variant="body2">Confirmed → Shipped</Typography>
                        <Typography variant="body2" fontWeight="bold">
                          {conversionMetrics.confirmed_to_shipped?.toFixed(1)}%
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          height: 8,
                          bgcolor: 'grey.200',
                          borderRadius: 1,
                          overflow: 'hidden',
                        }}
                      >
                        <Box
                          sx={{
                            height: '100%',
                            width: `${conversionMetrics.confirmed_to_shipped}%`,
                            bgcolor: 'success.main',
                          }}
                        />
                      </Box>
                    </Box>
                    <Box mb={3}>
                      <Box display="flex" justifyContent="space-between" mb={1}>
                        <Typography variant="body2">Shipped → Delivered</Typography>
                        <Typography variant="body2" fontWeight="bold">
                          {conversionMetrics.shipped_to_delivered?.toFixed(1)}%
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          height: 8,
                          bgcolor: 'grey.200',
                          borderRadius: 1,
                          overflow: 'hidden',
                        }}
                      >
                        <Box
                          sx={{
                            height: '100%',
                            width: `${conversionMetrics.shipped_to_delivered}%`,
                            bgcolor: 'info.main',
                          }}
                        />
                      </Box>
                    </Box>
                    <Box>
                      <Box display="flex" justifyContent="space-between" mb={1}>
                        <Typography variant="body2" fontWeight="bold">
                          Overall Conversion
                        </Typography>
                        <Typography variant="body2" fontWeight="bold" color="primary">
                          {conversionMetrics.overall_conversion?.toFixed(1)}%
                        </Typography>
                      </Box>
                      <Box
                        sx={{
                          height: 12,
                          bgcolor: 'grey.200',
                          borderRadius: 1,
                          overflow: 'hidden',
                        }}
                      >
                        <Box
                          sx={{
                            height: '100%',
                            width: `${conversionMetrics.overall_conversion}%`,
                            bgcolor: 'warning.main',
                          }}
                        />
                      </Box>
                    </Box>
                  </>
                )}
              </Box>
            </Paper>
          </Grid>

          {/* Conversion Metrics Chart */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Stage Conversion Comparison
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart
                  data={[
                    {
                      stage: 'Draft → Confirmed',
                      rate: conversionMetrics?.draft_to_confirmed || 0,
                    },
                    {
                      stage: 'Confirmed → Shipped',
                      rate: conversionMetrics?.confirmed_to_shipped || 0,
                    },
                    {
                      stage: 'Shipped → Delivered',
                      rate: conversionMetrics?.shipped_to_delivered || 0,
                    },
                  ]}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="stage" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => `${value.toFixed(1)}%`} />
                  <Bar dataKey="rate" fill="#82ca9d" name="Conversion Rate %" />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          {/* Interaction Metrics */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Customer Interactions
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={interactionMetrics?.by_type || []}
                    dataKey="count"
                    nameKey="type"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label
                  >
                    {(interactionMetrics?.by_type || []).map((entry: any, index: number) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          {/* Support Metrics */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Support Ticket Status
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={supportMetrics?.by_status || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="status" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="count" fill="#8884d8" name="Tickets" />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>
        </Grid>
      </TabPanel>

      {/* Win/Loss Tab */}
      <TabPanel value={tabValue} index={2}>
        <Grid container spacing={3}>
          {/* Win/Loss Summary */}
          <Grid item xs={12} md={4}>
            <Card sx={{ bgcolor: 'success.light', color: 'success.contrastText' }}>
              <CardContent>
                <Box display="flex" alignItems="center" justifyContent="space-between">
                  <Box>
                    <Typography variant="h6">Won Deals</Typography>
                    <Typography variant="h3">{winLossAnalysis?.won_count || 0}</Typography>
                    <Typography variant="body2">
                      {formatCurrency(winLossAnalysis?.won_value || 0)}
                    </Typography>
                  </Box>
                  <CheckCircle sx={{ fontSize: 60, opacity: 0.7 }} />
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={4}>
            <Card sx={{ bgcolor: 'error.light', color: 'error.contrastText' }}>
              <CardContent>
                <Box display="flex" alignItems="center" justifyContent="space-between">
                  <Box>
                    <Typography variant="h6">Lost Deals</Typography>
                    <Typography variant="h3">{winLossAnalysis?.lost_count || 0}</Typography>
                    <Typography variant="body2">
                      {formatCurrency(winLossAnalysis?.lost_value || 0)}
                    </Typography>
                  </Box>
                  <Cancel sx={{ fontSize: 60, opacity: 0.7 }} />
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={4}>
            <Card sx={{ bgcolor: 'primary.light', color: 'primary.contrastText' }}>
              <CardContent>
                <Box display="flex" alignItems="center" justifyContent="space-between">
                  <Box>
                    <Typography variant="h6">Win Rate</Typography>
                    <Typography variant="h3">
                      {winLossAnalysis?.win_rate?.toFixed(1) || 0}%
                    </Typography>
                    <Typography variant="body2">
                      {winLossAnalysis?.total_deals || 0} total deals
                    </Typography>
                  </Box>
                  <Assessment sx={{ fontSize: 60, opacity: 0.7 }} />
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* Win/Loss Chart */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Win/Loss Distribution
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={[
                      { name: 'Won', value: winLossAnalysis?.won_count || 0 },
                      { name: 'Lost', value: winLossAnalysis?.lost_count || 0 },
                      {
                        name: 'In Progress',
                        value: winLossAnalysis?.in_progress_count || 0,
                      },
                    ]}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label
                  >
                    <Cell fill="#4caf50" />
                    <Cell fill="#f44336" />
                    <Cell fill="#ff9800" />
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          {/* Loss Reasons */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Top Loss Reasons
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Reason</TableCell>
                      <TableCell align="right">Count</TableCell>
                      <TableCell align="right">Value Lost</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(winLossAnalysis?.loss_reasons || []).map((reason: any, index: number) => (
                      <TableRow key={index}>
                        <TableCell>{reason.reason || 'Unknown'}</TableCell>
                        <TableCell align="right">{reason.count}</TableCell>
                        <TableCell align="right">{formatCurrency(reason.value)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </Grid>

          {/* Win/Loss Trend */}
          <Grid item xs={12}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Win/Loss Trend Over Time
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={winLossAnalysis?.trend || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="period" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="won" stroke="#4caf50" name="Won" />
                  <Line type="monotone" dataKey="lost" stroke="#f44336" name="Lost" />
                </LineChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>
        </Grid>
      </TabPanel>

      {/* Customers Tab */}
      <TabPanel value={tabValue} index={3}>
        <Grid container spacing={3}>
          {/* Customer Metrics */}
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" variant="body2">
                  Total Customers
                </Typography>
                <Typography variant="h4">{customerMetrics?.total_customers || 0}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" variant="body2">
                  Active Customers
                </Typography>
                <Typography variant="h4">{customerMetrics?.active_customers || 0}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" variant="body2">
                  New This Period
                </Typography>
                <Typography variant="h4">{customerMetrics?.new_customers || 0}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" variant="body2">
                  Avg Customer Value
                </Typography>
                <Typography variant="h4">
                  {formatCurrency(customerMetrics?.avg_customer_value || 0)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* Customer Segments */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Customer Segments
              </Typography>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={customerMetrics?.segments || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="segment" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="count" fill="#8884d8" name="Customers" />
                </BarChart>
              </ResponsiveContainer>
            </Paper>
          </Grid>

          {/* Top Customers */}
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Top Customers by Revenue
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Customer</TableCell>
                      <TableCell align="right">Orders</TableCell>
                      <TableCell align="right">Revenue</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(customerMetrics?.top_customers || []).map((customer: any, index: number) => (
                      <TableRow key={index}>
                        <TableCell>{customer.name}</TableCell>
                        <TableCell align="right">{customer.order_count}</TableCell>
                        <TableCell align="right">{formatCurrency(customer.revenue)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          </Grid>
        </Grid>
      </TabPanel>
    </Container>
  )
}
