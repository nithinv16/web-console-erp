// @ts-nocheck
/**
 * Accessibility Manager Service
 * 
 * Manages accessibility preferences and features for users with varying abilities.
 * Supports text scaling, high contrast mode, screen reader support, one-handed mode,
 * voice output, and keyboard navigation.
 * 
 * Requirements: 29.1, 29.2, 29.3, 29.4, 29.5, 29.6, 29.7
 */

export interface AccessibilityPreferences {
  userId: string;
  textSize: number; // 100-200%
  highContrastMode: boolean;
  screenReaderEnabled: boolean;
  oneHandedMode: boolean;
  voiceOutputEnabled: boolean;
  keyboardNavigationEnabled: boolean;
  reducedMotion: boolean;
  focusIndicatorStyle: 'default' | 'enhanced' | 'high-visibility';
  language: string;
  updatedAt: Date;
}

export interface AccessibilitySettings {
  textSize: number;
  highContrastMode: boolean;
  screenReaderEnabled: boolean;
  oneHandedMode: boolean;
  voiceOutputEnabled: boolean;
  keyboardNavigationEnabled: boolean;
  reducedMotion: boolean;
  focusIndicatorStyle: 'default' | 'enhanced' | 'high-visibility';
}

export interface VoiceOutputOptions {
  rate: number; // 0.5 to 2.0
  pitch: number; // 0 to 2
  volume: number; // 0 to 1
  language: string;
}

class AccessibilityManager {
  private preferences: Map<string, AccessibilityPreferences> = new Map();
  private currentUserId: string | null = null;
  private voiceSynthesis: SpeechSynthesis | null = null;
  private storageKey = 'accessibility_preferences';

  constructor() {
    if (typeof window !== 'undefined') {
      this.voiceSynthesis = window.speechSynthesis;
      this.loadFromLocalStorage();
      this.detectSystemPreferences();
    }
  }

  /**
   * Initialize accessibility manager for a user
   */
  async initialize(userId: string): Promise<void> {
    this.currentUserId = userId;
    
    // Load user preferences from storage
    const stored = await this.loadUserPreferences(userId);
    if (stored) {
      this.preferences.set(userId, stored);
      await this.applyPreferences(stored);
    } else {
      // Create default preferences
      const defaults = this.getDefaultPreferences(userId);
      this.preferences.set(userId, defaults);
      await this.saveUserPreferences(defaults);
    }
  }

  /**
   * Get default accessibility preferences
   */
  private getDefaultPreferences(userId: string): AccessibilityPreferences {
    return {
      userId,
      textSize: 100,
      highContrastMode: false,
      screenReaderEnabled: false,
      oneHandedMode: false,
      voiceOutputEnabled: false,
      keyboardNavigationEnabled: true,
      reducedMotion: false,
      focusIndicatorStyle: 'default',
      language: 'en',
      updatedAt: new Date()
    };
  }

  /**
   * Detect system-level accessibility preferences
   */
  private detectSystemPreferences(): void {
    if (typeof window === 'undefined') return;

    // Detect prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    
    // Detect prefers-contrast
    const prefersHighContrast = window.matchMedia('(prefers-contrast: high)').matches;
    
    // Detect prefers-color-scheme
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    // Apply system preferences if no user preferences exist
    if (this.currentUserId && !this.preferences.has(this.currentUserId)) {
      const defaults = this.getDefaultPreferences(this.currentUserId);
      defaults.reducedMotion = prefersReducedMotion;
      defaults.highContrastMode = prefersHighContrast;
      this.preferences.set(this.currentUserId, defaults);
    }
  }

  /**
   * Get current user's accessibility preferences
   */
  getPreferences(userId?: string): AccessibilityPreferences | null {
    const id = userId || this.currentUserId;
    if (!id) return null;
    return this.preferences.get(id) || null;
  }

  /**
   * Update accessibility preferences
   */
  async updatePreferences(
    userId: string,
    updates: Partial<AccessibilitySettings>
  ): Promise<AccessibilityPreferences> {
    const current = this.preferences.get(userId) || this.getDefaultPreferences(userId);
    
    const updated: AccessibilityPreferences = {
      ...current,
      ...updates,
      updatedAt: new Date()
    };

    this.preferences.set(userId, updated);
    await this.saveUserPreferences(updated);
    await this.applyPreferences(updated);

    return updated;
  }

  /**
   * Apply accessibility preferences to the application
   */
  async applyPreferences(prefs: AccessibilityPreferences): Promise<void> {
    if (typeof window === 'undefined') return;

    const root = document.documentElement;

    // Apply text size
    this.applyTextSize(prefs.textSize);

    // Apply high contrast mode
    this.applyHighContrastMode(prefs.highContrastMode);

    // Apply one-handed mode
    this.applyOneHandedMode(prefs.oneHandedMode);

    // Apply reduced motion
    if (prefs.reducedMotion) {
      root.style.setProperty('--animation-duration', '0.01ms');
      root.style.setProperty('--transition-duration', '0.01ms');
    } else {
      root.style.removeProperty('--animation-duration');
      root.style.removeProperty('--transition-duration');
    }

    // Apply focus indicator style
    this.applyFocusIndicatorStyle(prefs.focusIndicatorStyle);

    // Enable keyboard navigation
    if (prefs.keyboardNavigationEnabled) {
      this.enableKeyboardNavigation();
    }

    // Announce changes if screen reader is enabled
    if (prefs.screenReaderEnabled) {
      this.announceToScreenReader('Accessibility settings applied');
    }
  }

  /**
   * Apply text size scaling (100-200%)
   * Requirement: 29.1
   */
  applyTextSize(size: number): void {
    if (typeof window === 'undefined') return;
    
    // Clamp between 100 and 200
    const clampedSize = Math.max(100, Math.min(200, size));
    
    const root = document.documentElement;
    root.style.fontSize = `${clampedSize}%`;
    
    // Store in CSS variable for component use
    root.style.setProperty('--text-scale', `${clampedSize / 100}`);
  }

  /**
   * Apply high contrast mode
   * Requirement: 29.2
   */
  applyHighContrastMode(enabled: boolean): void {
    if (typeof window === 'undefined') return;

    const root = document.documentElement;
    
    if (enabled) {
      root.classList.add('high-contrast');
      
      // Set high contrast CSS variables (WCAG AA 4.5:1 ratio)
      root.style.setProperty('--bg-primary', '#000000');
      root.style.setProperty('--text-primary', '#FFFFFF');
      root.style.setProperty('--bg-secondary', '#1A1A1A');
      root.style.setProperty('--text-secondary', '#E0E0E0');
      root.style.setProperty('--border-color', '#FFFFFF');
      root.style.setProperty('--link-color', '#00BFFF');
      root.style.setProperty('--button-bg', '#0066CC');
      root.style.setProperty('--button-text', '#FFFFFF');
      root.style.setProperty('--success-color', '#00FF00');
      root.style.setProperty('--error-color', '#FF0000');
      root.style.setProperty('--warning-color', '#FFFF00');
    } else {
      root.classList.remove('high-contrast');
      
      // Remove custom properties to revert to theme defaults
      root.style.removeProperty('--bg-primary');
      root.style.removeProperty('--text-primary');
      root.style.removeProperty('--bg-secondary');
      root.style.removeProperty('--text-secondary');
      root.style.removeProperty('--border-color');
      root.style.removeProperty('--link-color');
      root.style.removeProperty('--button-bg');
      root.style.removeProperty('--button-text');
      root.style.removeProperty('--success-color');
      root.style.removeProperty('--error-color');
      root.style.removeProperty('--warning-color');
    }
  }

  /**
   * Apply one-handed mode (mobile)
   * Requirement: 29.4
   */
  applyOneHandedMode(enabled: boolean): void {
    if (typeof window === 'undefined') return;

    const root = document.documentElement;
    
    if (enabled) {
      root.classList.add('one-handed-mode');
      
      // Move controls to bottom half of screen
      root.style.setProperty('--nav-position', 'bottom');
      root.style.setProperty('--action-buttons-position', 'bottom');
      root.style.setProperty('--thumb-reach-zone', '60%'); // Bottom 60% of screen
    } else {
      root.classList.remove('one-handed-mode');
      
      root.style.removeProperty('--nav-position');
      root.style.removeProperty('--action-buttons-position');
      root.style.removeProperty('--thumb-reach-zone');
    }
  }

  /**
   * Apply focus indicator style
   * Requirement: 29.6
   */
  applyFocusIndicatorStyle(style: 'default' | 'enhanced' | 'high-visibility'): void {
    if (typeof window === 'undefined') return;

    const root = document.documentElement;
    
    switch (style) {
      case 'enhanced':
        root.style.setProperty('--focus-outline-width', '3px');
        root.style.setProperty('--focus-outline-color', '#0066CC');
        root.style.setProperty('--focus-outline-offset', '2px');
        break;
      case 'high-visibility':
        root.style.setProperty('--focus-outline-width', '4px');
        root.style.setProperty('--focus-outline-color', '#FF00FF');
        root.style.setProperty('--focus-outline-offset', '3px');
        root.style.setProperty('--focus-background', 'rgba(255, 255, 0, 0.2)');
        break;
      default:
        root.style.setProperty('--focus-outline-width', '2px');
        root.style.setProperty('--focus-outline-color', '#0066CC');
        root.style.setProperty('--focus-outline-offset', '1px');
        root.style.removeProperty('--focus-background');
    }
  }

  /**
   * Enable keyboard navigation
   * Requirement: 29.6
   */
  enableKeyboardNavigation(): void {
    if (typeof window === 'undefined') return;

    // Ensure all interactive elements are keyboard accessible
    document.addEventListener('keydown', this.handleKeyboardNavigation.bind(this));
    
    // Show focus indicators on keyboard navigation
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        document.body.classList.add('keyboard-navigation');
      }
    });
    
    document.addEventListener('mousedown', () => {
      document.body.classList.remove('keyboard-navigation');
    });
  }

  /**
   * Handle keyboard navigation
   */
  private handleKeyboardNavigation(event: KeyboardEvent): void {
    // Skip if user is typing in an input
    const target = event.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
      return;
    }

    // Handle common keyboard shortcuts
    switch (event.key) {
      case 'Escape':
        // Close modals, dropdowns, etc.
        this.closeActiveOverlays();
        break;
      case '/':
        // Focus search
        if (!event.ctrlKey && !event.metaKey) {
          event.preventDefault();
          this.focusSearch();
        }
        break;
      case '?':
        // Show keyboard shortcuts help
        if (!event.ctrlKey && !event.metaKey) {
          event.preventDefault();
          this.showKeyboardShortcutsHelp();
        }
        break;
    }
  }

  /**
   * Announce message to screen reader
   * Requirement: 29.3
   */
  announceToScreenReader(message: string, priority: 'polite' | 'assertive' = 'polite'): void {
    if (typeof window === 'undefined') return;

    // Create or get announcement region
    let announcer = document.getElementById('a11y-announcer');
    if (!announcer) {
      announcer = document.createElement('div');
      announcer.id = 'a11y-announcer';
      announcer.setAttribute('role', 'status');
      announcer.setAttribute('aria-live', priority);
      announcer.setAttribute('aria-atomic', 'true');
      announcer.className = 'sr-only';
      announcer.style.cssText = `
        position: absolute;
        left: -10000px;
        width: 1px;
        height: 1px;
        overflow: hidden;
      `;
      document.body.appendChild(announcer);
    }

    // Update aria-live if priority changed
    announcer.setAttribute('aria-live', priority);

    // Clear and set new message
    announcer.textContent = '';
    setTimeout(() => {
      announcer!.textContent = message;
    }, 100);
  }

  /**
   * Speak text using voice synthesis
   * Requirement: 29.5
   */
  async speak(text: string, options?: Partial<VoiceOutputOptions>): Promise<void> {
    if (!this.voiceSynthesis) {
      console.warn('Speech synthesis not available');
      return;
    }

    const prefs = this.getPreferences();
    if (!prefs?.voiceOutputEnabled) {
      return;
    }

    // Cancel any ongoing speech
    this.voiceSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    
    // Apply options
    utterance.rate = options?.rate || 1.0;
    utterance.pitch = options?.pitch || 1.0;
    utterance.volume = options?.volume || 1.0;
    utterance.lang = options?.language || prefs.language || 'en-IN';

    // Get appropriate voice
    const voices = this.voiceSynthesis.getVoices();
    const voice = voices.find(v => v.lang.startsWith(utterance.lang)) || voices[0];
    if (voice) {
      utterance.voice = voice;
    }

    return new Promise((resolve, reject) => {
      utterance.onend = () => resolve();
      utterance.onerror = (error) => reject(error);
      this.voiceSynthesis!.speak(utterance);
    });
  }

  /**
   * Stop current voice output
   */
  stopSpeaking(): void {
    if (this.voiceSynthesis) {
      this.voiceSynthesis.cancel();
    }
  }

  /**
   * Check if element is keyboard accessible
   */
  isKeyboardAccessible(element: HTMLElement): boolean {
    const tabIndex = element.getAttribute('tabindex');
    const isInteractive = ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(element.tagName);
    
    return isInteractive || (tabIndex !== null && parseInt(tabIndex) >= 0);
  }

  /**
   * Make element keyboard accessible
   */
  makeKeyboardAccessible(element: HTMLElement, role?: string): void {
    if (!this.isKeyboardAccessible(element)) {
      element.setAttribute('tabindex', '0');
    }
    
    if (role) {
      element.setAttribute('role', role);
    }

    // Add keyboard event handlers if it's a clickable element
    if (element.onclick) {
      element.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          element.click();
        }
      });
    }
  }

  /**
   * Save preferences to local storage
   */
  private saveToLocalStorage(): void {
    if (typeof window === 'undefined') return;

    const data = Array.from(this.preferences.entries()).map(([userId, prefs]) => ({
      userId,
      ...prefs
    }));

    localStorage.setItem(this.storageKey, JSON.stringify(data));
  }

  /**
   * Load preferences from local storage
   */
  private loadFromLocalStorage(): void {
    if (typeof window === 'undefined') return;

    const stored = localStorage.getItem(this.storageKey);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        data.forEach((prefs: AccessibilityPreferences) => {
          this.preferences.set(prefs.userId, {
            ...prefs,
            updatedAt: new Date(prefs.updatedAt)
          });
        });
      } catch (error) {
        console.error('Failed to load accessibility preferences:', error);
      }
    }
  }

  /**
   * Save user preferences to database
   */
  private async saveUserPreferences(prefs: AccessibilityPreferences): Promise<void> {
    try {
      // Save to local storage
      this.saveToLocalStorage();

      // Save to database via API
      const response = await fetch('/api/user/accessibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prefs)
      });

      if (!response.ok) {
        throw new Error('Failed to save preferences to server');
      }
    } catch (error) {
      console.error('Failed to save accessibility preferences:', error);
      // Continue with local storage only
    }
  }

  /**
   * Load user preferences from database
   */
  private async loadUserPreferences(userId: string): Promise<AccessibilityPreferences | null> {
    try {
      const response = await fetch(`/api/user/accessibility?userId=${userId}`);
      
      if (response.ok) {
        const data = await response.json();
        return {
          ...data,
          updatedAt: new Date(data.updatedAt)
        };
      }
    } catch (error) {
      console.error('Failed to load accessibility preferences:', error);
    }

    // Fallback to local storage
    return this.preferences.get(userId) || null;
  }

  /**
   * Close active overlays (modals, dropdowns, etc.)
   */
  private closeActiveOverlays(): void {
    // Dispatch custom event that components can listen to
    window.dispatchEvent(new CustomEvent('closeOverlays'));
  }

  /**
   * Focus search input
   */
  private focusSearch(): void {
    const searchInput = document.querySelector<HTMLInputElement>('input[type="search"], input[name="search"]');
    if (searchInput) {
      searchInput.focus();
    }
  }

  /**
   * Show keyboard shortcuts help
   */
  private showKeyboardShortcutsHelp(): void {
    window.dispatchEvent(new CustomEvent('showKeyboardShortcuts'));
  }

  /**
   * Get accessibility status report
   */
  getAccessibilityStatus(): {
    wcagLevel: 'A' | 'AA' | 'AAA';
    issues: string[];
    recommendations: string[];
  } {
    const issues: string[] = [];
    const recommendations: string[] = [];

    // Check for common accessibility issues
    if (typeof window !== 'undefined') {
      // Check for images without alt text
      const imagesWithoutAlt = document.querySelectorAll('img:not([alt])');
      if (imagesWithoutAlt.length > 0) {
        issues.push(`${imagesWithoutAlt.length} images without alt text`);
      }

      // Check for buttons without labels
      const buttonsWithoutLabels = document.querySelectorAll('button:not([aria-label]):not(:has(text))');
      if (buttonsWithoutLabels.length > 0) {
        issues.push(`${buttonsWithoutLabels.length} buttons without labels`);
      }

      // Check for form inputs without labels
      const inputsWithoutLabels = document.querySelectorAll('input:not([aria-label]):not([id])');
      if (inputsWithoutLabels.length > 0) {
        issues.push(`${inputsWithoutLabels.length} form inputs without labels`);
      }
    }

    // Determine WCAG level
    let wcagLevel: 'A' | 'AA' | 'AAA' = 'AAA';
    if (issues.length > 5) {
      wcagLevel = 'A';
    } else if (issues.length > 0) {
      wcagLevel = 'AA';
    }

    // Generate recommendations
    if (issues.length > 0) {
      recommendations.push('Add descriptive alt text to all images');
      recommendations.push('Ensure all interactive elements have accessible labels');
      recommendations.push('Test with screen readers (NVDA, JAWS)');
    }

    return { wcagLevel, issues, recommendations };
  }
}

// Export singleton instance
export const accessibilityManager = new AccessibilityManager();

// Export class for testing
export { AccessibilityManager };
