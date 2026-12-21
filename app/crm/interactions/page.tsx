'use client';

/**
 * Customer Interactions Page
 * 
 * Displays all customer interactions with filtering, search, and management capabilities.
 * Supports calls, emails, meetings, and notes across all customers.
 * 
 * Requirements: 7.2, 7.6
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
} from '@mui/material';
import {
  Phone as PhoneIcon,
  Email as EmailIcon,
  Event as EventIcon,
  Note as NoteIcon,
  Search as SearchIcon,
  FilterList as FilterListIcon,
  Refresh as RefreshIcon,
  CallReceived as PhoneIncomingIcon,
  CallMade as PhoneOutgoingIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Voicemail as VoicemailIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import { CustomerInteraction, interactionService, InteractionFilters } from '@/lib/services/interaction';
import { formatDate } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

export default function InteractionsPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [interactions, setInteractions] = useState<CustomerInteraction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState(0);
  const [upcomingFollowUps, setUpcomingFollowUps] = useState<CustomerInteraction[]>([]);
  const [overdueFollowUps, setOverdueFollowUps] = useState<CustomerInteraction[]>([]);

  // Filters
  const [filters, setFilters] = useState<InteractionFilters>({
    search: '',
    interaction_type: undefined,
    date_from: '',
    date_to: '',
  });

  // Stats
  const [stats, setStats] = useState({
    total: 0,
    calls: 0,
    emails: 0,
    meetings: 0,
    notes: 0,
  });

  useEffect(() => {
    if (sellerId) {
      loadInteractions();
      loadFollowUps();
    }
  }, [sellerId, filters]);

  const loadInteractions = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      setError(null);
      const data = await interactionService.getInteractions(sellerId, filters);
      setInteractions(data);

      // Calculate stats
      const newStats = {
        total: data.length,
        calls: data.filter(i => i.interaction_type === 'call').length,
        emails: data.filter(i => i.interaction_type === 'email').length,
        meetings: data.filter(i => i.interaction_type === 'meeting').length,
        notes: data.filter(i => i.interaction_type === 'note').length,
      };
      setStats(newStats);
    } catch (err: any) {
      setError(err.message || 'Failed to load interactions');
    } finally {
      setLoading(false);
    }
  };

  const loadFollowUps = async () => {
    if (!sellerId) return;

    try {
      const [upcoming, overdue] = await Promise.all([
        interactionService.getUpcomingFollowUps(sellerId, 7),
        interactionService.getOverdueFollowUps(sellerId),
      ]);
      setUpcomingFollowUps(upcoming);
      setOverdueFollowUps(overdue);
    } catch (err: any) {
      console.error('Failed to load follow-ups:', err);
    }
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
    
    // Update filters based on tab
    if (newValue === 0) {
      setFilters({ ...filters, interaction_type: undefined });
    } else if (newValue === 1) {
      setFilters({ ...filters, interaction_type: 'call' });
    } else if (newValue === 2) {
      setFilters({ ...filters, interaction_type: 'email' });
    } else if (newValue === 3) {
      setFilters({ ...filters, interaction_type: 'meeting' });
    } else if (newValue === 4) {
      setFilters({ ...filters, interaction_type: 'note' });
    }
  };

  const handleSearchChange = (value: string) => {
    setFilters({ ...filters, search: value });
  };

  const getInteractionIcon = (type: string) => {
    switch (type) {
      case 'call':
        return <PhoneIcon />;
      case 'email':
        return <EmailIcon />;
      case 'meeting':
        return <EventIcon />;
      case 'note':
        return <NoteIcon />;
      default:
        return <NoteIcon />;
    }
  };

  const getInteractionColor = (type: string) => {
    switch (type) {
      case 'call':
        return 'primary';
      case 'email':
        return 'secondary';
      case 'meeting':
        return 'success';
      case 'note':
        return 'default';
      default:
        return 'default';
    }
  };

  const getCallStatusIcon = (status?: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircleIcon fontSize="small" color="success" />;
      case 'missed':
        return <CancelIcon fontSize="small" color="error" />;
      case 'voicemail':
        return <VoicemailIcon fontSize="small" color="warning" />;
      default:
        return null;
    }
  };

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom>
          Customer Interactions
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Track and manage all customer communications
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Stats Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Avatar sx={{ bgcolor: 'primary.main' }}>
                  <FilterListIcon />
                </Avatar>
                <Box>
                  <Typography variant="h4">{stats.total}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Total
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Avatar sx={{ bgcolor: 'primary.main' }}>
                  <PhoneIcon />
                </Avatar>
                <Box>
                  <Typography variant="h4">{stats.calls}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Calls
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Avatar sx={{ bgcolor: 'secondary.main' }}>
                  <EmailIcon />
                </Avatar>
                <Box>
                  <Typography variant="h4">{stats.emails}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Emails
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Avatar sx={{ bgcolor: 'success.main' }}>
                  <EventIcon />
                </Avatar>
                <Box>
                  <Typography variant="h4">{stats.meetings}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Meetings
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={2}>
                <Avatar sx={{ bgcolor: 'grey.500' }}>
                  <NoteIcon />
                </Avatar>
                <Box>
                  <Typography variant="h4">{stats.notes}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Notes
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Follow-up Alerts */}
      {overdueFollowUps.length > 0 && (
        <Alert severity="error" icon={<WarningIcon />} sx={{ mb: 3 }}>
          <Typography variant="subtitle2" gutterBottom>
            {overdueFollowUps.length} Overdue Follow-ups
          </Typography>
          <Typography variant="body2">
            You have {overdueFollowUps.length} overdue follow-up{overdueFollowUps.length > 1 ? 's' : ''} that need attention.
          </Typography>
        </Alert>
      )}

      {upcomingFollowUps.length > 0 && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="subtitle2" gutterBottom>
            {upcomingFollowUps.length} Upcoming Follow-ups
          </Typography>
          <Typography variant="body2">
            You have {upcomingFollowUps.length} follow-up{upcomingFollowUps.length > 1 ? 's' : ''} scheduled in the next 7 days.
          </Typography>
        </Alert>
      )}

      {/* Filters */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              placeholder="Search interactions..."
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

          <Grid item xs={12} md={3}>
            <TextField
              fullWidth
              label="From Date"
              type="date"
              value={filters.date_from}
              onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>

          <Grid item xs={12} md={3}>
            <TextField
              fullWidth
              label="To Date"
              type="date"
              value={filters.date_to}
              onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>

          <Grid item xs={12} md={2}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={loadInteractions}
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
          <Tab label="Calls" icon={<PhoneIcon />} iconPosition="start" />
          <Tab label="Emails" icon={<EmailIcon />} iconPosition="start" />
          <Tab label="Meetings" icon={<EventIcon />} iconPosition="start" />
          <Tab label="Notes" icon={<NoteIcon />} iconPosition="start" />
        </Tabs>
      </Paper>

      {/* Interactions List */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      ) : interactions.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">
            No interactions found
          </Typography>
        </Paper>
      ) : (
        <Box>
          {interactions.map((interaction) => (
            <Card key={interaction.id} sx={{ mb: 2 }}>
              <CardContent>
                <Stack direction="row" spacing={2} alignItems="flex-start">
                  <Avatar sx={{ bgcolor: `${getInteractionColor(interaction.interaction_type)}.main` }}>
                    {getInteractionIcon(interaction.interaction_type)}
                  </Avatar>

                  <Box sx={{ flexGrow: 1 }}>
                    <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                      <Typography variant="h6">
                        {interaction.subject}
                      </Typography>
                      <Chip
                        label={interaction.interaction_type}
                        size="small"
                        color={getInteractionColor(interaction.interaction_type) as any}
                      />
                      {interaction.interaction_type === 'call' && interaction.call_direction && (
                        <Tooltip title={interaction.call_direction}>
                          <>
                            {interaction.call_direction === 'inbound' ? (
                              <PhoneIncomingIcon fontSize="small" color="primary" />
                            ) : (
                              <PhoneOutgoingIcon fontSize="small" color="primary" />
                            )}
                          </>
                        </Tooltip>
                      )}
                      {interaction.interaction_type === 'call' && interaction.call_status && getCallStatusIcon(interaction.call_status) && (
                        <Tooltip title={interaction.call_status}>
                          <Box component="span">{getCallStatusIcon(interaction.call_status)}</Box>
                        </Tooltip>
                      )}
                      {interaction.follow_up_required && (
                        <Chip
                          label={`Follow-up: ${formatDate(interaction.follow_up_date!)}`}
                          size="small"
                          color="warning"
                        />
                      )}
                    </Stack>

                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                      {formatDate(interaction.interaction_date)}
                      {interaction.duration_minutes && ` • ${interaction.duration_minutes} minutes`}
                      {interaction.created_by_name && ` • by ${interaction.created_by_name}`}
                    </Typography>

                    {interaction.description && (
                      <Typography variant="body2" sx={{ mb: 1 }}>
                        {interaction.description}
                      </Typography>
                    )}

                    {interaction.outcome && (
                      <Box sx={{ mt: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
                        <Typography variant="caption" fontWeight="bold">
                          Outcome:
                        </Typography>
                        <Typography variant="body2">
                          {interaction.outcome}
                        </Typography>
                      </Box>
                    )}
                  </Box>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Box>
      )}
    </Container>
  );
}
