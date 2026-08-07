'use client';

/**
 * Offline Status Indicator Component
 * Shows online/offline status and pending sync count
 * 
 * Requirements: 8.10
 */

import { useState, useEffect } from 'react';
import {
  Box,
  Chip,
  IconButton,
  Tooltip,
  Badge,
  CircularProgress
} from '@mui/material';
import {
  CloudOff as OfflineIcon,
  Cloud as OnlineIcon,
  Sync as SyncIcon,
  CloudDone as SyncedIcon
} from '@mui/icons-material';
import { offlinePOSService, OfflineStatus } from '@/lib/services/offline-pos';

export default function OfflineStatusIndicator() {
  const [status, setStatus] = useState<OfflineStatus>(offlinePOSService.getOfflineStatus());
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    // Update status periodically
    const interval = setInterval(() => {
      setStatus(offlinePOSService.getOfflineStatus());
    }, 5000);

    // Listen for online/offline events
    const handleOnlineChange = (online: boolean) => {
      setStatus(offlinePOSService.getOfflineStatus());
    };

    offlinePOSService.addOnlineListener(handleOnlineChange);

    return () => {
      clearInterval(interval);
      offlinePOSService.removeOnlineListener(handleOnlineChange);
    };
  }, []);

  const handleSync = async () => {
    if (syncing || !status.isOnline) return;

    setSyncing(true);
    try {
      await offlinePOSService.syncPendingTransactions();
      setStatus(offlinePOSService.getOfflineStatus());
    } catch (error) {
      console.error('Sync failed:', error);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      {/* Online/Offline Status */}
      <Chip
        icon={status.isOnline ? <OnlineIcon /> : <OfflineIcon />}
        label={status.isOnline ? 'Online' : 'Offline'}
        color={status.isOnline ? 'success' : 'warning'}
        size="small"
      />

      {/* Pending Transactions */}
      {status.pendingTransactions > 0 && (
        <Tooltip title={`${status.pendingTransactions} transactions pending sync`}>
          <Badge badgeContent={status.pendingTransactions} color="error">
            <IconButton
              size="small"
              onClick={handleSync}
              disabled={!status.isOnline || syncing}
            >
              {syncing ? (
                <CircularProgress size={20} />
              ) : status.pendingTransactions > 0 ? (
                <SyncIcon />
              ) : (
                <SyncedIcon />
              )}
            </IconButton>
          </Badge>
        </Tooltip>
      )}

      {/* Last Sync Time */}
      {status.lastSyncTime && (
        <Tooltip title={`Last synced: ${status.lastSyncTime.toLocaleString()}`}>
          <Chip
            label={`Synced ${getTimeAgo(status.lastSyncTime)}`}
            size="small"
            variant="outlined"
          />
        </Tooltip>
      )}
    </Box>
  );
}

function getTimeAgo(date: Date): string {
  const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}
