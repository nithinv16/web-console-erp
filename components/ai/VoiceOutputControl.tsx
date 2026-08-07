'use client';

/**
 * Voice Output Control Component
 * 
 * Enables voice output that reads screen content aloud in user's preferred language.
 * Confirms all actions verbally for accessibility.
 * 
 * Requirement: 29.5
 */

import { useState, useEffect } from 'react';
import { accessibilityManager, VoiceOutputOptions } from '@/lib/services/ai/accessibility';

interface VoiceOutputControlProps {
  userId: string;
  showLabel?: boolean;
  className?: string;
}

export default function VoiceOutputControl({ 
  userId, 
  showLabel = true,
  className = '' 
}: VoiceOutputControlProps) {
  const [isEnabled, setIsEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceOptions, setVoiceOptions] = useState<Partial<VoiceOutputOptions>>({
    rate: 1.0,
    pitch: 1.0,
    volume: 1.0,
    language: 'en-IN'
  });

  useEffect(() => {
    // Load current preference
    const loadPreferences = async () => {
      await accessibilityManager.initialize(userId);
      const prefs = accessibilityManager.getPreferences(userId);
      if (prefs) {
        setIsEnabled(prefs.voiceOutputEnabled);
        setVoiceOptions(prev => ({
          ...prev,
          language: prefs.language || 'en-IN'
        }));
      }
      setIsLoading(false);
    };

    loadPreferences();
  }, [userId]);

  const handleToggle = async () => {
    const newValue = !isEnabled;
    setIsEnabled(newValue);
    
    // Update preferences
    await accessibilityManager.updatePreferences(userId, {
      voiceOutputEnabled: newValue
    });

    // Announce change
    if (newValue) {
      await testVoice('Voice output enabled');
    }
  };

  const testVoice = async (text: string = 'This is a test of the voice output system') => {
    setIsSpeaking(true);
    try {
      await accessibilityManager.speak(text, voiceOptions);
    } catch (error) {
      console.error('Voice output error:', error);
    } finally {
      setIsSpeaking(false);
    }
  };

  const stopSpeaking = () => {
    accessibilityManager.stopSpeaking();
    setIsSpeaking(false);
  };

  const handleRateChange = (rate: number) => {
    setVoiceOptions(prev => ({ ...prev, rate }));
  };

  const handlePitchChange = (pitch: number) => {
    setVoiceOptions(prev => ({ ...prev, pitch }));
  };

  const handleVolumeChange = (volume: number) => {
    setVoiceOptions(prev => ({ ...prev, volume }));
  };

  if (isLoading) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <div className="h-6 w-12 bg-gray-200 animate-pulse rounded-full"></div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      {/* Main toggle */}
      <div className="flex items-center justify-between">
        {showLabel && (
          <div className="flex-1">
            <label 
              htmlFor="voice-output-toggle" 
              className="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer"
            >
              Voice Output
            </label>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Read screen content and confirmations aloud
            </p>
          </div>
        )}
        
        <button
          id="voice-output-toggle"
          role="switch"
          aria-checked={isEnabled}
          aria-label={`Voice output ${isEnabled ? 'enabled' : 'disabled'}`}
          onClick={handleToggle}
          className={`
            relative inline-flex h-6 w-11 items-center rounded-full
            transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2
            ${isEnabled ? 'bg-blue-600' : 'bg-gray-300'}
          `}
        >
          <span
            className={`
              inline-block h-4 w-4 transform rounded-full bg-white transition-transform
              ${isEnabled ? 'translate-x-6' : 'translate-x-1'}
            `}
          />
        </button>
      </div>

      {/* Voice settings */}
      {isEnabled && (
        <div className="space-y-4 p-4 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
          {/* Speed control */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Speech Rate: {voiceOptions.rate?.toFixed(1)}x
            </label>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={voiceOptions.rate}
              onChange={(e) => handleRateChange(parseFloat(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              aria-label="Speech rate"
            />
            <div className="flex justify-between text-xs text-gray-500 mt-1">
              <span>Slow</span>
              <span>Normal</span>
              <span>Fast</span>
            </div>
          </div>

          {/* Pitch control */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Pitch: {voiceOptions.pitch?.toFixed(1)}
            </label>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              value={voiceOptions.pitch}
              onChange={(e) => handlePitchChange(parseFloat(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              aria-label="Speech pitch"
            />
            <div className="flex justify-between text-xs text-gray-500 mt-1">
              <span>Low</span>
              <span>Normal</span>
              <span>High</span>
            </div>
          </div>

          {/* Volume control */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Volume: {Math.round((voiceOptions.volume || 1) * 100)}%
            </label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={voiceOptions.volume}
              onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              aria-label="Speech volume"
            />
            <div className="flex justify-between text-xs text-gray-500 mt-1">
              <span>Quiet</span>
              <span>Medium</span>
              <span>Loud</span>
            </div>
          </div>

          {/* Test buttons */}
          <div className="flex gap-2 pt-2">
            <button
              onClick={() => testVoice()}
              disabled={isSpeaking}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
              aria-label="Test voice output"
            >
              {isSpeaking ? (
                <>
                  <span className="inline-block animate-pulse">🔊</span> Speaking...
                </>
              ) : (
                <>
                  🔊 Test Voice
                </>
              )}
            </button>

            {isSpeaking && (
              <button
                onClick={stopSpeaking}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500"
                aria-label="Stop speaking"
              >
                ⏹️ Stop
              </button>
            )}
          </div>

          {/* Language-specific test */}
          <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
            <p className="text-xs text-gray-600 dark:text-gray-400 mb-2">
              Test in different languages:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => testVoice('Welcome to the system')}
                disabled={isSpeaking}
                className="px-3 py-2 text-sm bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-600 disabled:opacity-50"
              >
                🇬🇧 English
              </button>
              <button
                onClick={() => testVoice('सिस्टम में आपका स्वागत है')}
                disabled={isSpeaking}
                className="px-3 py-2 text-sm bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded hover:bg-gray-50 dark:hover:bg-gray-600 disabled:opacity-50"
              >
                🇮🇳 हिन्दी
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Info box */}
      <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
        <div className="flex items-start gap-2">
          <svg 
            className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              strokeWidth={2} 
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" 
            />
          </svg>
          <div className="text-xs text-blue-700 dark:text-blue-300">
            <p className="font-medium mb-1">Voice Output Features:</p>
            <ul className="list-disc list-inside space-y-1">
              <li>Reads all screen content aloud</li>
              <li>Confirms actions verbally</li>
              <li>Supports multiple Indian languages</li>
              <li>Works with screen readers</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Hook for using voice output in components
 */
export function useVoiceOutput() {
  const speak = async (text: string, options?: Partial<VoiceOutputOptions>) => {
    await accessibilityManager.speak(text, options);
  };

  const stop = () => {
    accessibilityManager.stopSpeaking();
  };

  return { speak, stop };
}

/**
 * Component that automatically announces content changes
 */
interface VoiceAnnouncerProps {
  message: string;
  priority?: 'polite' | 'assertive';
  speakAloud?: boolean;
}

export function VoiceAnnouncer({ 
  message, 
  priority = 'polite',
  speakAloud = false 
}: VoiceAnnouncerProps) {
  useEffect(() => {
    // Announce to screen reader
    accessibilityManager.announceToScreenReader(message, priority);

    // Optionally speak aloud
    if (speakAloud) {
      accessibilityManager.speak(message);
    }
  }, [message, priority, speakAloud]);

  return null;
}
