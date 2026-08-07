'use client';

/**
 * Recent Actions Menu Component
 * 
 * Displays recent user actions for quick repeat
 * Requirements: 26.5
 */

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { recentActionsService, RecentAction } from '@/lib/services/ai/recent-actions';

interface RecentActionsMenuProps {
  userId: string;
  limit?: number;
  className?: string;
  showClearButton?: boolean;
}

export default function RecentActionsMenu({ 
  userId, 
  limit = 10,
  className = '',
  showClearButton = true,
}: RecentActionsMenuProps) {
  const router = useRouter();
  const [recentActions, setRecentActions] = useState<RecentAction[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadRecentActions();
  }, [userId]);

  const loadRecentActions = async () => {
    try {
      setIsLoading(true);
      await recentActionsService.initialize(userId);
      const actions = recentActionsService.getRecentActions(limit);
      setRecentActions(actions);
    } catch (error) {
      console.error('Error loading recent actions:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleActionClick = (action: RecentAction) => {
    if (action.actionRoute) {
      router.push(action.actionRoute);
    }
  };

  const handleRemoveAction = async (actionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await recentActionsService.removeRecentAction(actionId);
    await loadRecentActions();
  };

  const handleClearAll = async () => {
    if (confirm('Clear all recent actions?')) {
      await recentActionsService.clearRecentActions();
      await loadRecentActions();
    }
  };

  const formatTimestamp = (timestamp: Date) => {
    const now = new Date();
    const diff = now.getTime() - timestamp.getTime();
    const minutes = Math.floor(diff / (1000 * 60));
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return timestamp.toLocaleDateString();
  };

  const getCategoryColor = (category: string) => {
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
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  if (isLoading) {
    return (
      <div className={`bg-white rounded-lg shadow-sm border border-gray-200 p-4 ${className}`}>
        <div className="animate-pulse space-y-3">
          <div className="h-4 bg-gray-200 rounded w-1/3"></div>
          <div className="space-y-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-12 bg-gray-100 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (recentActions.length === 0) {
    return (
      <div className={`bg-white rounded-lg shadow-sm border border-gray-200 p-6 ${className}`}>
        <div className="text-center text-gray-500">
          <span className="material-icons text-4xl mb-2 opacity-50">history</span>
          <p className="text-sm">No recent actions</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-lg shadow-sm border border-gray-200 ${className}`}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="material-icons text-gray-600">history</span>
          <h3 className="font-semibold text-gray-900">Recent Actions</h3>
        </div>
        {showClearButton && recentActions.length > 0 && (
          <button
            onClick={handleClearAll}
            className="text-xs text-red-600 hover:text-red-700 font-medium"
          >
            Clear All
          </button>
        )}
      </div>

      {/* Actions List */}
      <div className="divide-y divide-gray-100">
        {recentActions.map((action) => (
          <button
            key={action.id}
            onClick={() => handleActionClick(action)}
            className="w-full px-4 py-3 flex items-center gap-3 hover:bg-gray-50 transition-colors text-left group"
          >
            {/* Icon */}
            <div className={`p-2 rounded-lg ${getCategoryColor(action.actionCategory)}`}>
              <span className="material-icons text-lg">
                {action.actionIcon}
              </span>
            </div>

            {/* Action Info */}
            <div className="flex-1 min-w-0">
              <div className="font-medium text-gray-900 text-sm truncate">
                {action.actionLabel}
              </div>
              <div className="text-xs text-gray-500 flex items-center gap-2">
                <span className="capitalize">{action.actionCategory}</span>
                <span>•</span>
                <span>{formatTimestamp(action.timestamp)}</span>
              </div>
            </div>

            {/* Remove Button */}
            <button
              onClick={(e) => handleRemoveAction(action.id, e)}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-red-50 rounded"
              title="Remove from recent"
            >
              <span className="material-icons text-red-600 text-sm">close</span>
            </button>
          </button>
        ))}
      </div>

      {/* Footer */}
      {recentActions.length >= limit && (
        <div className="px-4 py-2 border-t border-gray-200 bg-gray-50 text-center">
          <p className="text-xs text-gray-500">
            Showing last {limit} actions
          </p>
        </div>
      )}
    </div>
  );
}
