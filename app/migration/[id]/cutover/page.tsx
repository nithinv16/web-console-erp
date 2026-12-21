'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  TextField,
  Alert,
  AlertTitle,
  Stepper,
  Step,
  StepLabel,
  StepContent,
  Chip,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  FormControl,
  InputLabel,
  Select,
  MenuItem
} from '@mui/material';
import {
  CheckCircle,
  Warning,
  Error as ErrorIcon,
  Schedule,
  PlayArrow,
  Cancel
} from '@mui/icons-material';
import { cutoverScheduler, type CutoverSchedule, type PreFlightCheck } from '@/lib/services/migration/cutover-scheduler';

export default function CutoverPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [cutoverSchedules, setCutoverSchedules] = useState<CutoverSchedule[]>([]);
  const [selectedCutover, setSelectedCutover] = useState<CutoverSchedule | null>(null);
  const [showScheduleDialog, setShowScheduleDialog] = useState(false);
  const [showExecuteDialog, setShowExecuteDialog] = useState(false);
  const [preFlightChecks, setPreFlightChecks] = useState<PreFlightCheck[]>([]);
  const [checkingPreFlight, setCheckingPreFlight] = useState(false);

  // Schedule form state
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [scheduling, setScheduling] = useState(false);
  const [scheduleError, setScheduleError] = useState('');

  useEffect(() => {
    loadCutoverSchedules();
  }, [projectId]);

  const loadCutoverSchedules = async () => {
    setLoading(true);
    try {
      const schedules = await cutoverScheduler.getCutoverSchedules(projectId);
      setCutoverSchedules(schedules);
      
      // Select the most recent scheduled cutover
      const scheduled = schedules.find(s => s.status === 'scheduled');
      if (scheduled) {
        setSelectedCutover(scheduled);
        setPreFlightChecks(scheduled.pre_flight_checks);
      }
    } catch (error) {
      console.error('Error loading cutover schedules:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleScheduleCutover = async () => {
    if (!scheduledDate || !scheduledTime) {
      setScheduleError('Please select date and time');
      return;
    }

    setScheduling(true);
    setScheduleError('');

    try {
      const scheduledDateTime = new Date(`${scheduledDate}T${scheduledTime}`);
      
      const result = await cutoverScheduler.scheduleCutover({
        migrationProjectId: projectId,
        scheduledTime: scheduledDateTime,
        timezone,
        userId: 'current-user-id' // TODO: Get from auth context
      });

      if (result.success) {
        setShowScheduleDialog(false);
        await loadCutoverSchedules();
      } else {
        setScheduleError(result.error || 'Failed to schedule cutover');
      }
    } catch (error) {
      setScheduleError(error instanceof Error ? error.message : 'Unknown error');
    } finally {
      setScheduling(false);
    }
  };

  const handleRunPreFlightChecks = async () => {
    if (!selectedCutover) return;

    setCheckingPreFlight(true);
    try {
      const result = await cutoverScheduler.runPreFlightChecks(selectedCutover.id);
      if (result.success) {
        setPreFlightChecks(result.checks);
        await loadCutoverSchedules();
      }
    } catch (error) {
      console.error('Error running pre-flight checks:', error);
    } finally {
      setCheckingPreFlight(false);
    }
  };

  const handleExecuteCutover = async () => {
    if (!selectedCutover) return;

    try {
      const result = await cutoverScheduler.executeCutover(selectedCutover.id);
      if (result.success) {
        setShowExecuteDialog(false);
        await loadCutoverSchedules();
        router.push(`/migration/${projectId}/monitoring`);
      } else {
        alert(`Failed to execute cutover: ${result.error}`);
      }
    } catch (error) {
      alert(`Error executing cutover: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const handleCancelCutover = async () => {
    if (!selectedCutover) return;

    const reason = prompt('Please provide a reason for cancellation:');
    if (!reason) return;

    try {
      const result = await cutoverScheduler.cancelCutover(selectedCutover.id, reason);
      if (result.success) {
        await loadCutoverSchedules();
      } else {
        alert(`Failed to cancel cutover: ${result.error}`);
      }
    } catch (error) {
      alert(`Error cancelling cutover: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const getStatusIcon = (status: PreFlightCheck['status']) => {
    switch (status) {
      case 'passed':
        return <CheckCircle color="success" />;
      case 'warning':
        return <Warning color="warning" />;
      case 'failed':
        return <ErrorIcon color="error" />;
      default:
        return <Schedule color="disabled" />;
    }
  };

  const getStatusColor = (status: CutoverSchedule['status']) => {
    switch (status) {
      case 'scheduled':
        return 'primary';
      case 'in_progress':
        return 'warning';
      case 'completed':
        return 'success';
      case 'failed':
        return 'error';
      case 'cancelled':
        return 'default';
      default:
        return 'default';
    }
  };

  const allChecksPassed = preFlightChecks.every(check => check.status === 'passed');
  const hasWarnings = preFlightChecks.some(check => check.status === 'warning');
  const hasFailed = preFlightChecks.some(check => check.status === 'failed');

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box p={3}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Cutover Scheduling</Typography>
        <Button
          variant="contained"
          color="primary"
          onClick={() => setShowScheduleDialog(true)}
          disabled={cutoverSchedules.some(s => s.status === 'scheduled')}
        >
          Schedule Cutover
        </Button>
      </Box>

      {/* Alert for cutover readiness */}
      {selectedCutover && (
        <Alert severity={allChecksPassed ? 'success' : hasFailed ? 'error' : 'warning'} sx={{ mb: 3 }}>
          <AlertTitle>
            {allChecksPassed ? 'Ready for Cutover' : hasFailed ? 'Pre-flight Checks Failed' : 'Pre-flight Checks Incomplete'}
          </AlertTitle>
          {allChecksPassed && 'All pre-flight checks have passed. You can proceed with cutover execution.'}
          {hasFailed && 'Some pre-flight checks have failed. Please resolve the issues before proceeding.'}
          {!allChecksPassed && !hasFailed && 'Please run pre-flight checks to verify cutover readiness.'}
        </Alert>
      )}

      {/* Cutover Schedule Card */}
      {selectedCutover && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="h6">Current Cutover Schedule</Typography>
              <Chip
                label={selectedCutover.status.replace('_', ' ').toUpperCase()}
                color={getStatusColor(selectedCutover.status)}
              />
            </Box>

            <Box mb={2}>
              <Typography variant="body2" color="text.secondary">
                Scheduled Time
              </Typography>
              <Typography variant="body1">
                {selectedCutover.scheduled_time.toLocaleString()} ({selectedCutover.timezone})
              </Typography>
            </Box>

            <Box display="flex" gap={2} mt={3}>
              <Button
                variant="outlined"
                onClick={handleRunPreFlightChecks}
                disabled={checkingPreFlight || selectedCutover.status !== 'scheduled'}
                startIcon={checkingPreFlight ? <CircularProgress size={20} /> : <CheckCircle />}
              >
                Run Pre-flight Checks
              </Button>
              <Button
                variant="contained"
                color="primary"
                onClick={() => setShowExecuteDialog(true)}
                disabled={!allChecksPassed || selectedCutover.status !== 'scheduled'}
                startIcon={<PlayArrow />}
              >
                Execute Cutover
              </Button>
              <Button
                variant="outlined"
                color="error"
                onClick={handleCancelCutover}
                disabled={selectedCutover.status !== 'scheduled'}
                startIcon={<Cancel />}
              >
                Cancel Cutover
              </Button>
            </Box>
          </CardContent>
        </Card>
      )}

      {/* Pre-flight Checks */}
      {preFlightChecks.length > 0 && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h6" mb={2}>Pre-flight Checks</Typography>
            <List>
              {preFlightChecks.map((check) => (
                <ListItem key={check.id}>
                  <ListItemIcon>
                    {getStatusIcon(check.status)}
                  </ListItemIcon>
                  <ListItemText
                    secondaryTypographyProps={{ component: 'div' }}
                    primary={check.name}
                    secondary={
                      <>
                        <Typography variant="body2" color="text.secondary">
                          {check.description}
                        </Typography>
                        {check.message && (
                          <Typography variant="body2" color={check.status === 'failed' ? 'error' : 'text.secondary'}>
                            {check.message}
                          </Typography>
                        )}
                        {check.checked_at && (
                          <Typography variant="caption" color="text.secondary">
                            Checked: {new Date(check.checked_at).toLocaleString()}
                          </Typography>
                        )}
                      </>
                    }
                  />
                </ListItem>
              ))}
            </List>
          </CardContent>
        </Card>
      )}

      {/* Cutover History */}
      {cutoverSchedules.length > 0 && (
        <Card>
          <CardContent>
            <Typography variant="h6" mb={2}>Cutover History</Typography>
            <List>
              {cutoverSchedules.map((cutover) => (
                <ListItem key={cutover.id}>
                  <ListItemText
                    primary={
                      <Box display="flex" alignItems="center" gap={1}>
                        <Typography variant="body1">
                          {cutover.scheduled_time.toLocaleString()}
                        </Typography>
                        <Chip
                          label={cutover.status.replace('_', ' ')}
                          color={getStatusColor(cutover.status)}
                          size="small"
                        />
                      </Box>
                    }
                    secondary={
                      <>
                        {cutover.started_at && (
                          <Typography variant="caption" display="block">
                            Started: {cutover.started_at.toLocaleString()}
                          </Typography>
                        )}
                        {cutover.completed_at && (
                          <Typography variant="caption" display="block">
                            Completed: {cutover.completed_at.toLocaleString()}
                          </Typography>
                        )}
                        {cutover.error_message && (
                          <Typography variant="caption" color="error" display="block">
                            Error: {cutover.error_message}
                          </Typography>
                        )}
                      </>
                    }
                  />
                </ListItem>
              ))}
            </List>
          </CardContent>
        </Card>
      )}

      {/* Schedule Dialog */}
      <Dialog open={showScheduleDialog} onClose={() => setShowScheduleDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Schedule Cutover</DialogTitle>
        <DialogContent>
          <Box display="flex" flexDirection="column" gap={2} mt={2}>
            <Alert severity="info">
              <AlertTitle>Best Practices</AlertTitle>
              Schedule cutover during non-business hours (10 PM - 6 AM) or weekends to minimize disruption.
            </Alert>

            <TextField
              label="Date"
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />

            <TextField
              label="Time"
              type="time"
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />

            <FormControl fullWidth>
              <InputLabel>Timezone</InputLabel>
              <Select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                label="Timezone"
              >
                <MenuItem value="Asia/Kolkata">Asia/Kolkata (IST)</MenuItem>
                <MenuItem value="Asia/Dubai">Asia/Dubai (GST)</MenuItem>
                <MenuItem value="America/New_York">America/New_York (EST)</MenuItem>
                <MenuItem value="Europe/London">Europe/London (GMT)</MenuItem>
              </Select>
            </FormControl>

            {scheduleError && (
              <Alert severity="error">{scheduleError}</Alert>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowScheduleDialog(false)}>Cancel</Button>
          <Button
            onClick={handleScheduleCutover}
            variant="contained"
            disabled={scheduling}
          >
            {scheduling ? 'Scheduling...' : 'Schedule'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Execute Confirmation Dialog */}
      <Dialog open={showExecuteDialog} onClose={() => setShowExecuteDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Execute Cutover</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            <AlertTitle>Warning</AlertTitle>
            This will execute the cutover and migrate all data to production. This action cannot be undone easily.
          </Alert>
          <Typography variant="body1" mb={2}>
            Are you sure you want to proceed with the cutover?
          </Typography>
          <Typography variant="body2" color="text.secondary">
            • All pre-flight checks have passed
            <br />
            • Backup has been created
            <br />
            • Stakeholder approval obtained
            <br />
            • Rollback plan is ready
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowExecuteDialog(false)}>Cancel</Button>
          <Button
            onClick={handleExecuteCutover}
            variant="contained"
            color="primary"
          >
            Execute Cutover
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
