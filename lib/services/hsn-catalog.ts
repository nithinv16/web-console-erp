/**
 * HSN catalogue: suggested GST codes and rates.
 *
 * Backs both halves of HSN entry on the product form:
 *   AUTOMATIC — picking a category pre-fills the HSN and rate from
 *               erp_category_hsn_defaults
 *   MANUAL    — searching the HSN master to pick a specific code, which always wins
 *
 * WHAT THIS IS NOT
 *
 * It is not lib/services/tax-calculation-engine.ts. That reads `hsn_tax_rates`, a table
 * absent from the deployed database, and its `if (error || !data)` branch at line 383
 * returns a hardcoded 18% — so it answers 18% for every code ever asked of it. This module
 * deliberately returns NULL when it does not know, because a missing rate that blocks a
 * sale is recoverable while a wrong rate on issued invoices is not.
 *
 * CACHING
 *
 * localStorage, not IndexedDB. This is ~56 rows of reference data that changes when the
 * GST Council meets, so it does not warrant a DB_VERSION bump in
 * lib/services/offline-storage.ts and the migration path that comes with one. It is cached
 * so a product can still be added correctly with no network.
 */

import { createClient } from '@/lib/supabase';

const CACHE_KEY = 'dukaaon-hsn-catalog';
/** Reference data; a week is short enough to pick up a Council change without nagging. */
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface HsnCode {
  code: string;
  description: string;
  tax_rate: number;
  is_service: boolean;
  note?: string | null;
}

export interface CategoryHsnDefault {
  category: string;
  hsn_code: string;
  /**
   * How uniform the category is.
   * 'low' means it genuinely spans several rates, so the UI must ask the user to confirm
   * rather than quietly accepting the suggestion.
   */
  confidence: 'high' | 'medium' | 'low';
  note?: string | null;
}

export interface HsnSuggestion {
  hsn_code: string;
  tax_rate: number;
  confidence: 'high' | 'medium' | 'low';
  description: string;
  note?: string | null;
}

interface CachedCatalog {
  fetchedAt: number;
  codes: HsnCode[];
  defaults: CategoryHsnDefault[];
}

let memo: CachedCatalog | null = null;

function readCache(): CachedCatalog | null {
  if (memo) return memo;
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCatalog;
    if (!parsed?.codes?.length) return null;
    memo = parsed;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(catalog: CachedCatalog): void {
  memo = catalog;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(catalog));
  } catch {
    // Quota or private-mode failure. The in-memory copy still serves this session.
  }
}

function isStale(catalog: CachedCatalog | null): boolean {
  return !catalog || Date.now() - catalog.fetchedAt > CACHE_TTL_MS;
}

/**
 * Load the catalogue, preferring cache.
 *
 * Returns the cached copy on any fetch failure rather than throwing: not knowing an HSN
 * suggestion must never stop a seller saving a product, since they can always type one.
 */
export async function loadHsnCatalog(force = false): Promise<CachedCatalog> {
  const cached = readCache();

  if (!force && !isStale(cached)) return cached!;
  if (typeof navigator !== 'undefined' && navigator.onLine === false && cached) {
    return cached;
  }

  try {
    const supabase = createClient();

    const [codesRes, defaultsRes] = await Promise.all([
      supabase
        .from('erp_hsn_codes')
        .select('code, description, tax_rate, is_service, note')
        .order('code'),
      supabase
        .from('erp_category_hsn_defaults')
        .select('category, hsn_code, confidence, note'),
    ]);

    if (codesRes.error) throw codesRes.error;
    if (defaultsRes.error) throw defaultsRes.error;

    const catalog: CachedCatalog = {
      fetchedAt: Date.now(),
      codes: (codesRes.data || []).map((row: any) => ({
        ...row,
        tax_rate: Number(row.tax_rate),
      })),
      defaults: (defaultsRes.data || []) as CategoryHsnDefault[],
    };

    writeCache(catalog);
    return catalog;
  } catch (error) {
    console.warn('[hsn] Could not refresh the HSN catalogue:', error);
    // An empty shell rather than a throw: the form stays usable with manual entry.
    return cached ?? { fetchedAt: 0, codes: [], defaults: [] };
  }
}

/**
 * The suggested HSN and rate for a product category.
 *
 * Returns null for an unmapped category. Callers must treat that as "ask the user" and
 * must NOT substitute a rate of their own — that is the mistake tax-calculation-engine.ts
 * makes with its 18% fallback.
 */
export async function suggestForCategory(
  category: string | null | undefined
): Promise<HsnSuggestion | null> {
  if (!category) return null;

  const { codes, defaults } = await loadHsnCatalog();

  const mapping = defaults.find((d) => d.category === category);
  if (!mapping) return null;

  const code = codes.find((c) => c.code === mapping.hsn_code);
  if (!code) return null;

  return {
    hsn_code: code.code,
    tax_rate: code.tax_rate,
    confidence: mapping.confidence,
    description: code.description,
    note: mapping.note ?? code.note ?? null,
  };
}

/** Search the HSN master by code or description, for the manual picker. */
export async function searchHsnCodes(query: string, limit = 20): Promise<HsnCode[]> {
  const { codes } = await loadHsnCatalog();
  const term = query.trim().toLowerCase();

  if (!term) return codes.slice(0, limit);

  return codes
    .filter(
      (c) =>
        c.code.startsWith(term) ||
        c.description.toLowerCase().includes(term)
    )
    // An exact code prefix is almost always what was meant, so rank those first.
    .sort((a, b) => {
      const aCode = a.code.startsWith(term) ? 0 : 1;
      const bCode = b.code.startsWith(term) ? 0 : 1;
      return aCode - bCode || a.code.localeCompare(b.code);
    })
    .slice(0, limit);
}

/** A single code, for showing the rate and caveat beside a manually typed value. */
export async function lookupHsnCode(code: string): Promise<HsnCode | null> {
  if (!code?.trim()) return null;
  const { codes } = await loadHsnCatalog();
  return codes.find((c) => c.code === code.trim()) ?? null;
}
