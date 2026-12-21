/**
 * Notifications repository — the ONE way the app reads and writes the notification feed.
 *
 * Everything is seller-scoped: the tenant is seller_id = auth.uid(), matching every
 * other ERP table (products, invoices, sales_orders). This replaces the phantom
 * company_id path in lib/services/notification.ts, which queried tables, columns and
 * RPCs that do not exist in the deployed database.
 *
 * Reads go straight to the `notifications` table (RLS already restricts to the caller's
 * rows). Writes and read-state changes go through the SECURITY DEFINER commands in
 * 20260916000015 (erp_notify / erp_mark_notification_read /
 * erp_mark_all_notifications_read / erp_unread_notification_count), so the same tenancy
 * and idempotency rules apply whether the caller is the app or another server command.
 *
 * Conventions mirror lib/repositories/products-repository.ts: createClient() per call,
 * a DatabaseError that preserves the Postgres code, and seller_id on every row.
 */

import { createClient } from '@/lib/supabase';

export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface NotificationRow {
  id: string;
  seller_id: string;
  user_id?: string | null;
  type: string;
  category?: string | null;
  priority: NotificationPriority;
  title: string;
  message: string;
  data?: Record<string, any> | null;
  reference_type?: string | null;
  reference_id?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
  [key: string]: any;
}

export interface CreateNotificationInput {
  seller_id: string;
  title: string;
  message: string;
  type?: string;
  priority?: NotificationPriority;
  category?: string | null;
  reference_type?: string | null;
  reference_id?: string | null;
  data?: Record<string, any> | null;
  /** Optional target user, when distinct from the seller account. */
  user_id?: string | null;
  /** Supply to make the create idempotent across retries/replays. */
  request_id?: string | null;
}

export interface FetchOptions {
  unreadOnly?: boolean;
  category?: string;
  limit?: number;
  offset?: number;
}

/**
 * A rejection from Postgres, preserving the fields callers branch on. Supabase returns
 * errors as plain objects rather than throwing, so flattening to `new Error(message)`
 * would lose the code.
 */
export class NotificationError extends Error {
  code?: string;
  details?: string;
  hint?: string;

  constructor(error: any) {
    super(error?.message || 'Notification request failed');
    this.name = 'NotificationError';
    this.code = error?.code;
    this.details = error?.details;
    this.hint = error?.hint;
  }
}

/**
 * The generated Database types do not describe the deployed `notifications` table, so
 * the typed client resolves its row type to `never`. Address it through an untyped
 * handle, the same way products-repository does for `products`.
 */
function table(): any {
  return (createClient() as any).from('notifications');
}

/* ------------------------------------------------------------------ *
 * Reads
 * ------------------------------------------------------------------ */

/**
 * Rows addressed to the seller: seller_id is the seller AND user_id is empty or the
 * seller. The retailer app writes buyer-facing notices ("Your order was confirmed by
 * the seller") with user_id = buyer; seller_id then defaults to auth.uid(), i.e. the
 * seller who acted, so `seller_id = me` alone shows the seller their buyers' messages.
 */
function addressedTo(query: any, sellerId: string): any {
  return query.eq('seller_id', sellerId).or(`user_id.is.null,user_id.eq.${sellerId}`);
}

/** This seller's notifications, newest first. */
export async function fetchNotificationsOnline(
  sellerId: string,
  options: FetchOptions = {}
): Promise<NotificationRow[]> {
  let query = addressedTo(table().select('*'), sellerId).order('created_at', {
    ascending: false,
  });

  if (options.unreadOnly) query = query.eq('is_read', false);
  if (options.category) query = query.eq('category', options.category);
  if (options.limit) query = query.limit(options.limit);
  if (options.offset) {
    query = query.range(options.offset, options.offset + (options.limit || 50) - 1);
  }

  const { data, error } = await query;
  if (error) throw new NotificationError(error);
  return (data || []) as NotificationRow[];
}

/** Unread count for the header bell badge. */
export async function getUnreadCount(sellerId: string): Promise<number> {
  const supabase = createClient();
  // head + exact count avoids transferring rows just to count them.
  const { count, error } = await addressedTo(
    (supabase as any).from('notifications').select('id', { count: 'exact', head: true }),
    sellerId
  ).eq('is_read', false);

  if (error) throw new NotificationError(error);
  return count || 0;
}

/* ------------------------------------------------------------------ *
 * Writes (through the SECURITY DEFINER commands)
 * ------------------------------------------------------------------ */

/** Create a notification. Idempotent when request_id is supplied. */
export async function createNotification(
  input: CreateNotificationInput
): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('erp_notify', {
    p_seller_id: input.seller_id,
    p_title: input.title,
    p_message: input.message,
    p_type: input.type ?? 'system',
    p_priority: input.priority ?? 'normal',
    p_category: input.category ?? null,
    p_reference_type: input.reference_type ?? null,
    p_reference_id: input.reference_id ?? null,
    p_data: input.data ?? {},
    p_user_id: input.user_id ?? null,
    p_request_id: input.request_id ?? null,
  });

  if (error) throw new NotificationError(error);
  return (data as any)?.notification_id as string;
}

/** Mark a single notification read. */
export async function markAsRead(id: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc('erp_mark_notification_read', { p_id: id });
  if (error) throw new NotificationError(error);
}

/**
 * Mark every unread notification addressed to the seller read; returns how many were
 * flipped.
 *
 * Not erp_mark_all_notifications_read: that RPC flips every row with seller_id = the
 * seller, which includes the buyer-facing notices the retailer app writes (see
 * addressedTo), and would mark them read on the buyer's phone. Until the RPC is scoped
 * (supabase/migrations/20261203000000_notifications_addressed_to_seller.sql), mark the
 * addressed rows one by one.
 */
export async function markAllAsRead(sellerId: string): Promise<number> {
  const { data, error } = await addressedTo(table().select('id'), sellerId)
    .eq('is_read', false)
    .limit(500);
  if (error) throw new NotificationError(error);
  const ids = ((data || []) as { id: string }[]).map((r) => r.id);
  for (const id of ids) await markAsRead(id);
  return ids.length;
}

/**
 * Delete a notification. RLS restricts the delete to the caller's own rows, so no
 * extra ownership check is needed here.
 */
export async function deleteNotification(id: string): Promise<void> {
  const { error } = await table().delete().eq('id', id);
  if (error) throw new NotificationError(error);
}
