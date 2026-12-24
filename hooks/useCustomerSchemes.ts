'use client';
/**
 * The trade offers one customer can get on the seller's bills (invoices and POS), with
 * the offer arithmetic for a given set of lines.
 *
 * `customerId`: a customer, `null` for a walk-in (offers for everyone), `undefined` to
 * switch offers off. Offers are cached per seller and customer in memory and in
 * localStorage so the POS can apply them offline; a failed refresh keeps the last copy.
 * The seller can decline an offer for this bill.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchCustomerSchemes } from '@/lib/repositories/schemes';
import { evaluateSchemes, type BillLine, type SchemeDef, type SchemeResult } from '@/lib/services/schemes/evaluate';

const TTL_MS = 60_000;
const memory = new Map<string, { at: number; rows: SchemeDef[] }>();
const storageKey = (key: string) => `erp-schemes:${key}`;

export function invalidateCustomerSchemes() {
  memory.clear();
}

async function loadSchemes(sellerId: string, customerId: string | null): Promise<SchemeDef[]> {
  const key = `${sellerId}:${customerId ?? 'walk-in'}`;
  const hit = memory.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.rows;
  try {
    const rows = await fetchCustomerSchemes(sellerId, customerId);
    memory.set(key, { at: Date.now(), rows });
    try { window.localStorage.setItem(storageKey(key), JSON.stringify(rows)); } catch { /* storage full */ }
    return rows;
  } catch (e) {
    if (hit) return hit.rows;
    try {
      const raw = window.localStorage.getItem(storageKey(key));
      if (raw) return JSON.parse(raw) as SchemeDef[];
    } catch { /* unreadable copy */ }
    throw e;
  }
}

export function useCustomerSchemes(sellerId: string, customerId: string | null | undefined) {
  const enabled = !!sellerId && customerId !== undefined;
  const [schemes, setSchemes] = useState<SchemeDef[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState<Set<string>>(new Set());

  useEffect(() => {
    setDeclined(new Set());
    if (!enabled) { setSchemes([]); return; }
    let cancelled = false;
    loadSchemes(sellerId, customerId ?? null)
      .then((r) => { if (!cancelled) { setSchemes(r); setError(null); } })
      .catch((e) => { if (!cancelled) { setSchemes([]); setError(e?.message || 'Could not load offers'); } });
    return () => { cancelled = true; };
  }, [enabled, sellerId, customerId]);

  const toggle = useCallback((schemeId: string) => {
    setDeclined((d) => {
      const next = new Set(d);
      if (next.has(schemeId)) next.delete(schemeId); else next.add(schemeId);
      return next;
    });
  }, []);

  const evaluate = useCallback(
    (lines: BillLine[], catalogue: (productId: string) => number): SchemeResult =>
      evaluateSchemes(lines, enabled ? schemes : [], catalogue, { declined }),
    [schemes, enabled, declined]
  );

  /** Drop a used-up offer after the server refused it (SCHEME_CAP_REACHED). */
  const refresh = useCallback(() => {
    memory.clear();
    if (!enabled) return;
    loadSchemes(sellerId, customerId ?? null).then(setSchemes).catch(() => undefined);
  }, [enabled, sellerId, customerId]);

  const declinedList = useMemo(() => schemes.filter((s) => declined.has(s.id)), [schemes, declined]);

  return { schemes, error, evaluate, toggle, declined, declinedList, refresh, enabled };
}

/** Friendly text for the server's offer refusals. */
export function schemeErrorMessage(message: string): string | null {
  if (/SCHEME_CAP_REACHED/.test(message)) return message.replace(/^.*SCHEME_CAP_REACHED:\s*/, 'Offer limit reached: ') + '. Remove the offer or try without it.';
  if (/SCHEME_NOT_ACTIVE/.test(message)) return message.replace(/^.*SCHEME_NOT_ACTIVE:\s*/, '') + '. Reload the page to see current offers.';
  if (/SCHEME_NOT_FOR_CUSTOMER/.test(message)) return message.replace(/^.*SCHEME_NOT_FOR_CUSTOMER:\s*/, '') + '.';
  return null;
}
