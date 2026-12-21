'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Switch,
  FormControlLabel,
  Alert,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  Tooltip
} from '@mui/material'
import {
  Download,
  Refresh,
  Delete,
  CheckCircle,
  Error as ErrorIcon,
  Schedule,
  Storage,
  Restore,
  VerifiedUser
} from '@mui/icons-material'
import { backupService, BackupConfig, BackupRecord } from '@/lib/services/backup'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import toast from 'react-hot-toast'

export default function BackupSettingsPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [config, setConfig] = useState<Partial<BackupConfig>>({
    schedule_type: 'daily',
    schedule_time: '02:00',
    is_active: true,
    retention_days: 30,
    include_files: true,
    notification_emails: []
  })
  const [backupHistory, setBackupHistory] = useState<BackupRecord[]>([])
  const [stats, setStats] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [creating, setCreating] = useState(false)
  const [restoreDialog, setRestoreDialog] = useState(false)
  const [selectedBackup, setSelectedBackup] = useState<BackupRecord | null>(null)
  const [emailInput, setEmailInput] = useState('')

  useEffect(() => {
    loadData()
  }, [user])

  const loadData = async () => {
    if (!sellerId) return

    try {
      setLoading(true)
      
      // Load config
      const existingConfig = await backupService.getBackupConfig(sellerId)
      if (existingConfig) {
        setConfig(existingConfig)
      }

      // Load history
      const { data: history } = await backupService.getBackupHistory(sellerId, 20)
      setBackupHistory(history)

      // Load stats
      const statistics = await backupService.getBackupStats(sellerId)
      setStats(statistics)
    } catch (error) {
      console.error('Error loading backup data:', error)
      toast.error('Failed to load backup settings')
    } finally {
      setLoading(false)
    }
  }

  const handleSaveConfig = async () => {
    if (!sellerId) return

    try {
      setSaving(true)
      await backupService.saveBackupConfig({
        ...config,
        company_id: sellerId
      })
      toast.success('Backup configuration saved')
      loadData()
    } catch (error) {
      console.error('Error saving config:', error)
      toast.error('Failed to save configuration')
    } finally {
      setSaving(false)
    }
  }

  const handleCreateBackup = async () => {
    if (!sellerId || !user?.id) return

    try {
      setCreating(true)
      await backupService.createManualBackup(sellerId, user.id)
      toast.success('Backup started successfully')
      loadData()
    } catch (error) {
      console.error('Error creating backup:', error)
      toast.error('Failed to create backup')
    } finally {
      setCreating(false)
    }
  }

  const handleDownloadBackup = async (backup: BackupRecord) => {
    try {
      const { url, filename } = await backupService.downloadBackup(backup.id)
      
      // Create temporary link and trigger download
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      
      toast.success('Backup download started')
    } catch (error) {
      console.error('Error downloading backup:', error)
      toast.error('Failed to download backup')
    }
  }

  const handleVerifyBackup = async (backup: BackupRecord) => {
    try {
      const result = await backupService.verifyBackup(backup.id)
      if (result.valid) {
        toast.success('Backup verification successful')
      } else {
        toast.error(`Backup verification failed: ${result.message}`)
      }
    } catch (error) {
      console.error('Error verifying backup:', error)
      toast.error('Failed to verify backup')
    }
  }

  const handleRestoreBackup = async () => {
    if (!selectedBackup) return

    try {
      const result = await backupService.restoreBackup({
        backup_id: selectedBackup.id,
        restore_type: 'full',
        verify_before_restore: true
      })
      
      if (result.success) {
        toast.success('Backup restored successfully')
        setRestoreDialog(false)
        loadData()
      } else {
        toast.error(`Restore failed: ${result.message}`)
      }
    } catch (error) {
      console.error('Error restoring backup:', error)
      toast.error('Failed to restore backup')
    }
  }

  const handleTestConfig = async () => {
    if (!sellerId) return

    try {
      const result = await backupService.testBackupConfig(sellerId)
      if (result.success) {
        toast.success(result.message)
      } else {
        toast.error(result.message)
      }
    } catch (error) {
      console.error('Error testing config:', error)
      toast.error('Failed to test configuration')
    }
  }

  const handleAddEmail = () => {
    if (emailInput && !config.notification_emails?.includes(emailInput)) {
      setConfig({
        ...config,
        notification_emails: [...(config.notification_emails || []), emailInput]
      })
      setEmailInput('')
    }
  }

  const handleRemoveEmail = (email: string) => {
    setConfig({
      ...config,
      notification_emails: config.notification_emails?.filter(e => e !== email) || []
    })
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'success'
      case 'failed': return 'error'
      case 'in_progress': return 'info'
      default: return 'default'
    }
  }

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return 'N/A'
    const mb = bytes / (1024 * 1024)
    return `${mb.toFixed(2)} MB`
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" gutterBottom>
        Backup & Restore
      </Typography>

      {/* Statistics */}
      {stats && (
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Total Backups
                </Typography>
                <Typography variant="h4">{stats.total_backups}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Successful
                </Typography>
                <Typography variant="h4" color="success.main">
                  {stats.successful_backups}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Failed
                </Typography>
                <Typography variant="h4" color="error.main">
                  {stats.failed_backups}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Total Size
                </Typography>
                <Typography variant="h4">
                  {formatFileSize(stats.total_size)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Configuration */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Backup Configuration
          </Typography>

          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>Schedule Type</InputLabel>
                <Select
                  value={config.schedule_type}
                  label="Schedule Type"
                  onChange={(e) => setConfig({ ...config, schedule_type: e.target.value as any })}
                >
                  <MenuItem value="manual">Manual Only</MenuItem>
                  <MenuItem value="daily">Daily</MenuItem>
                  <MenuItem value="weekly">Weekly</MenuItem>
                  <MenuItem value="monthly">Monthly</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            {config.schedule_type !== 'manual' && (
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Schedule Time"
                  type="time"
                  value={config.schedule_time}
                  onChange={(e) => setConfig({ ...config, schedule_time: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                />
              </Grid>
            )}

            {config.schedule_type === 'weekly' && (
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Day of Week</InputLabel>
                  <Select
                    value={config.schedule_day || 0}
                    label="Day of Week"
                    onChange={(e) => setConfig({ ...config, schedule_day: Number(e.target.value) })}
                  >
                    <MenuItem value={0}>Sunday</MenuItem>
                    <MenuItem value={1}>Monday</MenuItem>
                    <MenuItem value={2}>Tuesday</MenuItem>
                    <MenuItem value={3}>Wednesday</MenuItem>
                    <MenuItem value={4}>Thursday</MenuItem>
                    <MenuItem value={5}>Friday</MenuItem>
                    <MenuItem value={6}>Saturday</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
            )}

            {config.schedule_type === 'monthly' && (
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Day of Month"
                  type="number"
                  value={config.schedule_day || 1}
                  onChange={(e) => setConfig({ ...config, schedule_day: Number(e.target.value) })}
                  inputProps={{ min: 1, max: 31 }}
                />
              </Grid>
            )}

            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Retention Days"
                type="number"
                value={config.retention_days}
                onChange={(e) => setConfig({ ...config, retention_days: Number(e.target.value) })}
                helperText="Number of days to keep backups"
                inputProps={{ min: 1 }}
              />
            </Grid>

            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={config.is_active}
                    onChange={(e) => setConfig({ ...config, is_active: e.target.checked })}
                  />
                }
                label="Enable Automated Backups"
              />
            </Grid>

            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={config.include_files}
                    onChange={(e) => setConfig({ ...config, include_files: e.target.checked })}
                  />
                }
                label="Include File Storage in Backups"
              />
            </Grid>

            <Grid item xs={12}>
              <Typography variant="subtitle2" gutterBottom>
                Notification Emails
              </Typography>
              <Box display="flex" gap={1} mb={1}>
                <TextField
                  size="small"
                  placeholder="email@example.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleAddEmail()}
                />
                <Button onClick={handleAddEmail}>Add</Button>
              </Box>
              <Box display="flex" gap={1} flexWrap="wrap">
                {config.notification_emails?.map((email) => (
                  <Chip
                    key={email}
                    label={email}
                    onDelete={() => handleRemoveEmail(email)}
                  />
                ))}
              </Box>
            </Grid>

            <Grid item xs={12}>
              <Box display="flex" gap={2}>
                <Button
                  variant="contained"
                  onClick={handleSaveConfig}
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Configuration'}
                </Button>
                <Button
                  variant="outlined"
                  onClick={handleTestConfig}
                >
                  Test Configuration
                </Button>
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Manual Backup */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Manual Backup
          </Typography>
          <Alert severity="info" sx={{ mb: 2 }}>
            Create an immediate backup of your database. This process may take several minutes depending on data size.
          </Alert>
          <Button
            variant="contained"
            color="primary"
            startIcon={creating ? <CircularProgress size={20} /> : <Storage />}
            onClick={handleCreateBackup}
            disabled={creating}
          >
            {creating ? 'Creating Backup...' : 'Create Backup Now'}
          </Button>
        </CardContent>
      </Card>

      {/* Backup History */}
      <Card>
        <CardContent>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6">
              Backup History
            </Typography>
            <IconButton onClick={loadData}>
              <Refresh />
            </IconButton>
          </Box>

          <TableContainer component={Paper} variant="outlined">
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  <TableCell>Type</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Size</TableCell>
                  <TableCell>Duration</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {backupHistory.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center">
                      No backups found
                    </TableCell>
                  </TableRow>
                ) : (
                  backupHistory.map((backup) => (
                    <TableRow key={backup.id}>
                      <TableCell>
                        {new Date(backup.started_at).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Chip label={backup.backup_type} size="small" />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={backup.status}
                          size="small"
                          color={getStatusColor(backup.status)}
                          icon={
                            backup.status === 'completed' ? <CheckCircle /> :
                            backup.status === 'failed' ? <ErrorIcon /> :
                            undefined
                          }
                        />
                      </TableCell>
                      <TableCell>{formatFileSize(backup.file_size)}</TableCell>
                      <TableCell>
                        {backup.completed_at
                          ? `${Math.round(
                              (new Date(backup.completed_at).getTime() -
                                new Date(backup.started_at).getTime()) /
                                1000
                            )}s`
                          : 'N/A'}
                      </TableCell>
                      <TableCell align="right">
                        {backup.status === 'completed' && (
                          <>
                            <Tooltip title="Download">
                              <IconButton
                                size="small"
                                onClick={() => handleDownloadBackup(backup)}
                              >
                                <Download />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Verify">
                              <IconButton
                                size="small"
                                onClick={() => handleVerifyBackup(backup)}
                              >
                                <VerifiedUser />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Restore">
                              <IconButton
                                size="small"
                                onClick={() => {
                                  setSelectedBackup(backup)
                                  setRestoreDialog(true)
                                }}
                              >
                                <Restore />
                              </IconButton>
                            </Tooltip>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Restore Dialog */}
      <Dialog open={restoreDialog} onClose={() => setRestoreDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Restore Backup</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            <strong>Warning:</strong> Restoring a backup will replace all current data. This action cannot be undone.
            Make sure to create a backup of the current state before proceeding.
          </Alert>
          {selectedBackup && (
            <Box>
              <Typography variant="body2" gutterBottom>
                <strong>Backup Date:</strong> {new Date(selectedBackup.started_at).toLocaleString()}
              </Typography>
              <Typography variant="body2" gutterBottom>
                <strong>Type:</strong> {selectedBackup.backup_type}
              </Typography>
              <Typography variant="body2" gutterBottom>
                <strong>Size:</strong> {formatFileSize(selectedBackup.file_size)}
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRestoreDialog(false)}>Cancel</Button>
          <Button onClick={handleRestoreBackup} color="error" variant="contained">
            Restore Backup
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
