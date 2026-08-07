// @ts-nocheck
'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Grid,
  Typography,
  Alert,
  CircularProgress,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  LinearProgress,
  IconButton,
  Tooltip
} from '@mui/material'
import {
  Error as ErrorIcon,
  Speed as SpeedIcon,
  People as PeopleIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Remove as RemoveIcon,
  Refresh as RefreshIcon,
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon,
  Cancel as CancelIcon
} from '@mui/icons-material'
import { PostDeploymentMonitoringService } from '@/lib/services/post-deployment-monitoring'
import type { MonitoringDashboard } from '@/lib/services/post-deployment-monitoring'

export default function MonitoringDashboardPage() {
  const [dashboard, setDashboard] = useState<MonitoringDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date())

  const loadDashboard = async () => {
    try {
      setLoading(true)
      setError(null)

      // Get data for last 24 hours
      const endDate = new Date()
      const startDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000)

      const data = await PostDeploymentMonitoringService.getMonitoringDashboard(
        startDate.toISOString(),
        endDate.toISOString()
      )

      setDashboard(data)
      setLastRefresh(new Date())
    } catch (err) {
      console.error('Error loading dashboard:', err)
      setError('Failed to load monitoring dashboard')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()

    // Auto-refresh every 5 minutes
    const interval = setInterval(loadDashboard, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [])

  const getTrendIcon = (trend: 'increasing' | 'decreasing' | 'stable' | 'improving' | 'degrading') => {
    if (trend === 'increasing' || trend === 'degrading') {
      return <TrendingUpIcon color="error" fontSize="small" />
    } else if (trend === 'decreasing' || trend === 'improving') {
      return <TrendingDownIcon color="success" fontSize="small" />
    }
    return <RemoveIcon color="action" fontSize="small" />
  }

  const getHealthIcon = (status: 'healthy' | 'warning' | 'critical') => {
    if (status === 'healthy') {
      return <CheckCircleIcon color="success" />
    } else if (status === 'warning') {
      return <WarningIcon color="warning" />
    }
    return <CancelIcon color="error" />
  }

  const getHealthColor = (status: 'healthy' | 'warning' | 'critical') => {
    if (status === 'healthy') return 'success'
    if (status === 'warning') return 'warning'
    return 'error'
  }

  if (loading && !dashboard) {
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

  if (!dashboard) {
    return (
      <Box p={3}>
        <Alert severity="info">No monitoring data available</Alert>
      </Box>
    )
  }

  return (
    <Box p={3}>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Post-Deployment Monitoring</Typography>
        <Box display="flex" alignItems="center" gap={2}>
          <Typography variant="body2" color="text.secondary">
            Last updated: {lastRefresh.toLocaleTimeString()}
          </Typography>
          <Tooltip title="Refresh">
            <IconButton onClick={loadDashboard} disabled={loading}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* System Health Overview */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            System Health
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} md={3}>
              <Box display="flex" alignItems="center" gap={1}>
                {getHealthIcon(dashboard.systemHealth.database)}
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Database
                  </Typography>
                  <Chip
                    label={dashboard.systemHealth.database}
                    color={getHealthColor(dashboard.systemHealth.database)}
                    size="small"
                  />
                </Box>
              </Box>
            </Grid>
            <Grid item xs={12} md={3}>
              <Box display="flex" alignItems="center" gap={1}>
                {getHealthIcon(dashboard.systemHealth.api)}
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    API
                  </Typography>
                  <Chip
                    label={dashboard.systemHealth.api}
                    color={getHealthColor(dashboard.systemHealth.api)}
                    size="small"
                  />
                </Box>
              </Box>
            </Grid>
            <Grid item xs={12} md={3}>
              <Box display="flex" alignItems="center" gap={1}>
                {getHealthIcon(dashboard.systemHealth.storage)}
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Storage
                  </Typography>
                  <Chip
                    label={dashboard.systemHealth.storage}
                    color={getHealthColor(dashboard.systemHealth.storage)}
                    size="small"
                  />
                </Box>
              </Box>
            </Grid>
            <Grid item xs={12} md={3}>
              <Box display="flex" alignItems="center" gap={1}>
                {getHealthIcon(dashboard.systemHealth.overall)}
                <Box>
                  <Typography variant="body2" color="text.secondary">
                    Overall
                  </Typography>
                  <Chip
                    label={dashboard.systemHealth.overall}
                    color={getHealthColor(dashboard.systemHealth.overall)}
                    size="small"
                  />
                </Box>
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Key Metrics */}
      <Grid container spacing={3} mb={3}>
        {/* Error Rate */}
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                <ErrorIcon color="error" />
                {getTrendIcon(dashboard.errorTrend)}
              </Box>
              <Typography variant="h4">{dashboard.errorRate.toFixed(2)}%</Typography>
              <Typography variant="body2" color="text.secondary">
                Error Rate
              </Typography>
              <Box mt={1}>
                <LinearProgress
                  variant="determinate"
                  value={Math.min(dashboard.errorRate * 10, 100)}
                  color={dashboard.errorRate > 5 ? 'error' : dashboard.errorRate > 2 ? 'warning' : 'success'}
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Response Time */}
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                <SpeedIcon color="primary" />
                {getTrendIcon(dashboard.responseTrend)}
              </Box>
              <Typography variant="h4">{dashboard.avgResponseTime.toFixed(0)}ms</Typography>
              <Typography variant="body2" color="text.secondary">
                Avg Response Time
              </Typography>
              <Box mt={1}>
                <LinearProgress
                  variant="determinate"
                  value={Math.min((dashboard.avgResponseTime / 5000) * 100, 100)}
                  color={dashboard.avgResponseTime > 2000 ? 'error' : dashboard.avgResponseTime > 1000 ? 'warning' : 'success'}
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Active Users */}
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                <PeopleIcon color="success" />
                <TrendingUpIcon color="success" fontSize="small" />
              </Box>
              <Typography variant="h4">{dashboard.activeUsers.daily}</Typography>
              <Typography variant="body2" color="text.secondary">
                Daily Active Users
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Weekly: {dashboard.activeUsers.weekly} | Monthly: {dashboard.activeUsers.monthly}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* User Growth */}
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                <TrendingUpIcon color="info" />
                {dashboard.userGrowth > 0 ? (
                  <TrendingUpIcon color="success" fontSize="small" />
                ) : (
                  <TrendingDownIcon color="error" fontSize="small" />
                )}
              </Box>
              <Typography variant="h4">{dashboard.userGrowth.toFixed(1)}%</Typography>
              <Typography variant="body2" color="text.secondary">
                User Growth
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Top Errors */}
      <Grid container spacing={3} mb={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Top Errors (Last 24 Hours)
              </Typography>
              {dashboard.topErrors.length === 0 ? (
                <Alert severity="success">No errors detected</Alert>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Error Message</TableCell>
                        <TableCell align="right">Count</TableCell>
                        <TableCell>Severity</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {dashboard.topErrors.map((error, index) => (
                        <TableRow key={index}>
                          <TableCell>
                            <Typography variant="body2" noWrap sx={{ maxWidth: 300 }}>
                              {error.message}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">{error.count}</TableCell>
                          <TableCell>
                            <Chip
                              label={error.severity}
                              size="small"
                              color={
                                error.severity === 'critical' ? 'error' :
                                error.severity === 'high' ? 'warning' : 'default'
                              }
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Slowest Endpoints */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Slowest API Endpoints
              </Typography>
              {dashboard.slowestEndpoints.length === 0 ? (
                <Alert severity="info">No data available</Alert>
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Endpoint</TableCell>
                        <TableCell align="right">Avg Time (ms)</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {dashboard.slowestEndpoints.map((endpoint, index) => (
                        <TableRow key={index}>
                          <TableCell>
                            <Typography variant="body2" noWrap sx={{ maxWidth: 300 }}>
                              {endpoint.endpoint}
                            </Typography>
                          </TableCell>
                          <TableCell align="right">
                            <Chip
                              label={endpoint.avgTime.toFixed(0)}
                              size="small"
                              color={
                                endpoint.avgTime > 2000 ? 'error' :
                                endpoint.avgTime > 1000 ? 'warning' : 'success'
                              }
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Feature Adoption */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Feature Adoption (Last 24 Hours)
          </Typography>
          {dashboard.featureAdoption.length === 0 ? (
            <Alert severity="info">No feature usage data available</Alert>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Feature</TableCell>
                    <TableCell align="right">Usage Count</TableCell>
                    <TableCell align="right">Unique Users</TableCell>
                    <TableCell align="right">Avg Time (ms)</TableCell>
                    <TableCell>Last Used</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {dashboard.featureAdoption.slice(0, 10).map((feature, index) => (
                    <TableRow key={index}>
                      <TableCell>{feature.feature_name}</TableCell>
                      <TableCell align="right">{feature.usage_count}</TableCell>
                      <TableCell align="right">{feature.unique_users}</TableCell>
                      <TableCell align="right">{feature.avg_time_spent.toFixed(0)}</TableCell>
                      <TableCell>
                        {new Date(feature.last_used).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}
