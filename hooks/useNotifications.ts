'use client';

/**
 * useNotifications — seller-scoped notification feed with a live badge count.
 *
 * Loads the seller's notifications and unread count through the notifications
 * repository (keyed on user.id = seller_id = auth.uid()), then subscribes to
 * postgres_changes on the `notifications` table so the badge and list update the moment
 * a row is inserted or its read state changes — no polling. Mirrors the realtime pattern
 * in app/wholesaler/notifications/page.tsx, but scoped by seller_id.
 *
 * The old company_id-based path never rendered anything because user.company_id is
 * essentially never populated; this keys purely on user.id.
 */

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  NotificationRow,
  fetchNotificationsOnline,
  getUnreadCount,
  markAsRead as repoMarkAsRead,
  markAllAsRead as repoMarkAllAsRead,
} from '@/lib/repositories/notifications-repository';

interface UseNotificationsResult {
  notifications: NotificationRow[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

export function useNotifications(limit = 50): UseNotificationsResult {
  const { user } = useAuth();
  const sellerId = user?.id ?? null;

  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!sellerId) return;
    setLoading(true);
    setError(null);
    try {
      const [rows, count] = await Promise.all([
        fetchNotificationsOnline(sellerId, { limit }),
        getUnreadCount(sellerId),
      ]);
      setNotifications(rows);
      setUnreadCount(count);
    } catch (err: any) {
      console.error('Error loading notifications:', err);
      setError(err?.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [sellerId, limit]);

  const markAsRead = useCallback(
    async (id: string) => {
      // Optimistic: flip locally and decrement, then persist. On failure, reload truth.
      setNotifications((prev) =>
        prev.map((n) => (n.id === id && !n.is_read ? { ...n, is_read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      try {
        await repoMarkAsRead(id);
      } catch (err) {
        console.error('Error marking notification read:', err);
        await refresh();
      }
    },
    [refresh]
  );

  const markAllAsRead = useCallback(async () => {
    if (!sellerId) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    try {
      await repoMarkAllAsRead(sellerId);
    } catch (err) {
      console.error('Error marking all notifications read:', err);
      await refresh();
    }
  }, [sellerId, refresh]);

  // Initial load.
  useEffect(() => {
    if (!sellerId) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }
    refresh();
  }, [sellerId, refresh]);

  // Live updates. Re-fetch on any insert/update to this seller's rows — cheap, and
  // keeps the list, ordering and count consistent without reconciling payloads by hand.
  useEffect(() => {
    if (!sellerId) return;
    const supabase = createClient();

    const channel = supabase
      .channel(`notifications:${sellerId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `seller_id=eq.${sellerId}`,
        },
        () => {
          refresh();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [sellerId, refresh]);

  return {
    notifications,
    unreadCount,
    loading,
    error,
    refresh,
    markAsRead,
    markAllAsRead,
  };
}
