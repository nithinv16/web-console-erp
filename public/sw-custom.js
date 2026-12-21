/* eslint-disable no-restricted-globals */
/**
 * Custom service-worker code, layered onto the next-pwa/Workbox worker via
 * `importScripts('/sw-custom.js')` (configured in next.config.js).
 *
 * ITS ONLY JOB IS TO WAKE A PAGE.
 *
 * The offline queue replays through the Supabase client, which needs the user's session.
 * This worker does not have that session, so it must NOT try to drain the queue itself —
 * it would have no way to authenticate. Instead, when the browser delivers a Background
 * Sync or Periodic Sync event, this posts a DRAIN_QUEUE message to every controlled client
 * (open tab). lib/services/background-sync.ts listens for that and does the actual drain
 * with the session it has.
 *
 * If no client is open, the message reaches nobody and the drain waits for the next time a
 * tab is opened — the documented limit. This still meaningfully improves on the previous
 * behaviour, where a backgrounded (but open) tab never synced until refocused.
 */

const DRAIN_TAG = 'dukaaon-drain-queue';

async function wakeClientsToDrain() {
  const clients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });
  for (const client of clients) {
    client.postMessage({ type: 'DRAIN_QUEUE' });
  }
}

// One-off Background Sync: registered by the page right after it queues an action.
self.addEventListener('sync', (event) => {
  if (event.tag === DRAIN_TAG) {
    event.waitUntil(wakeClientsToDrain());
  }
});

// Periodic Background Sync: the browser wakes the worker on its own schedule.
self.addEventListener('periodicsync', (event) => {
  if (event.tag === DRAIN_TAG) {
    event.waitUntil(wakeClientsToDrain());
  }
});
