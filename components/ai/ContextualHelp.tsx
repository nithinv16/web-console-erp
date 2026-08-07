'use client';

/**
 * Contextual Help Component
 * 
 * Provides context-aware help that detects user confusion and offers
 * relevant tutorials and assistance.
 * 
 * Requirements: 19.3, 19.4
 */

import React, { useEffect, useState, useRef } from 'react';
import {
  Help as HelpCircle,
  Close as X,
  MenuBook as BookOpen,
  VideoLibrary as Video,
  Lightbulb
} from '@mui/icons-material';
import { guidedWorkflows, ContextualHelp as ContextualHelpType } from '@/lib/services/ai/guided-workflows';

interface ContextualHelpProps {
  screenId: string;
  language?: string;
  userId: string;
}

export default function ContextualHelp({
  screenId,
  language = 'hi',
  userId
}: ContextualHelpProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [helpContent, setHelpContent] = useState<ContextualHelpType | null>(null);
  const [showAutoHelp, setShowAutoHelp] = useState(false);
  const inactivityTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastActivityRef = useRef<Date>(new Date());

  // Load contextual help for current screen
  useEffect(() => {
    const help = guidedWorkflows.getContextualHelp(screenId, language);
    setHelpContent(help);
  }, [screenId, language]);

  // Track user activity and detect confusion
  useEffect(() => {
    const handleActivity = () => {
      lastActivityRef.current = new Date();
      setShowAutoHelp(false);
      
      // Track activity in guided workflows service
      guidedWorkflows.trackUserActivity(userId, screenId, 'interaction');

      // Clear existing timer
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
      }

      // Set new timer for 30 seconds of inactivity
      const timer = setTimeout(() => {
        const now = new Date();
        const timeSinceLastActivity = (now.getTime() - lastActivityRef.current.getTime()) / 1000;
        
        if (timeSinceLastActivity >= 30) {
          // User has been inactive for 30 seconds - offer help
          setShowAutoHelp(true);
        }
      }, 30000);

      inactivityTimerRef.current = timer;
    };

    // Listen for user interactions
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(event => {
      window.addEventListener(event, handleActivity);
    });

    // Initial activity tracking
    handleActivity();

    return () => {
      events.forEach(event => {
        window.removeEventListener(event, handleActivity);
      });
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
      }
    };
  }, [userId, screenId]);

  const handleStartTutorial = async (tutorialId: string) => {
    const tutorial = await guidedWorkflows.startTutorial(tutorialId, userId);
    if (tutorial) {
      // In a real implementation, this would trigger the tutorial overlay
      console.log('Starting tutorial:', tutorial.id);
    }
    setIsOpen(false);
    setShowAutoHelp(false);
  };

  if (!helpContent) {
    return null;
  }

  return (
    <>
      {/* Help button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-6 right-6 w-14 h-14 bg-blue-600 hover:bg-blue-700 text-white rounded-full shadow-lg flex items-center justify-center transition-all hover:scale-110 z-40"
        aria-label="Help"
      >
        <HelpCircle sx={{ fontSize: 24 }} />
      </button>

      {/* Auto-help notification */}
      {showAutoHelp && !isOpen && (
        <div className="fixed bottom-24 right-6 bg-white rounded-lg shadow-xl p-4 max-w-sm z-40 animate-in slide-in-from-bottom-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
              <Lightbulb className="w-5 h-5 text-blue-600" />
            </div>
            <div className="flex-1">
              <h4 className="font-semibold text-gray-900 mb-1">
                {language === 'hi' ? 'मदद चाहिए?' : 'Need Help?'}
              </h4>
              <p className="text-sm text-gray-600 mb-3">
                {language === 'hi'
                  ? 'ऐसा लगता है कि आप यहां कुछ समय से हैं। क्या आपको मदद चाहिए?'
                  : "It looks like you've been here for a while. Would you like some help?"}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setIsOpen(true)}
                  className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded transition-colors"
                >
                  {language === 'hi' ? 'हां, मदद दिखाएं' : 'Yes, show help'}
                </button>
                <button
                  onClick={() => setShowAutoHelp(false)}
                  className="px-3 py-1 text-gray-600 hover:text-gray-800 text-sm"
                >
                  {language === 'hi' ? 'नहीं, धन्यवाद' : 'No, thanks'}
                </button>
              </div>
            </div>
            <button
              onClick={() => setShowAutoHelp(false)}
              className="text-gray-400 hover:text-gray-600"
            >
              <X sx={{ fontSize: 16 }} />
            </button>
          </div>
        </div>
      )}

      {/* Help panel */}
      {isOpen && (
        <div className="fixed bottom-24 right-6 bg-white rounded-lg shadow-2xl w-96 max-h-[600px] overflow-hidden z-40 animate-in slide-in-from-bottom-4">
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">
                {language === 'hi' ? 'मदद' : 'Help'}
              </h3>
              <button
                onClick={() => setIsOpen(false)}
                className="text-white hover:text-gray-200 transition-colors"
              >
                <X sx={{ fontSize: 20 }} />
              </button>
            </div>
          </div>

          {/* Content */}
          <div className="p-4 overflow-y-auto max-h-[500px]">
            {/* Main help content */}
            <div className="mb-6">
              <h4 className="font-semibold text-gray-900 mb-2">
                {helpContent.title}
              </h4>
              <p className="text-gray-700 text-sm leading-relaxed">
                {helpContent.content}
              </p>
            </div>

            {/* Video tutorial */}
            {helpContent.videoUrl && (
              <div className="mb-6">
                <button className="w-full flex items-center gap-3 p-3 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors">
                  <div className="w-10 h-10 bg-purple-600 rounded-lg flex items-center justify-center">
                    <Video sx={{ fontSize: 20, color: 'white' }} />
                  </div>
                  <div className="flex-1 text-left">
                    <div className="font-medium text-gray-900">
                      {language === 'hi' ? 'वीडियो ट्यूटोरियल देखें' : 'Watch Video Tutorial'}
                    </div>
                    <div className="text-xs text-gray-600">
                      {language === 'hi' ? 'विस्तृत गाइड' : 'Detailed guide'}
                    </div>
                  </div>
                </button>
              </div>
            )}

            {/* Quick tips */}
            {helpContent.quickTips.length > 0 && (
              <div className="mb-6">
                <h5 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  <Lightbulb sx={{ fontSize: 16, color: '#f59e0b' }} />
                  {language === 'hi' ? 'त्वरित सुझाव' : 'Quick Tips'}
                </h5>
                <ul className="space-y-2">
                  {helpContent.quickTips.map((tip, index) => (
                    <li key={index} className="flex items-start gap-2 text-sm text-gray-700">
                      <span className="text-blue-600 font-bold">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Related tutorials */}
            {helpContent.relatedTutorials.length > 0 && (
              <div>
                <h5 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  <BookOpen sx={{ fontSize: 16, color: '#2563eb' }} />
                  {language === 'hi' ? 'संबंधित ट्यूटोरियल' : 'Related Tutorials'}
                </h5>
                <div className="space-y-2">
                  {helpContent.relatedTutorials.map((tutorialId) => {
                    // In a real implementation, fetch tutorial details
                    const tutorialTitle = tutorialId.includes('invoice')
                      ? language === 'hi' ? 'बिल कैसे बनाएं' : 'How to Create Invoice'
                      : language === 'hi' ? 'ट्यूटोरियल' : 'Tutorial';

                    return (
                      <button
                        key={tutorialId}
                        onClick={() => handleStartTutorial(tutorialId)}
                        className="w-full flex items-center gap-3 p-3 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors text-left"
                      >
                        <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
                          <BookOpen sx={{ fontSize: 16, color: 'white' }} />
                        </div>
                        <div className="flex-1">
                          <div className="font-medium text-gray-900 text-sm">
                            {tutorialTitle}
                          </div>
                          <div className="text-xs text-gray-600">
                            {language === 'hi' ? 'इंटरैक्टिव गाइड' : 'Interactive guide'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="border-t border-gray-200 p-4 bg-gray-50">
            <button
              onClick={() => {
                // Navigate to full help center
                console.log('Opening help center');
              }}
              className="w-full text-sm text-blue-600 hover:text-blue-700 font-medium"
            >
              {language === 'hi' ? 'सभी ट्यूटोरियल देखें →' : 'View All Tutorials →'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
