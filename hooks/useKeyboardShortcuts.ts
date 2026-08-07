/**
 * useKeyboardShortcuts Hook
 * 
 * React hook for managing keyboard shortcuts and command palette
 * Requirements: 26.2, 26.4
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { keyboardShortcutsService } from '@/lib/services/ai/keyboard-shortcuts';

export function useKeyboardShortcuts(userId: string | null) {
  const router = useRouter();
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  useEffect(() => {
    if (!userId) return;

    // Initialize keyboard shortcuts service
    keyboardShortcutsService.initialize();

    // Register quick action shortcuts
    keyboardShortcutsService.registerQuickActionShortcuts(userId, router);

    // Register command palette shortcut (Ctrl+K)
    keyboardShortcutsService.register({
      key: 'k',
      ctrl: true,
      handler: (e) => {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      },
      description: 'Open Command Palette',
      category: 'system',
    });

    // Register help shortcut (Ctrl+?)
    keyboardShortcutsService.register({
      key: '?',
      ctrl: true,
      handler: (e) => {
        e.preventDefault();
        router.push('/help/keyboard-shortcuts');
      },
      description: 'Show Keyboard Shortcuts Help',
      category: 'system',
    });

    // Cleanup on unmount
    return () => {
      keyboardShortcutsService.destroy();
    };
  }, [userId, router]);

  const openCommandPalette = () => setIsCommandPaletteOpen(true);
  const closeCommandPalette = () => setIsCommandPaletteOpen(false);

  return {
    isCommandPaletteOpen,
    openCommandPalette,
    closeCommandPalette,
  };
}
