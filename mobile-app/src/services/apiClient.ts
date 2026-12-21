/**
 * API Client for communicating with backend server
 *
 * Auth: sellers sign in by phone OTP (POST /api/auth/otp/send, /api/auth/otp/verify) and
 * every request carries `Authorization: Bearer <access token>`. On a 401 the client
 * refreshes once through POST /api/auth/refresh (single flight, shared by concurrent
 * requests) and retries the request; if the refresh fails the user is signed out.
 */
import axios, { AxiosError, AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { getSecureItem, setSecureItem, removeSecureItem } from './secureStorage';
import { database } from '../database/database';
import { getApiConfig } from '../config/apiConfig';

// Credentials live in expo-secure-store (see secureStorage.ts), never in AsyncStorage.
// 'auth_token' is kept as the access-token key so existing installs migrate cleanly.
const AUTH_TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const EXPIRES_AT_KEY = 'auth_expires_at';
const USER_DATA_KEY = 'user_data';
// Non-secret: id of the user whose data is in the local SQLite DB. Lets login wipe the
// previous user's offline data when a different user signs in on the same device.
const DATA_OWNER_KEY = 'data_owner_id';
const SYNC_STATE_KEYS = ['last_sync_time', 'last_successful_sync', 'last_master_data_sync'];

// Endpoints that must never trigger the refresh-and-retry logic.
const AUTH_PATHS = ['/api/auth/otp/send', '/api/auth/otp/verify', '/api/auth/refresh'];

export interface MobileUser {
  id: string;
  phone: string | null;
  business_name: string | null;
}

interface SessionResponse {
  access_token: string;
  refresh_token: string;
  expires_at: number | null;
  user: MobileUser;
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };
type AuthListener = (signedIn: boolean) => void;

/** Error with the server's `code` (e.g. INVALID_OTP, NOT_A_SELLER) and a user-facing message. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number | null,
    public readonly code: string | null
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function toApiError(error: unknown, fallback = 'Something went wrong. Please try again.'): ApiError {
  if (error instanceof ApiError) return error;
  const axiosError = error as AxiosError<{ error?: string; code?: string }>;
  if (axiosError?.isAxiosError) {
    const status = axiosError.response?.status ?? null;
    const body = axiosError.response?.data;
    const message =
      typeof body?.error === 'string'
        ? body.error
        : status === null
          ? 'Cannot reach the server. Check your connection.'
          : fallback;
    return new ApiError(message, status, typeof body?.code === 'string' ? body.code : null);
  }
  return new ApiError(error instanceof Error ? error.message : fallback, null, null);
}

class APIClient {
  private client: AxiosInstance;
  private baseURL: string;
  /** Set when the base URL is missing/invalid; App.tsx shows it at startup. */
  readonly configError: string | null;
  private refreshInFlight: Promise<string | null> | null = null;
  private listeners = new Set<AuthListener>();
  /** The MSG91 request from the last requestOtp(); verifyOtp() must send its id back. */
  private otpRequest: { phone: string; requestId: string } | null = null;

  constructor() {
    const config = getApiConfig();
    this.baseURL = config.baseURL;
    this.configError = config.error;

    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    this.setupInterceptors();
  }

  /** Subscribe to sign-in / sign-out. Returns an unsubscribe function. */
  onAuthChange(listener: AuthListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitAuthChange(signedIn: boolean): void {
    this.listeners.forEach(listener => {
      try {
        listener(signedIn);
      } catch (error) {
        console.error('Auth listener failed:', error);
      }
    });
  }

  /**
   * Setup request and response interceptors
   */
  private setupInterceptors(): void {
    this.client.interceptors.request.use(
      async (config) => {
        if (this.configError) {
          throw new ApiError(this.configError, null, 'CONFIGURATION_ERROR');
        }
        const isAuthCall = AUTH_PATHS.some(path => (config.url || '').startsWith(path));
        if (!isAuthCall) {
          const token = await getSecureItem(AUTH_TOKEN_KEY);
          if (token) {
            config.headers.Authorization = `Bearer ${token}`;
          }
        }
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );

    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const original = error.config as RetriableConfig | undefined;
        const isAuthCall = AUTH_PATHS.some(path => (original?.url || '').startsWith(path));
        if (error.response?.status === 401 && original && !original._retried && !isAuthCall) {
          original._retried = true;
          const token = await this.refreshAccessToken();
          if (token) {
            original.headers.Authorization = `Bearer ${token}`;
            return this.client.request(original);
          }
          // Refresh failed: credentials are cleared. Local data is kept (unsynced work
          // survives a re-login by the same user; verifyOtp() wipes it if a different user
          // signs in).
        }
        return Promise.reject(error);
      }
    );
  }

  /**
   * Exchange the stored refresh token for a new session. Concurrent callers share one
   * request. Returns the new access token, or null after signing the user out.
   */
  private refreshAccessToken(): Promise<string | null> {
    if (!this.refreshInFlight) {
      this.refreshInFlight = (async () => {
        const refreshToken = await getSecureItem(REFRESH_TOKEN_KEY);
        if (!refreshToken) {
          await this.clearCredentials();
          return null;
        }
        try {
          // Plain axios, not this.client: no interceptors, so no refresh loop.
          const response = await axios.post<SessionResponse>(
            `${this.baseURL}/api/auth/refresh`,
            { refresh_token: refreshToken },
            { timeout: 30000, headers: { 'Content-Type': 'application/json' } }
          );
          await this.storeSession(response.data);
          return response.data.access_token;
        } catch (error) {
          const status = (error as AxiosError)?.response?.status;
          // 401/403: the session is gone or the account is no longer a seller.
          // Anything else (offline, 5xx): keep the tokens and let the caller fail.
          if (status === 400 || status === 401 || status === 403) {
            await this.clearCredentials();
          }
          return null;
        } finally {
          this.refreshInFlight = null;
        }
      })();
    }
    return this.refreshInFlight;
  }

  private async storeSession(session: SessionResponse): Promise<void> {
    await setSecureItem(AUTH_TOKEN_KEY, session.access_token);
    await setSecureItem(REFRESH_TOKEN_KEY, session.refresh_token);
    if (session.expires_at != null) await setSecureItem(EXPIRES_AT_KEY, String(session.expires_at));
    else await removeSecureItem(EXPIRES_AT_KEY);
    await setSecureItem(USER_DATA_KEY, JSON.stringify(session.user));
  }

  private async clearCredentials(): Promise<void> {
    const hadToken = !!(await getSecureItem(AUTH_TOKEN_KEY));
    await removeSecureItem(AUTH_TOKEN_KEY);
    await removeSecureItem(REFRESH_TOKEN_KEY);
    await removeSecureItem(EXPIRES_AT_KEY);
    await removeSecureItem(USER_DATA_KEY);
    if (hadToken) this.emitAuthChange(false);
  }

  /**
   * Set base URL
   */
  setBaseURL(url: string): void {
    this.baseURL = url;
    this.client.defaults.baseURL = url;
  }

  /**
   * GET request. `headers` carries paging headers (X-Next-Cursor, X-Server-Time,
   * X-Feature-Status) from the list endpoints.
   */
  async get<T = any>(
    url: string,
    config?: AxiosRequestConfig
  ): Promise<{ data: T; headers: Record<string, string | undefined> }> {
    const response = await this.client.get<T>(url, config);
    return { data: response.data, headers: response.headers as Record<string, string | undefined> };
  }

  /**
   * POST request
   */
  async post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<{ data: T }> {
    const response = await this.client.post<T>(url, data, config);
    return { data: response.data };
  }

  /**
   * PUT request
   */
  async put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<{ data: T }> {
    const response = await this.client.put<T>(url, data, config);
    return { data: response.data };
  }

  /**
   * DELETE request
   */
  async delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<{ data: T }> {
    const response = await this.client.delete<T>(url, config);
    return { data: response.data };
  }

  /**
   * Sign-in step 1: send an OTP by SMS to a registered seller's phone.
   * The server answers the same way for unknown numbers (no account enumeration).
   */
  async requestOtp(phone: string): Promise<void> {
    try {
      const { data } = await this.post<{ requestId?: string }>('/api/auth/otp/send', { phone });
      // MSG91 ties the code to this request id; verify must send it back. Kept in memory
      // only: a restarted app simply asks for a new code.
      this.otpRequest = typeof data?.requestId === 'string' ? { phone, requestId: data.requestId } : null;
    } catch (error) {
      throw toApiError(error, 'Could not send the OTP. Please try again.');
    }
  }

  /**
   * Sign-in step 2: verify the OTP and store the session. Wipes the previous user's
   * offline data when a different seller signs in on this device.
   */
  async verifyOtp(phone: string, token: string): Promise<MobileUser> {
    let session: SessionResponse;
    try {
      const requestId = this.otpRequest?.phone === phone ? this.otpRequest.requestId : undefined;
      if (!requestId) {
        throw new ApiError('Verification code has expired. Please request a new one.', null, 'OTP_EXPIRED');
      }
      session = (await this.post<SessionResponse>('/api/auth/otp/verify', { phone, token, requestId })).data;
      this.otpRequest = null;
    } catch (error) {
      throw toApiError(error, 'Could not verify the OTP. Please try again.');
    }

    // Another user's offline data must not be visible to this user.
    const newOwnerId = session.user?.id != null ? String(session.user.id) : '';
    const previousOwnerId = await AsyncStorage.getItem(DATA_OWNER_KEY);
    if (previousOwnerId && previousOwnerId !== newOwnerId) {
      await this.clearLocalData();
    }

    await this.storeSession(session);
    if (newOwnerId) await AsyncStorage.setItem(DATA_OWNER_KEY, newOwnerId);
    this.emitAuthChange(true);
    return session.user;
  }

  /**
   * Logout
   */
  async logout(): Promise<void> {
    await this.clearCredentials();
    // Customer, order, visit (GPS check-ins) and photo data is business/PII data: don't
    // leave it on the device after logout. Unsynced items in sync_queue are discarded too;
    // callers that want to protect them should check database.getStats().pendingSync first.
    await this.clearLocalData();
  }

  /**
   * Wipe all offline data: every SQLite table, captured photo files and sync cursors.
   */
  private async clearLocalData(): Promise<void> {
    try {
      await database.clearAllData();
    } catch (error) {
      console.error('Failed to clear local database on logout:', error);
    }
    try {
      if (FileSystem.documentDirectory) {
        await FileSystem.deleteAsync(`${FileSystem.documentDirectory}photos`, { idempotent: true });
      }
    } catch (error) {
      console.error('Failed to delete captured photos on logout:', error);
    }
    await AsyncStorage.multiRemove([...SYNC_STATE_KEYS, DATA_OWNER_KEY]);
  }

  /**
   * Get current user
   */
  async getCurrentUser(): Promise<MobileUser | null> {
    const userData = await getSecureItem(USER_DATA_KEY);
    return userData ? JSON.parse(userData) : null;
  }

  /**
   * Check if user is authenticated (has a stored session; the server validates it).
   * A session from the old email/password build has no refresh token and is discarded.
   */
  async isAuthenticated(): Promise<boolean> {
    const [token, refreshToken] = await Promise.all([
      getSecureItem(AUTH_TOKEN_KEY),
      getSecureItem(REFRESH_TOKEN_KEY),
    ]);
    if (token && !refreshToken) {
      await this.clearCredentials();
      return false;
    }
    return !!token;
  }
}

export const apiClient = new APIClient();
