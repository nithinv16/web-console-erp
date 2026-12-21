/**
 * Backend base URL.
 *
 * Read from app config: `expo.extra.apiBaseUrl` in app.json (or app.config.js / EAS build
 * profile). In development, when it is unset, the local Next.js dev server is used.
 * In a release build an unset or non-HTTPS value is a configuration error that the app
 * reports at startup (App.tsx) instead of silently calling a placeholder host.
 */
import Constants from 'expo-constants';

const DEV_FALLBACK_URL = 'http://localhost:3000';

export class ApiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiConfigError';
  }
}

function configuredUrl(): string | null {
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const value = extra.apiBaseUrl;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\/+$/, '');
  return trimmed || null;
}

/**
 * Resolve the base URL or throw ApiConfigError with a message that tells the person
 * building the app what to set.
 */
export function resolveApiBaseUrl(): string {
  const url = configuredUrl();
  if (!url) {
    if (__DEV__) return DEV_FALLBACK_URL;
    throw new ApiConfigError(
      'API base URL is not configured. Set expo.extra.apiBaseUrl in app.json ' +
        '(e.g. "https://erp.example.com") and rebuild the app.'
    );
  }
  if (!/^https?:\/\/[^\s/]+/i.test(url)) {
    throw new ApiConfigError(`expo.extra.apiBaseUrl is not a valid URL: ${url}`);
  }
  if (!__DEV__ && !url.toLowerCase().startsWith('https://')) {
    throw new ApiConfigError('expo.extra.apiBaseUrl must use https:// in release builds.');
  }
  return url;
}

/** Same as resolveApiBaseUrl but returns the error instead of throwing. */
export function getApiConfig(): { baseURL: string; error: null } | { baseURL: ''; error: string } {
  try {
    return { baseURL: resolveApiBaseUrl(), error: null };
  } catch (error) {
    return { baseURL: '', error: error instanceof Error ? error.message : String(error) };
  }
}
