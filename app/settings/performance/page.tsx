// @ts-nocheck
/**
 * Performance Monitoring Dashboard
 * 
 * Comprehensive dashboard for monitoring application performance including
 * metrics, slow queries, alerts, and session analytics.
 */

'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Container,
  Typography,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Tab,
  Tabs,
  Alert,
  AlertTitle,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Tooltip,
  Button,
  CircularProgress,
  LinearProgress,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@mui/material'
import {
  Speed as SpeedIcon,
  Storage as StorageIcon,
  Warning as WarningIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  Refresh as RefreshIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  AccessTime as AccessTimeIcon,
  Memory as MemoryIcon,
  Api as ApiIcon,
  Dashboard as DashboardIcon,
} from '@mui/icons-material'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer } from 'recharts'
import { format, subDays, subHours } from 'date-fns'
import { PerformanceMonitoringService, PerformanceSummary, SlowQueryLog, PerformanceAlert } from '@/lib/services/performance-monitoring'
import { QueryOptimizationService } from '@/lib/services/query-optimization'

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
      id={`performance-tabpanel-${index}`}
      aria-labelledby={`performance-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

export default function PerformanceDashboardPage() {
  const [tabValue, setTabValue] = useState(0)
  const [loading, setLoading] = useState(true)
  const [timeRange, setTimeRange] = useState<'1h' | '24h' | '7d' | '30d'>('24h')
  const [summary, setSummary] = useState<PerformanceSummary | null>(null)
  const [slowQueries, setSlowQueries] = useState<SlowQueryLog[]>([])
  const [activeAlerts, setActiveAlerts] = useState<PerformanceAlert[]>([])
  const [metricsData, setMetricsData] = useState<any[]>([])
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    loadData()
  }, [timeRange])

  const getDateRange = () => {
    const endDate = new Date()
    let startDate: Date

    switch (timeRange) {
      case '1h':
        startDate = subHours(endDate, 1)
        break
      case '24h':
        startDate = subHours(endDate, 24)
        break
      case '7d':
        startDate = subDays(endDate, 7)
        break
      case '30d':
        startDate = subDays(endDate, 30)
        break
      default:
        startDate = subHours(endDate, 24)
    }

    return {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString()
    }
  }

  const loadData = async () => {
    try {
      setLoading(true)
      const { startDate, endDate } = getDateRange()

      const [summaryData, queriesData, alertsData, trendsData] = await Promise.all([
        PerformanceMonitoringService.getPerformanceSummary(startDate, endDate),
        PerformanceMonitoringService.getSlowQueries(startDate, endDate, 1000),
        PerformanceMonitoringService.getActiveAlerts(),
        PerformanceMonitoringService.getMetricsTrend(
          startDate,
          endDate,
          'page_load',
          timeRange === '1h' ? 'hour' : 'day'
        )
      ])

      setSummary(summaryData)
      setSlowQueries(queriesData.slice(0, 10))
      setActiveAlerts(alertsData)
      setMetricsData(trendsData)
    } catch (error) {
      console.error('Error loading performance data:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadData()
    setRefreshing(false)
  }

  const handleResolveAlert = async (alertId: string) => {
    try {
      await PerformanceMonitoringService.resolveAlert(alertId)
      await loadData()
    } catch (error) {
      console.error('Error resolving alert:', error)
    }
  }

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'error'
      case 'high':
        return 'warning'
      case 'medium':
        return 'info'
      case 'low':
        return 'success'
      default:
        return 'default'
    }
  }

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms.toFixed(0)}ms`
    return `${(ms / 1000).toFixed(2)}s`
  }

  const getPerformanceStatus = (value: number, warning: number, critical: number) => {
    if (value >= critical) return { color: 'error', icon: <ErrorIcon />, label: 'Critical' }
    if (value >= warning) return { color: 'warning', icon: <WarningIcon />, label: 'Warning' }
    return { color: 'success', icon: <CheckCircleIcon />, label: 'Good' }
  }

  if (loading && !summary) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
          <CircularProgress />
        </Box>
      </Container>
    )
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      {/* Header */}
      <Box sx={{ mb: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Performance Monitoring
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Monitor application performance, slow queries, and system health
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Time Range</InputLabel>
            <Select
              value={timeRange}
              label="Time Range"
              onChange={(e) => setTimeRange(e.target.value as any)}
            >
              <MenuItem value="1h">Last Hour</MenuItem>
              <MenuItem value="24h">Last 24 Hours</MenuItem>
              <MenuItem value="7d">Last 7 Days</MenuItem>
              <MenuItem value="30d">Last 30 Days</MenuItem>
            </Select>
          </FormControl>
          <Tooltip title="Refresh">
            <IconButton onClick={handleRefresh} disabled={refreshing}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Active Alerts */}
      {activeAlerts.length > 0 && (
        <Box sx={{ mb: 3 }}>
          {activeAlerts.map((alert) => (
            <Alert
              key={alert.id}
              severity={getSeverityColor(alert.severity) as any}
              sx={{ mb: 1 }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={() => handleResolveAlert(alert.id!)}
                >
                  Resolve
                </Button>
              }
            >
              <AlertTitle>{alert.alert_type.replace('_', ' ').toUpperCase()}</AlertTitle>
              {alert.message} - Value: {alert.metric_value.toFixed(2)}, Threshold: {alert.threshold_value.toFixed(2)}
            </Alert>
          ))}
        </Box>
      )}

      {/* Summary Cards */}
      {summary && (
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <AccessTimeIcon color="primary" sx={{ mr: 1 }} />
                  <Typography variant="h6">Page Load</Typography>
                </Box>
                <Typography variant="h4" gutterBottom>
                  {formatDuration(summary.avgPageLoadTime)}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Chip
                    size="small"
                    label={getPerformanceStatus(summary.avgPageLoadTime, 2000, 5000).label}
                    color={getPerformanceStatus(summary.avgPageLoadTime, 2000, 5000).color as any}
                    icon={getPerformanceStatus(summary.avgPageLoadTime, 2000, 5000).icon}
                  />
                </Box>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <ApiIcon color="primary" sx={{ mr: 1 }} />
                  <Typography variant="h6">API Response</Typography>
                </Box>
                <Typography variant="h4" gutterBottom>
                  {formatDuration(summary.avgApiResponseTime)}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Chip
                    size="small"
                    label={getPerformanceStatus(summary.avgApiResponseTime, 1000, 3000).label}
                    color={getPerformanceStatus(summary.avgApiResponseTime, 1000, 3000).color as any}
                    icon={getPerformanceStatus(summary.avgApiResponseTime, 1000, 3000).icon}
                  />
                </Box>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <StorageIcon color="primary" sx={{ mr: 1 }} />
                  <Typography variant="h6">DB Queries</Typography>
                </Box>
                <Typography variant="h4" gutterBottom>
                  {formatDuration(summary.avgDatabaseQueryTime)}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Chip
                    size="small"
                    label={getPerformanceStatus(summary.avgDatabaseQueryTime, 500, 2000).label}
                    color={getPerformanceStatus(summary.avgDatabaseQueryTime, 500, 2000).color as any}
                    icon={getPerformanceStatus(summary.avgDatabaseQueryTime, 500, 2000).icon}
                  />
                </Box>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <MemoryIcon color="primary" sx={{ mr: 1 }} />
                  <Typography variant="h6">Memory</Typography>
                </Box>
                <Typography variant="h4" gutterBottom>
                  {summary.memoryUsageAvg.toFixed(1)} MB
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Chip
                    size="small"
                    label={getPerformanceStatus(summary.memoryUsageAvg, 80, 95).label}
                    color={getPerformanceStatus(summary.memoryUsageAvg, 80, 95).color as any}
                    icon={getPerformanceStatus(summary.memoryUsageAvg, 80, 95).icon}
                  />
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs
          value={tabValue}
          onChange={(e, newValue) => setTabValue(newValue)}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab label="Metrics Overview" icon={<DashboardIcon />} iconPosition="start" />
          <Tab label="Slow Queries" icon={<StorageIcon />} iconPosition="start" />
          <Tab label="Alerts History" icon={<WarningIcon />} iconPosition="start" />
          <Tab label="Performance Trends" icon={<TrendingUpIcon />} iconPosition="start" />
        </Tabs>
      </Paper>

      {/* Tab Panels */}
      <TabPanel value={tabValue} index={0}>
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <Card>
              <CardHeader title="Performance Metrics Summary" />
              <CardContent>
                {summary && (
                  <Grid container spacing={2}>
                    <Grid item xs={12} md={6}>
                      <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                        Slow Queries
                      </Typography>
                      <Typography variant="h5">{summary.slowQueriesCount}</Typography>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                        Active Alerts
                      </Typography>
                      <Typography variant="h5">{summary.activeAlertsCount}</Typography>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                        Total Sessions
                      </Typography>
                      <Typography variant="h5">{summary.totalSessions}</Typography>
                    </Grid>
                    <Grid item xs={12} md={6}>
                      <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                        Error Rate
                      </Typography>
                      <Typography variant="h5">{summary.errorRate.toFixed(2)}%</Typography>
                    </Grid>
                  </Grid>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </TabPanel>

      <TabPanel value={tabValue} index={1}>
        <Card>
          <CardHeader title="Slow Queries" subheader="Queries exceeding 1000ms" />
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Query</TableCell>
                  <TableCell>Duration</TableCell>
                  <TableCell>Table</TableCell>
                  <TableCell>Operation</TableCell>
                  <TableCell>Timestamp</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {slowQueries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      <Typography variant="body2" color="text.secondary">
                        No slow queries found
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  slowQueries.map((query) => (
                    <TableRow key={query.id}>
                      <TableCell>
                        <Tooltip title={query.query}>
                          <Typography variant="body2" noWrap sx={{ maxWidth: 400 }}>
                            {query.query.substring(0, 100)}...
                          </Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={formatDuration(query.duration_ms)}
                          color={query.duration_ms > 2000 ? 'error' : 'warning'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>{query.table_name || '-'}</TableCell>
                      <TableCell>{query.operation_type || '-'}</TableCell>
                      <TableCell>
                        {query.timestamp ? format(new Date(query.timestamp), 'MMM dd, HH:mm:ss') : '-'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      </TabPanel>

      <TabPanel value={tabValue} index={2}>
        <Card>
          <CardHeader title="Performance Alerts" />
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Type</TableCell>
                  <TableCell>Severity</TableCell>
                  <TableCell>Message</TableCell>
                  <TableCell>Value</TableCell>
                  <TableCell>Threshold</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Timestamp</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {activeAlerts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      <Typography variant="body2" color="text.secondary">
                        No active alerts
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  activeAlerts.map((alert) => (
                    <TableRow key={alert.id}>
                      <TableCell>{alert.alert_type.replace('_', ' ')}</TableCell>
                      <TableCell>
                        <Chip
                          label={alert.severity}
                          color={getSeverityColor(alert.severity) as any}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>{alert.message}</TableCell>
                      <TableCell>{alert.metric_value.toFixed(2)}</TableCell>
                      <TableCell>{alert.threshold_value.toFixed(2)}</TableCell>
                      <TableCell>
                        <Chip
                          label={alert.resolved ? 'Resolved' : 'Active'}
                          color={alert.resolved ? 'success' : 'error'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        {alert.timestamp ? format(new Date(alert.timestamp), 'MMM dd, HH:mm') : '-'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      </TabPanel>

      <TabPanel value={tabValue} index={3}>
        <Card>
          <CardHeader title="Performance Trends" subheader="Page load time over time" />
          <CardContent>
            <ResponsiveContainer width="100%" height={400}>
              <LineChart data={metricsData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="period"
                  tickFormatter={(value) => format(new Date(value), 'MMM dd HH:mm')}
                />
                <YAxis label={{ value: 'Duration (ms)', angle: -90, position: 'insideLeft' }} />
                <RechartsTooltip
                  labelFormatter={(value) => format(new Date(value), 'MMM dd, HH:mm')}
                  formatter={(value: any) => [formatDuration(value), 'Duration']}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="avgValue"
                  stroke="#8884d8"
                  name="Average"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="maxValue"
                  stroke="#ff7300"
                  name="Maximum"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </TabPanel>
    </Container>
  )
}
