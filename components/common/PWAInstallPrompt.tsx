'use client';

import { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Snackbar,
  Alert,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import GetAppIcon from '@mui/icons-material/GetApp';
import PhoneAndroidIcon from '@mui/icons-material/PhoneAndroid';
import { pwaService } from '@/lib/services/pwa';

interface PWAInstallPromptProps {
  /**
   * Show as dialog or snackbar
   */
  variant?: 'dialog' | 'snackbar';
  
  /**
   * Auto-show prompt when available
   */
  autoShow?: boolean;
  
  /**
   * Delay before showing prompt (in milliseconds)
   */
  delay?: number;
}

export default function PWAInstallPrompt({
  variant = 'snackbar',
  autoShow = true,
  delay = 3000,
}: PWAInstallPromptProps) {
  const [canInstall, setCanInstall] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  // LocalStorage key for tracking dismissal
  const DISMISS_KEY = 'pwa-install-dismissed';

  useEffect(() => {
    // Check if already installed
    setIsInstalled(pwaService.isInstalled());

    // Check if user has already dismissed the prompt
    const dismissed = localStorage.getItem(DISMISS_KEY) === 'true';
    setIsDismissed(dismissed);

    // Subscribe to install prompt availability
    const unsubscribe = pwaService.onInstallPromptChange((available) => {
      setCanInstall(available);
      
      // Only show if available, autoShow enabled, not installed, and not previously dismissed
      if (available && autoShow && !isInstalled && !dismissed) {
        // Show prompt after delay
        setTimeout(() => {
          setShowPrompt(true);
        }, delay);
      }
    });

    return unsubscribe;
  }, [autoShow, delay, isInstalled]);

  const handleInstall = async () => {
    const installed = await pwaService.showInstallPrompt();
    if (installed) {
      setShowPrompt(false);
      setIsInstalled(true);
      // Save dismissal to prevent showing again
      localStorage.setItem(DISMISS_KEY, 'true');
      setIsDismissed(true);
    }
  };

  const handleClose = () => {
    setShowPrompt(false);
    // Save dismissal to localStorage so it doesn't show again
    localStorage.setItem(DISMISS_KEY, 'true');
    setIsDismissed(true);
  };

  // Don't show if already installed, can't install, or user dismissed it
  if (isInstalled || !canInstall || isDismissed) {
    return null;
  }

  if (variant === 'dialog') {
    return (
      <Dialog
        open={showPrompt}
        onClose={handleClose}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          Install DukaaOn ERP
          <IconButton
            aria-label="close"
            onClick={handleClose}
            sx={{
              position: 'absolute',
              right: 8,
              top: 8,
            }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        
        <DialogContent>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
            <PhoneAndroidIcon sx={{ fontSize: 48, mr: 2, color: 'primary.main' }} />
            <DialogContentText>
              Install DukaaOn ERP on your device for quick access and offline capabilities.
            </DialogContentText>
          </Box>
          
          <DialogContentText variant="body2" color="text.secondary">
            Benefits of installing:
          </DialogContentText>
          <Box component="ul" sx={{ mt: 1, pl: 2 }}>
            <Box component="li" sx={{ mb: 0.5 }}>
              <DialogContentText variant="body2">
                Quick access from your home screen
              </DialogContentText>
            </Box>
            <Box component="li" sx={{ mb: 0.5 }}>
              <DialogContentText variant="body2">
                Work offline with cached data
              </DialogContentText>
            </Box>
            <Box component="li" sx={{ mb: 0.5 }}>
              <DialogContentText variant="body2">
                Faster loading times
              </DialogContentText>
            </Box>
            <Box component="li">
              <DialogContentText variant="body2">
                Native app-like experience
              </DialogContentText>
            </Box>
          </Box>
        </DialogContent>
        
        <DialogActions>
          <Button onClick={handleClose}>
            Not Now
          </Button>
          <Button
            onClick={handleInstall}
            variant="contained"
            startIcon={<GetAppIcon />}
          >
            Install
          </Button>
        </DialogActions>
      </Dialog>
    );
  }

  // Snackbar variant
  return (
    <Snackbar
      open={showPrompt}
      onClose={handleClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      autoHideDuration={null}
    >
      <Alert
        severity="info"
        variant="filled"
        action={
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <Button
              color="inherit"
              size="small"
              onClick={handleInstall}
              startIcon={<GetAppIcon />}
              sx={{ whiteSpace: 'nowrap' }}
            >
              Install
            </Button>
            <IconButton
              size="small"
              aria-label="close"
              color="inherit"
              onClick={handleClose}
              sx={{ ml: 1 }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
        }
        sx={{ width: '100%' }}
      >
        Install DukaaOn ERP for quick access and offline use
      </Alert>
    </Snackbar>
  );
}
