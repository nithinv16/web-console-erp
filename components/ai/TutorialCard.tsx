'use client';

/**
 * Tutorial Card Component
 * 
 * Displays a tutorial card with title, description, duration,
 * and start button.
 */

import React from 'react';
import {
  PlayArrow as Play,
  AccessTime as Clock,
  CheckCircle,
  MenuBook as BookOpen
} from '@mui/icons-material';
import { Tutorial } from '@/lib/services/ai/guided-workflows';

interface TutorialCardProps {
  tutorial: Tutorial;
  completed?: boolean;
  onStart: (tutorialId: string) => void;
}

export default function TutorialCard({ tutorial, completed = false, onStart }: TutorialCardProps) {
  const categoryColors = {
    'getting-started': 'bg-green-100 text-green-800',
    'sales': 'bg-blue-100 text-blue-800',
    'inventory': 'bg-purple-100 text-purple-800',
    'finance': 'bg-yellow-100 text-yellow-800',
    'gst': 'bg-red-100 text-red-800',
    'advanced': 'bg-gray-100 text-gray-800'
  };

  const categoryLabels = {
    'getting-started': tutorial.language === 'hi' ? 'शुरुआत' : 'Getting Started',
    'sales': tutorial.language === 'hi' ? 'बिक्री' : 'Sales',
    'inventory': tutorial.language === 'hi' ? 'इन्वेंटरी' : 'Inventory',
    'finance': tutorial.language === 'hi' ? 'वित्त' : 'Finance',
    'gst': 'GST',
    'advanced': tutorial.language === 'hi' ? 'उन्नत' : 'Advanced'
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-md transition-all p-5">
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <span className={`text-xs font-medium px-2 py-1 rounded ${categoryColors[tutorial.category]}`}>
              {categoryLabels[tutorial.category]}
            </span>
            {completed && (
              <span className="flex items-center gap-1 text-xs text-green-600">
                <CheckCircle className="w-3 h-3" />
                {tutorial.language === 'hi' ? 'पूर्ण' : 'Completed'}
              </span>
            )}
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-1">
            {tutorial.title}
          </h3>
          <p className="text-sm text-gray-600">
            {tutorial.description}
          </p>
        </div>
      </div>

      {/* Meta info */}
      <div className="flex items-center gap-4 mb-4 text-sm text-gray-500">
        <div className="flex items-center gap-1">
          <Clock className="w-4 h-4" />
          <span>{tutorial.estimatedTime} {tutorial.language === 'hi' ? 'मिनट' : 'min'}</span>
        </div>
        <div className="flex items-center gap-1">
          <BookOpen className="w-4 h-4" />
          <span>{tutorial.steps.length} {tutorial.language === 'hi' ? 'कदम' : 'steps'}</span>
        </div>
      </div>

      {/* Tags */}
      {tutorial.tags.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {tutorial.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Action button */}
      <button
        onClick={() => onStart(tutorial.id)}
        className={`w-full py-2 px-4 rounded-lg font-medium transition-colors flex items-center justify-center gap-2 ${
          completed
            ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            : 'bg-blue-600 text-white hover:bg-blue-700'
        }`}
      >
        <Play className="w-4 h-4" />
        {completed
          ? tutorial.language === 'hi' ? 'फिर से देखें' : 'Review'
          : tutorial.language === 'hi' ? 'शुरू करें' : 'Start Tutorial'}
      </button>
    </div>
  );
}
