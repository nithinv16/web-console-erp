'use client';

/**
 * AI Notifications Settings Page
 * 
 * Allows users to configure notification preferences including:
 * - Channel selection per category
 * - Quiet hours
 * - Frequency settings
 * 
 * Requirements: 24.7
 */

import { useState, useEffect, useId } from 'react';
import { notificationManager, NotificationPreferences } from '@/lib/services/ai/notification-manager';

export default function AINotificationsPage() {
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    userId: '',
    channels: {
      app: true,
      sms: false,
      whatsapp: true,
      email: false
    },
    quietHours: {
      enabled: true,
      start: '22:00',
      end: '07:00'
    },
    categories: {
      inventory: true,
      payments: true,
      gst: true,
      insights: true,
      unusual_activity: true,
      general: true
    },
    frequency: {
      inventory: 'realtime',
      payments: 'realtime',
      gst: 'realtime',
      insights: 'daily',
      unusual_activity: 'realtime',
      general: 'realtime'
    }
  });

  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadPreferences();
  }, []);

  const loadPreferences = async () => {
    try {
      // In production, fetch from API
      // const response = await fetch('/api/notifications/preferences');
      // const data = await response.json();
      // setPreferences(data);
    } catch (error) {
      console.error('Error loading preferences:', error);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    setSaved(false);

    try {
      await notificationManager.updatePreferences(preferences.userId, preferences);
      
      // In production, save to API
      // await fetch('/api/notifications/preferences', {
      //   method: 'POST',
      //   headers: { 'Content-Type': 'application/json' },
      //   body: JSON.stringify(preferences)
      // });

      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (error) {
      console.error('Error saving preferences:', error);
      alert('Failed to save preferences. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const updateChannel = (channel: keyof NotificationPreferences['channels'], enabled: boolean) => {
    setPreferences(prev => ({
      ...prev,
      channels: {
        ...prev.channels,
        [channel]: enabled
      }
    }));
  };

  const updateCategory = (category: keyof NotificationPreferences['categories'], enabled: boolean) => {
    setPreferences(prev => ({
      ...prev,
      categories: {
        ...prev.categories,
        [category]: enabled
      }
    }));
  };

  const updateFrequency = (
    category: keyof NotificationPreferences['frequency'],
    frequency: 'realtime' | 'hourly' | 'daily' | 'weekly'
  ) => {
    setPreferences(prev => ({
      ...prev,
      frequency: {
        ...prev.frequency,
        [category]: frequency as any
      }
    }));
  };

  const updateQuietHours = (field: 'enabled' | 'start' | 'end', value: boolean | string) => {
    setPreferences(prev => ({
      ...prev,
      quietHours: {
        ...prev.quietHours,
        [field]: value
      }
    }));
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Notification Settings
        </h1>
        <p className="text-gray-600">
          Configure how and when you receive notifications
        </p>
      </div>

      {/* Notification Channels */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">
          📱 Notification Channels
        </h2>
        <p className="text-sm text-gray-600 mb-4">
          Choose how you want to receive notifications
        </p>

        <div className="space-y-4">
          <ChannelToggle
            label="In-App Notifications"
            description="Receive notifications within the application"
            icon="🔔"
            enabled={preferences.channels.app}
            onChange={(enabled) => updateChannel('app', enabled)}
          />

          <ChannelToggle
            label="SMS Notifications"
            description="Receive notifications via text message"
            icon="💬"
            enabled={preferences.channels.sms}
            onChange={(enabled) => updateChannel('sms', enabled)}
          />

          <ChannelToggle
            label="WhatsApp Notifications"
            description="Receive notifications on WhatsApp"
            icon="📱"
            enabled={preferences.channels.whatsapp}
            onChange={(enabled) => updateChannel('whatsapp', enabled)}
          />

          <ChannelToggle
            label="Email Notifications"
            description="Receive notifications via email"
            icon="📧"
            enabled={preferences.channels.email}
            onChange={(enabled) => updateChannel('email', enabled)}
          />
        </div>
      </div>

      {/* Notification Categories */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">
          📂 Notification Categories
        </h2>
        <p className="text-sm text-gray-600 mb-4">
          Choose which types of notifications you want to receive
        </p>

        <div className="space-y-4">
          <CategoryToggle
            label="Inventory Alerts"
            description="Low stock, reorder points, expiry alerts"
            icon="📦"
            enabled={preferences.categories.inventory}
            frequency={preferences.frequency.inventory}
            onToggle={(enabled) => updateCategory('inventory', enabled)}
            onFrequencyChange={(freq) => updateFrequency('inventory', freq)}
            frequencyOptions={['realtime', 'hourly', 'daily']}
          />

          <CategoryToggle
            label="Payment Alerts"
            description="Payment due, overdue, received notifications"
            icon="💰"
            enabled={preferences.categories.payments}
            frequency={preferences.frequency.payments}
            onToggle={(enabled) => updateCategory('payments', enabled)}
            onFrequencyChange={(freq) => updateFrequency('payments', freq)}
            frequencyOptions={['realtime', 'hourly', 'daily']}
          />

          <CategoryToggle
            label="GST & Compliance"
            description="GST deadlines, filing reminders, compliance alerts"
            icon="📋"
            enabled={preferences.categories.gst}
            frequency={preferences.frequency.gst}
            onToggle={(enabled) => updateCategory('gst', enabled)}
            onFrequencyChange={(freq) => updateFrequency('gst', freq)}
            frequencyOptions={['realtime', 'daily']}
          />

          <CategoryToggle
            label="Business Insights"
            description="Daily summaries, trends, recommendations"
            icon="📊"
            enabled={preferences.categories.insights}
            frequency={preferences.frequency.insights}
            onToggle={(enabled) => updateCategory('insights', enabled)}
            onFrequencyChange={(freq) => updateFrequency('insights', freq)}
            frequencyOptions={['daily', 'weekly']}
          />

          <CategoryToggle
            label="Unusual Activity"
            description="Large discounts, high-value transactions, fraud alerts"
            icon="⚠️"
            enabled={preferences.categories.unusual_activity}
            frequency={preferences.frequency.unusual_activity}
            onToggle={(enabled) => updateCategory('unusual_activity', enabled)}
            onFrequencyChange={(freq) => updateFrequency('unusual_activity', freq)}
            frequencyOptions={['realtime']}
          />

          <CategoryToggle
            label="General Notifications"
            description="System updates, announcements, tips"
            icon="ℹ️"
            enabled={preferences.categories.general}
            frequency={preferences.frequency.general}
            onToggle={(enabled) => updateCategory('general', enabled)}
            onFrequencyChange={(freq) => updateFrequency('general', freq)}
            frequencyOptions={['realtime', 'daily']}
          />
        </div>
      </div>

      {/* Quiet Hours */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">
          🌙 Quiet Hours
        </h2>
        <p className="text-sm text-gray-600 mb-4">
          Set times when you don&apos;t want to receive non-critical notifications
        </p>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              {/* Caption text, not a <label>: the toggle below carries its own label. */}
              <span className="block font-medium text-gray-900">
                Enable Quiet Hours
              </span>
              <p className="text-sm text-gray-600">
                Critical alerts will still be delivered
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              {/* The visible toggle is a styled <div>, so the label needs its own text
                  for screen readers. */}
              <span className="sr-only">Enable quiet hours</span>
              <input
                type="checkbox"
                checked={preferences.quietHours.enabled}
                onChange={(e) => updateQuietHours('enabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>

          {preferences.quietHours.enabled && (
            <div className="grid grid-cols-2 gap-4 pt-4">
              <div>
                <label htmlFor="quiet-hours-start" className="block text-sm font-medium text-gray-700 mb-2">
                  Start Time
                </label>
                <input
                  id="quiet-hours-start"
                  type="time"
                  value={preferences.quietHours.start}
                  onChange={(e) => updateQuietHours('start', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label htmlFor="quiet-hours-end" className="block text-sm font-medium text-gray-700 mb-2">
                  End Time
                </label>
                <input
                  id="quiet-hours-end"
                  type="time"
                  value={preferences.quietHours.end}
                  onChange={(e) => updateQuietHours('end', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Save Button */}
      <div className="flex items-center justify-between">
        <div>
          {saved && (
            <span className="text-green-600 font-medium">
              ✓ Settings saved successfully
            </span>
          )}
        </div>
        <button
          onClick={handleSave}
          disabled={loading}
          className="px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </div>
  );
}

// Channel Toggle Component
function ChannelToggle({
  label,
  description,
  icon,
  enabled,
  onChange
}: {
  label: string;
  description: string;
  icon: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:border-blue-300 transition-colors">
      <div className="flex items-start space-x-3">
        <span className="text-2xl">{icon}</span>
        <div>
          <h3 className="font-medium text-gray-900">{label}</h3>
          <p className="text-sm text-gray-600">{description}</p>
        </div>
      </div>
      <label className="relative inline-flex items-center cursor-pointer">
        {/* The toggle itself is a styled <div>, so give the label real text. */}
        <span className="sr-only">{label}</span>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only peer"
        />
        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
      </label>
    </div>
  );
}

// Category Toggle Component with Frequency
function CategoryToggle({
  label,
  description,
  icon,
  enabled,
  frequency,
  onToggle,
  onFrequencyChange,
  frequencyOptions
}: {
  label: string;
  description: string;
  icon: string;
  enabled: boolean;
  frequency: string;
  onToggle: (enabled: boolean) => void;
  onFrequencyChange: (frequency: any) => void;
  frequencyOptions: string[];
}) {
  // This component renders once per notification category, so the frequency select
  // needs an id that is unique per instance rather than a hardcoded one.
  const frequencyId = useId();

  return (
    <div className="p-4 border border-gray-200 rounded-lg hover:border-blue-300 transition-colors">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-start space-x-3">
          <span className="text-2xl">{icon}</span>
          <div>
            <h3 className="font-medium text-gray-900">{label}</h3>
            <p className="text-sm text-gray-600">{description}</p>
          </div>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          {/* The toggle itself is a styled <div>, so give the label real text. */}
          <span className="sr-only">{label}</span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggle(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
        </label>
      </div>

      {enabled && frequencyOptions.length > 1 && (
        <div className="ml-11">
          <label htmlFor={frequencyId} className="block text-sm font-medium text-gray-700 mb-2">
            Frequency
          </label>
          <select
            id={frequencyId}
            value={frequency}
            onChange={(e) => onFrequencyChange(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
          >
            {frequencyOptions.map(option => (
              <option key={option} value={option}>
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
