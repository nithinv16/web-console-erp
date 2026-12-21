'use client';

import { Suspense, useEffect, useState } from 'react';
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Button,
  TextField,
  InputAdornment,
  Alert,
  CircularProgress,
  IconButton,
  Tooltip,
  Stack,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Tabs,
  Tab
} from '@mui/material';
import {
  Search as SearchIcon,
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon,
  Schedule as ScheduleIcon
} from '@mui/icons-material';
import { useRouter, useSearchParams } from 'next/navigation';

interface FilingTask {
  id: string;
  client_id: string;
  client_name: string;
  return_type: string;
  period: string;
  financial_year: string;
  status: string;
  due_date: string;
  submitted_to_ca_date: string;
  ca_review_date: string;
  approval_date: string;
  filed_date: string;
  days_until_due: number;
  has_corrections: boolean;
}

function CATasksPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<FilingTask[]>([]);
  const [filteredTasks, setFilteredTasks] = useState<FilingTask[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [returnTypeFilter, setReturnTypeFilter] = useState<string>('all');
  const [tabValue, setTabValue] = useState(0);

  useEffect(() => {
    loadTasks();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [searchTerm, statusFilter, returnTypeFilter, tabValue, tasks]);

  const loadTasks = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch('/api/ca-portal/tasks');
      if (!response.ok) throw new Error('Failed to load tasks');

      const data = await response.json();
      setTasks(data.tasks || []);
    } catch (err) {
      console.error('Error loading tasks:', err);
      setError(err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...tasks];

    // Apply tab filter
    switch (tabValue) {
      case 0: // All
        break;
      case 1: // Pending Review
        filtered = filtered.filter(t => t.status === 'under_review');
        break;
      case 2: // Approved
        filtered = filtered.filter(t => t.status === 'approved');
        break;
      case 3: // Filed
        filtered = filtered.filter(t => t.status === 'filed');
        break;
      case 4: // Urgent
        filtered = filtered.filter(t => t.days_until_due <= 3 && t.status !== 'filed');
        break;
    }

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(task =>
        task.client_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        task.return_type.toLowerCase().includes(searchTerm.toLowerCase()) ||
        task.period.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Apply status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(task => task.status === statusFilter);
    }

    // Apply return type filter
    if (returnTypeFilter !== 'all') {
      filtered = filtered.filter(task => task.return_type === returnTypeFilter);
    }

    setFilteredTasks(filtered);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'default';
      case 'under_review': return 'info';
      case 'approved': return 'success';
      case 'filed': return 'success';
      case 'rejected': return 'error';
      default: return 'default';
    }
  };

  const getUrgencyChip = (daysUntilDue: number, status: string) => {
    if (status === 'filed') return null;
    
    if (daysUntilDue < 0) {
      return <Chip label="Overdue" size="small" color="error" icon={<WarningIcon />} />;
    } else if (daysUntilDue <= 2) {
      return <Chip label={`${daysUntilDue}d`} size="small" color="error" icon={<WarningIcon />} />;
    } else if (daysUntilDue <= 7) {
      return <Chip label={`${daysUntilDue}d`} size="small" color="warning" icon={<ScheduleIcon />} />;
    }
    return null;
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Container maxWidth="lg" sx={{ mt: 4 }}>
        <Alert severity="error">{error}</Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Typography variant="h4" gutterBottom>
        Filing Tasks
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom sx={{ mb: 3 }}>
        Review and manage GST returns and compliance filings for your clients
      </Typography>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Tabs value={tabValue} onChange={(e, v) => setTabValue(v)} sx={{ mb: 2 }}>
            <Tab label="All Tasks" />
            <Tab label="Pending Review" />
            <Tab label="Approved" />
            <Tab label="Filed" />
            <Tab label="Urgent" />
          </Tabs>

          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <TextField
              fullWidth
              placeholder="Search by client, return type, or period..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
            <FormControl sx={{ minWidth: 200 }}>
              <InputLabel>Status</InputLabel>
              <Select
                value={statusFilter}
                label="Status"
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="all">All Statuses</MenuItem>
                <MenuItem value="draft">Draft</MenuItem>
                <MenuItem value="under_review">Under Review</MenuItem>
                <MenuItem value="approved">Approved</MenuItem>
                <MenuItem value="filed">Filed</MenuItem>
                <MenuItem value="rejected">Rejected</MenuItem>
              </Select>
            </FormControl>
            <FormControl sx={{ minWidth: 200 }}>
              <InputLabel>Return Type</InputLabel>
              <Select
                value={returnTypeFilter}
                label="Return Type"
                onChange={(e) => setReturnTypeFilter(e.target.value)}
              >
                <MenuItem value="all">All Types</MenuItem>
                <MenuItem value="GSTR1">GSTR-1</MenuItem>
                <MenuItem value="GSTR3B">GSTR-3B</MenuItem>
                <MenuItem value="GSTR9">GSTR-9</MenuItem>
                <MenuItem value="TDS">TDS</MenuItem>
              </Select>
            </FormControl>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Typography variant="h6">
              {filteredTasks.length} Task{filteredTasks.length !== 1 ? 's' : ''}
            </Typography>
          </Stack>

          <TableContainer component={Paper} variant="outlined">
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Client</TableCell>
                  <TableCell>Return Type</TableCell>
                  <TableCell>Period</TableCell>
                  <TableCell>Due Date</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Urgency</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredTasks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      <Typography variant="body2" color="text.secondary">
                        No tasks found
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredTasks.map((task) => (
                    <TableRow key={task.id} hover>
                      <TableCell>
                        <Typography variant="body2" fontWeight="medium">
                          {task.client_name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{task.return_type}</Typography>
                      </TableCell>
                      <TableCell>
                        <Stack>
                          <Typography variant="body2">{task.period}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            FY {task.financial_year}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {new Date(task.due_date).toLocaleDateString()}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <Chip
                            label={task.status.replace('_', ' ')}
                            size="small"
                            color={getStatusColor(task.status) as any}
                          />
                          {task.has_corrections && (
                            <Chip
                              label="Corrections"
                              size="small"
                              color="warning"
                              variant="outlined"
                            />
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell>
                        {getUrgencyChip(task.days_until_due, task.status)}
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} justifyContent="flex-end">
                          <Tooltip title="View Details">
                            <IconButton
                              size="small"
                              onClick={() => router.push(`/ca-portal/tasks/${task.id}`)}
                            >
                              <VisibilityIcon />
                            </IconButton>
                          </Tooltip>
                          {task.status === 'under_review' && (
                            <Tooltip title="Review Task">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => router.push(`/ca-portal/tasks/${task.id}/review`)}
                              >
                                <EditIcon />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Container>
  );
}

/**
 * useSearchParams() forces a client-side bailout, which Next.js requires to sit
 * inside a Suspense boundary. Without it this route failed production
 * prerendering with "useSearchParams() should be wrapped in a suspense boundary".
 */
export default function CATasksPage() {
  return (
    <Suspense fallback={null}>
      <CATasksPageContent />
    </Suspense>
  );
}
