// @ts-nocheck
/**
 * Session Security Service
 * 
 * Implements secure session management including:
 * - Session timeout configuration
 * - Concurrent session limits
 * - Session hijacking prevention
 * - Device tracking
 * - Session activity monitoring
 */

import { createClient } from '@/lib/supabase'
import crypto from 'crypto'

export interface SessionDevice {
  id: string
  user_id: string
  session_id: string
  device_fingerprint: string
  device_type: string
  browser: string
  os: string
  ip_address: string
  user_agent: string
  last_activity: string
  created_at: string
  is_active: boolean
}

export interface SessionConfig {
  timeout_minutes: number
  max_concurrent_sessions: number
  enable_device_tracking: boolean
  enable_ip_validation: boolean
  enable_fingerprint_validation: boolean
}

export interface SessionValidationResult {
  valid: boolean
  reason?: string
  action?: 'terminate' | 'warn' | 'none'
}

export class SessionSecurityService {
  private supabase = createClient()
  private defaultConfig: SessionConfig = {
    timeout_minutes: 30,
    max_concurrent_sessions: 3,
    enable_device_tracking: true,
    enable_ip_validation: true,
    enable_fingerprint_validation: true,
  }

  /**
   * Get session configuration for a company
   */
  async getSessionConfig(companyId: string): Promise<SessionConfig> {
    try {
      const { data, error } = await this.supabase
        .from('erp_system_settings')
        .select('value')
        .eq('company_id', companyId)
        .eq('key', 'session_security_config')
        .single()

      if (error || !data) {
        return this.defaultConfig
      }

      return { ...this.defaultConfig, ...data.value }
    } catch (error) {
      console.error('Error fetching session config:', error)
      return this.defaultConfig
    }
  }

  /**
   * Update session configuration
   */
  async updateSessionConfig(
    companyId: string,
    config: Partial<SessionConfig>
  ): Promise<void> {
    const currentConfig = await this.getSessionConfig(companyId)
    const newConfig = { ...currentConfig, ...config }

    await this.supabase
      .from('erp_system_settings')
      .upsert({
        company_id: companyId,
        key: 'session_security_config',
        value: newConfig,
        updated_at: new Date().toISOString(),
      })
  }

  /**
   * Generate device fingerprint
   */
  generateDeviceFingerprint(userAgent: string, ipAddress: string): string {
    const data = `${userAgent}|${ipAddress}`
    return crypto.createHash('sha256').update(data).digest('hex')
  }

  /**
   * Parse user agent to extract device info
   */
  parseUserAgent(userAgent: string): {
    device_type: string
    browser: string
    os: string
  } {
    const ua = userAgent.toLowerCase()
    
    // Detect device type
    let device_type = 'desktop'
    if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) {
      device_type = 'mobile'
    } else if (ua.includes('tablet') || ua.includes('ipad')) {
      device_type = 'tablet'
    }

    // Detect browser
    let browser = 'unknown'
    if (ua.includes('chrome')) browser = 'Chrome'
    else if (ua.includes('firefox')) browser = 'Firefox'
    else if (ua.includes('safari')) browser = 'Safari'
    else if (ua.includes('edge')) browser = 'Edge'
    else if (ua.includes('opera')) browser = 'Opera'

    // Detect OS
    let os = 'unknown'
    if (ua.includes('windows')) os = 'Windows'
    else if (ua.includes('mac')) os = 'macOS'
    else if (ua.includes('linux')) os = 'Linux'
    else if (ua.includes('android')) os = 'Android'
    else if (ua.includes('ios') || ua.includes('iphone') || ua.includes('ipad')) os = 'iOS'

    return { device_type, browser, os }
  }

  /**
   * Track new session device
   */
  async trackSessionDevice(
    userId: string,
    sessionId: string,
    userAgent: string,
    ipAddress: string
  ): Promise<SessionDevice> {
    const deviceFingerprint = this.generateDeviceFingerprint(userAgent, ipAddress)
    const deviceInfo = this.parseUserAgent(userAgent)

    const sessionDevice = {
      user_id: userId,
      session_id: sessionId,
      device_fingerprint: deviceFingerprint,
      device_type: deviceInfo.device_type,
      browser: deviceInfo.browser,
      os: deviceInfo.os,
      ip_address: ipAddress,
      user_agent: userAgent,
      last_activity: new Date().toISOString(),
      is_active: true,
    }

    const { data, error } = await this.supabase
      .from('session_devices')
      .insert(sessionDevice)
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to track session device: ${error.message}`)
    }

    return data
  }

  /**
   * Update session activity
   */
  async updateSessionActivity(sessionId: string): Promise<void> {
    await this.supabase
      .from('session_devices')
      .update({
        last_activity: new Date().toISOString(),
      })
      .eq('session_id', sessionId)
  }

  /**
   * Get active sessions for user
   */
  async getActiveSessions(userId: string): Promise<SessionDevice[]> {
    const { data, error } = await this.supabase
      .from('session_devices')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .order('last_activity', { ascending: false })

    if (error) {
      throw new Error(`Failed to fetch active sessions: ${error.message}`)
    }

    return data || []
  }

  /**
   * Check concurrent session limit
   */
  async checkConcurrentSessionLimit(
    userId: string,
    companyId: string
  ): Promise<{ allowed: boolean; activeCount: number; maxAllowed: number }> {
    const config = await this.getSessionConfig(companyId)
    const activeSessions = await this.getActiveSessions(userId)

    return {
      allowed: activeSessions.length < config.max_concurrent_sessions,
      activeCount: activeSessions.length,
      maxAllowed: config.max_concurrent_sessions,
    }
  }

  /**
   * Terminate oldest session if limit exceeded
   */
  async enforceSessionLimit(userId: string, companyId: string): Promise<void> {
    const config = await this.getSessionConfig(companyId)
    const activeSessions = await this.getActiveSessions(userId)

    if (activeSessions.length >= config.max_concurrent_sessions) {
      // Terminate the oldest session
      const oldestSession = activeSessions[activeSessions.length - 1]
      await this.terminateSession(oldestSession.session_id)
    }
  }

  /**
   * Validate session security
   */
  async validateSession(
    sessionId: string,
    userId: string,
    companyId: string,
    currentIp: string,
    currentUserAgent: string
  ): Promise<SessionValidationResult> {
    const config = await this.getSessionConfig(companyId)

    // Get session device info
    const { data: sessionDevice, error } = await this.supabase
      .from('session_devices')
      .select('*')
      .eq('session_id', sessionId)
      .eq('user_id', userId)
      .eq('is_active', true)
      .single()

    if (error || !sessionDevice) {
      return {
        valid: false,
        reason: 'Session not found or inactive',
        action: 'terminate',
      }
    }

    // Check session timeout - DISABLED: Users stay logged in until manual logout
    // const lastActivity = new Date(sessionDevice.last_activity)
    // const now = new Date()
    // const minutesSinceActivity = (now.getTime() - lastActivity.getTime()) / (1000 * 60)

    // if (minutesSinceActivity > config.timeout_minutes) {
    //   await this.terminateSession(sessionId)
    //   return {
    //     valid: false,
    //     reason: 'Session timeout due to inactivity',
    //     action: 'terminate',
    //   }
    // }

    // Validate IP address if enabled
    if (config.enable_ip_validation && sessionDevice.ip_address !== currentIp) {
      return {
        valid: false,
        reason: 'IP address mismatch - possible session hijacking',
        action: 'terminate',
      }
    }

    // Validate device fingerprint if enabled
    if (config.enable_fingerprint_validation) {
      const currentFingerprint = this.generateDeviceFingerprint(currentUserAgent, currentIp)
      if (sessionDevice.device_fingerprint !== currentFingerprint) {
        return {
          valid: false,
          reason: 'Device fingerprint mismatch - possible session hijacking',
          action: 'terminate',
        }
      }
    }

    // Update activity
    await this.updateSessionActivity(sessionId)

    return {
      valid: true,
      action: 'none',
    }
  }

  /**
   * Terminate a specific session
   */
  async terminateSession(sessionId: string): Promise<void> {
    await this.supabase
      .from('session_devices')
      .update({
        is_active: false,
        terminated_at: new Date().toISOString(),
      })
      .eq('session_id', sessionId)
  }

  /**
   * Terminate all sessions for a user
   */
  async terminateAllSessions(userId: string): Promise<void> {
    await this.supabase
      .from('session_devices')
      .update({
        is_active: false,
        terminated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('is_active', true)
  }

  /**
   * Terminate all sessions except current
   */
  async terminateOtherSessions(userId: string, currentSessionId: string): Promise<void> {
    await this.supabase
      .from('session_devices')
      .update({
        is_active: false,
        terminated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('is_active', true)
      .neq('session_id', currentSessionId)
  }

  /**
   * Clean up expired sessions
   */
  async cleanupExpiredSessions(companyId: string): Promise<number> {
    const config = await this.getSessionConfig(companyId)
    const cutoffTime = new Date()
    cutoffTime.setMinutes(cutoffTime.getMinutes() - config.timeout_minutes)

    const { data, error } = await this.supabase
      .from('session_devices')
      .update({
        is_active: false,
        terminated_at: new Date().toISOString(),
      })
      .eq('is_active', true)
      .lt('last_activity', cutoffTime.toISOString())
      .select()

    if (error) {
      console.error('Error cleaning up expired sessions:', error)
      return 0
    }

    return data?.length || 0
  }

  /**
   * Get session statistics for a user
   */
  async getSessionStatistics(userId: string): Promise<{
    total_sessions: number
    active_sessions: number
    devices: {
      desktop: number
      mobile: number
      tablet: number
    }
    browsers: Record<string, number>
    locations: Record<string, number>
  }> {
    const { data: sessions, error } = await this.supabase
      .from('session_devices')
      .select('*')
      .eq('user_id', userId)

    if (error || !sessions) {
      return {
        total_sessions: 0,
        active_sessions: 0,
        devices: { desktop: 0, mobile: 0, tablet: 0 },
        browsers: {},
        locations: {},
      }
    }

    const activeSessions = sessions.filter(s => s.is_active)
    const devices = { desktop: 0, mobile: 0, tablet: 0 }
    const browsers: Record<string, number> = {}
    const locations: Record<string, number> = {}

    sessions.forEach(session => {
      // Count devices
      if (session.device_type === 'desktop') devices.desktop++
      else if (session.device_type === 'mobile') devices.mobile++
      else if (session.device_type === 'tablet') devices.tablet++

      // Count browsers
      browsers[session.browser] = (browsers[session.browser] || 0) + 1

      // Count locations (by IP)
      locations[session.ip_address] = (locations[session.ip_address] || 0) + 1
    })

    return {
      total_sessions: sessions.length,
      active_sessions: activeSessions.length,
      devices,
      browsers,
      locations,
    }
  }

  /**
   * Log security event
   */
  async logSecurityEvent(
    userId: string,
    sessionId: string,
    eventType: string,
    details: Record<string, any>
  ): Promise<void> {
    await this.supabase.from('erp_audit_logs').insert({
      user_id: userId,
      action: `session_${eventType}`,
      table_name: 'session_devices',
      record_id: sessionId,
      changes: details,
      ip_address: details.ip_address,
      user_agent: details.user_agent,
      created_at: new Date().toISOString(),
    })
  }
}

/**
 * Create singleton instance
 */
let sessionSecurityServiceInstance: SessionSecurityService | null = null

export function getSessionSecurityService(): SessionSecurityService {
  if (!sessionSecurityServiceInstance) {
    sessionSecurityServiceInstance = new SessionSecurityService()
  }
  return sessionSecurityServiceInstance
}
