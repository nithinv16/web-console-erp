/**
 * Local copy of the signed-in user's profile row.
 *
 * The Supabase session itself survives offline: it lives in a cookie and `getSession()`
 * reads it without a network call. The profile row does not — it is fetched with
 * `supabase.from('profiles').select()`, which fails with no connection. Because the app
 * only treats a user as signed in once that row arrives, a reload while offline left
 * `user` null, and with it every page empty and every write blocked by the `if (!user)`
 * guards. Caching the row closes that gap.
 *
 * This does not weaken authentication. The cached row is only ever applied to the user id
 * that the session cookie already resolved to, so the session remains the sole source of
 * identity; the cached copy only supplies role and display fields. Callers must still
 * apply their own role checks to it.
 *
 * Storage is localStorage rather than the IndexedDB cache used for business data, for two
 * reasons. It is read during auth bootstrap, before anything has opened IndexedDB, and a
 * synchronous read avoids ordering problems there. And the IndexedDB `metadata` store is
 * currently unusable: it is created with `keyPath: 'entity'` while `offlineStorage.put()`
 * writes records shaped `{ id, data, timestamp, ... }`, so every write to it is rejected
 * for having no key at that path. A single small profile row does not need the size or
 * async benefits of IndexedDB anyway.
 */

const KEY_PREFIX = 'dukaaon-profile:';

const storageKey = (userId: string) => `${KEY_PREFIX}${userId}`;

export function cacheUserProfile(userId: string, profile: any): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(profile));
  } catch (error) {
    console.error('[offline-profile] Failed to cache profile:', error);
  }
}

export function getCachedUserProfile(userId: string): any | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.error('[offline-profile] Failed to read cached profile:', error);
    return null;
  }
}

/**
 * Remove cached profiles. Called on sign-out so a signed-out device retains nothing that
 * could rehydrate a user; clears every cached profile, not just the one signing out, so a
 * shared device does not leave another account's row behind.
 */
export function clearCachedUserProfile(userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (userId) {
      window.localStorage.removeItem(storageKey(userId));
      return;
    }
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(KEY_PREFIX)) window.localStorage.removeItem(key);
    }
  } catch (error) {
    console.error('[offline-profile] Failed to clear cached profile:', error);
  }
}

/** True when the failure looks like "no network" rather than a rejection from the server. */
export function isOfflineLikeError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const message =
    error instanceof Error ? error.message : String((error as any)?.message ?? error ?? '');
  return /failed to fetch|network|load failed|timeout|offline|err_internet|connection/i.test(
    message
  );
}
