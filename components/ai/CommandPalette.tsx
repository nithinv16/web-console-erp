'use client';

/**
 * Command Palette Component
 * 
 * Provides a searchable command palette (Ctrl+K) for quick access to actions
 * Requirements: 26.2, 26.4
 */

import { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { quickActionsService, QuickAction } from '@/lib/services/ai/quick-actions';
import { keyboardShortcutsService } from '@/lib/services/ai/keyboard-shortcuts';

interface CommandPaletteProps {
  userId: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function CommandPalette({ userId, isOpen, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [actions, setActions] = useState<QuickAction[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      loadActions();
      // Focus input when opened
      setTimeout(() => inputRef.current?.focus(), 100);
    } else {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [isOpen, userId]);

  const loadActions = async () => {
    await quickActionsService.initialize(userId);
    const allActions = quickActionsService.getAllActions();
    setActions(allActions);
  };

  const filteredActions = useMemo(() => {
    if (!query.trim()) {
      // Show most used actions when no query
      return quickActionsService.getMostUsedActions(10);
    }
    return quickActionsService.searchActions(query);
  }, [query, actions]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => 
          prev < filteredActions.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => prev > 0 ? prev - 1 : 0);
        break;
      case 'Enter':
        e.preventDefault();
        if (filteredActions[selectedIndex]) {
          handleActionSelect(filteredActions[selectedIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        onClose();
        break;
    }
  };

  const handleActionSelect = async (action: QuickAction) => {
    onClose();
    
    // Track usage
    await quickActionsService.trackActionUsage(action.id);

    // Execute action
    if (action.handler) {
      await action.handler();
    } else if (action.route) {
      router.push(action.route);
    }
  };

  const getCategoryIcon = (category: QuickAction['category']) => {
    switch (category) {
      case 'sales':
        return 'shopping_cart';
      case 'inventory':
        return 'inventory_2';
      case 'finance':
        return 'account_balance';
      case 'reports':
        return 'assessment';
      case 'settings':
        return 'settings';
      case 'custom':
        return 'star';
      default:
        return 'bolt';
    }
  };

  const getCategoryColor = (category: QuickAction['category']) => {
    switch (category) {
      case 'sales':
        return 'text-green-600 bg-green-50';
      case 'inventory':
        return 'text-blue-600 bg-blue-50';
      case 'finance':
        return 'text-purple-600 bg-purple-50';
      case 'reports':
        return 'text-orange-600 bg-orange-50';
      case 'settings':
        return 'text-gray-600 bg-gray-50';
      case 'custom':
        return 'text-yellow-600 bg-yellow-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Command Palette */}
      <div className="relative w-full max-w-2xl bg-white rounded-xl shadow-2xl overflow-hidden">
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200">
          <span className="material-icons text-gray-400">search</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or search..."
            className="flex-1 outline-none text-lg"
          />
          <kbd className="px-2 py-1 text-xs font-semibold text-gray-500 bg-gray-100 border border-gray-300 rounded">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto">
          {filteredActions.length === 0 ? (
            <div className="px-4 py-8 text-center text-gray-500">
              <span className="material-icons text-4xl mb-2 opacity-50">search_off</span>
              <p>No actions found</p>
            </div>
          ) : (
            <div className="py-2">
              {filteredActions.map((action, index) => (
                <button
                  key={action.id}
                  onClick={() => handleActionSelect(action)}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`
                    w-full px-4 py-3 flex items-center gap-3 text-left transition-colors
                    ${index === selectedIndex 
                      ? 'bg-blue-50 border-l-4 border-blue-600' 
                      : 'border-l-4 border-transparent hover:bg-gray-50'
                    }
                  `}
                >
                  {/* Category Badge */}
                  <div className={`p-2 rounded-lg ${getCategoryColor(action.category)}`}>
                    <span className="material-icons text-lg">
                      {action.icon}
                    </span>
                  </div>

                  {/* Action Info */}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-gray-900 truncate">
                      {action.label}
                    </div>
                    <div className="text-sm text-gray-500 capitalize">
                      {action.category}
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="flex items-center gap-2">
                    {action.frequency > 0 && (
                      <div className="text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded">
                        Used {action.frequency}x
                      </div>
                    )}
                    {action.shortcut && (
                      <kbd className="px-2 py-1 text-xs font-semibold text-gray-600 bg-gray-100 border border-gray-300 rounded">
                        {action.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-gray-200 bg-gray-50 flex items-center justify-between text-xs text-gray-500">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white border border-gray-300 rounded">↑</kbd>
              <kbd className="px-1.5 py-0.5 bg-white border border-gray-300 rounded">↓</kbd>
              Navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 bg-white border border-gray-300 rounded">↵</kbd>
              Select
            </span>
          </div>
          <button
            onClick={() => router.push('/settings/keyboard-shortcuts')}
            className="text-blue-600 hover:text-blue-700 font-medium"
          >
            View all shortcuts
          </button>
        </div>
      </div>
    </div>
  );
}
