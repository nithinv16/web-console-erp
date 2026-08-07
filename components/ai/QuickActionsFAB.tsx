'use client';

/**
 * Quick Actions Floating Action Button (FAB)
 * 
 * Displays the 5 most common actions in a floating button menu
 * Requirements: 26.1, 26.3
 */

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { quickActionsService, QuickAction } from '@/lib/services/ai/quick-actions';

interface QuickActionsFABProps {
  userId: string;
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  className?: string;
}

export default function QuickActionsFAB({ 
  userId, 
  position = 'bottom-right',
  className = '' 
}: QuickActionsFABProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [actions, setActions] = useState<QuickAction[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadActions();
  }, [userId]);

  const loadActions = async () => {
    try {
      setIsLoading(true);
      await quickActionsService.initialize(userId);
      const mostUsed = quickActionsService.getMostUsedActions(5);
      setActions(mostUsed);
    } catch (error) {
      console.error('Error loading quick actions:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleActionClick = async (action: QuickAction) => {
    setIsOpen(false);
    
    // Track usage
    const startTime = Date.now();
    await quickActionsService.trackActionUsage(action.id);

    // Execute action
    if (action.handler) {
      await action.handler();
    } else if (action.route) {
      router.push(action.route);
    }
  };

  const toggleMenu = () => {
    setIsOpen(!isOpen);
  };

  const getPositionClasses = () => {
    switch (position) {
      case 'bottom-right':
        return 'bottom-6 right-6';
      case 'bottom-left':
        return 'bottom-6 left-6';
      case 'top-right':
        return 'top-6 right-6';
      case 'top-left':
        return 'top-6 left-6';
      default:
        return 'bottom-6 right-6';
    }
  };

  const getMenuPositionClasses = () => {
    switch (position) {
      case 'bottom-right':
      case 'top-right':
        return 'right-0';
      case 'bottom-left':
      case 'top-left':
        return 'left-0';
      default:
        return 'right-0';
    }
  };

  const getMenuDirectionClasses = () => {
    switch (position) {
      case 'bottom-right':
      case 'bottom-left':
        return 'bottom-20';
      case 'top-right':
      case 'top-left':
        return 'top-20';
      default:
        return 'bottom-20';
    }
  };

  if (isLoading || actions.length === 0) {
    return null;
  }

  return (
    <div className={`fixed ${getPositionClasses()} z-50 ${className}`}>
      {/* Action Menu */}
      {isOpen && (
        <div 
          className={`absolute ${getMenuPositionClasses()} ${getMenuDirectionClasses()} mb-2 bg-white rounded-lg shadow-2xl border border-gray-200 overflow-hidden min-w-[240px]`}
        >
          <div className="py-2">
            {actions.map((action, index) => (
              <button
                key={action.id}
                onClick={() => handleActionClick(action)}
                className="w-full px-4 py-3 flex items-center gap-3 hover:bg-blue-50 transition-colors text-left group"
              >
                <span className="material-icons text-blue-600 text-xl group-hover:scale-110 transition-transform">
                  {action.icon}
                </span>
                <div className="flex-1">
                  <div className="font-medium text-gray-900 text-sm">
                    {action.label}
                  </div>
                  {action.shortcut && (
                    <div className="text-xs text-gray-500 mt-0.5">
                      {action.shortcut}
                    </div>
                  )}
                </div>
                {action.frequency > 0 && (
                  <div className="text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded">
                    {action.frequency}
                  </div>
                )}
              </button>
            ))}
          </div>
          
          <div className="border-t border-gray-200 px-4 py-2 bg-gray-50">
            <button
              onClick={() => {
                setIsOpen(false);
                router.push('/settings/quick-actions');
              }}
              className="text-xs text-blue-600 hover:text-blue-700 font-medium"
            >
              Customize Actions
            </button>
          </div>
        </div>
      )}

      {/* Main FAB Button */}
      <button
        onClick={toggleMenu}
        className={`
          w-14 h-14 rounded-full shadow-lg
          flex items-center justify-center
          transition-all duration-200
          ${isOpen 
            ? 'bg-gray-600 hover:bg-gray-700 rotate-45' 
            : 'bg-blue-600 hover:bg-blue-700 hover:scale-110'
          }
        `}
        aria-label="Quick Actions"
      >
        <span className="material-icons text-white text-2xl">
          {isOpen ? 'close' : 'bolt'}
        </span>
      </button>

      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 -z-10"
          onClick={() => setIsOpen(false)}
        />
      )}
    </div>
  );
}
