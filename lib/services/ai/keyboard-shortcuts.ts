// @ts-nocheck
/**
 * Keyboard Shortcuts Service
 * 
 * Manages keyboard shortcuts for common tasks
 * Requirements: 26.2, 26.4
 */

import { quickActionsService, QuickAction } from './quick-actions';

export interface ShortcutHandler {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  meta?: boolean;
  handler: (event: KeyboardEvent) => void | Promise<void>;
  description: string;
  category?: string;
}

class KeyboardShortcutsService {
  private shortcuts: Map<string, ShortcutHandler> = new Map();
  private isEnabled: boolean = true;
  private listeners: Array<(event: KeyboardEvent) => void> = [];

  /**
   * Initialize keyboard shortcuts
   */
  initialize(): void {
    if (typeof window === 'undefined') return;

    // Register global keyboard event listener
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!this.isEnabled) return;

      // Don't trigger shortcuts when typing in input fields
      const target = event.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        // Allow Ctrl+K for command palette even in input fields
        if (!(event.ctrlKey && event.key.toLowerCase() === 'k')) {
          return;
        }
      }

      const shortcutKey = this.getShortcutKey(event);
      const handler = this.shortcuts.get(shortcutKey);

      if (handler) {
        event.preventDefault();
        handler.handler(event);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    this.listeners.push(handleKeyDown);
  }

  /**
   * Clean up event listeners
   */
  destroy(): void {
    if (typeof window === 'undefined') return;

    this.listeners.forEach(listener => {
      window.removeEventListener('keydown', listener);
    });
    this.listeners = [];
  }

  /**
   * Register a keyboard shortcut
   */
  register(shortcut: ShortcutHandler): void {
    const key = this.getShortcutKeyFromHandler(shortcut);
    this.shortcuts.set(key, shortcut);
  }

  /**
   * Unregister a keyboard shortcut
   */
  unregister(key: string): void {
    this.shortcuts.delete(key);
  }

  /**
   * Register shortcuts from quick actions
   */
  async registerQuickActionShortcuts(userId: string, router: any): Promise<void> {
    await quickActionsService.initialize(userId);
    const actions = quickActionsService.getAllActions();

    actions.forEach(action => {
      if (action.shortcut) {
        this.registerActionShortcut(action, router);
      }
    });
  }

  /**
   * Register a shortcut for a quick action
   */
  private registerActionShortcut(action: QuickAction, router: any): void {
    if (!action.shortcut) return;

    const parts = action.shortcut.split('+').map(p => p.trim());
    const key = parts[parts.length - 1].toLowerCase();
    const ctrl = parts.includes('Ctrl');
    const shift = parts.includes('Shift');
    const alt = parts.includes('Alt');
    const meta = parts.includes('Meta') || parts.includes('Cmd');

    this.register({
      key,
      ctrl,
      shift,
      alt,
      meta,
      handler: async () => {
        await quickActionsService.trackActionUsage(action.id);
        if (action.handler) {
          await action.handler();
        } else if (action.route) {
          router.push(action.route);
        }
      },
      description: action.name,
      category: action.category,
    });
  }

  /**
   * Get shortcut key from event
   */
  private getShortcutKey(event: KeyboardEvent): string {
    const parts: string[] = [];
    
    if (event.ctrlKey) parts.push('ctrl');
    if (event.shiftKey) parts.push('shift');
    if (event.altKey) parts.push('alt');
    if (event.metaKey) parts.push('meta');
    
    parts.push(event.key.toLowerCase());
    
    return parts.join('+');
  }

  /**
   * Get shortcut key from handler definition
   */
  private getShortcutKeyFromHandler(handler: ShortcutHandler): string {
    const parts: string[] = [];
    
    if (handler.ctrl) parts.push('ctrl');
    if (handler.shift) parts.push('shift');
    if (handler.alt) parts.push('alt');
    if (handler.meta) parts.push('meta');
    
    parts.push(handler.key.toLowerCase());
    
    return parts.join('+');
  }

  /**
   * Get all registered shortcuts
   */
  getAllShortcuts(): ShortcutHandler[] {
    return Array.from(this.shortcuts.values());
  }

  /**
   * Get shortcuts by category
   */
  getShortcutsByCategory(category: string): ShortcutHandler[] {
    return Array.from(this.shortcuts.values())
      .filter(s => s.category === category);
  }

  /**
   * Enable/disable shortcuts
   */
  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
  }

  /**
   * Check if shortcuts are enabled
   */
  isShortcutsEnabled(): boolean {
    return this.isEnabled;
  }

  /**
   * Format shortcut for display
   */
  formatShortcut(handler: ShortcutHandler): string {
    const parts: string[] = [];
    
    if (handler.ctrl) parts.push('Ctrl');
    if (handler.shift) parts.push('Shift');
    if (handler.alt) parts.push('Alt');
    if (handler.meta) parts.push('⌘');
    
    parts.push(handler.key.toUpperCase());
    
    return parts.join('+');
  }
}

// Export singleton instance
export const keyboardShortcutsService = new KeyboardShortcutsService();

// Export types
export type { KeyboardShortcutsService };
