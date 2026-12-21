'use client';

/**
 * Support Tickets Page
 * 
 * Displays and manages customer support tickets with filtering, assignment,
 * SLA tracking, and escalation capabilities.
 * 
 * Requirements: 7.8, 20.5
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  TextField,
  MenuItem,
  Button,
  Stack,
  Chip,
  IconButton,
  Tabs,
  Tab,
  Alert,
  CircularProgress,
  Avatar,
  Tooltip,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Badge,
} from '@mui/material';
import {
  Support as SupportIcon,
  Add as AddIcon,
  Search as SearchIcon,
  FilterList as FilterListIcon,
  Refresh as RefreshIcon,
  Assignment as AssignmentIcon,
  TrendingUp as EscalateIcon,
  CheckCircle as ResolveIcon,
  CheckCircle,
  Close as CloseIcon,
  Warning as WarningIcon,
  AccessTime as TimeIcon,
  Person as PersonIcon,
  Comment as CommentIcon,
} from '@mui/icons-material';
import { SupportTicket, supportService, TicketFilters, TicketStats } from '@/lib/services/support';
import { formatDate, formatDateTime } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import dynamic from 'next/dynamic';

const TicketForm = dynamic(() => import('@/components/crm/TicketForm'), {
  ssr: false,
});

export default function SupportPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState(0);
  const [stats, setStats] = useState<TicketStats | null>(null);
  const [openCreateDialog, setOpenCreateDialog] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [openDetailsDialog, setOpenDetailsDialog] = useState(false);

  // Filters
  const [filters, setFilters] = useState<TicketFilters>({
    search: '',
    status: undefined,
    priority: undefined,
    sla_breached: undefined,
  });

  useEffect(() => {
    if (sellerId) {
      loadTickets();
      loadStats();
    }
  }, [sellerId, filters]);

  const loadTickets = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      setError(null);
      const data = await supportService.getTickets(sellerId, filters);
      setTickets(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    if (!sellerId) return;

    try {
      const data = await supportService.getTicketStats(sellerId);
      setStats(data);
    } catch (err: any) {
      console.error('Failed to load stats:', err);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
    
    // Update filters based on tab
    const statusMap: { [key: number]: string | undefined } = {
      0: undefined,
      1: 'open',
      2: 'in_progress',
      3: 'waiting_customer',
      4: 'resolved',
      5: 'closed',
    };
    
    setFilters({ ...filters, status: statusMap[newValue] });
  };

  const handleSearchChange = (value: string) => {
    setFilters({ ...filters, search: value });
  };

  const handleTicketClick = (ticket: SupportTicket) => {
    setSelectedTicket(ticket);
    setOpenDetailsDialog(true);
  };

  const handleCloseDetails = () => {
    setOpenDetailsDialog(false);
    setSelectedTicket(null);
  };

  const handleTicketCreated = () => {
    setOpenCreateDialog(false);
    loadTickets();
    loadStats();
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'error';
      case 'high':
        return 'warning';
      case 'medium':
        return 'info';
      case 'low':
        return 'default';
      default:
        return 'default';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open':
        return 'error';
      case 'in_progress':
        return 'warning';
      case 'waiting_customer':
        return 'info';
      case 'resolved':
        return 'success';
      case 'closed':
        return 'default';
      case 'cancelled':
        return 'default';
      default:
        return 'default';
    }
  };

  const formatStatus = (status: string) => {
    return status.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  const formatPriority = (priority: string) => {
    return priority.charAt(0).toUpperCase() + priority.slice(1);
  };

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Box>
            <Typography variant="h4" gutterBottom>
              Support Tickets
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Manage customer support requests and track SLA compliance
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setOpenCreateDialog(true)}
          >
            Create Ticket
          </Button>
        </Stack>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Stats Cards */}
      {stats && (
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Stack direction="row" alignItems="center" spacing={2}>
                  <Avatar sx={{ bgcolor: 'primary.main' }}>
                    <SupportIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="h4">{stats.total_tickets}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Total Tickets
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Stack direction="row" alignItems="center" spacing={2}>
                  <Avatar sx={{ bgcolor: 'error.main' }}>
                    <Badge badgeContent={stats.open_tickets} color="error">
                      <SupportIcon />
                    </Badge>
                  </Avatar>
                  <Box>
                    <Typography variant="h4">{stats.open_tickets}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Open
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Stack direction="row" alignItems="center" spacing={2}>
                  <Avatar sx={{ bgcolor: 'warning.main' }}>
                    <WarningIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="h4">{stats.sla_breached_tickets}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      SLA Breached
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Stack direction="row" alignItems="center" spacing={2}>
                  <Avatar sx={{ bgcolor: 'success.main' }}>
                    <CheckCircle />
                  </Avatar>
                  <Box>
                    <Typography variant="h4">{stats.resolved_tickets}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Resolved
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={6}>
            <Card>
              <CardContent>
                <Stack direction="row" alignItems="center" spacing={2}>
                  <Avatar sx={{ bgcolor: 'info.main' }}>
                    <TimeIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="h5">
                      {stats.avg_resolution_time_hours ? `${stats.avg_resolution_time_hours.toFixed(1)}h` : 'N/A'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Avg Resolution Time
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={6} md={6}>
            <Card>
              <CardContent>
                <Stack direction="row" alignItems="center" spacing={2}>
                  <Avatar sx={{ bgcolor: 'secondary.main' }}>
                    <CommentIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="h5">
                      {stats.avg_first_response_minutes ? `${stats.avg_first_response_minutes.toFixed(0)}m` : 'N/A'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Avg First Response
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Filters */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              placeholder="Search tickets..."
              value={filters.search}
              onChange={(e) => handleSearchChange(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
          </Grid>

          <Grid item xs={12} md={2}>
            <TextField
              fullWidth
              select
              label="Priority"
              value={filters.priority || ''}
              onChange={(e) => setFilters({ ...filters, priority: e.target.value || undefined })}
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="urgent">Urgent</MenuItem>
              <MenuItem value="high">High</MenuItem>
              <MenuItem value="medium">Medium</MenuItem>
              <MenuItem value="low">Low</MenuItem>
            </TextField>
          </Grid>

          <Grid item xs={12} md={2}>
            <TextField
              fullWidth
              select
              label="SLA Status"
              value={filters.sla_breached === undefined ? '' : filters.sla_breached ? 'breached' : 'compliant'}
              onChange={(e) => {
                const value = e.target.value;
                setFilters({ 
                  ...filters, 
                  sla_breached: value === '' ? undefined : value === 'breached' 
                });
              }}
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="compliant">Compliant</MenuItem>
              <MenuItem value="breached">Breached</MenuItem>
            </TextField>
          </Grid>

          <Grid item xs={12} md={2}>
            <TextField
              fullWidth
              label="From Date"
              type="date"
              value={filters.date_from || ''}
              onChange={(e) => setFilters({ ...filters, date_from: e.target.value || undefined })}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>

          <Grid item xs={12} md={2}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={loadTickets}
            >
              Refresh
            </Button>
          </Grid>
        </Grid>
      </Paper>

      {/* Tabs */}
      <Paper sx={{ mb: 3 }}>
        <Tabs value={activeTab} onChange={handleTabChange}>
          <Tab label="All" />
          <Tab label="Open" />
          <Tab label="In Progress" />
          <Tab label="Waiting Customer" />
          <Tab label="Resolved" />
          <Tab label="Closed" />
        </Tabs>
      </Paper>

      {/* Tickets Table */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      ) : tickets.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">
            No tickets found
          </Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Ticket #</TableCell>
                <TableCell>Subject</TableCell>
                <TableCell>Customer</TableCell>
                <TableCell>Priority</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Assigned To</TableCell>
                <TableCell>SLA Due</TableCell>
                <TableCell>Created</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tickets.map((ticket) => (
                <TableRow 
                  key={ticket.id}
                  hover
                  onClick={() => handleTicketClick(ticket)}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell>
                    <Typography variant="body2" fontWeight="bold">
                      {ticket.ticket_number}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {ticket.subject}
                    </Typography>
                    {ticket.category && (
                      <Chip label={ticket.category} size="small" sx={{ mt: 0.5 }} />
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {ticket.customer_name}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={formatPriority(ticket.priority)}
                      size="small"
                      color={getPriorityColor(ticket.priority) as any}
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={formatStatus(ticket.status)}
                      size="small"
                      color={getStatusColor(ticket.status) as any}
                    />
                  </TableCell>
                  <TableCell>
                    {ticket.assigned_to_name ? (
                      <Stack direction="row" alignItems="center" spacing={1}>
                        <PersonIcon fontSize="small" />
                        <Typography variant="body2">
                          {ticket.assigned_to_name}
                        </Typography>
                      </Stack>
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        Unassigned
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {ticket.sla_due_date && (
                      <Stack direction="row" alignItems="center" spacing={1}>
                        {ticket.sla_breached && (
                          <WarningIcon fontSize="small" color="error" />
                        )}
                        <Typography 
                          variant="body2"
                          color={ticket.sla_breached ? 'error' : 'text.primary'}
                        >
                          {formatDateTime(ticket.sla_due_date)}
                        </Typography>
                      </Stack>
                    )}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">
                      {formatDate(ticket.created_at)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1}>
                      <Tooltip title="Assign">
                        <IconButton size="small" onClick={(e) => { e.stopPropagation(); }}>
                          <AssignmentIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      {ticket.escalation_level === 0 && (
                        <Tooltip title="Escalate">
                          <IconButton size="small" onClick={(e) => { e.stopPropagation(); }}>
                            <EscalateIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Create Ticket Dialog */}
      <Dialog 
        open={openCreateDialog} 
        onClose={() => setOpenCreateDialog(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Create Support Ticket</DialogTitle>
        <DialogContent>
          <TicketForm
            onSuccess={handleTicketCreated}
            onCancel={() => setOpenCreateDialog(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Ticket Details Dialog */}
      <Dialog
        open={openDetailsDialog}
        onClose={handleCloseDetails}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Ticket Details: {selectedTicket?.ticket_number}
        </DialogTitle>
        <DialogContent>
          {selectedTicket && (
            <Box sx={{ mt: 2 }}>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <Typography variant="h6">{selectedTicket.subject}</Typography>
                </Grid>
                <Grid item xs={12}>
                  <Typography variant="body2" color="text.secondary">
                    {selectedTicket.description}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">
                    Customer
                  </Typography>
                  <Typography variant="body2">
                    {selectedTicket.customer_name}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">
                    Priority
                  </Typography>
                  <Box>
                    <Chip
                      label={formatPriority(selectedTicket.priority)}
                      size="small"
                      color={getPriorityColor(selectedTicket.priority) as any}
                    />
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">
                    Status
                  </Typography>
                  <Box>
                    <Chip
                      label={formatStatus(selectedTicket.status)}
                      size="small"
                      color={getStatusColor(selectedTicket.status) as any}
                    />
                  </Box>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">
                    Assigned To
                  </Typography>
                  <Typography variant="body2">
                    {selectedTicket.assigned_to_name || 'Unassigned'}
                  </Typography>
                </Grid>
                {selectedTicket.sla_due_date && (
                  <Grid item xs={12}>
                    <Typography variant="caption" color="text.secondary">
                      SLA Due Date
                    </Typography>
                    <Typography 
                      variant="body2"
                      color={selectedTicket.sla_breached ? 'error' : 'text.primary'}
                    >
                      {formatDateTime(selectedTicket.sla_due_date)}
                      {selectedTicket.sla_breached && ' (BREACHED)'}
                    </Typography>
                  </Grid>
                )}
              </Grid>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDetails}>Close</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}

