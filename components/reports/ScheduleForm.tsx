'use client';

/**
 * Schedule Form Component
 * 
 * Form for creating and editing report schedules
 * 
 * Requirements: 16.8
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Switch,
  TextField,
  Typography,
  Chip,
  IconButton,
  Alert,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import {
  reportSchedulerService,
  type ReportSchedule,
  type ScheduleFrequency,
  type ReportFormat,
  type RecipientType,
} from '@/lib/services/report-scheduler';
import { reportBuilderService } from '@/lib/services/report-builder';

interface ScheduleFormProps {
  schedule?: ReportSchedule | null;
  companyId: string;
  userId: string;
  onSave: () => void;
  onCancel: () => void;
}

interface FormData {
  name: string;
  description: string;
  report_id: string;
  frequency: ScheduleFrequency;
  schedule_time: string;
  schedule_day_of_week?: number;
  schedule_day_of_month?: number;
  schedule_month?: number;
  schedule_date?: string;
  timezone: string;
  format: ReportFormat;
  is_active: boolean;
  parameters: Record<string, any>;
}

interface RecipientInput {
  type: RecipientType;
  value: string;
}

export default function ScheduleForm({ schedule, companyId, userId, onSave, onCancel }: ScheduleFormProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reports, setReports] = useState<any[]>([]);
  const [recipients, setRecipients] = useState<RecipientInput[]>([]);
  const [newRecipient, setNewRecipient] = useState<RecipientInput>({ type: 'email', value: '' });

  const [formData, setFormData] = useState<FormData>({
    name: schedule?.name || '',
    description: schedule?.description || '',
    report_id: schedule?.report_id || '',
    frequency: schedule?.frequency || 'daily',
    schedule_time: schedule?.schedule_time || '09:00:00',
    schedule_day_of_week: schedule?.schedule_day_of_week,
    schedule_day_of_month: schedule?.schedule_day_of_month,
    schedule_month: schedule?.schedule_month,
    schedule_date: schedule?.schedule_date,
    timezone: schedule?.timezone || 'Asia/Kolkata',
    format: schedule?.format || 'pdf',
    is_active: schedule?.is_active ?? true,
    parameters: schedule?.parameters || {},
  });

  useEffect(() => {
    loadReports();
    if (schedule) {
      loadRecipients();
    }
  }, [schedule]);

  const loadReports = async () => {
    try {
      const reportsData = await reportBuilderService.getReports(companyId);
      setReports(reportsData);
    } catch (err) {
      console.error('Error loading reports:', err);
    }
  };

  const loadRecipients = async () => {
    if (!schedule?.id) return;
    try {
      const recipientsData = await reportSchedulerService.getScheduleRecipients(schedule.id);
      setRecipients(recipientsData.map(r => ({ type: r.recipient_type, value: r.recipient_value })));
    } catch (err) {
      console.error('Error loading recipients:', err);
    }
  };

  const handleChange = (field: keyof FormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleAddRecipient = () => {
    if (!newRecipient.value.trim()) return;
    
    // Validate email format
    if (newRecipient.type === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(newRecipient.value)) {
        setError('Invalid email format');
        return;
      }
    }

    setRecipients(prev => [...prev, newRecipient]);
    setNewRecipient({ type: 'email', value: '' });
    setError(null);
  };

  const handleRemoveRecipient = (index: number) => {
    setRecipients(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // Validate form
      const validation = reportSchedulerService.validateSchedule({
        ...formData,
        company_id: companyId,
        created_by: userId,
      });

      if (!validation.valid) {
        setError(validation.errors.join(', '));
        setLoading(false);
        return;
      }

      // Validate recipients
      if (recipients.length === 0) {
        setError('At least one recipient is required');
        setLoading(false);
        return;
      }

      // Create or update schedule
      let scheduleId: string;
      if (schedule?.id) {
        const updated = await reportSchedulerService.updateSchedule(schedule.id, formData);
        scheduleId = updated.id;
      } else {
        const created = await reportSchedulerService.createSchedule({
          ...formData,
          company_id: companyId,
          created_by: userId,
        });
        scheduleId = created.id;
      }

      // Update recipients
      if (schedule?.id) {
        // Remove old recipients
        const oldRecipients = await reportSchedulerService.getScheduleRecipients(schedule.id);
        await Promise.all(oldRecipients.map(r => reportSchedulerService.removeScheduleRecipient(r.id)));
      }

      // Add new recipients
      await reportSchedulerService.addScheduleRecipients(
        scheduleId,
        recipients.map(r => ({ type: r.type, value: r.value }))
      );

      onSave();
    } catch (err: any) {
      console.error('Error saving schedule:', err);
      setError(err.message || 'Failed to save schedule');
    } finally {
      setLoading(false);
    }
  };

  const frequencyOptions = reportSchedulerService.getFrequencyOptions();
  const timezoneOptions = reportSchedulerService.getTimezones();
  const formatOptions = reportSchedulerService.getFormatOptions();

  const daysOfWeek = [
    { value: 0, label: 'Sunday' },
    { value: 1, label: 'Monday' },
    { value: 2, label: 'Tuesday' },
    { value: 3, label: 'Wednesday' },
    { value: 4, label: 'Thursday' },
    { value: 5, label: 'Friday' },
    { value: 6, label: 'Saturday' },
  ];

  const months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' },
  ];

  return (
    <Box component="form" onSubmit={handleSubmit}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Basic Information */}
        <Grid item xs={12}>
          <Typography variant="h6" gutterBottom>
            Basic Information
          </Typography>
        </Grid>

        <Grid item xs={12}>
          <TextField
            fullWidth
            label="Schedule Name"
            value={formData.name}
            onChange={(e) => handleChange('name', e.target.value)}
            required
            helperText="Give this schedule a descriptive name"
          />
        </Grid>

        <Grid item xs={12}>
          <TextField
            fullWidth
            label="Description"
            value={formData.description}
            onChange={(e) => handleChange('description', e.target.value)}
            multiline
            rows={2}
            helperText="Optional description of what this schedule does"
          />
        </Grid>

        <Grid item xs={12} md={6}>
          <FormControl fullWidth required>
            <InputLabel>Report</InputLabel>
            <Select
              value={formData.report_id}
              onChange={(e) => handleChange('report_id', e.target.value)}
              label="Report"
            >
              {reports.map((report) => (
                <MenuItem key={report.id} value={report.id}>
                  {report.name}
                </MenuItem>
              ))}
            </Select>
            <FormHelperText>Select the report to run</FormHelperText>
          </FormControl>
        </Grid>

        <Grid item xs={12} md={6}>
          <FormControl fullWidth required>
            <InputLabel>Format</InputLabel>
            <Select
              value={formData.format}
              onChange={(e) => handleChange('format', e.target.value as ReportFormat)}
              label="Format"
            >
              {formatOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
            <FormHelperText>Output format for the report</FormHelperText>
          </FormControl>
        </Grid>

        {/* Schedule Configuration */}
        <Grid item xs={12}>
          <Typography variant="h6" gutterBottom sx={{ mt: 2 }}>
            Schedule Configuration
          </Typography>
        </Grid>

        <Grid item xs={12} md={6}>
          <FormControl fullWidth required>
            <InputLabel>Frequency</InputLabel>
            <Select
              value={formData.frequency}
              onChange={(e) => handleChange('frequency', e.target.value as ScheduleFrequency)}
              label="Frequency"
            >
              {frequencyOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
            <FormHelperText>{frequencyOptions.find(o => o.value === formData.frequency)?.description}</FormHelperText>
          </FormControl>
        </Grid>

        <Grid item xs={12} md={6}>
          <TextField
            fullWidth
            label="Time"
            type="time"
            value={formData.schedule_time.substring(0, 5)}
            onChange={(e) => handleChange('schedule_time', e.target.value + ':00')}
            required
            InputLabelProps={{ shrink: true }}
            helperText="Time to run the report"
          />
        </Grid>

        {formData.frequency === 'once' && (
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Date"
              type="date"
              value={formData.schedule_date || ''}
              onChange={(e) => handleChange('schedule_date', e.target.value)}
              required
              InputLabelProps={{ shrink: true }}
              helperText="Date to run the report"
            />
          </Grid>
        )}

        {formData.frequency === 'weekly' && (
          <Grid item xs={12} md={6}>
            <FormControl fullWidth required>
              <InputLabel>Day of Week</InputLabel>
              <Select
                value={formData.schedule_day_of_week ?? ''}
                onChange={(e) => handleChange('schedule_day_of_week', e.target.value)}
                label="Day of Week"
              >
                {daysOfWeek.map((day) => (
                  <MenuItem key={day.value} value={day.value}>
                    {day.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        )}

        {['monthly', 'quarterly', 'yearly'].includes(formData.frequency) && (
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Day of Month"
              type="number"
              value={formData.schedule_day_of_month || ''}
              onChange={(e) => handleChange('schedule_day_of_month', parseInt(e.target.value))}
              required
              inputProps={{ min: 1, max: 31 }}
              helperText="Day of the month (1-31)"
            />
          </Grid>
        )}

        {formData.frequency === 'yearly' && (
          <Grid item xs={12} md={6}>
            <FormControl fullWidth required>
              <InputLabel>Month</InputLabel>
              <Select
                value={formData.schedule_month ?? ''}
                onChange={(e) => handleChange('schedule_month', e.target.value)}
                label="Month"
              >
                {months.map((month) => (
                  <MenuItem key={month.value} value={month.value}>
                    {month.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        )}

        <Grid item xs={12} md={6}>
          <FormControl fullWidth required>
            <InputLabel>Timezone</InputLabel>
            <Select
              value={formData.timezone}
              onChange={(e) => handleChange('timezone', e.target.value)}
              label="Timezone"
            >
              {timezoneOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label} ({option.offset})
                </MenuItem>
              ))}
            </Select>
            <FormHelperText>Timezone for schedule execution</FormHelperText>
          </FormControl>
        </Grid>

        {/* Recipients */}
        <Grid item xs={12}>
          <Typography variant="h6" gutterBottom sx={{ mt: 2 }}>
            Recipients
          </Typography>
        </Grid>

        <Grid item xs={12}>
          <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
            <FormControl sx={{ minWidth: 120 }}>
              <InputLabel>Type</InputLabel>
              <Select
                value={newRecipient.type}
                onChange={(e) => setNewRecipient(prev => ({ ...prev, type: e.target.value as RecipientType }))}
                label="Type"
                size="small"
              >
                <MenuItem value="email">Email</MenuItem>
                <MenuItem value="user">User</MenuItem>
                <MenuItem value="distribution_list">Distribution List</MenuItem>
              </Select>
            </FormControl>
            <TextField
              fullWidth
              label={newRecipient.type === 'email' ? 'Email Address' : 'ID'}
              value={newRecipient.value}
              onChange={(e) => setNewRecipient(prev => ({ ...prev, value: e.target.value }))}
              size="small"
              placeholder={newRecipient.type === 'email' ? 'user@example.com' : 'Enter ID'}
            />
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={handleAddRecipient}
            >
              Add
            </Button>
          </Box>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {recipients.map((recipient, index) => (
              <Chip
                key={index}
                label={`${recipient.type}: ${recipient.value}`}
                onDelete={() => handleRemoveRecipient(index)}
                deleteIcon={<DeleteIcon />}
              />
            ))}
          </Box>
          {recipients.length === 0 && (
            <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
              No recipients added yet. Add at least one recipient.
            </Typography>
          )}
        </Grid>

        {/* Status */}
        <Grid item xs={12}>
          <FormControlLabel
            control={
              <Switch
                checked={formData.is_active}
                onChange={(e) => handleChange('is_active', e.target.checked)}
              />
            }
            label="Active"
          />
          <FormHelperText>
            {formData.is_active ? 'Schedule is active and will run automatically' : 'Schedule is inactive and will not run'}
          </FormHelperText>
        </Grid>

        {/* Actions */}
        <Grid item xs={12}>
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 2 }}>
            <Button onClick={onCancel} disabled={loading}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={loading}
            >
              {loading ? 'Saving...' : schedule ? 'Update Schedule' : 'Create Schedule'}
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}
