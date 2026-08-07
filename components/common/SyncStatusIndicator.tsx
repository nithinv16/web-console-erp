'use client';

import React, { useEffect, useState } from 'react';
import {
  Box,
  IconButton,
  Tooltip,
  Badge,
  CircularProgress,
  Snackbar,
  Alert,
  Typography,
  LinearProgress,
  Chip,
  Paper,
  Popper,
  ClickAwayListener,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Button,
  Divider,
} from '@mui/material';
import {
  Sync as SyncIcon,
  SyncProblem as SyncProblemIcon,
  CloudDone as CloudDoneIcon,
  CloudOff as CloudOffIcon,
  WifiOff as WifiOffIcon,
  Wifi as WifiIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  Pending as PendingIcon,
} from '@mui/icons-material';
import { offlineSync, SyncStatus, SyncStats } from '@/lib/services/offline-sync';
import { pwaService } from '@/lib/services/pwa';
import { format } from 'date-fns';

interface SyncStatusIndicatorProps {
  showSnackbar?: boolean;
  autoSync?: boolean;
  syncInterval?: number; // in milliseconds
  showDetails?: boolean; // Show detailed popup on click
  compact?: boolean; // Compact mode for mobile
}

export default function SyncStatusIndicator({
  showSnackbar = true,
  autoSync = true,
  syncInterval = 5 * 60 * 1000, // 5 minutes
  showDetails = true,
  compact = false,
}: SyncStatusIndicatorProps) {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    status: 'idle',
    progress: 0,
  });
  const [syncStats, setSyncStats] = useState<SyncStats>({
    pending: 0,
    syncing: 0,
    failed: 0,
    completed: 0,
    total: 0,
  });
  const [isOnline, setIsOnline] = useState(true);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [snackbarSeverity, setSnackbarSeverity] = useState<'success' | 'error' | 'info'>('info');
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

  useEffect(() => {
    // Subscribe to online status
    const unsubscribeOnline = pwaService.onOnlineStatusChange((online) => {
      setIsOnline(online);
      
      if (online && autoSync) {
        // Trigger sync when coming back online
        handleSync();
      }
    });

    // Subscribe to sync status
    const unsubscribeSync = offlineSync.onSyncStatusChange((status) => {
      setSyncStatus(status);
      
      if (showSnackbar) {
        if (status.status === 'completed') {
          showSnackbarMessage(
            `Sync completed: ${status.synced || 0} synced, ${status.failed || 0} failed`,
            'success'
          );
        } else if (status.status === 'error') {
          showSnackbarMessage('Sync failed', 'error');
        }
      }
    });

    // Load initial stats
    loadSyncStats();

    // Setup auto-sync interval
    let intervalId: NodeJS.Timeout | null = null;
    if (autoSync && isOnline) {
      intervalId = setInterval(() => {
        if (pwaService.isOnline() && !offlineSync.isSyncInProgress()) {
          handleSync();
        }
      }, syncInterval);
    }

    return () => {
      unsubscribeOnline();
      unsubscribeSync();
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [autoSync, syncInterval, showSnackbar, isOnline]);

  const loadSyncStats = async () => {
    const stats = await offlineSync.getSyncStats();
    setSyncStats(stats);
  };

  const handleSync = async () => {
    if (!isOnline) {
      showSnackbarMessage('Cannot sync while offline', 'error');
      return;
    }

    if (offlineSync.isSyncInProgress()) {
      showSnackbarMessage('Sync already in progress', 'info');
      return;
    }

    try {
      const result = await offlineSync.sync();
      await loadSyncStats();
      setLastSyncTime(new Date());
      
      if (result.conflicts > 0) {
        showSnackbarMessage(
          `Sync completed with ${result.conflicts} conflicts`,
          'info'
        );
      }
    } catch (error) {
      console.error('[SyncStatus] Sync failed:', error);
      showSnackbarMessage('Sync failed', 'error');
    }
  };

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    if (showDetails) {
      setAnchorEl(anchorEl ? null : event.currentTarget);
    } else {
      handleSync();
    }
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const showSnackbarMessage = (
    message: string,
    severity: 'success' | 'error' | 'info'
  ) => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };

  const handleSnackbarClose = () => {
    setSnackbarOpen(false);
  };

  const getStatusIcon = () => {
    if (!isOnline) {
      return <CloudOffIcon color="error" />;
    }

    if (syncStatus.status === 'syncing') {
      return <CircularProgress size={24} />;
    }

    if (syncStats.failed > 0) {
      return <SyncProblemIcon color="warning" />;
    }

    if (syncStats.pending > 0) {
      return <SyncIcon color="action" />;
    }

    return <CloudDoneIcon color="success" />;
  };

  const getTooltipText = () => {
    if (!isOnline) {
      return 'Offline - Changes will sync when online';
    }

    if (syncStatus.status === 'syncing') {
      return `Syncing... ${syncStatus.progress}%`;
    }

    if (syncStats.pending > 0) {
      return `${syncStats.pending} pending changes`;
    }

    if (syncStats.failed > 0) {
      return `${syncStats.failed} failed syncs`;
    }

    return 'All changes synced';
  };

  const badgeCount = syncStats.pending + syncStats.failed;
  const popperOpen = Boolean(anchorEl);

  return (
    <>
      {/* Compact mode - just icon */}
      {compact ? (
        <Tooltip title={getTooltipText()}>
          <Box>
            <IconButton
              onClick={handleClick}
              disabled={syncStatus.status === 'syncing'}
              size="small"
            >
              <Badge badgeContent={badgeCount} color="error">
                {getStatusIcon()}
              </Badge>
            </IconButton>
          </Box>
        </Tooltip>
      ) : (
        /* Full mode - chip with status */
        <Chip
          icon={isOnline ? <WifiIcon /> : <WifiOffIcon />}
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2">
                {isOnline ? 'Online' : 'Offline'}
              </Typography>
              {badgeCount > 0 && (
                <Badge badgeContent={badgeCount} color="error" sx={{ ml: 1 }}>
                  <Box />
                </Badge>
              )}
            </Box>
          }
          onClick={handleClick}
          color={isOnline ? 'success' : 'default'}
          variant={isOnline ? 'filled' : 'outlined'}
          sx={{ cursor: 'pointer' }}
        />
      )}

      {/* Details Popper */}
      {showDetails && (
        <Popper open={popperOpen} anchorEl={anchorEl} placement="bottom-end" style={{ zIndex: 1300 }}>
          <ClickAwayListener onClickAway={handleClose}>
            <Paper elevation={8} sx={{ width: 320, mt: 1 }}>
              <Box sx={{ p: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                  <Typography variant="h6">Sync Status</Typography>
                  <Chip
                    icon={isOnline ? <WifiIcon /> : <WifiOffIcon />}
                    label={isOnline ? 'Online' : 'Offline'}
                    size="small"
                    color={isOnline ? 'success' : 'default'}
                  />
                </Box>

                <Divider sx={{ mb: 2 }} />

                <List dense>
                  <ListItem>
                    <ListItemIcon>
                      <PendingIcon color="warning" />
                    </ListItemIcon>
                    <ListItemText
                      primary="Pending Sync"
                      secondary={`${syncStats.pending} items`}
                    />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <CheckCircleIcon color="success" />
                    </ListItemIcon>
                    <ListItemText
                      primary="Completed"
                      secondary={`${syncStats.completed} items`}
                    />
                  </ListItem>
                  <ListItem>
                    <ListItemIcon>
                      <ErrorIcon color="error" />
                    </ListItemIcon>
                    <ListItemText
                      primary="Failed"
                      secondary={`${syncStats.failed} items`}
                    />
                  </ListItem>
                </List>

                {lastSyncTime && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, mb: 2 }}>
                    Last synced: {format(lastSyncTime, 'PPpp')}
                  </Typography>
                )}

                <Button
                  fullWidth
                  variant="contained"
                  startIcon={<SyncIcon />}
                  onClick={() => {
                    handleClose();
                    handleSync();
                  }}
                  disabled={!isOnline || syncStatus.status === 'syncing'}
                >
                  {syncStatus.status === 'syncing' ? 'Syncing...' : 'Sync Now'}
                </Button>
              </Box>
            </Paper>
          </ClickAwayListener>
        </Popper>
      )}

      {/* Sync Progress Bar */}
      {syncStatus.status === 'syncing' && (
        <Box sx={{ width: '100%', position: 'fixed', top: 0, left: 0, zIndex: 9999 }}>
          <LinearProgress variant="determinate" value={syncStatus.progress} />
          <Box
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              height: 4,
            }}
          >
            <Typography
              variant="caption"
              sx={{
                bgcolor: 'background.paper',
                px: 1,
                borderRadius: 1,
                fontSize: '0.65rem',
              }}
            >
              Syncing {syncStatus.progress}%
            </Typography>
          </Box>
        </Box>
      )}

      {/* Snackbar Notifications */}
      <Snackbar
        open={snackbarOpen}
        autoHideDuration={6000}
        onClose={handleSnackbarClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={handleSnackbarClose}
          severity={snackbarSeverity}
          variant="filled"
          sx={{ width: '100%' }}
        >
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </>
  );
}
