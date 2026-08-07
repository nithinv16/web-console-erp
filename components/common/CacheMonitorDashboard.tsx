'use client'

/**
 * Cache Monitor Dashboard
 * 
 * Displays cache statistics and provides cache management tools
 */

import { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Button,
  LinearProgress,
  Chip,
  Alert,
  IconButton,
  Tooltip,
} from '@mui/material'
import {
  Refresh as RefreshIcon,
  Delete as DeleteIcon,
  Info as InfoIcon,
} from '@mui/icons-material'
import { getCacheMonitor, getCacheInvalidator } from '@/lib/services/cache'

interface CacheStats {
  totalQueries: number
  activeQueries: number
  staleQueries: number
  fetchingQueries: number
  errorQueries: number
  cacheSize: number
}

export function CacheMonitorDashboard() {
  const [stats, setStats] = useState<CacheStats | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null)

  const monitor = getCacheMonitor()
  const invalidator = getCacheInvalidator()

  const loadStats = () => {
    const cacheStats = monitor.getCacheStats()
    setStats(cacheStats)
  }

  useEffect(() => {
    loadStats()
    // Refresh stats every 5 seconds
    const interval = setInterval(loadStats, 5000)
    return () => clearInterval(interval)
  }, [])

  const handleRefresh = () => {
    loadStats()
    setMessage({ type: 'success', text: 'Cache statistics refreshed' })
    setTimeout(() => setMessage(null), 3000)
  }

  const handleClearStale = async () => {
    setLoading(true)
    try {
      await monitor.clearStaleQueries()
      loadStats()
      setMessage({ type: 'success', text: 'Stale queries cleared successfully' })
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to clear stale queries' })
    } finally {
      setLoading(false)
      setTimeout(() => setMessage(null), 3000)
    }
  }

  const handleClearAll = async () => {
    if (!confirm('Are you sure you want to clear all cache? This will refetch all data.')) {
      return
    }
    
    setLoading(true)
    try {
      await invalidator.clearAll()
      loadStats()
      setMessage({ type: 'success', text: 'All cache cleared successfully' })
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to clear cache' })
    } finally {
      setLoading(false)
      setTimeout(() => setMessage(null), 3000)
    }
  }

  const handleLogStats = () => {
    monitor.logCacheStats()
    setMessage({ type: 'success', text: 'Cache statistics logged to console' })
    setTimeout(() => setMessage(null), 3000)
  }

  if (!stats) {
    return (
      <Box sx={{ p: 3 }}>
        <LinearProgress />
      </Box>
    )
  }

  const cacheHealthScore = Math.round(
    ((stats.totalQueries - stats.errorQueries - stats.staleQueries) / 
    Math.max(stats.totalQueries, 1)) * 100
  )

  const getHealthColor = (score: number) => {
    if (score >= 80) return 'success'
    if (score >= 60) return 'warning'
    return 'error'
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h5" component="h2">
          Cache Monitor
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Tooltip title="Refresh statistics">
            <IconButton onClick={handleRefresh} size="small">
              <RefreshIcon />
            </IconButton>
          </Tooltip>
          <Tooltip title="Log to console">
            <IconButton onClick={handleLogStats} size="small">
              <InfoIcon />
            </IconButton>
          </Tooltip>
          <Button
            variant="outlined"
            size="small"
            onClick={handleClearStale}
            disabled={loading || stats.staleQueries === 0}
            startIcon={<DeleteIcon />}
          >
            Clear Stale
          </Button>
          <Button
            variant="outlined"
            color="error"
            size="small"
            onClick={handleClearAll}
            disabled={loading}
            startIcon={<DeleteIcon />}
          >
            Clear All
          </Button>
        </Box>
      </Box>

      {message && (
        <Alert severity={message.type} sx={{ mb: 2 }}>
          {message.text}
        </Alert>
      )}

      {loading && <LinearProgress sx={{ mb: 2 }} />}

      <Grid container spacing={3}>
        {/* Cache Health Score */}
        <Grid item xs={12} md={6} lg={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Cache Health
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Typography variant="h3" component="div">
                  {cacheHealthScore}%
                </Typography>
                <Chip 
                  label={cacheHealthScore >= 80 ? 'Healthy' : cacheHealthScore >= 60 ? 'Fair' : 'Poor'}
                  color={getHealthColor(cacheHealthScore)}
                  size="small"
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Total Queries */}
        <Grid item xs={12} md={6} lg={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Total Queries
              </Typography>
              <Typography variant="h3" component="div">
                {stats.totalQueries}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                Cached queries
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Active Queries */}
        <Grid item xs={12} md={6} lg={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Active Queries
              </Typography>
              <Typography variant="h3" component="div" color="primary">
                {stats.activeQueries}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                Currently in use
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Cache Size */}
        <Grid item xs={12} md={6} lg={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Cache Size
              </Typography>
              <Typography variant="h3" component="div">
                {(stats.cacheSize / 1024).toFixed(2)}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                KB
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Stale Queries */}
        <Grid item xs={12} md={6} lg={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Stale Queries
              </Typography>
              <Typography variant="h3" component="div" color="warning.main">
                {stats.staleQueries}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                Need refresh
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Fetching Queries */}
        <Grid item xs={12} md={6} lg={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Fetching
              </Typography>
              <Typography variant="h3" component="div" color="info.main">
                {stats.fetchingQueries}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                In progress
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Error Queries */}
        <Grid item xs={12} md={6} lg={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Errors
              </Typography>
              <Typography variant="h3" component="div" color="error.main">
                {stats.errorQueries}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                Failed queries
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Cache Efficiency */}
        <Grid item xs={12} md={6} lg={3}>
          <Card>
            <CardContent>
              <Typography color="textSecondary" gutterBottom>
                Efficiency
              </Typography>
              <Typography variant="h3" component="div" color="success.main">
                {stats.totalQueries > 0 
                  ? Math.round((stats.activeQueries / stats.totalQueries) * 100)
                  : 0}%
              </Typography>
              <Typography variant="body2" color="textSecondary">
                Active / Total
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Information */}
      <Card sx={{ mt: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Cache Information
          </Typography>
          <Typography variant="body2" color="textSecondary" paragraph>
            The cache monitor displays real-time statistics about the application's query cache.
            Use this dashboard to monitor cache health and performance.
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography variant="body2">
              <strong>Total Queries:</strong> Number of queries currently in cache
            </Typography>
            <Typography variant="body2">
              <strong>Active Queries:</strong> Queries being actively used by components
            </Typography>
            <Typography variant="body2">
              <strong>Stale Queries:</strong> Queries that need to be refetched
            </Typography>
            <Typography variant="body2">
              <strong>Fetching:</strong> Queries currently being fetched from the server
            </Typography>
            <Typography variant="body2">
              <strong>Errors:</strong> Queries that failed to fetch
            </Typography>
            <Typography variant="body2">
              <strong>Cache Health:</strong> Overall health score based on error and stale rates
            </Typography>
          </Box>
        </CardContent>
      </Card>
    </Box>
  )
}
