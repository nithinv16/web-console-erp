// @ts-nocheck
/**
 * Recent Actions Service
 * 
 * Tracks and manages recent user actions for quick repeat
 * Requirements: 26.5
 */

import { createClient } from '@/lib/supabase';

export interface RecentAction {
  id: string;
  userId: string;
  actionId: string;
  actionName: string;
  actionLabel: string;
  actionIcon: string;
  actionRoute?: string;
  actionCategory: string;
  timestamp: Date;
  context?: Record<string, any>;
}

class RecentActionsService {
  private supabase = createClient();
  private userId: string | null = null;
  private recentActions: RecentAction[] = [];
  private maxRecentActions: number = 10;

  /**
   * Initialize the service with user context
   */
  async initialize(userId: string): Promise<void> {
    this.userId = userId;
    await this.loadRecentActions();
  }

  /**
   * Load recent actions from database
   */
  private async loadRecentActions(): Promise<void> {
    if (!this.userId) return;

    try {
      const { data, error } = await this.supabase
        .from('recent_actions')
        .select('*')
        .eq('user_id', this.userId)
        .order('timestamp', { ascending: false })
        .limit(this.maxRecentActions);

      if (error) throw error;

      this.recentActions = data?.map(action => ({
        id: action.id,
        userId: action.user_id,
        actionId: action.action_id,
        actionName: action.action_name,
        actionLabel: action.action_label,
        actionIcon: action.action_icon,
        actionRoute: action.action_route,
        actionCategory: action.action_category,
        timestamp: new Date(action.timestamp),
        context: action.context,
      })) || [];
    } catch (error) {
      console.error('Error loading recent actions:', error);
      this.recentActions = [];
    }
  }

  /**
   * Add an action to recent actions
   */
  async addRecentAction(
    actionId: string,
    actionName: string,
    actionLabel: string,
    actionIcon: string,
    actionCategory: string,
    actionRoute?: string,
    context?: Record<string, any>
  ): Promise<void> {
    if (!this.userId) return;

    try {
      // Remove duplicate if exists
      this.recentActions = this.recentActions.filter(
        action => action.actionId !== actionId
      );

      // Add new action at the beginning
      const newAction: RecentAction = {
        id: crypto.randomUUID(),
        userId: this.userId,
        actionId,
        actionName,
        actionLabel,
        actionIcon,
        actionRoute,
        actionCategory,
        timestamp: new Date(),
        context,
      };

      this.recentActions.unshift(newAction);

      // Keep only the last N actions
      if (this.recentActions.length > this.maxRecentActions) {
        this.recentActions = this.recentActions.slice(0, this.maxRecentActions);
      }

      // Save to database
      const { error } = await this.supabase
        .from('recent_actions')
        .insert({
          id: newAction.id,
          user_id: this.userId,
          action_id: actionId,
          action_name: actionName,
          action_label: actionLabel,
          action_icon: actionIcon,
          action_route: actionRoute,
          action_category: actionCategory,
          timestamp: newAction.timestamp.toISOString(),
          context: context || null,
        });

      if (error) throw error;

      // Clean up old actions beyond the limit
      await this.cleanupOldActions();
    } catch (error) {
      console.error('Error adding recent action:', error);
    }
  }

  /**
   * Get recent actions
   */
  getRecentActions(limit?: number): RecentAction[] {
    const actions = limit 
      ? this.recentActions.slice(0, limit)
      : this.recentActions;
    
    return actions;
  }

  /**
   * Get recent actions by category
   */
  getRecentActionsByCategory(category: string, limit?: number): RecentAction[] {
    const filtered = this.recentActions.filter(
      action => action.actionCategory === category
    );
    
    return limit ? filtered.slice(0, limit) : filtered;
  }

  /**
   * Clear all recent actions
   */
  async clearRecentActions(): Promise<void> {
    if (!this.userId) return;

    try {
      const { error } = await this.supabase
        .from('recent_actions')
        .delete()
        .eq('user_id', this.userId);

      if (error) throw error;

      this.recentActions = [];
    } catch (error) {
      console.error('Error clearing recent actions:', error);
    }
  }

  /**
   * Remove a specific recent action
   */
  async removeRecentAction(actionId: string): Promise<void> {
    if (!this.userId) return;

    try {
      const { error } = await this.supabase
        .from('recent_actions')
        .delete()
        .eq('id', actionId)
        .eq('user_id', this.userId);

      if (error) throw error;

      this.recentActions = this.recentActions.filter(
        action => action.id !== actionId
      );
    } catch (error) {
      console.error('Error removing recent action:', error);
    }
  }

  /**
   * Clean up old actions beyond the limit
   */
  private async cleanupOldActions(): Promise<void> {
    if (!this.userId) return;

    try {
      // Get IDs of actions to keep
      const idsToKeep = this.recentActions.map(action => action.id);

      // Delete actions not in the keep list
      const { error } = await this.supabase
        .from('recent_actions')
        .delete()
        .eq('user_id', this.userId)
        .not('id', 'in', `(${idsToKeep.join(',')})`);

      if (error && error.code !== 'PGRST116') { // Ignore "no rows deleted" error
        throw error;
      }
    } catch (error) {
      console.error('Error cleaning up old actions:', error);
    }
  }

  /**
   * Get the most recent action
   */
  getMostRecentAction(): RecentAction | null {
    return this.recentActions[0] || null;
  }

  /**
   * Check if an action was recently used
   */
  wasRecentlyUsed(actionId: string, withinMinutes: number = 5): boolean {
    const action = this.recentActions.find(a => a.actionId === actionId);
    if (!action) return false;

    const now = new Date();
    const diff = now.getTime() - action.timestamp.getTime();
    const minutes = diff / (1000 * 60);

    return minutes <= withinMinutes;
  }

  /**
   * Get action usage frequency
   */
  getActionFrequency(actionId: string): number {
    return this.recentActions.filter(a => a.actionId === actionId).length;
  }

  /**
   * Set maximum number of recent actions to track
   */
  setMaxRecentActions(max: number): void {
    this.maxRecentActions = max;
    if (this.recentActions.length > max) {
      this.recentActions = this.recentActions.slice(0, max);
    }
  }
}

// Export singleton instance
export const recentActionsService = new RecentActionsService();

// Export types
export type { RecentActionsService };
