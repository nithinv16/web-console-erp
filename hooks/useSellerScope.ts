'use client';

/**
 * The tenant scope for the signed-in seller.
 *
 * The deployed schema is seller-scoped: every ERP row is keyed by `seller_id = auth.uid()`.
 * There is no `profiles.company_id`, so pages that gated on `user?.company_id` never got
 * past their guard and rendered a spinner forever. Use `sellerId` wherever a company id
 * was used for scoping.
 *
 * `ready` is false while the auth context is still resolving, so a page can tell
 * "not loaded yet" apart from "signed out".
 */

import { useAuth } from '@/contexts/AuthContext';

export interface SellerScope {
  sellerId: string | null;
  ready: boolean;
}

export function useSellerScope(): SellerScope {
  const { user, loading } = useAuth();
  return { sellerId: user?.id ?? null, ready: !loading };
}

export default useSellerScope;
