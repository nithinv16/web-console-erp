/**
 * useSessionSecurity Hook
 * 
 * React hook for monitoring and managing session security on the client side
 */

import { useEffect, useCallback, useRef } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { getSessionSecurityService } from '@/lib/services/session-security'
import toast from 'react-hot-toast'

export interface UseSessionSecurityOptions {
  enableMonitoring?: boolean
  checkInterval?: number // milliseconds
  onSessionInvalid?: () => void
  onSessionWarning?: (reason: string) => void
}

export function useSessionSecurity(options: UseSessionSecurityOptions = {}) {
  const {
    enableMonitoring = true,
    checkInterval = 60000, // Check every minute
    onSessionInvalid,
    onSessionWarning,
  } = options

  const { user, session, signOut, updateActivity } = useAuth()
  const checkIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const sessionService = getSessionSecurityService()

  /**
   * Check if current session is valid
   */
  const checkSession = useCallback(async () => {
    if (!user?.id || !session || !user?.company_id) {
      return
    }

    try {
      // Get session ID from Supabase session
      const sessionId = session.access_token

      // Validate session
      const validation = await sessionService.validateSession(
        sessionId,
        user.id,
        user.company_id,
        'client', // IP will be validated server-side
        navigator.userAgent
      )

      if (!validation.valid) {
        console.warn('Session validation failed:', validation.reason)

        if (validation.action === 'terminate') {
          toast.error(`Session terminated: ${validation.reason}`)
          if (onSessionInvalid) {
            onSessionInvalid()
          } else {
            await signOut()
          }
        } else if (validation.action === 'warn') {
          toast(`Session warning: ${validation.reason}`, { icon: '⚠️' })
          if (onSessionWarning) {
            onSessionWarning(validation.reason || 'Unknown warning')
          }
        }
      }
    } catch (error) {
      console.error('Session check error:', error)
    }
  }, [user, session, sessionService, onSessionInvalid, onSessionWarning, signOut])

  /**
   * Get active sessions for current user
   */
  const getActiveSessions = useCallback(async () => {
    if (!user?.id) {
      return []
    }

    try {
      return await sessionService.getActiveSessions(user.id)
    } catch (error) {
      console.error('Error fetching active sessions:', error)
      return []
    }
  }, [user, sessionService])

  /**
   * Terminate a specific session
   */
  const terminateSession = useCallback(
    async (sessionId: string) => {
      try {
        await sessionService.terminateSession(sessionId)
        toast.success('Session terminated successfully')
      } catch (error) {
        console.error('Error terminating session:', error)
        toast.error('Failed to terminate session')
        throw error
      }
    },
    [sessionService]
  )

  /**
   * Terminate all other sessions
   */
  const terminateOtherSessions = useCallback(async () => {
    if (!user?.id || !session) {
      return
    }

    try {
      const sessionId = session.access_token
      await sessionService.terminateOtherSessions(user.id, sessionId)
      toast.success('All other sessions terminated')
    } catch (error) {
      console.error('Error terminating other sessions:', error)
      toast.error('Failed to terminate other sessions')
      throw error
    }
  }, [user, session, sessionService])

  /**
   * Get session statistics
   */
  const getSessionStatistics = useCallback(async () => {
    if (!user?.id) {
      return null
    }

    try {
      return await sessionService.getSessionStatistics(user.id)
    } catch (error) {
      console.error('Error fetching session statistics:', error)
      return null
    }
  }, [user, sessionService])

  /**
   * Track user activity
   */
  const trackActivity = useCallback(() => {
    updateActivity()
  }, [updateActivity])

  // Set up periodic session checking
  useEffect(() => {
    if (!enableMonitoring || !user || !session) {
      return
    }

    // Initial check
    checkSession()

    // Set up interval for periodic checks
    checkIntervalRef.current = setInterval(checkSession, checkInterval)

    return () => {
      if (checkIntervalRef.current) {
        clearInterval(checkIntervalRef.current)
      }
    }
  }, [enableMonitoring, user, session, checkSession, checkInterval])

  // Track user activity on interactions
  useEffect(() => {
    if (!enableMonitoring || !user || !session) {
      return
    }

    const activityEvents = ['mousedown', 'keydown', 'scroll', 'touchstart']

    activityEvents.forEach((event) => {
      window.addEventListener(event, trackActivity)
    })

    return () => {
      activityEvents.forEach((event) => {
        window.removeEventListener(event, trackActivity)
      })
    }
  }, [enableMonitoring, user, session, trackActivity])

  return {
    checkSession,
    getActiveSessions,
    terminateSession,
    terminateOtherSessions,
    getSessionStatistics,
    trackActivity,
  }
}
