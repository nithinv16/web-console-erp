'use client';

/**
 * Tutorial Overlay Component
 * 
 * Displays interactive tutorial steps with animated highlights,
 * arrows, and step-by-step guidance.
 */

import React, { useEffect, useState, useRef } from 'react';
import {
  Close as X,
  ChevronRight,
  ChevronLeft,
  PlayArrow as Play,
  SkipNext as SkipForward
} from '@mui/icons-material';
import { Tutorial, TutorialStep } from '@/lib/services/ai/guided-workflows';

interface TutorialOverlayProps {
  tutorial: Tutorial;
  currentStepIndex: number;
  onStepComplete: (stepId: string) => void;
  onSkipStep: (stepId: string) => void;
  onClose: () => void;
  onComplete: () => void;
}

export default function TutorialOverlay({
  tutorial,
  currentStepIndex,
  onStepComplete,
  onSkipStep,
  onClose,
  onComplete
}: TutorialOverlayProps) {
  const [highlightedElement, setHighlightedElement] = useState<HTMLElement | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 });
  const overlayRef = useRef<HTMLDivElement>(null);

  const currentStep = tutorial.steps[currentStepIndex];
  const isLastStep = currentStepIndex === tutorial.steps.length - 1;
  const progress = ((currentStepIndex + 1) / tutorial.steps.length) * 100;

  useEffect(() => {
    if (!currentStep) return;

    // Find and highlight the target element
    const element = document.querySelector(currentStep.targetElement) as HTMLElement;
    if (element) {
      setHighlightedElement(element);
      
      // Calculate tooltip position
      const rect = element.getBoundingClientRect();
      const tooltipTop = rect.bottom + 10;
      const tooltipLeft = Math.max(10, Math.min(rect.left, window.innerWidth - 410));
      
      setTooltipPosition({ top: tooltipTop, left: tooltipLeft });

      // Scroll element into view
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });

      // Add highlight animation
      element.style.position = 'relative';
      element.style.zIndex = '10001';
      element.style.transition = 'all 0.3s ease';
      
      // Pulse animation
      const pulseAnimation = setInterval(() => {
        element.style.boxShadow = '0 0 0 8px rgba(59, 130, 246, 0.5)';
        setTimeout(() => {
          element.style.boxShadow = '0 0 0 0 rgba(59, 130, 246, 0)';
        }, 500);
      }, 1000);

      return () => {
        clearInterval(pulseAnimation);
        element.style.boxShadow = '';
        element.style.zIndex = '';
      };
    }
  }, [currentStep]);

  const handleNext = () => {
    if (currentStep) {
      onStepComplete(currentStep.id);
    }
  };

  const handleSkip = () => {
    if (currentStep) {
      onSkipStep(currentStep.id);
    }
  };

  const handleFinish = () => {
    if (currentStep) {
      onStepComplete(currentStep.id);
    }
    onComplete();
  };

  if (!currentStep) {
    return null;
  }

  return (
    <>
      {/* Dark overlay */}
      <div
        ref={overlayRef}
        className="fixed inset-0 bg-black bg-opacity-50 z-[10000]"
        style={{ pointerEvents: 'none' }}
      />

      {/* Tooltip */}
      <div
        className="fixed z-[10002] bg-white rounded-lg shadow-2xl p-6 max-w-md animate-in fade-in slide-in-from-bottom-4"
        style={{
          top: `${tooltipPosition.top}px`,
          left: `${tooltipPosition.left}px`,
          pointerEvents: 'auto'
        }}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm font-medium text-blue-600">
                Step {currentStepIndex + 1} of {tutorial.steps.length}
              </span>
              <span className="text-xs text-gray-500">
                {tutorial.estimatedTime} min
              </span>
            </div>
            <h3 className="text-lg font-semibold text-gray-900">
              {currentStep.title}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
            aria-label="Close tutorial"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="mb-4">
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Content */}
        <div className="mb-6">
          <p className="text-gray-700 mb-3">{currentStep.description}</p>
          
          {currentStep.helpText && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-sm text-blue-800">
                💡 {currentStep.helpText}
              </p>
            </div>
          )}

          {currentStep.videoUrl && (
            <div className="mt-3">
              <button className="flex items-center gap-2 text-blue-600 hover:text-blue-700 text-sm font-medium">
                <Play className="w-4 h-4" />
                Watch video guide
              </button>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={handleSkip}
            className="text-sm text-gray-600 hover:text-gray-800 font-medium"
          >
            Skip this step
          </button>

          <div className="flex gap-2">
            {currentStepIndex > 0 && (
              <button
                onClick={() => onStepComplete(tutorial.steps[currentStepIndex - 1].id)}
                className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition-colors flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
            )}
            
            {isLastStep ? (
              <button
                onClick={handleFinish}
                className="px-6 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
              >
                Finish
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleNext}
                className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
              >
                Next
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Skip tutorial */}
        <div className="mt-4 pt-4 border-t border-gray-200">
          <button
            onClick={onClose}
            className="text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1"
          >
            <SkipForward className="w-3 h-3" />
            Exit tutorial
          </button>
        </div>
      </div>

      {/* Animated arrow pointing to element */}
      {highlightedElement && (
        <div
          className="fixed z-[10001] pointer-events-none"
          style={{
            top: `${highlightedElement.getBoundingClientRect().top - 40}px`,
            left: `${highlightedElement.getBoundingClientRect().left + highlightedElement.getBoundingClientRect().width / 2 - 12}px`
          }}
        >
          <div className="animate-bounce">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="text-blue-600"
            >
              <path
                d="M12 4L12 20M12 20L6 14M12 20L18 14"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
      )}
    </>
  );
}
