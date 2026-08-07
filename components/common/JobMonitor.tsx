'use client'

/**
 * Job Monitor Component
 * 
 * Displays and manages background jobs
 * Shows job status, progress, and allows job management
 * 
 * Requirements: 16.3 - Async processing for heavy operations
 */

import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  LinearProgress,
  Tooltip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Stack,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Grid
} from '@mui/material'
import {
  Refresh as RefreshIcon,
  Cancel as CancelIcon,
  Replay as RetryIcon,
  Visibility as ViewIcon,
  Delete as DeleteIcon
} from '@mui/icons-material'
import { jobQueueService, Job, JobStatus, JobType, JobPriority } from '@/lib/services/job-queue'
import { format } from 'date-fns'

interface JobMonitorProps {
  companyId: string
  autoRefresh?: boolean
  refreshInterval?: number
}

export default function JobMonitor({
  companyId,
  autoRefresh = true,
  refreshInterval = 10000
}: JobMonitorProps) {
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedJob, setSelectedJob] = useState<Job | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [filterStatus, setFilterStatus] = useState<JobStatus | 'all'>('all')
  const [filterType, setFilterType] = useState<JobType | 'all'>('all')
  const [stats, setStats] = useState<any>(null)

  // Load jobs
  const loadJobs = async () => {
    try {
      setError(null)
      const filter: any = { company_id: companyId }
      
      if (filterStatus !== 'all') {
        filter.status = filterStatus
      }
      if (filterType !== 'all') {
        filter.job_type = filterType
      }

      const data = await jobQueueService.getJobs(filter, 100, 0)
      setJobs(data)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Load statistics
  const loadStats = async () => {
    try {
      const data = await jobQueueService.getJobStats(companyId)
      setStats(data)
    } catch (err: any) {
      console.error('Failed to load stats:', err)
    }
  }

  // Initial load
  useEffect(() => {
    loadJobs()
    loadStats()
  }, [companyId, filterStatus, filterType])

  // Auto-refresh
  useEffect(() => {
    if (!autoRefresh) return

    const interval = setInterval(() => {
      loadJobs()
      loadStats()
    }, refreshInterval)

    return () => clearInterval(interval)
  }, [autoRefresh, refreshInterval, companyId, filterStatus, filterType])

  // Handle retry job
  const handleRetry = async (jobId: string) => {
    try {
      await jobQueueService.retryJob(jobId)
      loadJobs()
    } catch (err: any) {
      setError(err.message)
    }
  }

  // Handle cancel job
  const handleCancel = async (jobId: string) => {
    try {
      await jobQueueService.cancelJob(jobId)
      loadJobs()
    } catch (err: any) {
      setError(err.message)
    }
  }

  // Handle view details
  const handleViewDetails = (job: Job) => {
    setSelectedJob(job)
    setDetailsOpen(true)
  }

  // Get status color
  const getStatusColor = (status: JobStatus): 'default' | 'primary' | 'success' | 'error' | 'warning' => {
    switch (status) {
      case 'completed':
        return 'success'
      case 'failed':
        return 'error'
      case 'processing':
        return 'primary'
      case 'cancelled':
        return 'default'
      case 'retrying':
        return 'warning'
      default:
        return 'default'
    }
  }

  // Get priority color
  const getPriorityColor = (priority: JobPriority): 'default' | 'primary' | 'error' | 'warning' => {
    switch (priority) {
      case 'urgent':
        return 'error'
      case 'high':
        return 'warning'
      case 'normal':
        return 'primary'
      default:
        return 'default'
    }
  }

  // Format job type
  const formatJobType = (type: JobType): string => {
    return type.split('_').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ')
  }

  return (
    <Box>
      {/* Statistics */}
      {stats && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Total Jobs
                </Typography>
                <Typography variant="h4">{stats.total}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Completed
                </Typography>
                <Typography variant="h4" color="success.main">
                  {stats.by_status?.completed || 0}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Failed
                </Typography>
                <Typography variant="h4" color="error.main">
                  {stats.by_status?.failed || 0}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Processing
                </Typography>
                <Typography variant="h4" color="primary.main">
                  {stats.by_status?.processing || 0}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Pending
                </Typography>
                <Typography variant="h4">
                  {stats.by_status?.pending || 0}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom variant="body2">
                  Success Rate
                </Typography>
                <Typography variant="h4">
                  {stats.success_rate?.toFixed(1)}%
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Filters and Actions */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Stack direction="row" spacing={2} alignItems="center">
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>Status</InputLabel>
              <Select
                value={filterStatus}
                label="Status"
                onChange={(e) => setFilterStatus(e.target.value as JobStatus | 'all')}
              >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="pending">Pending</MenuItem>
                <MenuItem value="processing">Processing</MenuItem>
                <MenuItem value="completed">Completed</MenuItem>
                <MenuItem value="failed">Failed</MenuItem>
                <MenuItem value="cancelled">Cancelled</MenuItem>
                <MenuItem value="retrying">Retrying</MenuItem>
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>Job Type</InputLabel>
              <Select
                value={filterType}
                label="Job Type"
                onChange={(e) => setFilterType(e.target.value as JobType | 'all')}
              >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="report_generation">Report Generation</MenuItem>
                <MenuItem value="bulk_import">Bulk Import</MenuItem>
                <MenuItem value="bulk_export">Bulk Export</MenuItem>
                <MenuItem value="email_batch">Email Batch</MenuItem>
                <MenuItem value="backup">Backup</MenuItem>
                <MenuItem value="data_sync">Data Sync</MenuItem>
                <MenuItem value="inventory_calculation">Inventory Calculation</MenuItem>
                <MenuItem value="payroll_processing">Payroll Processing</MenuItem>
                <MenuItem value="invoice_generation">Invoice Generation</MenuItem>
              </Select>
            </FormControl>

            <Box sx={{ flexGrow: 1 }} />

            <Button
              startIcon={<RefreshIcon />}
              onClick={() => {
                loadJobs()
                loadStats()
              }}
              disabled={loading}
            >
              Refresh
            </Button>
          </Stack>
        </CardContent>
      </Card>

      {/* Error Alert */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Jobs Table */}
      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Job Type</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Priority</TableCell>
                <TableCell>Progress</TableCell>
                <TableCell>Created</TableCell>
                <TableCell>Duration</TableCell>
                <TableCell>Retries</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} align="center">
                    <LinearProgress />
                  </TableCell>
                </TableRow>
              ) : jobs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center">
                    <Typography color="textSecondary">No jobs found</Typography>
                  </TableCell>
                </TableRow>
              ) : (
                jobs.map((job) => (
                  <TableRow key={job.id}>
                    <TableCell>{formatJobType(job.job_type)}</TableCell>
                    <TableCell>
                      <Chip
                        label={job.status}
                        color={getStatusColor(job.status)}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={job.priority}
                        color={getPriorityColor(job.priority)}
                        size="small"
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      {job.status === 'processing' && (
                        <JobProgressIndicator jobId={job.id} />
                      )}
                    </TableCell>
                    <TableCell>
                      {format(new Date(job.created_at), 'MMM dd, HH:mm')}
                    </TableCell>
                    <TableCell>
                      {job.completed_at && job.started_at && (
                        <>
                          {Math.round(
                            (new Date(job.completed_at).getTime() -
                              new Date(job.started_at).getTime()) /
                              1000
                          )}s
                        </>
                      )}
                    </TableCell>
                    <TableCell>
                      {job.retry_count > 0 && `${job.retry_count}/${job.max_retries}`}
                    </TableCell>
                    <TableCell align="right">
                      <Tooltip title="View Details">
                        <IconButton
                          size="small"
                          onClick={() => handleViewDetails(job)}
                        >
                          <ViewIcon />
                        </IconButton>
                      </Tooltip>
                      {job.status === 'failed' && job.retry_count < job.max_retries && (
                        <Tooltip title="Retry">
                          <IconButton
                            size="small"
                            onClick={() => handleRetry(job.id)}
                          >
                            <RetryIcon />
                          </IconButton>
                        </Tooltip>
                      )}
                      {(job.status === 'pending' || job.status === 'retrying') && (
                        <Tooltip title="Cancel">
                          <IconButton
                            size="small"
                            onClick={() => handleCancel(job.id)}
                          >
                            <CancelIcon />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* Job Details Dialog */}
      <Dialog
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Job Details</DialogTitle>
        <DialogContent>
          {selectedJob && (
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Job ID
              </Typography>
              <Typography variant="body2" sx={{ mb: 2 }}>
                {selectedJob.id}
              </Typography>

              <Typography variant="subtitle2" gutterBottom>
                Type
              </Typography>
              <Typography variant="body2" sx={{ mb: 2 }}>
                {formatJobType(selectedJob.job_type)}
              </Typography>

              <Typography variant="subtitle2" gutterBottom>
                Status
              </Typography>
              <Box sx={{ mb: 2 }}>
                <Chip
                  label={selectedJob.status}
                  color={getStatusColor(selectedJob.status)}
                />
              </Box>

              <Typography variant="subtitle2" gutterBottom>
                Payload
              </Typography>
              <Box
                component="pre"
                sx={{
                  p: 2,
                  bgcolor: 'grey.100',
                  borderRadius: 1,
                  overflow: 'auto',
                  mb: 2
                }}
              >
                {JSON.stringify(selectedJob.payload, null, 2)}
              </Box>

              {selectedJob.result && (
                <>
                  <Typography variant="subtitle2" gutterBottom>
                    Result
                  </Typography>
                  <Box
                    component="pre"
                    sx={{
                      p: 2,
                      bgcolor: 'grey.100',
                      borderRadius: 1,
                      overflow: 'auto',
                      mb: 2
                    }}
                  >
                    {JSON.stringify(selectedJob.result, null, 2)}
                  </Box>
                </>
              )}

              {selectedJob.error && (
                <>
                  <Typography variant="subtitle2" gutterBottom>
                    Error
                  </Typography>
                  <Alert severity="error" sx={{ mb: 2 }}>
                    {selectedJob.error}
                  </Alert>
                </>
              )}

              <Typography variant="subtitle2" gutterBottom>
                Timestamps
              </Typography>
              <Typography variant="body2">
                Created: {format(new Date(selectedJob.created_at), 'PPpp')}
              </Typography>
              {selectedJob.started_at && (
                <Typography variant="body2">
                  Started: {format(new Date(selectedJob.started_at), 'PPpp')}
                </Typography>
              )}
              {selectedJob.completed_at && (
                <Typography variant="body2">
                  Completed: {format(new Date(selectedJob.completed_at), 'PPpp')}
                </Typography>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailsOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

/**
 * Job Progress Indicator Component
 */
function JobProgressIndicator({ jobId }: { jobId: string }) {
  const [progress, setProgress] = useState<any>(null)

  useEffect(() => {
    const loadProgress = async () => {
      try {
        const data = await jobQueueService.getJobProgress(jobId)
        setProgress(data)
      } catch (err) {
        console.error('Failed to load progress:', err)
      }
    }

    loadProgress()

    // Subscribe to progress updates
    const subscription = jobQueueService.subscribeToJobProgress(jobId, (data) => {
      setProgress(data)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [jobId])

  if (!progress) {
    return <LinearProgress />
  }

  return (
    <Box sx={{ width: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
        <Box sx={{ width: '100%', mr: 1 }}>
          <LinearProgress variant="determinate" value={progress.progress_percentage} />
        </Box>
        <Box sx={{ minWidth: 35 }}>
          <Typography variant="body2" color="textSecondary">
            {progress.progress_percentage}%
          </Typography>
        </Box>
      </Box>
      {progress.message && (
        <Typography variant="caption" color="textSecondary">
          {progress.message}
        </Typography>
      )}
    </Box>
  )
}
