// @ts-nocheck
'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Paper,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  Tabs,
  Tab,
  Alert,
  CircularProgress,
} from '@mui/material';
import {
  Search as SearchIcon,
  FilterList as FilterIcon,
  Download as DownloadIcon,
  Refresh as RefreshIcon,
  Info as InfoIcon,
  Settings as SettingsIcon,
  BarChart as ChartIcon,
} from '@mui/icons-material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs from 'dayjs';
import { auditService, AuditLogFilter, AuditRetentionPolicy } from '@/lib/services/audit';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { AuditLog } from '@/types/rbac';
import { format } from 'date-fns';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function AuditTrailPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [tabValue, setTabValue] = useState(0);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [detailsDialog, setDetailsDialog] = useState<AuditLog | null>(null);
  const [retentionPolicy, setRetentionPolicy] = useState<AuditRetentionPolicy | null>(null);
  const [statistics, setStatistics] = useState<any>(null);

  // Filter state
  const [filters, setFilters] = useState<AuditLogFilter>({
    companyId: sellerId,
    startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    endDate: new Date().toISOString(),
  });

  useEffect(() => {
    if (sellerId) {
      loadAuditLogs();
      loadRetentionPolicy();
      loadStatistics();
    }
  }, [user, page, rowsPerPage, filters]);

  const loadAuditLogs = async () => {
    setLoading(true);
    try {
      const result = await auditService.getAuditLogs({
        ...filters,
        limit: rowsPerPage,
        offset: page * rowsPerPage,
      });

      if (result.data) {
        setLogs(result.data);
        setTotalCount(result.count || 0);
      }
    } catch (error) {
      console.error('Error loading audit logs:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadRetentionPolicy = async () => {
    if (!sellerId) return;
    
    const result = await auditService.getRetentionPolicy(sellerId);
    if (result.data) {
      setRetentionPolicy(result.data);
    } else {
      // Set default policy
      setRetentionPolicy({
        company_id: sellerId,
        retention_days: 365,
        archive_enabled: false,
        auto_cleanup_enabled: false,
      });
    }
  };

  const loadStatistics = async () => {
    if (!sellerId || !filters.startDate || !filters.endDate) return;
    
    const result = await auditService.getAuditStatistics(
      sellerId,
      filters.startDate,
      filters.endDate
    );
    
    if (result.data && result.data.length > 0) {
      setStatistics(result.data[0]);
    }
  };

  const handleExport = async () => {
    try {
      const result = await auditService.exportAuditLogs(filters);
      if (result.data) {
        const blob = new Blob([result.data], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit-logs-${format(new Date(), 'yyyy-MM-dd')}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error('Error exporting logs:', error);
    }
  };

  const handleSaveRetentionPolicy = async () => {
    if (!retentionPolicy) return;

    const result = await auditService.setRetentionPolicy(retentionPolicy);
    if (result.success) {
      alert('Retention policy saved successfully');
    } else {
      alert(`Error: ${result.error}`);
    }
  };

  const handleCleanup = async () => {
    if (!sellerId) return;
    
    if (!confirm('Are you sure you want to cleanup old audit logs? This action cannot be undone.')) {
      return;
    }

    const result = await auditService.cleanupOldLogs(sellerId);
    if (result.success) {
      alert(`Successfully deleted ${result.deletedCount} old logs`);
      loadAuditLogs();
    } else {
      alert(`Error: ${result.error}`);
    }
  };

  const handleArchive = async () => {
    if (!sellerId) return;
    
    if (!confirm('Are you sure you want to archive old audit logs?')) {
      return;
    }

    const result = await auditService.archiveOldLogs(sellerId);
    if (result.success) {
      alert(`Successfully archived ${result.archivedCount} logs`);
      loadAuditLogs();
    } else {
      alert(`Error: ${result.error}`);
    }
  };

  const getActionColor = (action: string) => {
    if (action.includes('create')) return 'success';
    if (action.includes('update')) return 'info';
    if (action.includes('delete')) return 'error';
    if (action.includes('login')) return 'primary';
    return 'default';
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <Box sx={{ p: 3 }}>
        <Typography variant="h4" gutterBottom>
          Audit Trail Management
        </Typography>

        <Card sx={{ mb: 3 }}>
          <Tabs value={tabValue} onChange={(e, v) => setTabValue(v)}>
            <Tab label="Audit Logs" />
            <Tab label="Statistics" />
            <Tab label="Retention Policy" />
          </Tabs>

          <TabPanel value={tabValue} index={0}>
            {/* Filters */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
              <Grid item xs={12} md={3}>
                <TextField
                  fullWidth
                  label="Search"
                  placeholder="Search logs..."
                  value={filters.searchTerm || ''}
                  onChange={(e) => setFilters({ ...filters, searchTerm: e.target.value })}
                  InputProps={{
                    startAdornment: <SearchIcon sx={{ mr: 1, color: 'action.active' }} />,
                  }}
                />
              </Grid>
              <Grid item xs={12} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Module</InputLabel>
                  <Select
                    value={filters.module || ''}
                    onChange={(e) => setFilters({ ...filters, module: e.target.value as any })}
                    label="Module"
                  >
                    <MenuItem value="">All Modules</MenuItem>
                    <MenuItem value="users">Users</MenuItem>
                    <MenuItem value="products">Products</MenuItem>
                    <MenuItem value="orders">Orders</MenuItem>
                    <MenuItem value="inventory">Inventory</MenuItem>
                    <MenuItem value="finance">Finance</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={2}>
                <TextField
                  fullWidth
                  label="Action"
                  value={filters.action || ''}
                  onChange={(e) => setFilters({ ...filters, action: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} md={2}>
                {/* AdapterDayjs requires Dayjs values. Passing a native Date made
                    the adapter call value.isValid(), which Date does not have. */}
                <DatePicker
                  label="Start Date"
                  value={filters.startDate ? dayjs(filters.startDate) : null}
                  onChange={(date) => setFilters({ ...filters, startDate: date?.toISOString() })}
                  slotProps={{ textField: { fullWidth: true } }}
                />
              </Grid>
              <Grid item xs={12} md={2}>
                <DatePicker
                  label="End Date"
                  value={filters.endDate ? dayjs(filters.endDate) : null}
                  onChange={(date) => setFilters({ ...filters, endDate: date?.toISOString() })}
                  slotProps={{ textField: { fullWidth: true } }}
                />
              </Grid>
              <Grid item xs={12} md={1}>
                <Button
                  fullWidth
                  variant="contained"
                  onClick={loadAuditLogs}
                  startIcon={<RefreshIcon />}
                  sx={{ height: '56px' }}
                >
                  Search
                </Button>
              </Grid>
            </Grid>

            {/* Actions */}
            <Box sx={{ mb: 2, display: 'flex', gap: 1 }}>
              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={handleExport}
              >
                Export CSV
              </Button>
            </Box>

            {/* Table */}
            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Timestamp</TableCell>
                    <TableCell>User</TableCell>
                    <TableCell>Module</TableCell>
                    <TableCell>Action</TableCell>
                    <TableCell>Record ID</TableCell>
                    <TableCell>IP Address</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center">
                        <CircularProgress />
                      </TableCell>
                    </TableRow>
                  ) : logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center">
                        No audit logs found
                      </TableCell>
                    </TableRow>
                  ) : (
                    logs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell>
                          {format(new Date(log.created_at), 'yyyy-MM-dd HH:mm:ss')}
                        </TableCell>
                        <TableCell>{log.user_id}</TableCell>
                        <TableCell>
                          <Chip label={log.module} size="small" />
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={log.action}
                            size="small"
                            color={getActionColor(log.action)}
                          />
                        </TableCell>
                        <TableCell>{log.record_id || '-'}</TableCell>
                        <TableCell>{log.ip_address || '-'}</TableCell>
                        <TableCell>
                          <IconButton
                            size="small"
                            onClick={() => setDetailsDialog(log)}
                          >
                            <InfoIcon />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>

            <TablePagination
              component="div"
              count={totalCount}
              page={page}
              onPageChange={(e, newPage) => setPage(newPage)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={(e) => {
                setRowsPerPage(parseInt(e.target.value, 10));
                setPage(0);
              }}
              rowsPerPageOptions={[10, 25, 50, 100]}
            />
          </TabPanel>

          <TabPanel value={tabValue} index={1}>
            {statistics ? (
              <Grid container spacing={3}>
                <Grid item xs={12} md={3}>
                  <Card>
                    <CardContent>
                      <Typography color="textSecondary" gutterBottom>
                        Total Logs
                      </Typography>
                      <Typography variant="h4">
                        {statistics.total_logs?.toLocaleString()}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                  <Card>
                    <CardContent>
                      <Typography color="textSecondary" gutterBottom>
                        Unique Users
                      </Typography>
                      <Typography variant="h4">
                        {statistics.unique_users}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                  <Card>
                    <CardContent>
                      <Typography color="textSecondary" gutterBottom>
                        Unique IP Addresses
                      </Typography>
                      <Typography variant="h4">
                        {statistics.unique_ips}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                  <Card>
                    <CardContent>
                      <Typography color="textSecondary" gutterBottom>
                        Modules Accessed
                      </Typography>
                      <Typography variant="h4">
                        {statistics.actions_by_module ? Object.keys(statistics.actions_by_module).length : 0}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>

                <Grid item xs={12} md={6}>
                  <Card>
                    <CardContent>
                      <Typography variant="h6" gutterBottom>
                        Actions by Module
                      </Typography>
                      {statistics.actions_by_module && (
                        <Box>
                          {Object.entries(statistics.actions_by_module).map(([module, count]: [string, any]) => (
                            <Box key={module} sx={{ mb: 1 }}>
                              <Typography variant="body2">
                                {module}: {count}
                              </Typography>
                            </Box>
                          ))}
                        </Box>
                      )}
                    </CardContent>
                  </Card>
                </Grid>

                <Grid item xs={12} md={6}>
                  <Card>
                    <CardContent>
                      <Typography variant="h6" gutterBottom>
                        Actions by Type
                      </Typography>
                      {statistics.actions_by_type && (
                        <Box>
                          {Object.entries(statistics.actions_by_type).map(([action, count]: [string, any]) => (
                            <Box key={action} sx={{ mb: 1 }}>
                              <Chip
                                label={`${action}: ${count}`}
                                color={getActionColor(action)}
                                sx={{ mr: 1 }}
                              />
                            </Box>
                          ))}
                        </Box>
                      )}
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>
            ) : (
              <Alert severity="info">
                Select a date range and click Search to view statistics
              </Alert>
            )}
          </TabPanel>

          <TabPanel value={tabValue} index={2}>
            {retentionPolicy && (
              <Grid container spacing={3}>
                <Grid item xs={12}>
                  <Alert severity="info">
                    Configure how long audit logs should be retained and whether they should be archived.
                  </Alert>
                </Grid>

                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    type="number"
                    label="Retention Days"
                    value={retentionPolicy.retention_days}
                    onChange={(e) =>
                      setRetentionPolicy({
                        ...retentionPolicy,
                        retention_days: parseInt(e.target.value),
                      })
                    }
                    helperText="Number of days to keep audit logs"
                  />
                </Grid>

                <Grid item xs={12} md={6}>
                  <FormControl fullWidth>
                    <InputLabel>Archive Enabled</InputLabel>
                    <Select
                      value={retentionPolicy.archive_enabled ? 'yes' : 'no'}
                      onChange={(e) =>
                        setRetentionPolicy({
                          ...retentionPolicy,
                          archive_enabled: e.target.value === 'yes',
                        })
                      }
                      label="Archive Enabled"
                    >
                      <MenuItem value="yes">Yes</MenuItem>
                      <MenuItem value="no">No</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} md={6}>
                  <FormControl fullWidth>
                    <InputLabel>Auto Cleanup Enabled</InputLabel>
                    <Select
                      value={retentionPolicy.auto_cleanup_enabled ? 'yes' : 'no'}
                      onChange={(e) =>
                        setRetentionPolicy({
                          ...retentionPolicy,
                          auto_cleanup_enabled: e.target.value === 'yes',
                        })
                      }
                      label="Auto Cleanup Enabled"
                    >
                      <MenuItem value="yes">Yes</MenuItem>
                      <MenuItem value="no">No</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12}>
                  <Box sx={{ display: 'flex', gap: 2 }}>
                    <Button
                      variant="contained"
                      onClick={handleSaveRetentionPolicy}
                    >
                      Save Policy
                    </Button>
                    <Button
                      variant="outlined"
                      color="warning"
                      onClick={handleCleanup}
                    >
                      Cleanup Old Logs Now
                    </Button>
                    {retentionPolicy.archive_enabled && (
                      <Button
                        variant="outlined"
                        onClick={handleArchive}
                      >
                        Archive Old Logs Now
                      </Button>
                    )}
                  </Box>
                </Grid>
              </Grid>
            )}
          </TabPanel>
        </Card>

        {/* Details Dialog */}
        <Dialog
          open={!!detailsDialog}
          onClose={() => setDetailsDialog(null)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>Audit Log Details</DialogTitle>
          <DialogContent>
            {detailsDialog && (
              <Grid container spacing={2}>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">Timestamp</Typography>
                  <Typography>
                    {format(new Date(detailsDialog.created_at), 'yyyy-MM-dd HH:mm:ss')}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">User ID</Typography>
                  <Typography>{detailsDialog.user_id}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">Module</Typography>
                  <Typography>{detailsDialog.module}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">Action</Typography>
                  <Typography>{detailsDialog.action}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">Record ID</Typography>
                  <Typography>{detailsDialog.record_id || '-'}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="subtitle2">IP Address</Typography>
                  <Typography>{detailsDialog.ip_address || '-'}</Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="subtitle2">User Agent</Typography>
                  <Typography sx={{ wordBreak: 'break-all' }}>
                    {detailsDialog.user_agent || '-'}
                  </Typography>
                </Grid>
                {detailsDialog.old_values && (
                  <Grid item xs={12}>
                    <Typography variant="subtitle2">Old Values</Typography>
                    <Paper sx={{ p: 2, bgcolor: 'grey.100' }}>
                      <pre>{JSON.stringify(detailsDialog.old_values, null, 2)}</pre>
                    </Paper>
                  </Grid>
                )}
                {detailsDialog.new_values && (
                  <Grid item xs={12}>
                    <Typography variant="subtitle2">New Values</Typography>
                    <Paper sx={{ p: 2, bgcolor: 'grey.100' }}>
                      <pre>{JSON.stringify(detailsDialog.new_values, null, 2)}</pre>
                    </Paper>
                  </Grid>
                )}
              </Grid>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDetailsDialog(null)}>Close</Button>
          </DialogActions>
        </Dialog>
      </Box>
    </LocalizationProvider>
  );
}
