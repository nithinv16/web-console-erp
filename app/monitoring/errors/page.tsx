// @ts-nocheck
/**
 * Error Dashboard Page
 * 
 * Displays error frequency, types, affected users, and resolution status
 * Requirements: 12.4
 */

'use client';

import { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Button,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  Error as ErrorIcon,
  Warning as WarningIcon,
  Info as InfoIcon,
  CheckCircle as CheckCircleIcon,
} from '@mui/icons-material';
import { ErrorSeverity } from '@/lib/services/error-categorizer';

interface ErrorGroup {
  id: string;
  error_hash: string;
  message: string;
  severity: ErrorSeverity;
  occurrence_count: number;
  first_occurred: string;
  last_occurred: string;
  affected_users: string[];
  resolution_status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'IGNORED';
}

interface ErrorStats {
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  resolved: number;
  open: number;
}

export default function ErrorDashboardPage() {
  const [errorGroups, setErrorGroups] = useState<ErrorGroup[]>([]);
  const [stats, setStats] = useState<ErrorStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  useEffect(() => {
    fetchData();
  }, [severityFilter, statusFilter]);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch error groups
      const params = new URLSearchParams();
      if (severityFilter !== 'ALL') params.append('severity', severityFilter);
      if (statusFilter !== 'ALL') params.append('status', statusFilter);

      const [groupsRes, statsRes] = await Promise.all([
        fetch(`/api/monitoring/errors?${params.toString()}`),
        fetch('/api/monitoring/errors/stats'),
      ]);

      if (!groupsRes.ok || !statsRes.ok) {
        throw new Error('Failed to fetch error data');
      }

      const groupsData = await groupsRes.json();
      const statsData = await statsRes.json();

      setErrorGroups(groupsData.errorGroups || []);
      setStats(statsData.stats || null);
    } catch (err) {
      console.error('Error fetching data:', err);
      setError('Failed to load error data');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (errorHash: string, newStatus: string) => {
    try {
      const response = await fetch('/api/monitoring/errors/update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ errorHash, status: newStatus }),
      });

      if (!response.ok) {
        throw new Error('Failed to update status');
      }

      // Refresh data
      fetchData();
    } catch (err) {
      console.error('Error updating status:', err);
      alert('Failed to update error status');
    }
  };

  const getSeverityIcon = (severity: ErrorSeverity) => {
    switch (severity) {
      case 'CRITICAL':
        return <ErrorIcon color="error" />;
      case 'HIGH':
        return <WarningIcon color="warning" />;
      case 'MEDIUM':
        return <InfoIcon color="info" />;
      case 'LOW':
        return <CheckCircleIcon color="success" />;
    }
  };

  const getSeverityColor = (severity: ErrorSeverity) => {
    switch (severity) {
      case 'CRITICAL':
        return 'error';
      case 'HIGH':
        return 'warning';
      case 'MEDIUM':
        return 'info';
      case 'LOW':
        return 'success';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'RESOLVED':
        return 'success';
      case 'IN_PROGRESS':
        return 'info';
      case 'OPEN':
        return 'error';
      case 'IGNORED':
        return 'default';
      default:
        return 'default';
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box p={3}>
      <Typography variant="h4" gutterBottom>
        Error Dashboard
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* Stats Cards */}
      {stats && (
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Total Errors
                </Typography>
                <Typography variant="h4">{stats.total}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Critical
                </Typography>
                <Typography variant="h4" color="error">
                  {stats.critical}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  High
                </Typography>
                <Typography variant="h4" color="warning.main">
                  {stats.high}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Medium
                </Typography>
                <Typography variant="h4" color="info.main">
                  {stats.medium}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Open
                </Typography>
                <Typography variant="h4" color="error">
                  {stats.open}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Resolved
                </Typography>
                <Typography variant="h4" color="success.main">
                  {stats.resolved}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Filters */}
      <Box display="flex" gap={2} mb={3}>
        <FormControl sx={{ minWidth: 200 }}>
          <InputLabel>Severity</InputLabel>
          <Select
            value={severityFilter}
            label="Severity"
            onChange={(e) => setSeverityFilter(e.target.value)}
          >
            <MenuItem value="ALL">All</MenuItem>
            <MenuItem value="CRITICAL">Critical</MenuItem>
            <MenuItem value="HIGH">High</MenuItem>
            <MenuItem value="MEDIUM">Medium</MenuItem>
            <MenuItem value="LOW">Low</MenuItem>
          </Select>
        </FormControl>

        <FormControl sx={{ minWidth: 200 }}>
          <InputLabel>Status</InputLabel>
          <Select
            value={statusFilter}
            label="Status"
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <MenuItem value="ALL">All</MenuItem>
            <MenuItem value="OPEN">Open</MenuItem>
            <MenuItem value="IN_PROGRESS">In Progress</MenuItem>
            <MenuItem value="RESOLVED">Resolved</MenuItem>
            <MenuItem value="IGNORED">Ignored</MenuItem>
          </Select>
        </FormControl>

        <Button variant="outlined" onClick={fetchData}>
          Refresh
        </Button>
      </Box>

      {/* Error Groups Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Severity</TableCell>
              <TableCell>Message</TableCell>
              <TableCell align="right">Occurrences</TableCell>
              <TableCell align="right">Affected Users</TableCell>
              <TableCell>First Occurred</TableCell>
              <TableCell>Last Occurred</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {errorGroups.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} align="center">
                  No errors found
                </TableCell>
              </TableRow>
            ) : (
              errorGroups.map((group) => (
                <TableRow key={group.id}>
                  <TableCell>
                    <Box display="flex" alignItems="center" gap={1}>
                      {getSeverityIcon(group.severity)}
                      <Chip
                        label={group.severity}
                        color={getSeverityColor(group.severity)}
                        size="small"
                      />
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" noWrap sx={{ maxWidth: 300 }}>
                      {group.message}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">{group.occurrence_count}</TableCell>
                  <TableCell align="right">{group.affected_users.length}</TableCell>
                  <TableCell>
                    {new Date(group.first_occurred).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    {new Date(group.last_occurred).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={group.resolution_status}
                      color={getStatusColor(group.resolution_status) as any}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <FormControl size="small" sx={{ minWidth: 120 }}>
                      <Select
                        value={group.resolution_status}
                        onChange={(e) =>
                          handleStatusChange(group.error_hash, e.target.value)
                        }
                      >
                        <MenuItem value="OPEN">Open</MenuItem>
                        <MenuItem value="IN_PROGRESS">In Progress</MenuItem>
                        <MenuItem value="RESOLVED">Resolved</MenuItem>
                        <MenuItem value="IGNORED">Ignored</MenuItem>
                      </Select>
                    </FormControl>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}
