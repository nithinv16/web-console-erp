'use client';

import React, { useEffect, useState } from 'react';
import {
  Box,
  Chip,
  Snackbar,
  Alert,
  Typography,
  Slide,
  Paper,
} from '@mui/material';
import {
  WifiOff as WifiOffIcon,
  Wifi as WifiIcon,
  CloudOff as CloudOffIcon,
  CloudDone as CloudDoneIcon,
} from '@mui/icons-material';
import { pwaService } from '@/lib/services/pwa';

interface OnlineOfflineIndicatorProps {
  position?: 'top' | 'bottom';
  showNotifications?: boolean;
  persistent?: boolean; // Always show indicator
  variant?: 'chip' | 'banner';
}

export default function OnlineOfflineIndicator({
  position = 'top',
  showNotifications = true,
  persistent = false,
  variant = 'banner',
}: OnlineOfflineIndicatorProps) {
  const [isOnline, setIsOnline] = useState(true);
  const [showBanner, setShowBanner] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [snackbarSeverity, setSnackbarSeverity] = useState<'success' | 'error' | 'warning'>('success');

  useEffect(() => {
    // Initialize online status
    setIsOnline(pwaService.isOnline());

    // Subscribe to online status changes
    const unsubscribe = pwaService.onOnlineStatusChange((online) => {
      const wasOnline = isOnline;
      setIsOnline(online);

      // Show banner when status changes
      if (persistent || !online) {
        setShowBanner(true);
      } else {
        // Hide banner after 3 seconds when coming back online
        setTimeout(() => setShowBanner(false), 3000);
      }

      // Show notification
      if (showNotifications && wasOnline !== online) {
        if (online) {
          showSnackbarMessage('You are back online', 'success');
        } else {
          showSnackbarMessage('You are offline - Changes will sync when online', 'warning');
        }
      }
    });

    return unsubscribe;
  }, [isOnline, showNotifications, persistent]);

  const showSnackbarMessage = (
    message: string,
    severity: 'success' | 'error' | 'warning'
  ) => {
    setSnackbarMessage(message);
    setSnackbarSeverity(severity);
    setSnackbarOpen(true);
  };

  const handleSnackbarClose = () => {
    setSnackbarOpen(false);
  };

  // Chip variant
  if (variant === 'chip') {
    return (
      <>
        <Chip
          icon={isOnline ? <WifiIcon /> : <WifiOffIcon />}
          label={isOnline ? 'Online' : 'Offline'}
          color={isOnline ? 'success' : 'default'}
          size="small"
          variant={isOnline ? 'filled' : 'outlined'}
        />

        {showNotifications && (
          <Snackbar
            open={snackbarOpen}
            autoHideDuration={6000}
            onClose={handleSnackbarClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          >
            <Alert
              onClose={handleSnackbarClose}
              severity={snackbarSeverity}
              variant="filled"
              icon={isOnline ? <CloudDoneIcon /> : <CloudOffIcon />}
            >
              {snackbarMessage}
            </Alert>
          </Snackbar>
        )}
      </>
    );
  }

  // Banner variant
  return (
    <>
      <Slide direction="down" in={showBanner || persistent} mountOnEnter unmountOnExit>
        <Paper
          elevation={0}
          sx={{
            position: 'fixed',
            [position]: 0,
            left: 0,
            right: 0,
            zIndex: 1400,
            bgcolor: isOnline ? 'success.main' : 'warning.main',
            color: isOnline ? 'success.contrastText' : 'warning.contrastText',
            py: 1,
            px: 2,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1,
            }}
          >
            {isOnline ? <CloudDoneIcon fontSize="small" /> : <CloudOffIcon fontSize="small" />}
            <Typography variant="body2" fontWeight="medium">
              {isOnline
                ? 'You are online - All changes will sync automatically'
                : 'You are offline - Changes will sync when connection is restored'}
            </Typography>
          </Box>
        </Paper>
      </Slide>

      {showNotifications && (
        <Snackbar
          open={snackbarOpen}
          autoHideDuration={6000}
          onClose={handleSnackbarClose}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        >
          <Alert
            onClose={handleSnackbarClose}
            severity={snackbarSeverity}
            variant="filled"
            icon={isOnline ? <CloudDoneIcon /> : <CloudOffIcon />}
          >
            {snackbarMessage}
          </Alert>
        </Snackbar>
      )}
    </>
  );
}
