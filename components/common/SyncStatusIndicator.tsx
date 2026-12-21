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
import {
  offlineSync,
  SyncStatus,
  SyncStats,
  InvoiceNumberMismatch,
  describeQueuedAction,
  listDeadLetterItems,
  retryDeadLetterItem,
  discardDeadLetterItem,
} from '@/lib/services/offline-sync';
import type { SyncQueueItem } from '@/lib/services/offline-storage';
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
    deadLetter: 0,
    total: 0,
  });
  const [deadLetters, setDeadLetters] = useState<SyncQueueItem[]>([]);
  const [mismatches, setMismatches] = useState<InvoiceNumberMismatch[]>([]);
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
        const synced = status.synced || 0;
        const failed = status.failed || 0;

        // Only speak up when something actually moved. A sync against an empty queue also
        // reports 'completed', so announcing every one meant a "0 synced, 0 failed" toast
        // each time the periodic timer fired.
        if (status.status === 'completed' && synced + failed > 0) {
          showSnackbarMessage(
            failed > 0
              ? `Uploaded ${synced} change${synced === 1 ? '' : 's'}, ${failed} failed`
              : `Uploaded ${synced} change${synced === 1 ? '' : 's'}`,
            failed > 0 ? 'info' : 'success'
          );
        } else if (status.status === 'error' && !(status.deadLettered && status.deadLettered >= failed)) {
          // When every failure was a permanent rejection the dead-letter toast has already
          // said so; "will retry" would be false.
          showSnackbarMessage('Could not upload your changes. Will retry.', 'error');
        }
      }
    });

    // A permanent rejection is never retried automatically, so the user must hear about
    // it: the bill they printed is not on the server.
    const unsubscribeDeadLetter = offlineSync.onDeadLetter(({ label, reason }) => {
      showSnackbarMessage(`${label} could not be synced: ${reason}`, 'error');
      loadSyncStats();
    });

    const unsubscribeMismatch = offlineSync.onInvoiceNumberMismatch((entry) => {
      showSnackbarMessage(
        `Bill printed as ${entry.printedAs} was recorded as ${entry.recordedAs}`,
        'info'
      );
      loadSyncStats();
    });

    // Load initial stats
    loadSyncStats();

    // Setup auto-sync interval. Not gated on the `isOnline` state: the interval body
    // already checks connectivity when it fires, and gating it here meant this effect had
    // to depend on `isOnline`, tearing down and re-registering both subscriptions and the
    // timer on every connectivity change.
    let intervalId: NodeJS.Timeout | null = null;
    if (autoSync) {
      intervalId = setInterval(() => {
        if (pwaService.isOnline() && !offlineSync.isSyncInProgress()) {
          handleSync();
        }
      }, syncInterval);
    }

    return () => {
      unsubscribeOnline();
      unsubscribeSync();
      unsubscribeDeadLetter();
      unsubscribeMismatch();
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, [autoSync, syncInterval, showSnackbar]);

  const loadSyncStats = async () => {
    try {
      const [stats, dead, numberMismatches] = await Promise.all([
        offlineSync.getSyncStats(),
        listDeadLetterItems(),
        offlineSync.getInvoiceNumberMismatches(),
      ]);
      setSyncStats(stats);
      setDeadLetters(dead);
      setMismatches(numberMismatches);
    } catch (error) {
      console.error('[SyncStatus] Could not read the sync queue:', error);
    }
  };

  const handleRetryDeadLetter = async (id: string) => {
    try {
      await retryDeadLetterItem(id);
    } catch (error) {
      console.error('[SyncStatus] Retry failed:', error);
    } finally {
      await loadSyncStats();
    }
  };

  const handleDiscardDeadLetter = async (item: SyncQueueItem) => {
    const label = describeQueuedAction(item.action);
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`Discard ${label}? It will never reach the server.`)
    ) {
      return;
    }
    await discardDeadLetterItem(item.id);
    await loadSyncStats();
  };

  const handleDismissMismatch = async (localId: string) => {
    await offlineSync.dismissInvoiceNumberMismatch(localId);
    await loadSyncStats();
  };

  /**
   * `manual` marks a sync the user asked for. The two advisory messages below are only
   * worth showing in that case: when the reconnect handler or the periodic timer runs into
   * the same conditions, the right behaviour is to say nothing and try again later.
   */
  const handleSync = async ({ manual = false }: { manual?: boolean } = {}) => {
    // Ask the service for the current status rather than reading the `isOnline` state.
    // This runs from the onOnlineStatusChange callback, which closes over the value from
    // the render that registered it — on reconnect that captured value is still false, so
    // the first attempt bailed out here and the queue only drained on a later retry.
    if (!pwaService.isOnline()) {
      if (manual) showSnackbarMessage('Cannot sync while offline', 'error');
      return;
    }

    if (offlineSync.isSyncInProgress()) {
      if (manual) showSnackbarMessage('Sync already in progress', 'info');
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
      handleSync({ manual: true });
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

    if (syncStats.deadLetter > 0) {
      return <SyncProblemIcon color="error" />;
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

    if (syncStats.deadLetter > 0) {
      return `${syncStats.deadLetter} change${syncStats.deadLetter === 1 ? '' : 's'} rejected by the server - click to review`;
    }

    if (syncStats.pending > 0) {
      return `${syncStats.pending} pending changes`;
    }

    if (syncStats.failed > 0) {
      return `${syncStats.failed} failed syncs`;
    }

    return 'All changes synced';
  };

  const badgeCount = syncStats.pending + syncStats.failed + syncStats.deadLetter;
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
            <Paper elevation={8} sx={{ width: 360, mt: 1, maxHeight: '70vh', overflowY: 'auto' }}>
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
                      primary="Failed (will retry)"
                      secondary={`${syncStats.failed} items`}
                    />
                  </ListItem>
                </List>

                {deadLetters.length > 0 && (
                  <Box sx={{ mt: 1 }}>
                    <Typography variant="subtitle2" color="error">
                      Rejected by the server ({deadLetters.length})
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      These will not be retried automatically. Fix the cause, then retry, or
                      discard.
                    </Typography>
                    <List dense>
                      {deadLetters.map((item) => (
                        <ListItem key={item.id} alignItems="flex-start" sx={{ flexDirection: 'column', alignItems: 'stretch' }}>
                          <ListItemText
                            primary={describeQueuedAction(item.action)}
                            secondary={`${item.error || 'Rejected'}${item.errorCode ? ` (${item.errorCode})` : ''}`}
                          />
                          <Box sx={{ display: 'flex', gap: 1 }}>
                            <Button
                              size="small"
                              onClick={() => handleRetryDeadLetter(item.id)}
                              disabled={!isOnline || syncStatus.status === 'syncing'}
                            >
                              Retry
                            </Button>
                            <Button size="small" color="error" onClick={() => handleDiscardDeadLetter(item)}>
                              Discard
                            </Button>
                          </Box>
                        </ListItem>
                      ))}
                    </List>
                  </Box>
                )}

                {mismatches.length > 0 && (
                  <Box sx={{ mt: 1 }}>
                    <Typography variant="subtitle2">Renumbered bills</Typography>
                    <List dense>
                      {mismatches.map((m) => (
                        <ListItem
                          key={m.localId}
                          secondaryAction={
                            <Button size="small" onClick={() => handleDismissMismatch(m.localId)}>
                              OK
                            </Button>
                          }
                        >
                          <ListItemText primary={`Printed as ${m.printedAs}, recorded as ${m.recordedAs}`} />
                        </ListItem>
                      ))}
                    </List>
                  </Box>
                )}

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
                    handleSync({ manual: true });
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
