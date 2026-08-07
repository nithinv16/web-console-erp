'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Card,
  CardContent,
  Radio,
  RadioGroup,
  FormControlLabel,
  FormControl,
  Chip,
  Divider,
  Alert,
} from '@mui/material';
import {
  Warning as WarningIcon,
  Schedule as ScheduleIcon,
} from '@mui/icons-material';
import { ConflictData } from '@/lib/services/offline-sync';
import { format } from 'date-fns';

interface ConflictResolutionDialogProps {
  open: boolean;
  conflict: ConflictData | null;
  onResolve: (resolution: 'local' | 'server' | 'merge', resolvedData?: any) => void;
  onClose: () => void;
}

export default function ConflictResolutionDialog({
  open,
  conflict,
  onResolve,
  onClose,
}: ConflictResolutionDialogProps) {
  const [selectedResolution, setSelectedResolution] = useState<'local' | 'server' | 'merge'>('server');

  if (!conflict) return null;

  const handleResolve = () => {
    let resolvedData;
    
    if (selectedResolution === 'local') {
      resolvedData = conflict.localData;
    } else if (selectedResolution === 'server') {
      resolvedData = conflict.serverData;
    } else {
      // Merge: prefer local changes but keep server's system fields
      resolvedData = {
        ...conflict.serverData,
        ...conflict.localData,
        id: conflict.serverData.id,
        created_at: conflict.serverData.created_at,
        updated_at: new Date().toISOString(),
      };
    }

    onResolve(selectedResolution, resolvedData);
  };

  const renderDataComparison = (label: string, localValue: any, serverValue: any) => {
    const isDifferent = JSON.stringify(localValue) !== JSON.stringify(serverValue);
    
    return (
      <Box sx={{ mb: 2 }}>
        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
          {label}
        </Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Card
            variant="outlined"
            sx={{
              flex: 1,
              bgcolor: isDifferent ? 'warning.light' : 'background.paper',
              opacity: isDifferent ? 1 : 0.7,
            }}
          >
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                Your Version
              </Typography>
              <Typography variant="body2">
                {typeof localValue === 'object'
                  ? JSON.stringify(localValue, null, 2)
                  : String(localValue)}
              </Typography>
            </CardContent>
          </Card>
          <Card
            variant="outlined"
            sx={{
              flex: 1,
              bgcolor: isDifferent ? 'info.light' : 'background.paper',
              opacity: isDifferent ? 1 : 0.7,
            }}
          >
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                Server Version
              </Typography>
              <Typography variant="body2">
                {typeof serverValue === 'object'
                  ? JSON.stringify(serverValue, null, 2)
                  : String(serverValue)}
              </Typography>
            </CardContent>
          </Card>
        </Box>
      </Box>
    );
  };

  const getChangedFields = () => {
    const changed: string[] = [];
    const allKeys = new Set([
      ...Object.keys(conflict.localData),
      ...Object.keys(conflict.serverData),
    ]);

    allKeys.forEach((key) => {
      if (
        key !== 'id' &&
        key !== 'created_at' &&
        JSON.stringify(conflict.localData[key]) !== JSON.stringify(conflict.serverData[key])
      ) {
        changed.push(key);
      }
    });

    return changed;
  };

  const changedFields = getChangedFields();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <WarningIcon color="warning" />
          <Typography variant="h6">Resolve Data Conflict</Typography>
        </Box>
      </DialogTitle>

      <DialogContent>
        <Alert severity="warning" sx={{ mb: 3 }}>
          <Typography variant="body2">
            This {conflict.entity} was modified both locally and on the server. Please choose which
            version to keep or merge them.
          </Typography>
        </Alert>

        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle2" gutterBottom>
            Conflict Details
          </Typography>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <Chip
              icon={<ScheduleIcon />}
              label={`Server updated: ${format(new Date(conflict.timestamp), 'PPpp')}`}
              size="small"
              color="info"
            />
            <Chip
              label={`${changedFields.length} field(s) changed`}
              size="small"
              color="warning"
            />
          </Box>
        </Box>

        <Divider sx={{ my: 2 }} />

        <FormControl component="fieldset" fullWidth sx={{ mb: 3 }}>
          <Typography variant="subtitle2" gutterBottom>
            Choose Resolution Strategy
          </Typography>
          <RadioGroup
            value={selectedResolution}
            onChange={(e) => setSelectedResolution(e.target.value as any)}
          >
            <FormControlLabel
              value="local"
              control={<Radio />}
              label={
                <Box>
                  <Typography variant="body2" fontWeight="medium">
                    Keep Your Changes
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Overwrite server data with your local changes
                  </Typography>
                </Box>
              }
            />
            <FormControlLabel
              value="server"
              control={<Radio />}
              label={
                <Box>
                  <Typography variant="body2" fontWeight="medium">
                    Keep Server Changes
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Discard your local changes and use server data
                  </Typography>
                </Box>
              }
            />
            <FormControlLabel
              value="merge"
              control={<Radio />}
              label={
                <Box>
                  <Typography variant="body2" fontWeight="medium">
                    Merge Both Versions
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Combine changes from both versions (your changes take priority)
                  </Typography>
                </Box>
              }
            />
          </RadioGroup>
        </FormControl>

        <Divider sx={{ my: 2 }} />

        <Typography variant="subtitle2" gutterBottom>
          Changed Fields
        </Typography>
        {changedFields.length > 0 ? (
          changedFields.map((field) =>
            renderDataComparison(
              field,
              conflict.localData[field],
              conflict.serverData[field]
            )
          )
        ) : (
          <Typography variant="body2" color="text.secondary">
            No field differences detected
          </Typography>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} color="inherit">
          Cancel
        </Button>
        <Button onClick={handleResolve} variant="contained" color="primary">
          Resolve Conflict
        </Button>
      </DialogActions>
    </Dialog>
  );
}
