'use client';

/**
 * Scheme Activation Component
 * 
 * Handles scheme activation/deactivation, expiry alerts, priority, and stacking
 * 
 * Requirements: 1.6, 1.7
 */

import { useState } from 'react';
import {
  Box,
  Switch,
  FormControlLabel,
  Chip,
  IconButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Alert,
  TextField,
  Slider,
  FormGroup,
  Checkbox,
} from '@mui/material';
import {
  Edit as EditIcon,
  Warning as WarningIcon,
  CheckCircle as CheckCircleIcon,
  Schedule as ScheduleIcon,
} from '@mui/icons-material';
import type { Scheme } from '@/lib/services/scheme-engine';

interface SchemeActivationProps {
  scheme: Scheme;
  onUpdate: (updates: Partial<Scheme>) => Promise<void>;
  showDetails?: boolean;
}

export default function SchemeActivation({
  scheme,
  onUpdate,
  showDetails = true,
}: SchemeActivationProps) {
  const [loading, setLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [priority, setPriority] = useState(scheme.priority);
  const [canStack, setCanStack] = useState(scheme.can_stack);

  // Calculate days until expiry
  const getDaysUntilExpiry = () => {
    const today = new Date();
    const endDate = new Date(scheme.end_date);
    const diffTime = endDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const daysUntilExpiry = getDaysUntilExpiry();
  const isExpiringSoon = daysUntilExpiry <= 7 && daysUntilExpiry > 0;
  const isExpired = daysUntilExpiry < 0;

  const handleToggleActive = async () => {
    setLoading(true);
    try {
      await onUpdate({ is_active: !scheme.is_active });
    } catch (error) {
      console.error('Failed to toggle scheme status:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    setLoading(true);
    try {
      await onUpdate({
        priority,
        can_stack: canStack,
      });
      setSettingsOpen(false);
    } catch (error) {
      console.error('Failed to update scheme settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusChip = () => {
    if (isExpired) {
      return (
        <Chip
          label="Expired"
          color="error"
          size="small"
          icon={<WarningIcon />}
        />
      );
    }
    
    if (!scheme.is_active) {
      return (
        <Chip
          label="Inactive"
          color="default"
          size="small"
        />
      );
    }

    if (isExpiringSoon) {
      return (
        <Chip
          label={`Expires in ${daysUntilExpiry} days`}
          color="warning"
          size="small"
          icon={<ScheduleIcon />}
        />
      );
    }

    return (
      <Chip
        label="Active"
        color="success"
        size="small"
        icon={<CheckCircleIcon />}
      />
    );
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        {/* Status Chip */}
        {getStatusChip()}

        {/* Activation Toggle */}
        {!isExpired && (
          <FormControlLabel
            control={
              <Switch
                checked={scheme.is_active}
                onChange={handleToggleActive}
                disabled={loading}
                color="primary"
              />
            }
            label={scheme.is_active ? 'Active' : 'Inactive'}
          />
        )}

        {/* Settings Button */}
        <Tooltip title="Scheme Settings">
          <IconButton
            size="small"
            onClick={() => setSettingsOpen(true)}
            disabled={loading}
          >
            <EditIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        {/* Additional Details */}
        {showDetails && (
          <>
            <Chip
              label={`Priority: ${scheme.priority}`}
              size="small"
              variant="outlined"
            />
            {scheme.can_stack && (
              <Chip
                label="Stackable"
                size="small"
                variant="outlined"
                color="primary"
              />
            )}
          </>
        )}
      </Box>

      {/* Expiry Warning */}
      {isExpiringSoon && scheme.is_active && (
        <Alert severity="warning" sx={{ mt: 2 }}>
          <Typography variant="body2">
            This scheme will expire in {daysUntilExpiry} days on {scheme.end_date}.
            Consider extending the end date or creating a new scheme.
          </Typography>
        </Alert>
      )}

      {/* Expired Alert */}
      {isExpired && (
        <Alert severity="error" sx={{ mt: 2 }}>
          <Typography variant="body2">
            This scheme expired {Math.abs(daysUntilExpiry)} days ago on {scheme.end_date}.
            It has been automatically deactivated.
          </Typography>
        </Alert>
      )}

      {/* Settings Dialog */}
      <Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Scheme Settings</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* Priority Slider */}
            <Box>
              <Typography gutterBottom>
                Priority: {priority}
              </Typography>
              <Typography variant="caption" color="text.secondary" gutterBottom display="block">
                Higher priority schemes are applied first when multiple schemes are applicable
              </Typography>
              <Slider
                value={priority}
                onChange={(_, value) => setPriority(value as number)}
                min={1}
                max={100}
                marks={[
                  { value: 1, label: '1' },
                  { value: 25, label: '25' },
                  { value: 50, label: '50' },
                  { value: 75, label: '75' },
                  { value: 100, label: '100' },
                ]}
                valueLabelDisplay="auto"
              />
            </Box>

            {/* Stacking Option */}
            <Box>
              <FormGroup>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={canStack}
                      onChange={(e) => setCanStack(e.target.checked)}
                    />
                  }
                  label="Allow stacking with other schemes"
                />
              </FormGroup>
              <Typography variant="caption" color="text.secondary">
                When enabled, this scheme can be combined with other stackable schemes.
                When disabled, only this scheme will be applied if it has the highest priority.
              </Typography>
            </Box>

            {/* Scheme Dates Info */}
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Validity Period
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Start: {new Date(scheme.start_date).toLocaleDateString()}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                End: {new Date(scheme.end_date).toLocaleDateString()}
              </Typography>
              {daysUntilExpiry > 0 && (
                <Typography variant="body2" color="text.secondary">
                  Days remaining: {daysUntilExpiry}
                </Typography>
              )}
            </Box>

            {/* Budget Info */}
            {scheme.budget_limit && (
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Budget Status
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Used: ₹{scheme.budget_used.toLocaleString('en-IN')} / ₹{scheme.budget_limit.toLocaleString('en-IN')}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Remaining: ₹{(scheme.budget_limit - scheme.budget_used).toLocaleString('en-IN')}
                </Typography>
              </Box>
            )}

            {/* Warning for changes */}
            <Alert severity="info">
              Changes to priority and stacking settings will take effect immediately for new transactions.
            </Alert>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSettingsOpen(false)} disabled={loading}>
            Cancel
          </Button>
          <Button
            onClick={handleSaveSettings}
            variant="contained"
            disabled={loading}
          >
            {loading ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
