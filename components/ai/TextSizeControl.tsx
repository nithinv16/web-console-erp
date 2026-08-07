'use client';

/**
 * Text Size Control Component
 * 
 * Allows users to adjust text size from 100% to 200% for better readability.
 * Persists user preference and ensures layout doesn't break.
 * 
 * Requirement: 29.1
 */

import { useState, useEffect } from 'react';
import { accessibilityManager } from '@/lib/services/ai/accessibility';

interface TextSizeControlProps {
  userId: string;
  showLabel?: boolean;
  className?: string;
}

export default function TextSizeControl({ 
  userId, 
  showLabel = true,
  className = '' 
}: TextSizeControlProps) {
  const [textSize, setTextSize] = useState(100);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Load current text size preference
    const loadPreferences = async () => {
      await accessibilityManager.initialize(userId);
      const prefs = accessibilityManager.getPreferences(userId);
      if (prefs) {
        setTextSize(prefs.textSize);
      }
      setIsLoading(false);
    };

    loadPreferences();
  }, [userId]);

  const handleTextSizeChange = async (newSize: number) => {
    setTextSize(newSize);
    
    // Update preferences
    await accessibilityManager.updatePreferences(userId, {
      textSize: newSize
    });

    // Announce change to screen reader
    accessibilityManager.announceToScreenReader(
      `Text size changed to ${newSize}%`,
      'polite'
    );
  };

  const increaseSize = () => {
    const newSize = Math.min(200, textSize + 10);
    handleTextSizeChange(newSize);
  };

  const decreaseSize = () => {
    const newSize = Math.max(100, textSize - 10);
    handleTextSizeChange(newSize);
  };

  const resetSize = () => {
    handleTextSizeChange(100);
  };

  if (isLoading) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <div className="h-8 w-32 bg-gray-200 animate-pulse rounded"></div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {showLabel && (
        <label 
          htmlFor="text-size-slider" 
          className="text-sm font-medium text-gray-700 dark:text-gray-300"
        >
          Text Size: {textSize}%
        </label>
      )}
      
      <div className="flex items-center gap-3">
        {/* Decrease button */}
        <button
          onClick={decreaseSize}
          disabled={textSize <= 100}
          className="p-2 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Decrease text size"
          title="Decrease text size (Minimum 100%)"
        >
          <svg 
            className="w-5 h-5" 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              strokeWidth={2} 
              d="M20 12H4" 
            />
          </svg>
        </button>

        {/* Slider */}
        <div className="flex-1 relative">
          <input
            id="text-size-slider"
            type="range"
            min="100"
            max="200"
            step="10"
            value={textSize}
            onChange={(e) => handleTextSizeChange(parseInt(e.target.value))}
            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer slider-thumb focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label={`Text size: ${textSize}%`}
            aria-valuemin={100}
            aria-valuemax={200}
            aria-valuenow={textSize}
          />
          
          {/* Tick marks */}
          <div className="flex justify-between text-xs text-gray-500 mt-1">
            <span>100%</span>
            <span>150%</span>
            <span>200%</span>
          </div>
        </div>

        {/* Increase button */}
        <button
          onClick={increaseSize}
          disabled={textSize >= 200}
          className="p-2 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="Increase text size"
          title="Increase text size (Maximum 200%)"
        >
          <svg 
            className="w-5 h-5" 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              strokeWidth={2} 
              d="M12 4v16m8-8H4" 
            />
          </svg>
        </button>

        {/* Reset button */}
        {textSize !== 100 && (
          <button
            onClick={resetSize}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Reset text size to default"
            title="Reset to 100%"
          >
            Reset
          </button>
        )}
      </div>

      {/* Preview text */}
      <div className="mt-2 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-1">Preview:</p>
        <p style={{ fontSize: `${textSize}%` }}>
          The quick brown fox jumps over the lazy dog
        </p>
        <p style={{ fontSize: `${textSize}%` }} className="mt-1">
          तेज़ भूरी लोमड़ी आलसी कुत्ते के ऊपर कूदती है
        </p>
      </div>

      <style jsx>{`
        .slider-thumb::-webkit-slider-thumb {
          appearance: none;
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: #3b82f6;
          cursor: pointer;
          border: 2px solid white;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
        }

        .slider-thumb::-moz-range-thumb {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: #3b82f6;
          cursor: pointer;
          border: 2px solid white;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
        }

        .slider-thumb:focus::-webkit-slider-thumb {
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.3);
        }

        .slider-thumb:focus::-moz-range-thumb {
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.3);
        }
      `}</style>
    </div>
  );
}
