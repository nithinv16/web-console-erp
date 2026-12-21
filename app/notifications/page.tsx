'use client';

/**
 * Notification History Page
 * 
 * Displays all notifications with filtering and search capabilities
 * Requirements: 20.7
 */

import React, { useState, useEffect } from 'react';
import {
  Container,
  Paper,
  Typography,
  Box,
  List,
  ListItem,
  ListItemText,
  ListItemButton,
  Chip,
  IconButton,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  CircularProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import {
  Search,
  FilterList,
  Delete,
  CheckCircle,
  Circle,
  Refresh,
} from '@mui/icons-material';
import { useNotifications } from '@/hooks/useNotifications';
import {
  NotificationRow,
  NotificationPriority,
  deleteNotification as repoDeleteNotification,
} from '@/lib/repositories/notifications-repository';
import { formatDistanceToNow, format } from 'date-fns';

// Repointed from the phantom company_id service to the real seller-scoped feed. The
// data, unread count and read-state actions all come from useNotifications, which is
// keyed on seller_id (= auth.uid()) and updates live via a realtime subscription. The
// old page gated on user.company_id — a field that is never populated — so it always
// rendered nothing.
export default function NotificationHistoryPage() {
  const {
    notifications,
    loading,
    refresh,
    markAsRead,
    markAllAsRead,
  } = useNotifications(100);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'unread' | 'read'>('all');
  const [filterPriority, setFilterPriority] = useState<NotificationPriority | 'all'>('all');
  const [selectedNotification, setSelectedNotification] = useState<NotificationRow | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Locally track rows the user deleted so they disappear immediately; the realtime
  // refresh will reconcile with the server.
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());

  const handleMarkAsRead = async (notificationId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    await markAsRead(notificationId);
  };

  const handleDelete = async (notificationId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setDeletedIds((prev) => new Set(prev).add(notificationId));
    try {
      await repoDeleteNotification(notificationId);
    } catch (error) {
      console.error('Error deleting notification:', error);
      // Put it back if the delete failed.
      setDeletedIds((prev) => {
        const next = new Set(prev);
        next.delete(notificationId);
        return next;
      });
    }
  };

  const handleMarkAllAsRead = async () => {
    await markAllAsRead();
  };

  const handleNotificationClick = (notification: NotificationRow) => {
    setSelectedNotification(notification);
    setDetailsOpen(true);
    if (!notification.is_read) {
      void markAsRead(notification.id);
    }
  };

  const loadNotifications = () => {
    void refresh();
  };

  const getPriorityColor = (priority: NotificationPriority): 'error' | 'warning' | 'info' | 'default' => {
    switch (priority) {
      case 'urgent':
        return 'error';
      case 'high':
        return 'warning';
      case 'normal':
        return 'info';
      default:
        return 'default';
    }
  };

  // Colour by domain type of the notification (low_stock, sales_order, payment, …).
  const getTypeColor = (type: string): 'primary' | 'secondary' | 'success' | 'warning' | 'default' => {
    switch (type) {
      case 'payment':
        return 'success';
      case 'sales_order':
        return 'primary';
      case 'low_stock':
        return 'warning';
      default:
        return 'default';
    }
  };

  const filteredNotifications = notifications.filter((notification) => {
    // Hide rows deleted locally this session.
    if (deletedIds.has(notification.id)) return false;

    // Filter by read status
    if (filterType === 'read' && !notification.is_read) return false;
    if (filterType === 'unread' && notification.is_read) return false;

    // Filter by priority
    if (filterPriority !== 'all' && notification.priority !== filterPriority) return false;

    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        notification.title.toLowerCase().includes(query) ||
        notification.message.toLowerCase().includes(query) ||
        notification.category?.toLowerCase().includes(query)
      );
    }

    return true;
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <Box sx={{ mb: 4 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Box>
            <Typography variant="h4" gutterBottom>
              Notifications
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              startIcon={<Refresh />}
              onClick={loadNotifications}
              disabled={loading}
            >
              Refresh
            </Button>
            {unreadCount > 0 && (
              <Button
                variant="contained"
                startIcon={<CheckCircle />}
                onClick={handleMarkAllAsRead}
              >
                Mark All as Read
              </Button>
            )}
          </Box>
        </Box>

        <Paper sx={{ p: 2, mb: 3 }}>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <TextField
              placeholder="Search notifications..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              size="small"
              sx={{ flex: 1, minWidth: 200 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search />
                  </InputAdornment>
                ),
              }}
            />
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>Status</InputLabel>
              <Select
                value={filterType}
                label="Status"
                onChange={(e) => setFilterType(e.target.value as any)}
              >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="unread">Unread</MenuItem>
                <MenuItem value="read">Read</MenuItem>
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel>Priority</InputLabel>
              <Select
                value={filterPriority}
                label="Priority"
                onChange={(e) => setFilterPriority(e.target.value as any)}
              >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="urgent">Urgent</MenuItem>
                <MenuItem value="high">High</MenuItem>
                <MenuItem value="normal">Normal</MenuItem>
                <MenuItem value="low">Low</MenuItem>
              </Select>
            </FormControl>
          </Box>
        </Paper>
      </Box>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : filteredNotifications.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="body1" color="text.secondary">
            No notifications found
          </Typography>
        </Paper>
      ) : (
        <Paper>
          <List sx={{ p: 0 }}>
            {filteredNotifications.map((notification, index) => (
              <React.Fragment key={notification.id}>
                {index > 0 && <Box sx={{ borderTop: 1, borderColor: 'divider' }} />}
                <ListItemButton
                  onClick={() => handleNotificationClick(notification)}
                  sx={{
                    bgcolor: notification.is_read ? 'transparent' : 'action.hover',
                    '&:hover': {
                      bgcolor: notification.is_read ? 'action.hover' : 'action.selected',
                    },
                    p: 2,
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'flex-start', width: '100%', gap: 2 }}>
                    {!notification.is_read && (
                      <Circle sx={{ fontSize: 12, color: 'primary.main', mt: 0.5 }} />
                    )}
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                        <Typography
                          variant="subtitle1"
                          sx={{
                            fontWeight: notification.is_read ? 'normal' : 'bold',
                            flex: 1,
                          }}
                        >
                          {notification.title}
                        </Typography>
                        <Chip
                          label={notification.priority}
                          size="small"
                          color={getPriorityColor(notification.priority)}
                        />
                        <Chip
                          label={notification.type}
                          size="small"
                          color={getTypeColor(notification.type)}
                          variant="outlined"
                        />
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        {notification.message}
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <Typography variant="caption" color="text.secondary">
                          {format(new Date(notification.created_at), 'PPp')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          ({formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })})
                        </Typography>
                        {notification.category && (
                          <Chip label={notification.category} size="small" variant="outlined" />
                        )}
                      </Box>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      {!notification.is_read && (
                        <IconButton
                          size="small"
                          onClick={(e) => handleMarkAsRead(notification.id, e)}
                          title="Mark as read"
                        >
                          <CheckCircle fontSize="small" />
                        </IconButton>
                      )}
                      <IconButton
                        size="small"
                        onClick={(e) => handleDelete(notification.id, e)}
                        title="Delete"
                      >
                        <Delete fontSize="small" />
                      </IconButton>
                    </Box>
                  </Box>
                </ListItemButton>
              </React.Fragment>
            ))}
          </List>
        </Paper>
      )}

      {/* Notification Details Dialog */}
      <Dialog
        open={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        {selectedNotification && (
          <>
            <DialogTitle>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {selectedNotification.title}
                <Chip
                  label={selectedNotification.priority}
                  size="small"
                  color={getPriorityColor(selectedNotification.priority)}
                />
              </Box>
            </DialogTitle>
            <DialogContent>
              <Typography variant="body1" paragraph>
                {selectedNotification.message}
              </Typography>
              <Box sx={{ mt: 2 }}>
                <Typography variant="caption" color="text.secondary" display="block">
                  Type: {selectedNotification.type}
                </Typography>
                <Typography variant="caption" color="text.secondary" display="block">
                  Category: {selectedNotification.category || 'N/A'}
                </Typography>
                <Typography variant="caption" color="text.secondary" display="block">
                  Created: {format(new Date(selectedNotification.created_at), 'PPpp')}
                </Typography>
                {selectedNotification.reference_type && (
                  <Typography variant="caption" color="text.secondary" display="block">
                    Reference: {selectedNotification.reference_type} ({selectedNotification.reference_id})
                  </Typography>
                )}
              </Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDetailsOpen(false)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Container>
  );
}
