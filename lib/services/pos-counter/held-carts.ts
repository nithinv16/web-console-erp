/**
 * Held bills (F12.1): park a cart to serve the next customer, resume it later.
 *
 * A held cart is a list of products and quantities with the customer it was for. It is
 * not a sale: nothing is sent to the server, no number is used, no stock moves and no
 * payment is kept (the amount received is never stored, so payments cannot cross between
 * customers). Lists are isolated per seller, register and cashier.
 *
 * Resuming rebuilds the cart through the normal add path, so current prices, offers and
 * stock apply again (see lib/services/pos-counter/repeat.ts for the comparison shown when
 * anything changed).
 */
import { CounterScope, KeyValueStore, browserStore, localId, readJson, scopeKey, writeJson } from './local-store';

export const MAX_HELD_CARTS = 20;

export interface HeldLine {
  productId: string;
  productName: string;
  quantity: number;
  /** The rate on screen when held, to show what changed on resume. */
  rate: number;
  unit?: string | null;
}

export interface HeldCustomer {
  id: string;
  business_name?: string | null;
  phone_number?: string | null;
  gst_number?: string | null;
  state_code?: string | null;
}

export interface HeldCart {
  id: string;
  heldAt: string;
  label: string;
  customer: HeldCustomer | null;
  priceMode: 'auto' | 'inclusive' | 'exclusive';
  /** Bill the cart repeats, if it started as "repeat a bill". */
  repeatOf?: string | null;
  lines: HeldLine[];
  total: number;
}

export interface HoldInput {
  label?: string | null;
  customer: HeldCustomer | null;
  priceMode: HeldCart['priceMode'];
  repeatOf?: string | null;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    rate: number;
    unit?: string | null;
    schemeRole?: string | null;
  }>;
  total: number;
}

const key = (scope: CounterScope) => scopeKey('held', scope);

function valid(row: any): row is HeldCart {
  return row && typeof row.id === 'string' && Array.isArray(row.lines);
}

export function listHeldCarts(scope: CounterScope, store: KeyValueStore | null = browserStore()): HeldCart[] {
  const rows = readJson<unknown[]>(key(scope), [], store);
  return (Array.isArray(rows) ? rows : []).filter(valid).sort((a, b) => a.heldAt.localeCompare(b.heldAt));
}

/**
 * Hold a cart. Free offer lines are dropped: the offer is worked out again on resume.
 * Lines of the same product are merged.
 */
export function holdCart(scope: CounterScope, input: HoldInput, store: KeyValueStore | null = browserStore(), now = new Date()): HeldCart {
  const merged = new Map<string, HeldLine>();
  for (const item of input.items) {
    if (item.schemeRole === 'reward') continue;
    const qty = Number(item.quantity);
    if (!item.productId || !(qty > 0)) continue;
    const prev = merged.get(item.productId);
    if (prev) prev.quantity = Math.round((prev.quantity + qty) * 1000) / 1000;
    else merged.set(item.productId, { productId: item.productId, productName: item.productName, quantity: qty, rate: Number(item.rate) || 0, unit: item.unit ?? null });
  }
  if (merged.size === 0) throw new Error('There is nothing to hold');
  const existing = listHeldCarts(scope, store);
  if (existing.length >= MAX_HELD_CARTS) {
    throw new Error(`${MAX_HELD_CARTS} bills are already on hold. Resume or discard one first.`);
  }
  const label = String(input.label ?? '').trim().slice(0, 40)
    || input.customer?.business_name?.toString().trim()
    || `Walk-in ${now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
  const held: HeldCart = {
    id: localId('hold'),
    heldAt: now.toISOString(),
    label,
    customer: input.customer ? { ...input.customer } : null,
    priceMode: input.priceMode,
    repeatOf: input.repeatOf ?? null,
    lines: Array.from(merged.values()),
    total: Math.round(Number(input.total || 0) * 100) / 100,
  };
  if (!writeJson(key(scope), [...existing, held], store)) {
    throw new Error('Could not save the held bill on this device (storage is full or disabled)');
  }
  return held;
}

/** Remove and return a held cart, for resuming. Null when it is gone (resumed elsewhere in another tab). */
export function takeHeldCart(scope: CounterScope, id: string, store: KeyValueStore | null = browserStore()): HeldCart | null {
  const rows = listHeldCarts(scope, store);
  const found = rows.find((r) => r.id === id) ?? null;
  if (!found) return null;
  writeJson(key(scope), rows.filter((r) => r.id !== id), store);
  return found;
}

/** Put a taken cart back unchanged (resume failed before anything was rebuilt). */
export function restoreHeldCart(scope: CounterScope, held: HeldCart, store: KeyValueStore | null = browserStore()): void {
  const rows = listHeldCarts(scope, store).filter((r) => r.id !== held.id);
  writeJson(key(scope), [...rows, held], store);
}

export function discardHeldCart(scope: CounterScope, id: string, store: KeyValueStore | null = browserStore()): void {
  writeJson(key(scope), listHeldCarts(scope, store).filter((r) => r.id !== id), store);
}
