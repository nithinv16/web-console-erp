# Offline-First: Quick Start

> **This document was rewritten.** It previously described an `offlineManager` API
> (`@/lib/services/ai/offline-manager`) that has been **deleted**. That module was a second,
> parallel offline queue with no code consumers, and keeping documentation for it meant new
> code got pointed at the wrong thing. The real offline path is described below.

## The one offline queue

All offline writes go through a single queue and drain path:

- **`lib/services/offline-storage.ts`** — IndexedDB store (`dukaaon-erp-offline`) holding the
  cached data and the `pending_actions` / `sync_queue` outbox.
- **`lib/services/offline-sync.ts`** — drains the queue. It replays two kinds of action:
  row diffs (`create`/`update`/`delete`) and, more importantly, `rpc` actions
  (`{ fn, args }`) that invoke the transactional Postgres commands. Every command is
  idempotent by `request_id` via `erp_operation_log`, so a replay never double-posts.
- **`lib/services/background-sync.ts`** + **`public/sw-custom.js`** — trigger the drain on
  reconnect, on tab refocus, and (where supported) via Background Sync when a tab is
  backgrounded. See the "Background sync limit" note at the end.

## How to make a feature work offline

Do **not** call the queue directly. Go through a repository, which writes optimistically to
IndexedDB and enqueues an `rpc` action when the write can't reach the server:

- **Invoices / POS sales** — `lib/repositories/invoices-repository.ts`
  (`createInvoice`, `createPosSale`). These call `erp_create_invoice` /
  `erp_create_pos_sale`.
- **Customers** — `lib/repositories/customers-repository.ts` (`upsertCustomer`, via
  `erp_upsert_customer`).
- **Products** — `lib/repositories/products-repository.ts`.

A new offline-capable write follows the same shape:

1. Generate a client-side `request_id` (idempotency key).
2. Try the RPC online; on a network-like failure, cache optimistically and
   `offlineStorage.addPendingAction({ type: 'rpc', entity, data: { fn, args } })`.
3. Call `requestBackgroundSync()` so a backgrounded tab still drains.

Because the server command is idempotent, replaying the queued action after a partial
success is safe.

## Reading offline

Cache-first reads live in the repositories and hooks (e.g.
`hooks/useOfflineProducts.ts`), which paint the IndexedDB copy first and reconcile against
the server when a connection is available.

## Background sync limit (known)

The service worker cannot hold the Supabase session, so it does not drain the queue
itself — it wakes an open tab to do so. If **every** tab is fully closed and the browser
does not relaunch the worker, the queue waits until the app is next opened. Draining with
no open client would require the worker to hold its own credentials (a service token or
captured authenticated requests), which is deliberately not built.
