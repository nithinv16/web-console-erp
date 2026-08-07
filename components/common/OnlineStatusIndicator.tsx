'use client';

import { useState, useEffect } from 'react';
import { Snackbar, Alert, Box, Typography } from '@mui/material';
import WifiIcon from '@mui/icons-material/Wifi';
import WifiOffIcon from '@mui/icons-material/WifiOff';
import { pwaService } from '@/lib/services/pwa';

interface OnlineStatusIndicatorProps {
  /**
   * Show persistent indicator in corner
   */
  persistent?: boolean;
  
  /**
   * Show temporary snackbar on status change
   */
  showSnackbar?: boolean;
}

export default function OnlineStatusIndicator({
  persistent = false,
  showSnackbar = true,
}: OnlineStatusIndicatorProps) {
  const [isOnline, setIsOnline] = useState(true);
  const [showOfflineSnackbar, setShowOfflineSnackbar] = useState(false);
  const [showOnlineSnackbar, setShowOnlineSnackbar] = useState(false);

  useEffect(() => {
    // Subscribe to online status changes
    const unsubscribe = pwaService.onOnlineStatusChange((online) => {
      const wasOnline = isOnline;
      setIsOnline(online);

      if (showSnackbar) {
        if (!online && wasOnline) {
          setShowOfflineSnackbar(true);
        } else if (online && !wasOnline) {
          setShowOnlineSnackbar(true);
        }
      }
    });

    return unsubscribe;
  }, [isOnline, showSnackbar]);

  const handleCloseSnackbar = () => {
    setShowOfflineSnackbar(false);
    setShowOnlineSnackbar(false);
  };

  return (
    <>
      {/* Persistent indicator */}
      {persistent && !isOnline && (
        <Box
          sx={{
            position: 'fixed',
            bottom: 16,
            right: 16,
            zIndex: 1300,
            backgroundColor: 'error.main',
            color: 'error.contrastText',
            px: 2,
            py: 1,
            borderRadius: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            boxShadow: 3,
          }}
        >
          <WifiOffIcon fontSize="small" />
          <Typography variant="body2">
            Offline
          </Typography>
        </Box>
      )}

      {/* Offline snackbar */}
      <Snackbar
        open={showOfflineSnackbar}
        autoHideDuration={6000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          severity="warning"
          variant="filled"
          onClose={handleCloseSnackbar}
          icon={<WifiOffIcon />}
        >
          You are offline. Some features may not be available.
        </Alert>
      </Snackbar>

      {/* Online snackbar */}
      <Snackbar
        open={showOnlineSnackbar}
        autoHideDuration={3000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          severity="success"
          variant="filled"
          onClose={handleCloseSnackbar}
          icon={<WifiIcon />}
        >
          You are back online!
        </Alert>
      </Snackbar>
    </>
  );
}
