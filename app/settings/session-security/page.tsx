'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Switch,
  FormControlLabel,
  Button,
  Grid,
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
  Tooltip,
} from '@mui/material'
import {
  Security as SecurityIcon,
  Devices as DevicesIcon,
  Delete as DeleteIcon,
  Refresh as RefreshIcon,
  Warning as WarningIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { useSellerScope } from '@/hooks/useSellerScope'
import { getSessionSecurityService, SessionDevice, SessionConfig } from '@/lib/services/session-security'
import toast from 'react-hot-toast'

export default function SessionSecurityPage() {
  const { user } = useAuth()
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [config, setConfig] = useState<SessionConfig>({
    timeout_minutes: 30,
    max_concurrent_sessions: 3,
    enable_device_tracking: true,
    enable_ip_validation: true,
    enable_fingerprint_validation: true,
  })
  const [activeSessions, setActiveSessions] = useState<SessionDevice[]>([])
  const [statistics, setStatistics] = useState<any>(null)
  const [terminateDialogOpen, setTerminateDialogOpen] = useState(false)
  const [sessionToTerminate, setSessionToTerminate] = useState<string | null>(null)

  const sessionService = getSessionSecurityService()

  useEffect(() => {
    if (sellerId) {
      loadData()
    }
  }, [user])

  const loadData = async () => {
    if (!sellerId || !user?.id) return

    try {
      setLoading(true)
      
      // Load configuration
      const sessionConfig = await sessionService.getSessionConfig(sellerId)
      setConfig(sessionConfig)

      // Load active sessions
      const sessions = await sessionService.getActiveSessions(user.id)
      setActiveSessions(sessions)

      // Load statistics
      const stats = await sessionService.getSessionStatistics(user.id)
      setStatistics(stats)
    } catch (error) {
      console.error('Error loading session data:', error)
      toast.error('Failed to load session data')
    } finally {
      setLoading(false)
    }
  }

  const handleSaveConfig = async () => {
    if (!sellerId) return

    try {
      setSaving(true)
      await sessionService.updateSessionConfig(sellerId, config)
      toast.success('Session security settings saved successfully')
    } catch (error) {
      console.error('Error saving config:', error)
      toast.error('Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  const handleTerminateSession = async (sessionId: string) => {
    try {
      await sessionService.terminateSession(sessionId)
      toast.success('Session terminated successfully')
      await loadData()
      setTerminateDialogOpen(false)
      setSessionToTerminate(null)
    } catch (error) {
      console.error('Error terminating session:', error)
      toast.error('Failed to terminate session')
    }
  }

  const handleTerminateAllOtherSessions = async () => {
    if (!user?.id) return

    try {
      // Get current session ID from active sessions
      const currentSession = activeSessions[0] // Assuming first is current
      if (!currentSession) return

      await sessionService.terminateOtherSessions(user.id, currentSession.session_id)
      toast.success('All other sessions terminated successfully')
      await loadData()
    } catch (error) {
      console.error('Error terminating sessions:', error)
      toast.error('Failed to terminate sessions')
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString()
  }

  const getDeviceIcon = (deviceType: string) => {
    return <DevicesIcon />
  }

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography>Loading...</Typography>
      </Box>
    )
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', gap: 2 }}>
        <SecurityIcon sx={{ fontSize: 32 }} />
        <Typography variant="h4">Session Security</Typography>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        Configure session timeout, concurrent session limits, and device tracking to enhance security.
      </Alert>

      {/* Configuration Section */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Security Configuration
          </Typography>

          <Grid container spacing={3} sx={{ mt: 1 }}>
            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Session Timeout (minutes)"
                type="number"
                value={config.timeout_minutes}
                onChange={(e) => setConfig({ ...config, timeout_minutes: parseInt(e.target.value) })}
                helperText="Automatically log out users after this period of inactivity"
                inputProps={{ min: 5, max: 1440 }}
              />
            </Grid>

            <Grid item xs={12} md={6}>
              <TextField
                fullWidth
                label="Max Concurrent Sessions"
                type="number"
                value={config.max_concurrent_sessions}
                onChange={(e) => setConfig({ ...config, max_concurrent_sessions: parseInt(e.target.value) })}
                helperText="Maximum number of active sessions per user"
                inputProps={{ min: 1, max: 10 }}
              />
            </Grid>

            <Grid item xs={12} md={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={config.enable_device_tracking}
                    onChange={(e) => setConfig({ ...config, enable_device_tracking: e.target.checked })}
                  />
                }
                label="Enable Device Tracking"
              />
              <Typography variant="caption" color="text.secondary" display="block">
                Track device information for each session
              </Typography>
            </Grid>

            <Grid item xs={12} md={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={config.enable_ip_validation}
                    onChange={(e) => setConfig({ ...config, enable_ip_validation: e.target.checked })}
                  />
                }
                label="Enable IP Validation"
              />
              <Typography variant="caption" color="text.secondary" display="block">
                Terminate session if IP address changes
              </Typography>
            </Grid>

            <Grid item xs={12} md={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={config.enable_fingerprint_validation}
                    onChange={(e) => setConfig({ ...config, enable_fingerprint_validation: e.target.checked })}
                  />
                }
                label="Enable Fingerprint Validation"
              />
              <Typography variant="caption" color="text.secondary" display="block">
                Validate device fingerprint to prevent hijacking
              </Typography>
            </Grid>

            <Grid item xs={12}>
              <Button
                variant="contained"
                onClick={handleSaveConfig}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Configuration'}
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Statistics Section */}
      {statistics && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              Session Statistics
            </Typography>

            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={6} md={3}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <Typography variant="h4">{statistics.total_sessions}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Total Sessions
                  </Typography>
                </Paper>
              </Grid>

              <Grid item xs={6} md={3}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <Typography variant="h4" color="primary">
                    {statistics.active_sessions}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Active Sessions
                  </Typography>
                </Paper>
              </Grid>

              <Grid item xs={6} md={3}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <Typography variant="h4">{statistics.devices.desktop}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Desktop
                  </Typography>
                </Paper>
              </Grid>

              <Grid item xs={6} md={3}>
                <Paper sx={{ p: 2, textAlign: 'center' }}>
                  <Typography variant="h4">{statistics.devices.mobile}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Mobile
                  </Typography>
                </Paper>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      {/* Active Sessions Section */}
      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">Active Sessions</Typography>
            <Box>
              <Tooltip title="Refresh">
                <IconButton onClick={loadData}>
                  <RefreshIcon />
                </IconButton>
              </Tooltip>
              <Button
                variant="outlined"
                color="error"
                size="small"
                onClick={handleTerminateAllOtherSessions}
                disabled={activeSessions.length <= 1}
                sx={{ ml: 1 }}
              >
                Terminate All Others
              </Button>
            </Box>
          </Box>

          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Device</TableCell>
                  <TableCell>Browser</TableCell>
                  <TableCell>OS</TableCell>
                  <TableCell>IP Address</TableCell>
                  <TableCell>Last Activity</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {activeSessions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      No active sessions found
                    </TableCell>
                  </TableRow>
                ) : (
                  activeSessions.map((session, index) => (
                    <TableRow key={session.id}>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          {getDeviceIcon(session.device_type)}
                          <Typography variant="body2">
                            {session.device_type}
                            {index === 0 && (
                              <Chip label="Current" size="small" color="primary" sx={{ ml: 1 }} />
                            )}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>{session.browser}</TableCell>
                      <TableCell>{session.os}</TableCell>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontFamily: 'monospace' }}>
                          {session.ip_address}
                        </Typography>
                      </TableCell>
                      <TableCell>{formatDate(session.last_activity)}</TableCell>
                      <TableCell>
                        <Chip
                          label={session.is_active ? 'Active' : 'Inactive'}
                          color={session.is_active ? 'success' : 'default'}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        {index !== 0 && (
                          <Tooltip title="Terminate Session">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => {
                                setSessionToTerminate(session.session_id)
                                setTerminateDialogOpen(true)
                              }}
                            >
                              <DeleteIcon />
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
        </CardContent>
      </Card>

      {/* Terminate Confirmation Dialog */}
      <Dialog open={terminateDialogOpen} onClose={() => setTerminateDialogOpen(false)}>
        <DialogTitle>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <WarningIcon color="warning" />
            Terminate Session
          </Box>
        </DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to terminate this session? The user will be logged out immediately.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTerminateDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={() => sessionToTerminate && handleTerminateSession(sessionToTerminate)}
            color="error"
            variant="contained"
          >
            Terminate
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
