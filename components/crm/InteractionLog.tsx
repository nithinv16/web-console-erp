'use client';

/**
 * Interaction Log Component
 * 
 * Displays customer interaction timeline with filtering and actions.
 * Supports calls, emails, meetings, and notes.
 * 
 * Requirements: 7.2, 7.6
 */

import React, { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  IconButton,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Stack,
  Avatar,
  Divider,
  Tooltip,
  Alert,
} from '@mui/material';
import {
  Phone as PhoneIcon,
  Email as EmailIcon,
  Event as EventIcon,
  Note as NoteIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  CallReceived as PhoneIncomingIcon,
  CallMade as PhoneOutgoingIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Voicemail as VoicemailIcon,
} from '@mui/icons-material';
import { CustomerInteraction, interactionService } from '@/lib/services/interaction';
import { formatDate } from '@/lib/utils/formatting';

interface InteractionLogProps {
  customerId: string;
  customerName?: string;
  onInteractionAdded?: () => void;
}

export default function InteractionLog({
  customerId,
  customerName,
  onInteractionAdded,
}: InteractionLogProps) {
  const [interactions, setInteractions] = useState<CustomerInteraction[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [dialogType, setDialogType] = useState<'call' | 'email' | 'meeting' | 'note'>('note');
  const [editingInteraction, setEditingInteraction] = useState<CustomerInteraction | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    subject: '',
    description: '',
    interaction_date: new Date().toISOString().slice(0, 16),
    duration_minutes: 30,
    call_direction: 'outbound' as 'inbound' | 'outbound',
    call_status: 'completed' as 'completed' | 'missed' | 'voicemail',
    email_from: '',
    email_to: '',
    email_cc: '',
    meeting_location: '',
    meeting_link: '',
    attendees: '',
    outcome: '',
    follow_up_required: false,
    follow_up_date: '',
  });

  React.useEffect(() => {
    loadInteractions();
  }, [customerId]);

  const loadInteractions = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await interactionService.getCustomerTimeline(customerId);
      setInteractions(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load interactions');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (type: 'call' | 'email' | 'meeting' | 'note') => {
    setDialogType(type);
    setEditingInteraction(null);
    setFormData({
      subject: '',
      description: '',
      interaction_date: new Date().toISOString().slice(0, 16),
      duration_minutes: 30,
      call_direction: 'outbound',
      call_status: 'completed',
      email_from: '',
      email_to: '',
      email_cc: '',
      meeting_location: '',
      meeting_link: '',
      attendees: '',
      outcome: '',
      follow_up_required: false,
      follow_up_date: '',
    });
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingInteraction(null);
  };

  const handleSubmit = async () => {
    try {
      setLoading(true);
      setError(null);

      const baseData = {
        customer_id: customerId,
        subject: formData.subject,
        description: formData.description,
        interaction_date: formData.interaction_date,
        outcome: formData.outcome || undefined,
        follow_up_required: formData.follow_up_required,
        follow_up_date: formData.follow_up_required ? formData.follow_up_date : undefined,
        created_by: 'current-user', // Should be from auth context
      };

      if (dialogType === 'call') {
        await interactionService.logCall({
          ...baseData,
          duration_minutes: formData.duration_minutes,
          call_direction: formData.call_direction,
          call_status: formData.call_status,
        });
      } else if (dialogType === 'email') {
        await interactionService.logEmail({
          ...baseData,
          email_from: formData.email_from,
          email_to: formData.email_to.split(',').map(e => e.trim()),
          email_cc: formData.email_cc ? formData.email_cc.split(',').map(e => e.trim()) : undefined,
        });
      } else if (dialogType === 'meeting') {
        await interactionService.scheduleMeeting({
          ...baseData,
          duration_minutes: formData.duration_minutes,
          meeting_location: formData.meeting_location || undefined,
          meeting_link: formData.meeting_link || undefined,
          attendees: formData.attendees ? formData.attendees.split(',').map(a => a.trim()) : undefined,
        });
      } else {
        await interactionService.addNote(baseData);
      }

      handleCloseDialog();
      loadInteractions();
      onInteractionAdded?.();
    } catch (err: any) {
      setError(err.message || 'Failed to save interaction');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this interaction?')) return;

    try {
      setLoading(true);
      await interactionService.deleteInteraction(id);
      loadInteractions();
    } catch (err: any) {
      setError(err.message || 'Failed to delete interaction');
    } finally {
      setLoading(false);
    }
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
    <Box>
      {/* Action Buttons */}
      <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
        <Button
          variant="outlined"
          startIcon={<PhoneIcon />}
          onClick={() => handleOpenDialog('call')}
          size="small"
        >
          Log Call
        </Button>
        <Button
          variant="outlined"
          startIcon={<EmailIcon />}
          onClick={() => handleOpenDialog('email')}
          size="small"
        >
          Log Email
        </Button>
        <Button
          variant="outlined"
          startIcon={<EventIcon />}
          onClick={() => handleOpenDialog('meeting')}
          size="small"
        >
          Schedule Meeting
        </Button>
        <Button
          variant="outlined"
          startIcon={<NoteIcon />}
          onClick={() => handleOpenDialog('note')}
          size="small"
        >
          Add Note
        </Button>
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Timeline */}
      <Box>
        {interactions.length === 0 && !loading && (
          <Card>
            <CardContent>
              <Typography color="text.secondary" align="center">
                No interactions recorded yet
              </Typography>
            </CardContent>
          </Card>
        )}

        {interactions.map((interaction, index) => (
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

                  {interaction.interaction_type === 'email' && (
                    <Box sx={{ mt: 1 }}>
                      <Typography variant="caption" color="text.secondary">
                        From: {interaction.email_from}
                      </Typography>
                      <br />
                      <Typography variant="caption" color="text.secondary">
                        To: {interaction.email_to?.join(', ')}
                      </Typography>
                      {interaction.email_cc && interaction.email_cc.length > 0 && (
                        <>
                          <br />
                          <Typography variant="caption" color="text.secondary">
                            CC: {interaction.email_cc.join(', ')}
                          </Typography>
                        </>
                      )}
                    </Box>
                  )}

                  {interaction.interaction_type === 'meeting' && (
                    <Box sx={{ mt: 1 }}>
                      {interaction.meeting_location && (
                        <Typography variant="caption" color="text.secondary">
                          Location: {interaction.meeting_location}
                        </Typography>
                      )}
                      {interaction.meeting_link && (
                        <>
                          <br />
                          <Typography variant="caption" color="text.secondary">
                            Link: <a href={interaction.meeting_link} target="_blank" rel="noopener noreferrer">{interaction.meeting_link}</a>
                          </Typography>
                        </>
                      )}
                      {interaction.attendees && interaction.attendees.length > 0 && (
                        <>
                          <br />
                          <Typography variant="caption" color="text.secondary">
                            Attendees: {interaction.attendees.join(', ')}
                          </Typography>
                        </>
                      )}
                    </Box>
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

                <Stack direction="row" spacing={1}>
                  <IconButton size="small" onClick={() => handleDelete(interaction.id)}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Box>

      {/* Add/Edit Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          {dialogType === 'call' && 'Log Call'}
          {dialogType === 'email' && 'Log Email'}
          {dialogType === 'meeting' && 'Schedule Meeting'}
          {dialogType === 'note' && 'Add Note'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Subject"
              value={formData.subject}
              onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
              required
              fullWidth
            />

            <TextField
              label="Description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              multiline
              rows={3}
              fullWidth
            />

            <TextField
              label="Date & Time"
              type="datetime-local"
              value={formData.interaction_date}
              onChange={(e) => setFormData({ ...formData, interaction_date: e.target.value })}
              required
              fullWidth
              InputLabelProps={{ shrink: true }}
            />

            {(dialogType === 'call' || dialogType === 'meeting') && (
              <TextField
                label="Duration (minutes)"
                type="number"
                value={formData.duration_minutes}
                onChange={(e) => setFormData({ ...formData, duration_minutes: parseInt(e.target.value) })}
                fullWidth
              />
            )}

            {dialogType === 'call' && (
              <>
                <TextField
                  label="Direction"
                  select
                  value={formData.call_direction}
                  onChange={(e) => setFormData({ ...formData, call_direction: e.target.value as any })}
                  fullWidth
                >
                  <MenuItem value="inbound">Inbound</MenuItem>
                  <MenuItem value="outbound">Outbound</MenuItem>
                </TextField>

                <TextField
                  label="Status"
                  select
                  value={formData.call_status}
                  onChange={(e) => setFormData({ ...formData, call_status: e.target.value as any })}
                  fullWidth
                >
                  <MenuItem value="completed">Completed</MenuItem>
                  <MenuItem value="missed">Missed</MenuItem>
                  <MenuItem value="voicemail">Voicemail</MenuItem>
                </TextField>
              </>
            )}

            {dialogType === 'email' && (
              <>
                <TextField
                  label="From"
                  type="email"
                  value={formData.email_from}
                  onChange={(e) => setFormData({ ...formData, email_from: e.target.value })}
                  required
                  fullWidth
                />

                <TextField
                  label="To (comma-separated)"
                  value={formData.email_to}
                  onChange={(e) => setFormData({ ...formData, email_to: e.target.value })}
                  required
                  fullWidth
                  helperText="Enter email addresses separated by commas"
                />

                <TextField
                  label="CC (comma-separated)"
                  value={formData.email_cc}
                  onChange={(e) => setFormData({ ...formData, email_cc: e.target.value })}
                  fullWidth
                  helperText="Enter email addresses separated by commas"
                />
              </>
            )}

            {dialogType === 'meeting' && (
              <>
                <TextField
                  label="Location"
                  value={formData.meeting_location}
                  onChange={(e) => setFormData({ ...formData, meeting_location: e.target.value })}
                  fullWidth
                />

                <TextField
                  label="Meeting Link"
                  type="url"
                  value={formData.meeting_link}
                  onChange={(e) => setFormData({ ...formData, meeting_link: e.target.value })}
                  fullWidth
                  helperText="Zoom, Google Meet, or other meeting link"
                />

                <TextField
                  label="Attendees (comma-separated)"
                  value={formData.attendees}
                  onChange={(e) => setFormData({ ...formData, attendees: e.target.value })}
                  fullWidth
                  helperText="Enter attendee names separated by commas"
                />
              </>
            )}

            <TextField
              label="Outcome"
              value={formData.outcome}
              onChange={(e) => setFormData({ ...formData, outcome: e.target.value })}
              multiline
              rows={2}
              fullWidth
            />

            <Stack direction="row" spacing={2} alignItems="center">
              <TextField
                label="Follow-up Required"
                select
                value={formData.follow_up_required ? 'yes' : 'no'}
                onChange={(e) => setFormData({ ...formData, follow_up_required: e.target.value === 'yes' })}
                sx={{ width: 200 }}
              >
                <MenuItem value="no">No</MenuItem>
                <MenuItem value="yes">Yes</MenuItem>
              </TextField>

              {formData.follow_up_required && (
                <TextField
                  label="Follow-up Date"
                  type="date"
                  value={formData.follow_up_date}
                  onChange={(e) => setFormData({ ...formData, follow_up_date: e.target.value })}
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                />
              )}
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            disabled={loading || !formData.subject}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
