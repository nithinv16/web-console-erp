/**
 * Unit tests for Accessibility Manager
 * Tests accessibility preferences and how they are applied to the document.
 * Preferences persist to localStorage and to /api/user/accessibility (fetch is mocked).
 * Requirements: 29.1, 29.2, 29.3, 29.4, 29.5, 29.6, 29.7
 */

import { AccessibilityManager } from '../accessibility'

describe('AccessibilityManager', () => {
  let service: AccessibilityManager
  let fetchMock: jest.Mock
  const root = () => document.documentElement

  beforeEach(() => {
    localStorage.clear()
    root().removeAttribute('style')
    root().className = ''
    fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    global.fetch = fetchMock as any
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    service = new AccessibilityManager()
  })

  afterEach(() => jest.restoreAllMocks())

  describe('updatePreferences', () => {
    it('should update text size and apply it to the root element', async () => {
      const prefs = await service.updatePreferences('user-1', { textSize: 150 })

      expect(prefs.textSize).toBe(150)
      expect(root().style.fontSize).toBe('150%')
      expect(root().style.getPropertyValue('--text-scale')).toBe('1.5')
      expect(service.getPreferences('user-1')?.textSize).toBe(150)
    })

    it('should clamp text size to the supported 100-200% range when applied', async () => {
      await service.updatePreferences('user-1', { textSize: 250 })
      expect(root().style.fontSize).toBe('200%')

      await service.updatePreferences('user-1', { textSize: 50 })
      expect(root().style.fontSize).toBe('100%')
    })

    it('should persist to localStorage and the preferences API', async () => {
      await service.updatePreferences('user-1', { highContrastMode: true })

      const stored = JSON.parse(localStorage.getItem('accessibility_preferences') || '[]')
      expect(stored).toEqual([expect.objectContaining({ userId: 'user-1', highContrastMode: true })])
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/user/accessibility',
        expect.objectContaining({ method: 'POST', headers: { 'Content-Type': 'application/json' } })
      )
    })

    it('should keep the local preferences when the API save fails', async () => {
      fetchMock.mockResolvedValue({ ok: false })

      const prefs = await service.updatePreferences('user-1', { oneHandedMode: true })

      expect(prefs.oneHandedMode).toBe(true)
      expect(localStorage.getItem('accessibility_preferences')).toContain('"oneHandedMode":true')
    })

    it('should start from defaults for a new user', async () => {
      const prefs = await service.updatePreferences('new-user', {})

      expect(prefs).toMatchObject({
        userId: 'new-user',
        textSize: 100,
        highContrastMode: false,
        keyboardNavigationEnabled: true,
        focusIndicatorStyle: 'default',
        language: 'en',
      })
    })
  })

  describe('initialize', () => {
    it('should load preferences from the API and apply them', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ userId: 'user-1', textSize: 175, highContrastMode: true, updatedAt: '2026-01-01T00:00:00Z' }),
      })

      await service.initialize('user-1')

      expect(fetchMock).toHaveBeenCalledWith('/api/user/accessibility?userId=user-1')
      expect(service.getPreferences()?.textSize).toBe(175)
      expect(service.getPreferences()?.updatedAt).toBeInstanceOf(Date)
      expect(root().classList.contains('high-contrast')).toBe(true)
    })

    it('should create and save defaults when nothing is stored', async () => {
      fetchMock.mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true })

      await service.initialize('user-2')

      expect(service.getPreferences()).toMatchObject({ userId: 'user-2', textSize: 100 })
      expect(fetchMock).toHaveBeenLastCalledWith('/api/user/accessibility', expect.objectContaining({ method: 'POST' }))
    })

    it('should restore preferences saved in localStorage by an earlier session', async () => {
      await service.updatePreferences('user-3', { textSize: 120 })

      const next = new AccessibilityManager()
      expect(next.getPreferences('user-3')?.textSize).toBe(120)
    })
  })

  describe('applyHighContrastMode', () => {
    it('should apply a high contrast palette that meets WCAG AA', () => {
      service.applyHighContrastMode(true)

      expect(root().classList.contains('high-contrast')).toBe(true)
      expect(root().style.getPropertyValue('--bg-primary')).toBe('#000000')
      expect(root().style.getPropertyValue('--text-primary')).toBe('#FFFFFF')
    })

    it('should revert to theme defaults when disabled', () => {
      service.applyHighContrastMode(true)
      service.applyHighContrastMode(false)

      expect(root().classList.contains('high-contrast')).toBe(false)
      expect(root().style.getPropertyValue('--bg-primary')).toBe('')
    })
  })

  describe('applyOneHandedMode', () => {
    it('should move controls to the bottom of the screen', () => {
      service.applyOneHandedMode(true)

      expect(root().classList.contains('one-handed-mode')).toBe(true)
      expect(root().style.getPropertyValue('--nav-position')).toBe('bottom')
      expect(root().style.getPropertyValue('--thumb-reach-zone')).toBe('60%')

      service.applyOneHandedMode(false)
      expect(root().style.getPropertyValue('--nav-position')).toBe('')
    })
  })

  describe('applyFocusIndicatorStyle', () => {
    it.each([
      ['default', '2px'],
      ['enhanced', '3px'],
      ['high-visibility', '4px'],
    ] as const)('applies the %s focus outline', (style, width) => {
      service.applyFocusIndicatorStyle(style)
      expect(root().style.getPropertyValue('--focus-outline-width')).toBe(width)
    })
  })

  describe('reduced motion', () => {
    it('should shorten animations when reducedMotion is set', async () => {
      await service.updatePreferences('user-1', { reducedMotion: true })
      expect(root().style.getPropertyValue('--animation-duration')).toBe('0.01ms')

      await service.updatePreferences('user-1', { reducedMotion: false })
      expect(root().style.getPropertyValue('--animation-duration')).toBe('')
    })
  })

  describe('announceToScreenReader', () => {
    it('should write the message into a live region', () => {
      jest.useFakeTimers()
      try {
        service.announceToScreenReader('Saved', 'assertive')
        jest.advanceTimersByTime(150)

        const region = document.getElementById('a11y-announcer')
        expect(region?.getAttribute('role')).toBe('status')
        expect(region?.getAttribute('aria-live')).toBe('assertive')
        expect(region?.textContent).toBe('Saved')
      } finally {
        jest.useRealTimers()
      }
    })
  })

  describe('voice output', () => {
    it('should do nothing (not throw) when speech synthesis is unavailable', async () => {
      await expect(service.speak('hello')).resolves.toBeUndefined()
    })
  })

  describe('keyboard accessibility', () => {
    it('should treat native controls and tabindex>=0 as keyboard accessible', () => {
      const button = document.createElement('button')
      const div = document.createElement('div')
      const tabbable = document.createElement('div')
      tabbable.setAttribute('tabindex', '0')

      expect(service.isKeyboardAccessible(button)).toBe(true)
      expect(service.isKeyboardAccessible(div)).toBe(false)
      expect(service.isKeyboardAccessible(tabbable)).toBe(true)
    })

    it('should make clickable elements focusable and Enter-activatable', () => {
      const div = document.createElement('div')
      const onClick = jest.fn()
      div.onclick = onClick

      service.makeKeyboardAccessible(div, 'button')
      div.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))

      expect(div.getAttribute('tabindex')).toBe('0')
      expect(div.getAttribute('role')).toBe('button')
      expect(onClick).toHaveBeenCalled()
    })
  })

  describe('getAccessibilityStatus', () => {
    afterEach(() => {
      document.body.innerHTML = ''
    })

    it('should report images without alt text', () => {
      document.body.innerHTML = '<img src="a.png"><img src="b.png" alt="b">'

      const status = service.getAccessibilityStatus()

      expect(status.issues).toContain('1 images without alt text')
      expect(status.wcagLevel).toBe('AA')
      expect(status.recommendations.length).toBeGreaterThan(0)
    })
  })
})
