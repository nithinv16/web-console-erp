/**
 * Small JSON lists kept in localStorage for the counter (held carts, print jobs, the pack
 * barcode cache, the open register). They live on the device only: none of them is a
 * sale, a payment or a document. A storage failure (private mode, quota) never throws
 * into the counter; reads return the fallback and writes report false.
 */

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function browserStore(): KeyValueStore | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readJson<T>(key: string, fallback: T, store: KeyValueStore | null = browserStore()): T {
  if (!store) return fallback;
  try {
    const raw = store.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown, store: KeyValueStore | null = browserStore()): boolean {
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** A short random id for device-side records. */
export function localId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/** Which seller, register (device) and cashier a device-side list belongs to. */
export interface CounterScope {
  sellerId: string;
  deviceId: string;
  cashierId: string;
}

export function scopeKey(kind: string, scope: CounterScope): string {
  return `dukaaon-pos-${kind}:v1:${scope.sellerId}:${scope.deviceId}:${scope.cashierId}`;
}
