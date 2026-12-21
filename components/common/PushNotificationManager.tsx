'use client';

/**
 * Push Notification Manager Component
 * 
 * Provides UI for managing push notification subscriptions
 * Allows users to enable/disable push notifications
 * 
 * Requirements: 13.7
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  Switch,
  FormControlLabel,
  Alert,
  CircularProgress,
  Chip,
  Stack,
} from '@mui/material';
import {
  Notifications as NotificationsIcon,
  NotificationsOff as NotificationsOffIcon,
  NotificationsActive as NotificationsActiveIcon,
} from '@mui/icons-material';
import { pushNotificationService } from '@/lib/services/push-notification';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import toast from 'react-hot-toast';

export default function PushNotificationManager() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [isSupported, setIsSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkSupport();
    checkPermission();
    checkSubscription();
  }, [user]);

  const checkSupport = () => {
    const supported = pushNotificationService.isSupported();
    setIsSupported(supported);
    if (!supported) {
      setError('Push notifications are not supported in this browser');
    }
  };

  const checkPermission = () => {
    const perm = pushNotificationService.getPermissionStatus();
    setPermission(perm);
  };

  const checkSubscription = async () => {
    if (!user?.id || !sellerId) return;

    try {
      const subscribed = await pushNotificationService.isSubscribed(
        user.id,
        sellerId
      );
      setIsSubscribed(subscribed);
    } catch (error) {
      console.error('Failed to check subscription:', error);
    }
  };

  const handleToggleSubscription = async () => {
    if (!user?.id || !sellerId) {
      toast.error('User not authenticated');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (isSubscribed) {
        // Unsubscribe
        await pushNotificationService.unsubscribe(user.id, sellerId);
        setIsSubscribed(false);
        toast.success('Push notifications disabled');
      } else {
        // Subscribe
        await pushNotificationService.subscribe(user.id, sellerId);
        setIsSubscribed(true);
        toast.success('Push notifications enabled');
        
        // Register default handlers
        pushNotificationService.registerDefaultHandlers();
      }
      
      checkPermission();
    } catch (error: any) {
      console.error('Failed to toggle subscription:', error);
      setError(error.message || 'Failed to update push notification settings');
      toast.error(error.message || 'Failed to update push notification settings');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestPermission = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const perm = await pushNotificationService.requestPermission();
      setPermission(perm);
      
      if (perm === 'granted') {
        toast.success('Notification permission granted');
        // Automatically subscribe after permission granted
        if (user?.id && sellerId) {
          await pushNotificationService.subscribe(user.id, sellerId);
          setIsSubscribed(true);
          pushNotificationService.registerDefaultHandlers();
        }
      } else {
        setError('Notification permission denied');
        toast.error('Notification permission denied');
      }
    } catch (error: any) {
      console.error('Failed to request permission:', error);
      setError(error.message || 'Failed to request notification permission');
      toast.error(error.message || 'Failed to request notification permission');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestNotification = async () => {
    setIsLoading(true);
    
    try {
      await pushNotificationService.sendTestNotification();
      toast.success('Test notification sent');
    } catch (error: any) {
      console.error('Failed to send test notification:', error);
      toast.error(error.message || 'Failed to send test notification');
    } finally {
      setIsLoading(false);
    }
  };

  const getPermissionChip = () => {
    switch (permission) {
      case 'granted':
        return <Chip label="Granted" color="success" size="small" />;
      case 'denied':
        return <Chip label="Denied" color="error" size="small" />;
      default:
        return <Chip label="Not Set" color="default" size="small" />;
    }
  };

  if (!isSupported) {
    return (
      <Card>
        <CardContent>
          <Alert severity="warning">
            Push notifications are not supported in this browser. Please use a modern browser like Chrome, Firefox, or Edge.
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <Stack spacing={3}>
          {/* Header */}
          <Box display="flex" alignItems="center" gap={2}>
            {isSubscribed ? (
              <NotificationsActiveIcon color="primary" />
            ) : (
              <NotificationsOffIcon color="disabled" />
            )}
            <Box flex={1}>
              <Typography variant="h6">Push Notifications</Typography>
              <Typography variant="body2" color="text.secondary">
                Receive real-time notifications on this device
              </Typography>
            </Box>
            {getPermissionChip()}
          </Box>

          {/* Error Alert */}
          {error && (
            <Alert severity="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          {/* Permission Request */}
          {permission === 'default' && (
            <Alert severity="info">
              <Typography variant="body2" gutterBottom>
                To receive push notifications, you need to grant permission.
              </Typography>
              <Button
                variant="contained"
                size="small"
                onClick={handleRequestPermission}
                disabled={isLoading}
                startIcon={isLoading ? <CircularProgress size={16} /> : <NotificationsIcon />}
                sx={{ mt: 1 }}
              >
                Grant Permission
              </Button>
            </Alert>
          )}

          {/* Permission Denied */}
          {permission === 'denied' && (
            <Alert severity="warning">
              <Typography variant="body2">
                Notification permission has been denied. To enable push notifications, you need to:
              </Typography>
              <ol style={{ marginTop: 8, marginBottom: 0, paddingLeft: 20 }}>
                <li>Click the lock icon in your browser&apos;s address bar</li>
                <li>Find &quot;Notifications&quot; in the permissions list</li>
                <li>Change it to &quot;Allow&quot;</li>
                <li>Refresh this page</li>
              </ol>
            </Alert>
          )}

          {/* Subscription Toggle */}
          {permission === 'granted' && (
            <Box>
              <FormControlLabel
                control={
                  <Switch
                    checked={isSubscribed}
                    onChange={handleToggleSubscription}
                    disabled={isLoading}
                  />
                }
                label={
                  <Box>
                    <Typography variant="body1">
                      {isSubscribed ? 'Push notifications enabled' : 'Push notifications disabled'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {isSubscribed
                        ? 'You will receive push notifications on this device'
                        : 'Enable to receive push notifications on this device'}
                    </Typography>
                  </Box>
                }
              />
            </Box>
          )}

          {/* Test Notification */}
          {permission === 'granted' && isSubscribed && (
            <Box>
              <Button
                variant="outlined"
                onClick={handleTestNotification}
                disabled={isLoading}
                startIcon={isLoading ? <CircularProgress size={16} /> : <NotificationsIcon />}
              >
                Send Test Notification
              </Button>
            </Box>
          )}

          {/* Info */}
          <Alert severity="info">
            <Typography variant="body2">
              <strong>Note:</strong> Push notifications work even when the app is closed. You can manage notification preferences in your browser settings.
            </Typography>
          </Alert>
        </Stack>
      </CardContent>
    </Card>
  );
}

