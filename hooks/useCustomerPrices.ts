'use client';
/**
 * Price-list rates for one customer on the seller's selling screens (invoices, POS,
 * sales orders, quotations).
 *
 * `customerId`: a customer id, `null` for a walk-in / no customer (lists for everyone
 * still apply), or `undefined` to switch price lists off (purchase documents).
 *
 * The lines are cached per seller and customer (in memory and in localStorage), so the
 * POS keeps billing the right rates offline; a failed refresh keeps the last copy.
 */
import { useCallback, useEffect, useState } from 'react';
import { fetchCustomerPrices } from '@/lib/repositories/price-lists';
import { pickPrice, type PriceCandidate, type ResolvedPrice } from '@/lib/services/price-lists/resolve';

const TTL_MS = 60_000;
const memory = new Map<string, { at: number; rows: PriceCandidate[] }>();
const storageKey = (key: string) => `erp-price-lists:${key}`;

function readStored(key: string): PriceCandidate[] | null {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(storageKey(key)) : null;
    return raw ? (JSON.parse(raw) as PriceCandidate[]) : null;
  } catch {
    return null;
  }
}
function writeStored(key: string, rows: PriceCandidate[]) {
  try {
    window.localStorage.setItem(storageKey(key), JSON.stringify(rows));
  } catch {
    // Storage full or unavailable: the in-memory copy still serves this session.
  }
}

/** Forget cached rates (after publishing or editing a list). */
export function invalidateCustomerPrices() {
  memory.clear();
}

export async function loadCustomerPrices(sellerId: string, customerId: string | null): Promise<PriceCandidate[]> {
  const key = `${sellerId}:${customerId ?? 'walk-in'}`;
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.rows;
  try {
    const rows = await fetchCustomerPrices(sellerId, customerId);
    memory.set(key, { at: Date.now(), rows });
    writeStored(key, rows);
    return rows;
  } catch (e) {
    const stored = hit?.rows ?? readStored(key);
    if (stored) return stored;
    throw e;
  }
}

export function useCustomerPrices(sellerId: string, customerId: string | null | undefined) {
  const enabled = !!sellerId && customerId !== undefined;
  const [rows, setRows] = useState<PriceCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) { setRows([]); setError(null); return; }
    let cancelled = false;
    setLoading(true);
    loadCustomerPrices(sellerId, customerId ?? null)
      .then((r) => { if (!cancelled) { setRows(r); setError(null); setVersion((v) => v + 1); } })
      .catch((e) => { if (!cancelled) { setRows([]); setError(e?.message || 'Could not load price lists'); setVersion((v) => v + 1); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [enabled, sellerId, customerId]);

  const priceFor = useCallback(
    (productId: string, quantity: number, cataloguePrice: number): ResolvedPrice =>
      pickPrice(enabled ? rows : [], productId, quantity, cataloguePrice),
    [rows, enabled]
  );

  /** Changes whenever a new set of rates arrives (also when the customer changes). */
  return { priceFor, loading, error, version, enabled, hasRates: rows.length > 0 };
}
