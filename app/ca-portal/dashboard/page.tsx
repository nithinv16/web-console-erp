// @ts-nocheck
'use client';

import { useEffect, useState } from 'react';
import {
  Box,
  Container,
  Grid,
  Card,
  CardContent,
  Typography,
  Alert,
  CircularProgress,
  Chip,
  List,
  ListItem,
  ListItemText,
  ListItemButton,
  Badge,
  Divider,
  Button,
  Stack
} from '@mui/material';
import {
  Assignment as AssignmentIcon,
  People as PeopleIcon,
  Schedule as ScheduleIcon,
  Email as EmailIcon,
  AttachMoney as MoneyIcon,
  Warning as WarningIcon,
  CheckCircle as CheckCircleIcon
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';

interface DashboardSummary {
  total_clients: number;
  pending_tasks: number;
  upcoming_deadlines: number;
  unread_messages: number;
  pending_fees: number;
}

interface FilingTask {
  id: string;
  client_name: string;
  return_type: string;
  period: string;
  due_date: string;
  status: string;
  days_until_due: number;
}

interface Alert {
  id: string;
  type: 'deadline' | 'correction' | 'message';
  message: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  created_at: string;
}

export default function CADashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [pendingTasks, setPendingTasks] = useState<FilingTask[]>([]);
  const [upcomingDeadlines, setUpcomingDeadlines] = useState<FilingTask[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Load dashboard summary
      const summaryRes = await fetch('/api/ca-portal/dashboard/summary');
      if (!summaryRes.ok) throw new Error('Failed to load dashboard summary');
      const summaryData = await summaryRes.json();
      setSummary(summaryData);

      // Load pending tasks
      const tasksRes = await fetch('/api/ca-portal/tasks?status=pending&limit=5');
      if (!tasksRes.ok) throw new Error('Failed to load pending tasks');
      const tasksData = await tasksRes.json();
      setPendingTasks(tasksData.tasks || []);

      // Load upcoming deadlines
      const deadlinesRes = await fetch('/api/ca-portal/tasks?upcoming=7&limit=5');
      if (!deadlinesRes.ok) throw new Error('Failed to load upcoming deadlines');
      const deadlinesData = await deadlinesRes.json();
      setUpcomingDeadlines(deadlinesData.tasks || []);

      // Load alerts
      const alertsRes = await fetch('/api/ca-portal/alerts?limit=5');
      if (!alertsRes.ok) throw new Error('Failed to load alerts');
      const alertsData = await alertsRes.json();
      setAlerts(alertsData.alerts || []);

    } catch (err) {
      console.error('Error loading dashboard:', err);
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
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

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'error';
      case 'high': return 'warning';
      case 'normal': return 'info';
      case 'low': return 'default';
      default: return 'default';
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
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
        CA Partner Dashboard
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom sx={{ mb: 3 }}>
        Welcome to your CA Partner Portal. Manage your clients, review returns, and track deadlines.
      </Typography>

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} sm={6} md={4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <PeopleIcon color="primary" sx={{ fontSize: 40 }} />
                <Box>
                  <Typography variant="h4">{summary?.total_clients || 0}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Active Clients
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Badge badgeContent={summary?.pending_tasks || 0} color="error">
                  <AssignmentIcon color="warning" sx={{ fontSize: 40 }} />
                </Badge>
                <Box>
                  <Typography variant="h4">{summary?.pending_tasks || 0}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Pending Tasks
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Badge badgeContent={summary?.upcoming_deadlines || 0} color="warning">
                  <ScheduleIcon color="error" sx={{ fontSize: 40 }} />
                </Badge>
                <Box>
                  <Typography variant="h4">{summary?.upcoming_deadlines || 0}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Upcoming Deadlines
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Badge badgeContent={summary?.unread_messages || 0} color="error">
                  <EmailIcon color="info" sx={{ fontSize: 40 }} />
                </Badge>
                <Box>
                  <Typography variant="h4">{summary?.unread_messages || 0}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Unread Messages
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <MoneyIcon color="success" sx={{ fontSize: 40 }} />
                <Box>
                  <Typography variant="h6">
                    {formatCurrency(summary?.pending_fees || 0)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Pending Fees
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        {/* Alerts */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <WarningIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
                Alerts & Notifications
              </Typography>
              <Divider sx={{ mb: 2 }} />
              {alerts.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No alerts at this time
                </Typography>
              ) : (
                <List dense>
                  {alerts.map((alert) => (
                    <ListItem key={alert.id} disablePadding>
                      <ListItemButton>
                        <ListItemText
                          primary={alert.message}
                          secondary={new Date(alert.created_at).toLocaleDateString()}
                        />
                        <Chip
                          label={alert.priority}
                          size="small"
                          color={getPriorityColor(alert.priority) as any}
                        />
                      </ListItemButton>
                    </ListItem>
                  ))}
                </List>
              )}
              <Button
                fullWidth
                variant="outlined"
                sx={{ mt: 2 }}
                onClick={() => router.push('/ca-portal/alerts')}
              >
                View All Alerts
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* Pending Tasks */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <AssignmentIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
                Pending Tasks
              </Typography>
              <Divider sx={{ mb: 2 }} />
              {pendingTasks.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No pending tasks
                </Typography>
              ) : (
                <List dense>
                  {pendingTasks.map((task) => (
                    <ListItem key={task.id} disablePadding>
                      <ListItemButton onClick={() => router.push(`/ca-portal/tasks/${task.id}`)}>
                        <ListItemText
                          primary={`${task.return_type} - ${task.period}`}
                          secondary={task.client_name}
                        />
                        <Chip
                          label={task.status}
                          size="small"
                          color={getStatusColor(task.status) as any}
                        />
                      </ListItemButton>
                    </ListItem>
                  ))}
                </List>
              )}
              <Button
                fullWidth
                variant="outlined"
                sx={{ mt: 2 }}
                onClick={() => router.push('/ca-portal/tasks')}
              >
                View All Tasks
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* Upcoming Deadlines */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                <ScheduleIcon sx={{ verticalAlign: 'middle', mr: 1 }} />
                Upcoming Deadlines (Next 7 Days)
              </Typography>
              <Divider sx={{ mb: 2 }} />
              {upcomingDeadlines.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No upcoming deadlines
                </Typography>
              ) : (
                <List dense>
                  {upcomingDeadlines.map((task) => (
                    <ListItem key={task.id} disablePadding>
                      <ListItemButton onClick={() => router.push(`/ca-portal/tasks/${task.id}`)}>
                        <ListItemText
                          primary={`${task.return_type} - ${task.period}`}
                          secondary={`${task.client_name} • Due: ${new Date(task.due_date).toLocaleDateString()}`}
                        />
                        <Stack direction="row" spacing={1} alignItems="center">
                          {task.days_until_due <= 2 && (
                            <Chip
                              label={`${task.days_until_due} days`}
                              size="small"
                              color="error"
                              icon={<WarningIcon />}
                            />
                          )}
                          <Chip
                            label={task.status}
                            size="small"
                            color={getStatusColor(task.status) as any}
                          />
                        </Stack>
                      </ListItemButton>
                    </ListItem>
                  ))}
                </List>
              )}
              <Button
                fullWidth
                variant="outlined"
                sx={{ mt: 2 }}
                onClick={() => router.push('/ca-portal/tasks?filter=upcoming')}
              >
                View All Deadlines
              </Button>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Container>
  );
}
