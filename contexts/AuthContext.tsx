// @ts-nocheck
'use client'
import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react'
import { Session } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase'
import { User as AppUser } from '@/types'
import { Permission, Role } from '@/types/rbac'
import { auditService } from '@/lib/services/audit'
import toast from 'react-hot-toast'
import { useRouter } from 'next/navigation'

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
  signOut: () => Promise<void>
  refreshUser: () => Promise<void>
  updateActivity: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

// Session timeout configuration - DISABLED: Users stay logged in until manual logout
// const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
// const ACTIVITY_CHECK_INTERVAL_MS = 60 * 1000; // Check every minute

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
  const supabase = createClient()
  const router = useRouter()

  // Handle SSO login from mobile app
  // Mobile app passes tokens via URL hash: #access_token=xxx&refresh_token=xxx&type=sso
  const handleSSOLogin = useCallback(async (): Promise<boolean> => {
    // Only run in browser
    if (typeof window === 'undefined') return false

    // Prevent duplicate processing
    if (ssoHandledRef.current) return false

    const hash = window.location.hash
    if (!hash || !hash.includes('access_token') || !hash.includes('type=sso')) {
      return false
    }

    console.log('🔐 SSO: Detected SSO tokens in URL hash')
    ssoHandledRef.current = true

    try {
      const params = new URLSearchParams(hash.substring(1))
      const accessToken = params.get('access_token')
      const refreshToken = params.get('refresh_token')

      if (!accessToken || !refreshToken) {
        console.error('🔐 SSO: Missing access_token or refresh_token')
        toast.error('SSO login failed: Invalid tokens')
        return false
      }

      console.log('🔐 SSO: Setting session with tokens...')
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken
      })

      if (error) {
        console.error('🔐 SSO: Error setting session:', error)
        toast.error('SSO login failed: ' + error.message)
        ssoHandledRef.current = false // Allow retry
        return false
      }

      if (data.session) {
        console.log('🔐 SSO: Session set successfully, user:', data.session.user.id)
        toast.success('SSO login successful!')

        // Clear hash fragment from URL for security (tokens should not remain visible)
        window.history.replaceState(null, '', window.location.pathname + window.location.search)

        // Session will be picked up by onAuthStateChange
        return true
      }

      return false
    } catch (error) {
      console.error('🔐 SSO: Unexpected error:', error)
      toast.error('SSO login failed: Unexpected error')
      ssoHandledRef.current = false // Allow retry
      return false
    }
  }, [supabase, router])

  // Update activity timestamp
  const updateActivity = useCallback(() => {
    if (session) {
      setLastActivity(new Date())
    }
  }, [session])

  // Quick profile fetch - only gets essential data for auth check
  const fetchUserProfileQuick = async (userId: string) => {
    try {
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Error fetching user profile:', error)
        return false
      }

      // Only allow sellers, wholesalers, and manufacturers
      if (!['seller', 'wholesaler', 'manufacturer'].includes((profile as any).role)) {
        toast.error('Access denied. This console is only for sellers, wholesalers, and manufacturers.')
        await signOut()
        return false
      }

      setUser(profile as AppUser)
      setLastActivity(new Date())
      return true
    } catch (error) {
      console.error('Error in fetchUserProfileQuick:', error)
      return false
    }
  }

  // Secondary data fetch - runs in background after page loads
  const fetchSecondaryUserData = async (userId: string) => {
    try {
      // Get user profile again for company_id (or use cached user)
      const currentUser = user

      // Fetch permissions, seller details, and log activity in parallel
      const promises: Promise<any>[] = [
        updateLastLogin(userId),
      ]

      if (currentUser?.company_id) {
        promises.push(fetchUserPermissions(userId, currentUser.company_id))
      }

      promises.push(fetchSellerDetails(userId))

      // Run in background without blocking
      Promise.all(promises).catch(error => {
        console.warn('Error fetching secondary user data:', error)
      })

      // Log successful login (silently fails if audit table doesn't exist)
      try {
        await auditService.logAuthEvent(userId, 'login', {
          timestamp: new Date().toISOString(),
          user_agent: navigator.userAgent,
        })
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

        if (session?.user) {
          // Fetch profile first (required for auth), but don't wait for secondary data
          await fetchUserProfileQuick(session.user.id)
        }

        setLoading(false)

        // Fetch secondary data in background after loading is set to false
        if (session?.user) {
          fetchSecondaryUserData(session.user.id)
        }
      } catch (error) {
        clearTimeout(authTimeout)
        console.error('Error in getInitialSession:', error)
        setLoading(false)
      }
    }

    getInitialSession()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('Auth state changed:', event, session?.user?.id)
        setSession(session)

        if (session?.user) {
          // Quick profile fetch for basic auth
          await fetchUserProfileQuick(session.user.id)
          setLoading(false)
          // Secondary data in background
          fetchSecondaryUserData(session.user.id)
        } else {
          setUser(null)
          setSellerDetails(null)
          setPermissions([])
          setRoles([])
          setLastActivity(null)
          setLoading(false)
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
        toast.error('Access denied. This console is only for sellers, wholesalers, and manufacturers.')
        await signOut()
        return
      }

      setUser(profile as AppUser)

      // Parallelize fetching permissions and seller details since they only depend on userId
      // updateLastLogin is fire-and-forget/background
      const promises: Promise<any>[] = [
        fetchUserPermissions(userId, profile.company_id),
        fetchSellerDetails(userId)
      ]

      // Don't await updateLastLogin, just catch potential errors in background
      updateLastLogin(userId).catch(err => console.error('Background last_login update failed:', err))

      // Wait for critical data
      await Promise.all(promises)

      // Log successful login (silently fails if audit table doesn't exist)
      // Run in background 
      auditService.logAuthEvent(userId, 'login', {
        timestamp: new Date().toISOString(),
        user_agent: navigator.userAgent,
      }).catch(() => { })

      // Initialize activity tracking
      setLastActivity(new Date())
    } catch (error) {
      console.error('Error in fetchUserProfile:', error)
    }
  }

  const updateLastLogin = async (userId: string) => {
    try {
      await supabase
        .from('profiles')
        .update({ last_login: new Date().toISOString() })
        .eq('id', userId)
    } catch (error) {
      console.error('Error updating last_login:', error)
    }
  }

  const fetchUserPermissions = async (userId: string, companyId?: string) => {
    try {
      if (!companyId) {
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
        console.error('Error fetching user roles:', rolesError)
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
          console.warn('⚠️ Seller details not found (PGRST116 - no rows). Checking profiles table...', {
            userId,
            errorCode: error.code,
            errorMessage: error.message
          })

          // Try to get basic info from profiles table as fallback
          const { data: profileData, error: profileError } = await supabase
            .from('profiles')
            .select('business_name, business_details, email')
            .eq('id', userId)
            .single()

          console.log('📋 Profile fallback query result:', {
            hasData: !!profileData,
            error: profileError ? { code: profileError.code, message: profileError.message } : null
          })

          if (profileData && profileData.business_name) {
            // Create a minimal sellerDetails object from profile data
            const ownerName = profileData.email?.split('@')[0] || user?.email?.split('@')[0] || 'Owner'
            const fallbackDetails: SellerDetails = {
              id: userId,
              user_id: userId,
              business_name: profileData.business_name || 'Your Business',
              owner_name: ownerName,
              seller_type: 'wholesaler',
              address: profileData.business_details?.address || {},
              status: 'pending',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            }
            console.log('✅ Using fallback seller details from profile:', fallbackDetails)
            setSellerDetails(fallbackDetails)
          } else {
            // No fallback available - check if table exists by trying a count query
            console.warn('❌ No seller details or profile fallback available. Checking if seller_details table exists...')
            const { count, error: countError } = await supabase
              .from('seller_details')
              .select('*', { count: 'exact', head: true })

            console.log('🔢 Table check result:', {
              count,
              error: countError ? { code: countError.code, message: countError.message } : null
            })

            if (countError && countError.code === '42P01') {
              console.error('❌ CRITICAL: seller_details table does not exist!')
            } else if (count !== null && count === 0) {
              console.warn('⚠️ seller_details table exists but is empty')
            }

            setSellerDetails(null)
          }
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

  const signOut = async () => {
    try {
      setLoading(true)

      // Log logout event before signing out (silently fails if audit table doesn't exist)
      if (user) {
        try {
          await auditService.logAuthEvent(user.id, 'logout', {
            timestamp: new Date().toISOString(),
          })
        } catch (error) {
          // Audit logging is optional - ignore errors
        }
      }

      const { error } = await supabase.auth.signOut()
      if (error) {
        console.error('Error signing out:', error)
        toast.error('Error signing out')
      } else {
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

        toast.success('Signed out successfully')
      }
    } catch (error) {
      console.error('Error in signOut:', error)
    } finally {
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