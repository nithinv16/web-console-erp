/**
 * Background sync wiring for the offline queue.
 *
 * THE CONSTRAINT THAT SHAPES ALL OF THIS
 *
 * The queued actions replay through the Supabase JS client, which needs the signed-in
 * session (cookies + in-memory tokens). A service worker does NOT have that session, and
 * our queue holds command invocations ({ fn, args }) rather than captured HTTP requests —
 * so a Workbox BackgroundSyncPlugin, which replays raw fetches, cannot drain it either.
 *
 * Therefore the SW never replays anything itself. Its only job is to WAKE a page, which
 * does have the session, and let that page drain. This module is the page side of that
 * arrangement plus the triggers that do not need the SW at all.
 *
 * WHAT THIS ADDS OVER THE EXISTING TRIGGERS
 *
 * Before this, a sync only fired on the `online` event and a 5-minute interval — both of
 * which require the tab to be open AND foregrounded. This adds:
 *
 *   1. visibilitychange — drain the instant the tab is brought back to the foreground,
 *      which is when a user typically returns after being away. Needs no SW.
 *   2. A registered Background Sync tag — on supporting browsers the SW receives a `sync`
 *      event even if every tab is backgrounded, and messages any live client to drain. If
 *      the browser later relaunches the SW to deliver a deferred sync, a client is woken.
 *   3. A message listener so a SW `sync`/`periodicsync` event can ask an open page to drain.
 *
 * What it honestly still cannot do: flush when EVERY tab is fully closed and the browser
 * chooses not to relaunch the SW. That needs the SW to hold credentials, which is a larger
 * change (a dedicated service token, or capturing authenticated fetches). Documented as a
 * known limit rather than pretended away.
 */

import { offlineSync } from '@/lib/services/offline-sync';
import { offlineStorage } from '@/lib/services/offline-storage';

const SYNC_TAG = 'dukaaon-drain-queue';

/** True only when something is actually queued, so we never wake for an empty drain. */
async function hasPendingWork(): Promise<boolean> {
  try {
    const queue = await offlineStorage.getSyncQueue();
    return queue.some((item) => item.status === 'pending' || item.status === 'failed');
  } catch {
    return false;
  }
}

/** Drain now, but only when online, not already running, and there is work to do. */
async function drainIfNeeded(reason: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (offlineSync.isSyncInProgress()) return;
  if (!(await hasPendingWork())) return;

  try {
    await offlineSync.sync();
  } catch (error) {
    console.warn(`[bg-sync] drain (${reason}) failed:`, error);
  }
}

/**
 * Ask the browser to fire a Background Sync when it next can — including while the tab is
 * backgrounded. Call this right after queueing an action. A no-op where unsupported, in
 * which case the visibilitychange and interval triggers still cover the foreground case.
 */
export async function requestBackgroundSync(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  try {
    const reg: any = await navigator.serviceWorker.ready;
    if (reg && 'sync' in reg) {
      await reg.sync.register(SYNC_TAG);
    }
  } catch {
    // SyncManager absent or registration refused. Foreground triggers remain.
  }
}

/**
 * Wire every foreground trigger and the SW message bridge. Idempotent — safe to call once
 * at app start. Returns a teardown function for tests.
 */
export function initBackgroundSync(): () => void {
  if (typeof window === 'undefined') return () => {};

  // 1. Foreground return. The most common real case: user switches back to the tab.
  const onVisible = () => {
    if (document.visibilityState === 'visible') void drainIfNeeded('visibilitychange');
  };
  document.addEventListener('visibilitychange', onVisible);

  // 2. Also on window focus, which fires in some browsers where visibilitychange does not
  //    (e.g. switching between windows rather than tabs).
  const onFocus = () => void drainIfNeeded('focus');
  window.addEventListener('focus', onFocus);

  // 3. The SW asks a live client to drain when it receives a `sync`/`periodicsync` event.
  //    The SW cannot drain itself (no session), so it delegates here.
  const onMessage = (event: MessageEvent) => {
    if (event.data?.type === 'DRAIN_QUEUE') void drainIfNeeded('sw-message');
  };
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', onMessage);
  }

  // 4. Register a periodic background sync where available, so the browser wakes the SW on
  //    its own schedule. Best-effort; permission may be denied and that is fine.
  void registerPeriodicSync();

  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', onFocus);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', onMessage);
    }
  };
}

/**
 * Periodic Background Sync (Chromium, installed PWA only). Lets the browser wake the SW at
 * intervals it decides, which then messages a client to drain. Silently absent elsewhere.
 */
async function registerPeriodicSync(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;

  try {
    const reg: any = await navigator.serviceWorker.ready;
    if (!reg || !('periodicSync' in reg)) return;

    const status = await (navigator as any).permissions?.query({
      name: 'periodic-background-sync',
    });
    if (status && status.state !== 'granted') return;

    await reg.periodicSync.register(SYNC_TAG, {
      // A generous floor; the browser throttles hard anyway. Twelve hours is enough to
      // catch a device that was offline overnight without asking to run constantly.
      minInterval: 12 * 60 * 60 * 1000,
    });
  } catch {
    // Unsupported or denied. Foreground triggers remain the guarantee.
  }
}
