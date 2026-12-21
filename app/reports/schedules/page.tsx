'use client';

/**
 * Report Schedules Page
 * 
 * Manages scheduled reports including:
 * - View all scheduled reports
 * - Create/edit/delete schedules
 * - Configure distribution lists
 * - View report generation queue
 * - View report history
 * 
 * Requirements: 11.7, 11.8, 20.8
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  Paper,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  Alert,
  CircularProgress,
  Tooltip,
  Switch,
  FormControlLabel,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  PlayArrow as RunIcon,
  Schedule as ScheduleIcon,
  Email as EmailIcon,
  History as HistoryIcon,
  Queue as QueueIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import {
  reportSchedulerService,
  type ScheduleWithDetails,
  type DistributionList,
  type ReportQueueItem,
  type ReportHistoryItem,
  type QueueStatistics,
} from '@/lib/services/report-scheduler';
import { reportBuilderService } from '@/lib/services/report-builder';
import ScheduleForm from '@/components/reports/ScheduleForm';
import DistributionListForm from '@/components/reports/DistributionListForm';


interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  );
}

export default function ReportSchedulesPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [activeTab, setActiveTab] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Schedules state
  const [schedules, setSchedules] = useState<ScheduleWithDetails[]>([]);
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleWithDetails | null>(null);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);

  // Distribution lists state
  const [distributionLists, setDistributionLists] = useState<DistributionList[]>([]);
  const [selectedList, setSelectedList] = useState<DistributionList | null>(null);
  const [listDialogOpen, setListDialogOpen] = useState(false);

  // Queue state
  const [queueItems, setQueueItems] = useState<ReportQueueItem[]>([]);
  const [queueStats, setQueueStats] = useState<QueueStatistics | null>(null);

  // History state
  const [historyItems, setHistoryItems] = useState<ReportHistoryItem[]>([]);

  useEffect(() => {
    if (sellerId) {
      loadData();
    }
  }, [sellerId, activeTab]);

  const loadData = async () => {
    if (!sellerId) return;

    setLoading(true);
    setError(null);

    try {
      switch (activeTab) {
        case 0: // Schedules
          const schedulesData = await reportSchedulerService.getSchedules(sellerId);
          setSchedules(schedulesData);
          break;
        case 1: // Distribution Lists
          const listsData = await reportSchedulerService.getDistributionLists(sellerId);
          setDistributionLists(listsData);
          break;
        case 2: // Queue
          const [queueData, statsData] = await Promise.all([
            reportSchedulerService.getQueueItems(sellerId),
            reportSchedulerService.getQueueStatistics(sellerId),
          ]);
          setQueueItems(queueData);
          setQueueStats(statsData);
          break;
        case 3: // History
          const historyData = await reportSchedulerService.getReportHistory(sellerId);
          setHistoryItems(historyData);
          break;
      }
    } catch (err) {
      console.error('Error loading data:', err);
      setError('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSchedule = async (scheduleId: string, isActive: boolean) => {
    try {
      await reportSchedulerService.toggleSchedule(scheduleId, isActive);
      setSuccess(`Schedule ${isActive ? 'activated' : 'deactivated'} successfully`);
      loadData();
    } catch (err) {
      setError('Failed to update schedule');
    }
  };

  const handleRunScheduleNow = async (scheduleId: string) => {
    if (!user?.id) return;

    try {
      await reportSchedulerService.runScheduleNow(scheduleId, user.id);
      setSuccess('Report queued for generation');
      loadData();
    } catch (err) {
      setError('Failed to queue report');
    }
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    if (!confirm('Are you sure you want to delete this schedule?')) return;

    try {
      await reportSchedulerService.deleteSchedule(scheduleId);
      setSuccess('Schedule deleted successfully');
      loadData();
    } catch (err) {
      setError('Failed to delete schedule');
    }
  };

  const handleDeleteList = async (listId: string) => {
    if (!confirm('Are you sure you want to delete this distribution list?')) return;

    try {
      await reportSchedulerService.deleteDistributionList(listId);
      setSuccess('Distribution list deleted successfully');
      loadData();
    } catch (err) {
      setError('Failed to delete distribution list');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'default';
      case 'processing': return 'info';
      case 'completed': return 'success';
      case 'failed': return 'error';
      case 'cancelled': return 'warning';
      default: return 'default';
    }
  };

  const getFrequencyLabel = (frequency: string) => {
    const labels: Record<string, string> = {
      once: 'Once',
      daily: 'Daily',
      weekly: 'Weekly',
      monthly: 'Monthly',
      quarterly: 'Quarterly',
      yearly: 'Yearly',
    };
    return labels[frequency] || frequency;
  };

  const formatDateTime = (dateString?: string) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleString();
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return 'N/A';
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(2)} MB`;
  };


  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Report Schedules</Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={loadData}
            disabled={loading}
          >
            Refresh
          </Button>
          {activeTab === 0 && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                setSelectedSchedule(null);
                setScheduleDialogOpen(true);
              }}
            >
              New Schedule
            </Button>
          )}
          {activeTab === 1 && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                setSelectedList(null);
                setListDialogOpen(true);
              }}
            >
              New Distribution List
            </Button>
          )}
        </Box>
      </Box>

      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" onClose={() => setSuccess(null)} sx={{ mb: 2 }}>
          {success}
        </Alert>
      )}

      <Paper>
        <Tabs value={activeTab} onChange={(_, newValue) => setActiveTab(newValue)}>
          <Tab icon={<ScheduleIcon />} label="Schedules" />
          <Tab icon={<EmailIcon />} label="Distribution Lists" />
          <Tab icon={<QueueIcon />} label="Queue" />
          <Tab icon={<HistoryIcon />} label="History" />
        </Tabs>

        {/* Schedules Tab */}
        <TabPanel value={activeTab} index={0}>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <CircularProgress />
            </Box>
          ) : schedules.length === 0 ? (
            <Box sx={{ textAlign: 'center', p: 4 }}>
              <Typography color="textSecondary">No schedules found</Typography>
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => setScheduleDialogOpen(true)}
                sx={{ mt: 2 }}
              >
                Create First Schedule
              </Button>
            </Box>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Report</TableCell>
                    <TableCell>Frequency</TableCell>
                    <TableCell>Next Run</TableCell>
                    <TableCell>Recipients</TableCell>
                    <TableCell>Format</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {schedules.map((schedule) => (
                    <TableRow key={schedule.id}>
                      <TableCell>{schedule.name}</TableCell>
                      <TableCell>{schedule.report_name}</TableCell>
                      <TableCell>{getFrequencyLabel(schedule.frequency)}</TableCell>
                      <TableCell>{formatDateTime(schedule.next_run_at)}</TableCell>
                      <TableCell>{schedule.recipient_count || 0}</TableCell>
                      <TableCell>
                        <Chip label={schedule.format.toUpperCase()} size="small" />
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={schedule.is_active}
                          onChange={(e) => handleToggleSchedule(schedule.id, e.target.checked)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Tooltip title="Run Now">
                          <IconButton
                            size="small"
                            onClick={() => handleRunScheduleNow(schedule.id)}
                          >
                            <RunIcon />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Edit">
                          <IconButton
                            size="small"
                            onClick={() => {
                              setSelectedSchedule(schedule);
                              setScheduleDialogOpen(true);
                            }}
                          >
                            <EditIcon />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete">
                          <IconButton
                            size="small"
                            onClick={() => handleDeleteSchedule(schedule.id)}
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </TabPanel>

        {/* Distribution Lists Tab */}
        <TabPanel value={activeTab} index={1}>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <CircularProgress />
            </Box>
          ) : distributionLists.length === 0 ? (
            <Box sx={{ textAlign: 'center', p: 4 }}>
              <Typography color="textSecondary">No distribution lists found</Typography>
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => setListDialogOpen(true)}
                sx={{ mt: 2 }}
              >
                Create First List
              </Button>
            </Box>
          ) : (
            <Grid container spacing={3}>
              {distributionLists.map((list) => (
                <Grid item xs={12} md={6} key={list.id}>
                  <Card>
                    <CardContent>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                        <Typography variant="h6">{list.name}</Typography>
                        <Box>
                          <IconButton
                            size="small"
                            onClick={() => {
                              setSelectedList(list);
                              setListDialogOpen(true);
                            }}
                          >
                            <EditIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => handleDeleteList(list.id)}
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Box>
                      </Box>
                      {list.description && (
                        <Typography color="textSecondary" variant="body2" sx={{ mb: 2 }}>
                          {list.description}
                        </Typography>
                      )}
                      <Typography variant="body2">
                        <strong>Recipients:</strong> {list.recipients?.length || 0}
                      </Typography>
                      {list.recipients && list.recipients.length > 0 && (
                        <Box sx={{ mt: 1 }}>
                          {list.recipients.slice(0, 3).map((recipient, idx) => (
                            <Chip
                              key={idx}
                              label={recipient.email}
                              size="small"
                              sx={{ mr: 0.5, mb: 0.5 }}
                            />
                          ))}
                          {list.recipients.length > 3 && (
                            <Chip
                              label={`+${list.recipients.length - 3} more`}
                              size="small"
                              variant="outlined"
                            />
                          )}
                        </Box>
                      )}
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          )}
        </TabPanel>


        {/* Queue Tab */}
        <TabPanel value={activeTab} index={2}>
          {queueStats && (
            <Grid container spacing={3} sx={{ mb: 3 }}>
              <Grid item xs={12} sm={6} md={3}>
                <Card>
                  <CardContent>
                    <Typography color="textSecondary" gutterBottom>
                      Pending
                    </Typography>
                    <Typography variant="h4">{queueStats.pending}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Card>
                  <CardContent>
                    <Typography color="textSecondary" gutterBottom>
                      Processing
                    </Typography>
                    <Typography variant="h4">{queueStats.processing}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Card>
                  <CardContent>
                    <Typography color="textSecondary" gutterBottom>
                      Completed Today
                    </Typography>
                    <Typography variant="h4">{queueStats.completed_today}</Typography>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Card>
                  <CardContent>
                    <Typography color="textSecondary" gutterBottom>
                      Avg Time (ms)
                    </Typography>
                    <Typography variant="h4">
                      {queueStats.avg_processing_time_ms.toFixed(0)}
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          )}

          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <CircularProgress />
            </Box>
          ) : queueItems.length === 0 ? (
            <Box sx={{ textAlign: 'center', p: 4 }}>
              <Typography color="textSecondary">No items in queue</Typography>
            </Box>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Report</TableCell>
                    <TableCell>Format</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Priority</TableCell>
                    <TableCell>Created</TableCell>
                    <TableCell>Started</TableCell>
                    <TableCell>Completed</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {queueItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>{item.report_id}</TableCell>
                      <TableCell>
                        <Chip label={item.format.toUpperCase()} size="small" />
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={item.status}
                          color={getStatusColor(item.status)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>{item.priority}</TableCell>
                      <TableCell>{formatDateTime(item.created_at)}</TableCell>
                      <TableCell>{formatDateTime(item.processing_started_at)}</TableCell>
                      <TableCell>{formatDateTime(item.processing_completed_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </TabPanel>

        {/* History Tab */}
        <TabPanel value={activeTab} index={3}>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <CircularProgress />
            </Box>
          ) : historyItems.length === 0 ? (
            <Box sx={{ textAlign: 'center', p: 4 }}>
              <Typography color="textSecondary">No history found</Typography>
            </Box>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Report Name</TableCell>
                    <TableCell>Format</TableCell>
                    <TableCell>File Size</TableCell>
                    <TableCell>Rows</TableCell>
                    <TableCell>Generated</TableCell>
                    <TableCell>Expires</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {historyItems.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>{item.report_name}</TableCell>
                      <TableCell>
                        <Chip label={item.format.toUpperCase()} size="small" />
                      </TableCell>
                      <TableCell>{formatFileSize(item.file_size_bytes)}</TableCell>
                      <TableCell>{item.row_count || 'N/A'}</TableCell>
                      <TableCell>{formatDateTime(item.archived_at)}</TableCell>
                      <TableCell>{formatDateTime(item.expires_at)}</TableCell>
                      <TableCell align="right">
                        <Button
                          size="small"
                          variant="outlined"
                          href={item.file_url}
                          target="_blank"
                        >
                          Download
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </TabPanel>
      </Paper>

      {/* Schedule Dialog */}
      <Dialog open={scheduleDialogOpen} onClose={() => setScheduleDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          {selectedSchedule ? 'Edit Schedule' : 'New Schedule'}
        </DialogTitle>
        <DialogContent>
          {sellerId && user?.id && (
            <ScheduleForm
              schedule={selectedSchedule}
              companyId={sellerId}
              userId={user.id}
              onSave={() => {
                setScheduleDialogOpen(false);
                loadData();
              }}
              onCancel={() => setScheduleDialogOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Distribution List Dialog */}
      <Dialog open={listDialogOpen} onClose={() => setListDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          {selectedList ? 'Edit Distribution List' : 'New Distribution List'}
        </DialogTitle>
        <DialogContent>
          {sellerId && user?.id && (
            <DistributionListForm
              list={selectedList}
              companyId={sellerId}
              userId={user.id}
              onSave={() => {
                setListDialogOpen(false);
                loadData();
              }}
              onCancel={() => setListDialogOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
