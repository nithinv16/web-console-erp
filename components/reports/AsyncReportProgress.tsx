'use client'

import { useEffect, useState } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  LinearProgress,
  Button,
  Alert,
  Chip,
  Stack,
  IconButton,
  Tooltip
} from '@mui/material'
import {
  Download as DownloadIcon,
  Cancel as CancelIcon,
  Refresh as RefreshIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  HourglassEmpty as HourglassIcon
} from '@mui/icons-material'

interface AsyncReportStatus {
  jobId: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  progress: number
  message?: string
  downloadUrl?: string
  error?: string
  createdAt: Date
  completedAt?: Date
}

interface AsyncReportProgressProps {
  jobId: string
  reportName: string
  onComplete?: (downloadUrl: string) => void
  onError?: (error: string) => void
  autoRefresh?: boolean
  refreshInterval?: number
}

export default function AsyncReportProgress({
  jobId,
  reportName,
  onComplete,
  onError,
  autoRefresh = true,
  refreshInterval = 2000
}: AsyncReportProgressProps) {
  const [status, setStatus] = useState<AsyncReportStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchStatus = async () => {
    try {
      const response = await fetch(`/api/reports/async/status/${jobId}`)
      if (!response.ok) {
        throw new Error('Failed to fetch report status')
      }
      const data = await response.json()
      setStatus(data)
      setLoading(false)

      // Call callbacks
      if (data.status === 'completed' && data.downloadUrl && onComplete) {
        onComplete(data.downloadUrl)
      }
      if (data.status === 'failed' && data.error && onError) {
        onError(data.error)
      }
    } catch (err: any) {
      setError(err.message)
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchStatus()

    // Set up auto-refresh if enabled and report is not complete
    if (autoRefresh && status?.status !== 'completed' && status?.status !== 'failed') {
      const interval = setInterval(fetchStatus, refreshInterval)
      return () => clearInterval(interval)
    }
  }, [jobId, autoRefresh, refreshInterval, status?.status])

  const handleCancel = async () => {
    try {
      const response = await fetch(`/api/reports/async/cancel/${jobId}`, {
        method: 'POST'
      })
      if (!response.ok) {
        throw new Error('Failed to cancel report')
      }
      await fetchStatus()
    } catch (err: any) {
      setError(err.message)
    }
  }

  const handleDownload = () => {
    if (status?.downloadUrl) {
      window.open(status.downloadUrl, '_blank')
    }
  }

  const getStatusIcon = () => {
    switch (status?.status) {
      case 'completed':
        return <CheckCircleIcon color="success" />
      case 'failed':
        return <ErrorIcon color="error" />
      case 'processing':
        return <HourglassIcon color="primary" />
      default:
        return <HourglassIcon color="action" />
    }
  }

  const getStatusColor = () => {
    switch (status?.status) {
      case 'completed':
        return 'success'
      case 'failed':
        return 'error'
      case 'processing':
        return 'primary'
      default:
        return 'default'
    }
  }

  const getStatusText = () => {
    switch (status?.status) {
      case 'completed':
        return 'Completed'
      case 'failed':
        return 'Failed'
      case 'processing':
        return 'Processing'
      case 'pending':
        return 'Pending'
      default:
        return 'Unknown'
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent>
          <Typography>Loading report status...</Typography>
          <LinearProgress sx={{ mt: 2 }} />
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {error}
      </Alert>
    )
  }

  if (!status) {
    return (
      <Alert severity="warning" sx={{ mb: 2 }}>
        Report status not found
      </Alert>
    )
  }

  return (
    <Card>
      <CardContent>
        <Stack spacing={2}>
          {/* Header */}
          <Box display="flex" justifyContent="space-between" alignItems="center">
            <Box display="flex" alignItems="center" gap={1}>
              {getStatusIcon()}
              <Typography variant="h6">{reportName}</Typography>
            </Box>
            <Chip
              label={getStatusText()}
              color={getStatusColor() as any}
              size="small"
            />
          </Box>

          {/* Progress Bar */}
          {(status.status === 'pending' || status.status === 'processing') && (
            <Box>
              <Box display="flex" justifyContent="space-between" mb={1}>
                <Typography variant="body2" color="text.secondary">
                  {status.message || 'Processing...'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {status.progress}%
                </Typography>
              </Box>
              <LinearProgress
                variant="determinate"
                value={status.progress}
                sx={{ height: 8, borderRadius: 4 }}
              />
            </Box>
          )}

          {/* Error Message */}
          {status.status === 'failed' && status.error && (
            <Alert severity="error">{status.error}</Alert>
          )}

          {/* Success Message */}
          {status.status === 'completed' && (
            <Alert severity="success">
              Report generated successfully! Click download to get your file.
            </Alert>
          )}

          {/* Timestamps */}
          <Box>
            <Typography variant="caption" color="text.secondary">
              Started: {new Date(status.createdAt).toLocaleString()}
            </Typography>
            {status.completedAt && (
              <Typography variant="caption" color="text.secondary" display="block">
                Completed: {new Date(status.completedAt).toLocaleString()}
              </Typography>
            )}
          </Box>

          {/* Actions */}
          <Box display="flex" gap={1} justifyContent="flex-end">
            {(status.status === 'pending' || status.status === 'processing') && (
              <>
                <Tooltip title="Refresh status">
                  <IconButton onClick={fetchStatus} size="small">
                    <RefreshIcon />
                  </IconButton>
                </Tooltip>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<CancelIcon />}
                  onClick={handleCancel}
                  size="small"
                >
                  Cancel
                </Button>
              </>
            )}

            {status.status === 'completed' && status.downloadUrl && (
              <Button
                variant="contained"
                color="primary"
                startIcon={<DownloadIcon />}
                onClick={handleDownload}
              >
                Download Report
              </Button>
            )}

            {status.status === 'failed' && (
              <Button
                variant="outlined"
                startIcon={<RefreshIcon />}
                onClick={fetchStatus}
                size="small"
              >
                Retry
              </Button>
            )}
          </Box>
        </Stack>
      </CardContent>
    </Card>
  )
}
