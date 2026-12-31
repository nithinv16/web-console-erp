// @ts-nocheck
'use client'
import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react'
import { Session } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase'
import { User as AppUser } from '@/types'
import { Permission, Role } from '@/types/rbac'
import { auditService } from '@/lib/services/audit'
import {
  cacheUserProfile,
  clearCachedUserProfile,
  getCachedUserProfile,
  isOfflineLikeError,
} from '@/lib/services/offline-profile'
import { offlineStorage } from '@/lib/services/offline-storage'
import toast from 'react-hot-toast'
import { useRouter } from 'next/navigation'

/** Path the mobile app opens to hand a session over to the web console. */
export const SSO_PATH = '/auth/sso'

/** Cache Storage buckets that hold rendered pages / RSC payloads for the signed-in seller. */
const TENANT_CACHE_NAMES = ['pages', 'rsc-payloads']

/** Pages a signed-out user may stay on; anywhere else, a sign-out redirects to /login. */
const PUBLIC_PATH_PREFIXES = ['/login', '/signup', '/auth/', '/forgot-password', '/reset-password', '/rep/login']

/** The rep app signs in staff (not sellers) and manages its own session. */
const isRepAppPath = () => typeof window !== 'undefined' && (window.location.pathname === '/rep' || window.location.pathname.startsWith('/rep/'))

export interface SignOutOptions {
  /** Skip the "unsynced bills will be lost" confirmation (caller already asked). */
  skipConfirm?: boolean
  /**
   * Keep this device's offline data. Used when refusing a non-seller account at login:
   * that account never owned the data, so a seller's unsynced bills must not be wiped.
   */
  keepLocalData?: boolean
  /** Suppress the success toast. */
  silent?: boolean
}

/** Decode a JWT payload without verifying it (the server verifies in setSession). */
function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    return JSON.parse(atob(padded))
  } catch {
    return null
  }
}

/** True when the token was issued by THIS Supabase project for a signed-in user. */
function isTokenForThisProject(payload: Record<string, any> | null): boolean {
  if (!payload) return false
  const base = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '')
  if (!base) return false
  const expectedIss = `${base}/auth/v1`
  const aud = payload.aud
  const audOk = Array.isArray(aud) ? aud.includes('authenticated') : aud === 'authenticated'
  return payload.iss === expectedIss && audOk && typeof payload.sub === 'string'
}

/**
 * Wipe tenant data cached on this device: the IndexedDB offline store (products,
 * customers, invoices, the sync queue), the cached profile rows, and the service worker's
 * page / RSC caches. Exported so the account-switch path in SSO can reuse it.
 *
 * Kept on purpose: the device id and the per-seller offline invoice counters in
 * localStorage. They are bare integers, and resetting a counter while the device id stays
 * the same would make this device reissue invoice numbers it has already sent to the
 * server (a duplicate the server rejects).
 */
export async function clearTenantLocalData(): Promise<void> {
  clearCachedUserProfile()

  try {
    await offlineStorage.clearAll()
  } catch (error) {
    console.error('[Auth] Could not clear offline storage on sign-out:', error)
  }

  if (typeof window !== 'undefined' && 'caches' in window) {
    await Promise.all(
      TENANT_CACHE_NAMES.map((name) =>
        window.caches.delete(name).catch((error) => {
          console.error(`[Auth] Could not clear cache "${name}":`, error)
          return false
        })
      )
    )
  }
}

/**
 * Ask before throwing away queued writes. Returns false when the user cancels.
 */
async function confirmDiscardUnsynced(action: string): Promise<boolean> {
  if (typeof window === 'undefined') return true
  const unsynced = await offlineStorage.countUnsyncedActions()
  if (unsynced === 0) return true
  return window.confirm(
    `${unsynced} bill${unsynced === 1 ? '' : 's'}/change${unsynced === 1 ? '' : 's'} on this device ` +
      `${unsynced === 1 ? 'has' : 'have'} not been synced to the server yet.\n\n` +
      `If you ${action} now, ${unsynced === 1 ? 'it' : 'they'} will be permanently lost. ` +
      'Connect to the internet and wait for sync to finish to keep them.\n\n' +
      `${action.charAt(0).toUpperCase()}${action.slice(1)} anyway?`
  )
}

interface SellerDetails {
  id: string
  user_id: string
  business_name: string
  owner_name: string
  seller_type: 'wholesaler' | 'manufacturer'
  registration_number?: string
  gst_number?: string
  profile_image_url?: string
  address: any
  location_address?: string
  latitude?: number
  longitude?: number
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
  updated_at: string
}

interface AuthContextType {
  user: AppUser | null
  sellerDetails: SellerDetails | null
  session: Session | null
  loading: boolean
  permissions: Permission[]
  roles: Role[]
  lastActivity: Date | null
  /** Resolves true when signed out, false when the user cancelled or sign-out failed. */
  signOut: (options?: SignOutOptions) => Promise<boolean>
  refreshUser: () => Promise<void>
  updateActivity: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

// Session timeout configuration - DISABLED: Users stay logged in until manual logout
// const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
// const ACTIVITY_CHECK_INTERVAL_MS = 60 * 1000; // Check every minute

const RBAC_UNAVAILABLE_KEY = 'dukaaon:rbac-unavailable'

// Remembered per browser (not per tab) for a day, so every new tab does not repeat a
// request that is known to fail; after a day it is checked again in case RBAC ships.
const RBAC_RECHECK_MS = 24 * 60 * 60 * 1000

function readRbacUnavailable(): boolean {
  try {
    if (typeof window === 'undefined') return false
    const at = Number(window.localStorage.getItem(RBAC_UNAVAILABLE_KEY) || 0)
    return at > 0 && Date.now() - at < RBAC_RECHECK_MS
  } catch {
    return false
  }
}

function markRbacUnavailable(): void {
  try {
    window.localStorage.setItem(RBAC_UNAVAILABLE_KEY, String(Date.now()))
  } catch {
    // storage unavailable: the query just runs again next time
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [sellerDetails, setSellerDetails] = useState<SellerDetails | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [permissions, setPermissions] = useState<Permission[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [lastActivity, setLastActivity] = useState<Date | null>(null)
  const activityTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const activityCheckRef = useRef<NodeJS.Timeout | null>(null)
  const ssoHandledRef = useRef<boolean>(false)
  // Latest user, for callbacks registered once (onAuthStateChange) that would otherwise
  // read the value from the first render.
  const userRef = useRef<AppUser | null>(null)
  // Set while this tab is running signOut, so the SIGNED_OUT event it triggers does not
  // redirect underneath the caller.
  const signingOutRef = useRef<boolean>(false)
  // User id whose secondary data (permissions, seller details) was already fetched.
  const secondaryFetchedForRef = useRef<string | null>(null)
  const supabase = createClient()
  const router = useRouter()

  useEffect(() => {
    userRef.current = user
  }, [user])

  // Handle SSO login from the mobile app.
  //
  // The mobile app opens /auth/sso#access_token=...&refresh_token=...&type=sso.
  //
  // Accepting tokens from ANY URL hash allowed login CSRF / session fixation: a link to
  // any page of the console carrying an attacker's tokens silently signed the victim into
  // the attacker's account, where anything they entered went to the attacker. Now:
  //   - only on SSO_PATH;
  //   - only tokens issued by THIS Supabase project for an authenticated user (iss/aud);
  //   - if a different user is already signed in here, only after explicit confirmation
  //     (and the previous seller's local data is cleared, with the usual unsynced warning).
  const handleSSOLogin = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false
    if (ssoHandledRef.current) return false

    const hash = window.location.hash
    if (!hash || !hash.includes('access_token') || !hash.includes('type=sso')) {
      return false
    }

    const clearHash = () =>
      window.history.replaceState(null, '', window.location.pathname + window.location.search)

    if (window.location.pathname !== SSO_PATH) {
      // Never act on tokens outside the hand-off page, and do not leave them in the URL.
      console.warn('[Auth] Ignoring SSO tokens outside ' + SSO_PATH)
      clearHash()
      return false
    }

    ssoHandledRef.current = true

    try {
      const params = new URLSearchParams(hash.substring(1))
      const accessToken = params.get('access_token')
      const refreshToken = params.get('refresh_token')
      clearHash()

      if (!accessToken || !refreshToken) {
        toast.error('SSO login failed: invalid sign-in link')
        return false
      }

      const payload = decodeJwtPayload(accessToken)
      if (!isTokenForThisProject(payload)) {
        console.error('[Auth] SSO token was not issued for this project')
        toast.error('SSO login failed: this sign-in link is not for this console')
        return false
      }

      const { data: current } = await supabase.auth.getSession()
      const currentUserId = current?.session?.user?.id
      if (currentUserId && currentUserId === payload!.sub) {
        // Already signed in as this user; nothing to switch.
        return true
      }

      if (currentUserId && currentUserId !== payload!.sub) {
        const label =
          current.session.user.phone || current.session.user.email || 'another account'
        const ok = window.confirm(
          `You are already signed in as ${label}. Switch to the account from the mobile app?`
        )
        if (!ok) return false
        if (!(await confirmDiscardUnsynced('switch accounts'))) return false
        await clearTenantLocalData()
      }

      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      })

      if (error) {
        console.error('[Auth] SSO setSession failed:', error.message)
        toast.error('SSO login failed: ' + error.message)
        return false
      }

      if (data.session) {
        toast.success('Signed in from the mobile app')
        // Session will be picked up by onAuthStateChange
        return true
      }

      return false
    } catch (error) {
      console.error('[Auth] SSO: unexpected error:', (error as any)?.message ?? error)
      toast.error('SSO login failed: unexpected error')
      return false
    }
  }, [supabase])

  // Update activity timestamp
  const updateActivity = useCallback(() => {
    if (session) {
      setLastActivity(new Date())
    }
  }, [session])

  // Is the signed-in user an active member of a seller's team (a rep or supervisor)?
  // A failed check counts as no: the console then refuses the account as before.
  const isSellerStaff = async (): Promise<boolean> => {
    try {
      const { data, error } = await supabase.rpc('erp_my_teams', {})
      return !error && Array.isArray(data) && data.length > 0
    } catch {
      return false
    }
  }

  // Quick profile fetch - only gets essential data for auth check
  const fetchUserProfileQuick = async (userId: string) => {
    // Applies the role gate to either a freshly fetched or a locally cached profile.
    const acceptProfile = async (profile: any, fromCache: boolean) => {
      // Only allow sellers, wholesalers, and manufacturers
      if (!['seller', 'wholesaler', 'manufacturer'].includes((profile as any).role)) {
        // A rep (who may also be a DukaaOn retailer) in the rep app: not a console user,
        // but the session belongs to the rep app and must not be ended here.
        if (isRepAppPath()) return false
        // A seller's staff member who opened a console page (or has one open in another
        // tab of the same browser, which shares the sign-in): take them to the rep app.
        // Signing out here would also sign them out of the rep app.
        if (!fromCache && await isSellerStaff()) {
          if (typeof window !== 'undefined') window.location.replace('/rep')
          return false
        }
        toast.error('Access denied. This console is only for sellers, wholesalers, and manufacturers.')
        // Signing out needs the network; offline, just refuse to treat the user as signed in.
        if (!fromCache) {
          await signOut({ keepLocalData: true, skipConfirm: true, silent: true })
        }
        return false
      }

      setUser(profile as AppUser)
      userRef.current = profile as AppUser
      setLastActivity(new Date())
      return true
    }

    // Fall back to the copy saved on this device. Only reached when the profile could not
    // be fetched; identity still comes from the session cookie, which resolved to userId.
    const applyCachedProfile = async (reason: string) => {
      const cached = getCachedUserProfile(userId)
      if (!cached) return false
      console.warn(`[Auth] Using profile cached on this device (${reason})`)
      return acceptProfile(cached, true)
    }

    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) {
        // PGRST116 = "no rows returned" from .single(). This is a NORMAL state, not a
        // failure: during sign-up the auth.users row exists as soon as the OTP is
        // verified, but the profiles row is only written at the final step
        // (app/signup/page.tsx -> seller_signup_submit). onAuthStateChange fires in
        // between, so this path is hit on every successful sign-up.
        if ((error as any).code === 'PGRST116') {
          console.info('[Auth] No profile row for this user yet — sign-up still in progress.')
          return false
        }

        // A PostgrestError has non-enumerable fields, so logging it directly renders
        // as `{}` and tells you nothing. Pull the fields out explicitly.
        console.error('Error fetching user profile:', {
          code: (error as any).code,
          message: (error as any).message,
          details: (error as any).details,
          hint: (error as any).hint,
        })
        if (isOfflineLikeError(error)) {
          return applyCachedProfile('profile request failed')
        }
        return false
      }

      cacheUserProfile(userId, profile)
      return acceptProfile(profile, false)
    } catch (error) {
      console.error('Error in fetchUserProfileQuick:', (error as any)?.message ?? error)
      if (isOfflineLikeError(error)) {
        return applyCachedProfile('profile request threw')
      }
      return false
    }
  }

  // Secondary data fetch - runs in background after page loads.
  //
  // Takes the profile explicitly. It used to read the `user` state, but it runs from
  // callbacks registered on the first render, where `user` is still null.
  const fetchSecondaryUserData = async (userId: string, profile: AppUser | null = userRef.current) => {
    try {
      if (!profile || profile.id !== userId) return
      // getInitialSession and the INITIAL_SESSION / SIGNED_IN event both land here on
      // every page load; one fetch per user per mount is enough.
      if (secondaryFetchedForRef.current === userId) return
      secondaryFetchedForRef.current = userId

      const promises: Promise<any>[] = [
        // Seller-scoped tenancy: the seller's own id is the scope.
        fetchUserPermissions(userId, (profile as any).company_id || userId),
        fetchSellerDetails(userId),
      ]

      // Run in background without blocking
      Promise.all(promises).catch(error => {
        console.warn('Error fetching secondary user data:', error)
      })

      // Audit the login once per actual sign-in, not on every page load: this runs
      // for every restored session too. last_sign_in_at changes only on a new login.
      try {
        const { data: { session: current } } = await supabase.auth.getSession()
        const signedInAt = current?.user?.last_sign_in_at
        const key = `dukaaon:login-audited:${userId}:${signedInAt ?? ''}`
        if (signedInAt && typeof window !== 'undefined' && !window.localStorage.getItem(key)) {
          window.localStorage.setItem(key, '1')
          await auditService.logAuthEvent(userId, 'login', {
            timestamp: signedInAt,
            user_agent: navigator.userAgent,
          })
        }
      } catch (error) {
        // Audit logging is optional - ignore errors
      }
    } catch (error) {
      console.warn('Error in fetchSecondaryUserData:', error)
    }
  }

  // Check for session timeout - DISABLED: Users stay logged in until manual logout
  // const checkSessionTimeout = useCallback(async () => {
  //   if (!lastActivity || !session) return

  //   const now = new Date()
  //   const timeSinceLastActivity = now.getTime() - lastActivity.getTime()

  //   if (timeSinceLastActivity >= SESSION_TIMEOUT_MS) {
  //     toast.error('Your session has expired due to inactivity. Please log in again.')

  //     // Log session timeout (silently fails if audit table doesn't exist)
  //     if (user) {
  //       try {
  //         await auditService.logAuthEvent(user.id, 'session_timeout', {
  //           last_activity: lastActivity.toISOString(),
  //           timeout_at: now.toISOString(),
  //         })
  //       } catch (error) {
  //         // Audit logging is optional - ignore errors
  //       }
  //     }

  //     await signOut()
  //   }
  // }, [lastActivity, session, user])

  useEffect(() => {
    // Get initial session with timeout protection
    const getInitialSession = async () => {
      // Set a timeout to ensure we don't wait forever for auth
      const authTimeout = setTimeout(() => {
        console.warn('Auth session check timed out after 5 seconds')
        setLoading(false)
      }, 5000)

      try {
        // First, check for SSO tokens in URL hash (from mobile app)
        // If SSO tokens are present, setSession will be called which triggers onAuthStateChange
        const ssoSuccess = await handleSSOLogin()

        if (ssoSuccess) {
          console.log('🔐 SSO: Tokens processed, waiting for auth state change...')
          clearTimeout(authTimeout)
          // Don't set loading to false here - let onAuthStateChange handle it
          return
        }

        // No SSO tokens, proceed with normal session check
        const { data: { session }, error } = await supabase.auth.getSession()
        clearTimeout(authTimeout)

        if (error) {
          console.error('Error getting session:', error)
          setLoading(false)
          return
        }

        console.log('Initial session loaded:', session ? 'User found' : 'No session')
        setSession(session)

        let accepted = false
        if (session?.user) {
          // Fetch profile first (required for auth), but don't wait for secondary data
          accepted = await fetchUserProfileQuick(session.user.id)
        }

        setLoading(false)

        // Fetch secondary data in background after loading is set to false
        if (session?.user && accepted) {
          fetchSecondaryUserData(session.user.id)
        }
      } catch (error) {
        clearTimeout(authTimeout)
        console.error('Error in getInitialSession:', error)
        setLoading(false)
      }
    }

    getInitialSession()

    // Listen for auth changes.
    //
    // This callback MUST stay synchronous and MUST NOT await any Supabase call.
    //
    // GoTrue invokes subscribers from inside its own auth lock: `initialize()` and
    // `getSession()` both run under `_acquireLock(-1, ...)`, and `initialize()`
    // awaits `_notifyAllSubscribers('SIGNED_IN', ...)`, which in turn awaits every
    // subscriber callback (auth-js GoTrueClient, _notifyAllSubscribers ~line 1967).
    // Meanwhile any PostgREST query resolves its bearer token through
    // `auth.getSession()`, which re-enters `_acquireLock`. A nested acquire queues
    // behind the outer operation, so awaiting a query in here makes the outer
    // `initialize()` wait on us while we wait on it — a permanent deadlock with
    // `acquireTimeout = -1`.
    //
    // Symptoms this caused: every page load with an existing session hung until the
    // 5s "Auth session check timed out" guard fired, leaving user === null, and the
    // login page's post-verifyOtp profile query never returned, so its spinner
    // never cleared.
    //
    // Deferring with setTimeout(0) moves the work to a fresh task after the lock
    // has been released, which is the pattern Supabase's own docs prescribe.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session)

        if (session?.user) {
          const userId = session.user.id
          // TOKEN_REFRESHED / USER_UPDATED for the same user need no profile refetch.
          if (event === 'TOKEN_REFRESHED' && userRef.current?.id === userId) return
          setTimeout(() => {
            void (async () => {
              let accepted = false
              try {
                accepted = await fetchUserProfileQuick(userId)
              } finally {
                setLoading(false)
              }
              if (accepted) fetchSecondaryUserData(userId)
            })()
          }, 0)
        } else {
          userRef.current = null
          secondaryFetchedForRef.current = null
          setUser(null)
          setSellerDetails(null)
          setPermissions([])
          setRoles([])
          setLastActivity(null)
          setLoading(false)

          // Signed out elsewhere (another tab, or the session was revoked): leave the
          // protected page. Local offline data is NOT wiped here — this event also fires
          // when a refresh token is rejected, and silently deleting unsynced bills then
          // would lose them. Only an explicit signOut() clears device data.
          if (event === 'SIGNED_OUT' && !signingOutRef.current && typeof window !== 'undefined') {
            const path = window.location.pathname
            const isPublic = path === '/' || PUBLIC_PATH_PREFIXES.some((p) => path.startsWith(p))
            if (!isPublic) router.replace(isRepAppPath() ? '/rep/login' : '/login')
          }
        }
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  // Set up activity tracking (activity tracking kept for potential future use, but timeout check disabled)
  useEffect(() => {
    if (!session) return

    // Track user activity events
    const activityEvents = ['mousedown', 'keydown', 'scroll', 'touchstart']

    activityEvents.forEach(event => {
      window.addEventListener(event, updateActivity)
    })

    // Session timeout check disabled - users stay logged in until manual logout
    // activityCheckRef.current = setInterval(checkSessionTimeout, ACTIVITY_CHECK_INTERVAL_MS)

    return () => {
      activityEvents.forEach(event => {
        window.removeEventListener(event, updateActivity)
      })

      if (activityCheckRef.current) {
        clearInterval(activityCheckRef.current)
      }
    }
  }, [session, updateActivity])

  const fetchUserProfile = async (userId: string) => {
    try {
      // Fetch user profile
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Error fetching user profile:', error)
        return
      }

      // Only allow sellers, wholesalers, and manufacturers
      if (!['seller', 'wholesaler', 'manufacturer'].includes(profile.role)) {
        if (isRepAppPath()) return
        if (await isSellerStaff()) {
          window.location.replace('/rep')
          return
        }
        toast.error('Access denied. This console is only for sellers, wholesalers, and manufacturers.')
        await signOut({ keepLocalData: true, skipConfirm: true, silent: true })
        return
      }

      setUser(profile as AppUser)

      userRef.current = profile as AppUser

      // profiles has no company_id column: the tenant scope is the seller's own id.
      const promises: Promise<any>[] = [
        fetchUserPermissions(userId, userId),
        fetchSellerDetails(userId)
      ]

      // Wait for critical data
      await Promise.all(promises)

      // No login audit here: this is a profile refresh, not a sign-in. The login is
      // audited once per sign-in in fetchSecondaryUserData.

      // Initialize activity tracking
      setLastActivity(new Date())
    } catch (error) {
      console.error('Error in fetchUserProfile:', error)
    }
  }

  // updateLastLogin() was removed: it wrote profiles.last_login, a column that does not
  // exist, so every login issued a failing UPDATE.

  const fetchUserPermissions = async (userId: string, companyId?: string) => {
    try {
      // RBAC tables (user_roles / roles) are not deployed. Once a query has shown that,
      // skip it for the rest of the browser session instead of failing on every page.
      if (!companyId || readRbacUnavailable()) {
        setPermissions([])
        setRoles([])
        return
      }

      // Fetch user roles
      const { data: userRoles, error: rolesError } = await supabase
        .from('user_roles')
        .select(`
          role_id,
          roles (
            id,
            code,
            name,
            description,
            permissions,
            is_system_role,
            company_id,
            created_at,
            updated_at
          )
        `)
        .eq('user_id', userId)
        .eq('company_id', companyId)

      if (rolesError) {
        // The deployed schema has no user_roles table yet; that is not an error worth
        // shouting about on every login.
        const missing = ['42P01', 'PGRST205', 'PGRST200'].includes(String((rolesError as any).code))
        if (missing) markRbacUnavailable()
        else console.error('Error fetching user roles:', rolesError.message)
        setPermissions([])
        setRoles([])
        return
      }

      // Extract roles and aggregate permissions
      const fetchedRoles: Role[] = []
      const aggregatedPermissions: Permission[] = []

      if (userRoles) {
        for (const userRole of userRoles) {
          if (userRole.roles) {
            const role = userRole.roles as any
            fetchedRoles.push({
              id: role.id,
              code: role.code,
              name: role.name,
              description: role.description,
              permissions: role.permissions || [],
              is_system_role: role.is_system_role,
              company_id: role.company_id,
              created_at: role.created_at,
              updated_at: role.updated_at,
            })

            // Aggregate permissions from all roles
            if (role.permissions && Array.isArray(role.permissions)) {
              aggregatedPermissions.push(...role.permissions)
            }
          }
        }
      }

      setRoles(fetchedRoles)
      setPermissions(aggregatedPermissions)
    } catch (error) {
      console.error('Error in fetchUserPermissions:', error)
    }
  }

  const fetchSellerDetails = async (userId: string) => {
    try {
      console.log('🔍 Fetching seller details for user:', userId)

      // First, let's check if we can query the table at all
      const { data: sellerData, error } = await supabase
        .from('seller_details')
        .select('*')
        .eq('user_id', userId)
        .single()

      console.log('📊 Seller details query result:', {
        hasData: !!sellerData,
        error: error ? { code: error.code, message: error.message } : null
      })

      if (error) {
        if (error.code === 'PGRST116') {
          // No seller_details row yet (sign-up incomplete). The old fallback selected
          // profiles.business_name / profiles.email, columns that do not exist, so it
          // always failed; the seller simply has no business details yet.
          console.warn('[Auth] No seller_details row for this user yet')
          setSellerDetails(null)
        } else if (error.code === '42501' || error.message?.includes('permission') || error.message?.includes('policy')) {
          console.error('❌ PERMISSION ERROR: Row Level Security (RLS) policy may be blocking access to seller_details table', {
            userId,
            errorCode: error.code,
            errorMessage: error.message,
            hint: 'Check RLS policies on seller_details table in Supabase'
          })
          setSellerDetails(null)
        } else {
          console.error('❌ Error fetching seller details:', {
            userId,
            errorCode: error.code,
            errorMessage: error.message,
            errorDetails: error
          })
          setSellerDetails(null)
        }
        return
      }

      // Map image_url to profile_image_url for backward compatibility
      if (sellerData) {
        console.log('✅ Seller details loaded successfully:', {
          id: sellerData.id,
          business_name: sellerData.business_name,
          owner_name: sellerData.owner_name,
          seller_type: sellerData.seller_type,
          status: sellerData.status
        })
        setSellerDetails({
          ...sellerData,
          profile_image_url: sellerData.image_url || sellerData.profile_image_url
        })
      } else {
        console.warn('⚠️ Seller data is null or undefined after successful query')
        setSellerDetails(null)
      }
    } catch (error) {
      console.error('❌ Unexpected error in fetchSellerDetails:', error)
      setSellerDetails(null)
    }
  }

  // OTP authentication is now handled directly in the login page
  // This context will automatically update when auth state changes

  const signOut = async (options: SignOutOptions = {}): Promise<boolean> => {
    const { skipConfirm = false, keepLocalData = false, silent = false } = options

    // On a shared device the next person to sign in must not inherit this seller's
    // cached products, customers, invoices or queued writes. Queued writes that have not
    // synced are lost by clearing, so ask first.
    if (!keepLocalData && !skipConfirm) {
      const ok = await confirmDiscardUnsynced('sign out')
      if (!ok) return false
    }

    signingOutRef.current = true
    try {
      setLoading(true)
      const current = userRef.current

      // Log logout event before signing out (silently fails if audit table doesn't exist)
      if (current) {
        try {
          await auditService.logAuthEvent(current.id, 'logout', {
            timestamp: new Date().toISOString(),
          })
        } catch (error) {
          // Audit logging is optional - ignore errors
        }
      }

      const { error } = await supabase.auth.signOut()
      if (error) {
        console.error('Error signing out:', error.message)
        toast.error('Error signing out')
        return false
      }

      if (keepLocalData) {
        clearCachedUserProfile(current?.id)
      } else {
        await clearTenantLocalData()
      }

      userRef.current = null
      setUser(null)
      setSellerDetails(null)
      setSession(null)
      setPermissions([])
      setRoles([])
      setLastActivity(null)

      // Clear activity tracking timers
      if (activityTimeoutRef.current) {
        clearTimeout(activityTimeoutRef.current)
      }
      if (activityCheckRef.current) {
        clearInterval(activityCheckRef.current)
      }

      if (!silent) toast.success('Signed out successfully')
      return true
    } catch (error) {
      console.error('Error in signOut:', (error as any)?.message ?? error)
      return false
    } finally {
      signingOutRef.current = false
      setLoading(false)
    }
  }

  const refreshUser = async () => {
    if (session?.user) {
      await fetchUserProfile(session.user.id)
    }
  }

  const value = {
    user,
    sellerDetails,
    session,
    loading,
    permissions,
    roles,
    lastActivity,
    signOut,
    refreshUser,
    updateActivity,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}