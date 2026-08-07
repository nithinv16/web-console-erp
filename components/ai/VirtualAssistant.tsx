'use client';

/**
 * Virtual Assistant Component
 * 
 * Displays daily tips, proactive guidance, and personalized recommendations
 * for users during their first week and beyond.
 */

import React, { useEffect, useState } from 'react';
import {
  AutoAwesome as Sparkles,
  Close as X,
  ChevronRight,
  Lightbulb,
  TrendingUp
} from '@mui/icons-material';
import { virtualAssistant, DailyTip, ProactiveGuidance } from '@/lib/services/ai/virtual-assistant';

interface VirtualAssistantProps {
  userId: string;
  registrationDate: Date;
  language?: string;
  currentScreen?: string;
}

export default function VirtualAssistant({
  userId,
  registrationDate,
  language = 'hi',
  currentScreen = 'dashboard'
}: VirtualAssistantProps) {
  const [dailyTip, setDailyTip] = useState<DailyTip | null>(null);
  const [proactiveGuidance, setProactiveGuidance] = useState<ProactiveGuidance | null>(null);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [showTip, setShowTip] = useState(false);
  const [showGuidance, setShowGuidance] = useState(false);

  // Load daily tip on mount
  useEffect(() => {
    loadDailyTip();
  }, [userId, registrationDate, language]);

  // Monitor user activity for proactive guidance
  useEffect(() => {
    const timer = setTimeout(() => {
      loadProactiveGuidance();
    }, 60000); // Check after 1 minute on screen

    return () => clearTimeout(timer);
  }, [currentScreen]);

  // Load recommendations
  useEffect(() => {
    loadRecommendations();
  }, [userId, language]);

  const loadDailyTip = async () => {
    const tip = await virtualAssistant.getDailyTip(userId, registrationDate, language);
    if (tip) {
      setDailyTip(tip);
      setShowTip(true);
    }
  };

  const loadProactiveGuidance = async () => {
    const guidance = await virtualAssistant.generateProactiveGuidance(
      userId,
      {
        currentScreen,
        recentActions: [],
        timeOnScreen: 60
      },
      language
    );
    if (guidance) {
      setProactiveGuidance(guidance);
      setShowGuidance(true);
    }
  };

  const loadRecommendations = async () => {
    const recs = await virtualAssistant.getPersonalizedRecommendations(userId, language);
    setRecommendations(recs);
  };

  const handleDismissTip = () => {
    setShowTip(false);
  };

  const handleDismissGuidance = () => {
    setShowGuidance(false);
  };

  const handleTipAction = () => {
    if (dailyTip?.actionUrl) {
      window.location.href = dailyTip.actionUrl;
    }
    setShowTip(false);
  };

  return (
    <>
      {/* Daily Tip Notification */}
      {showTip && dailyTip && (
        <div className="fixed top-20 right-6 bg-gradient-to-br from-blue-500 to-purple-600 text-white rounded-lg shadow-2xl p-5 max-w-sm z-40 animate-in slide-in-from-top-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-white bg-opacity-20 rounded-full flex items-center justify-center flex-shrink-0">
              <Sparkles sx={{ fontSize: 20 }} />
            </div>
            <div className="flex-1">
              <h4 className="font-semibold mb-1">{dailyTip.title}</h4>
              <p className="text-sm opacity-90 mb-3">{dailyTip.message}</p>
              
              {dailyTip.actionLabel && (
                <button
                  onClick={handleTipAction}
                  className="w-full py-2 bg-white text-blue-600 rounded-lg font-medium hover:bg-opacity-90 transition-colors flex items-center justify-center gap-2"
                >
                  {dailyTip.actionLabel}
                  <ChevronRight sx={{ fontSize: 16 }} />
                </button>
              )}
            </div>
            <button
              onClick={handleDismissTip}
              className="text-white hover:text-gray-200 transition-colors"
            >
              <X sx={{ fontSize: 20 }} />
            </button>
          </div>
        </div>
      )}

      {/* Proactive Guidance */}
      {showGuidance && proactiveGuidance && (
        <div className="fixed bottom-6 left-6 bg-white rounded-lg shadow-xl p-5 max-w-md z-40 animate-in slide-in-from-bottom-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-yellow-100 rounded-full flex items-center justify-center flex-shrink-0">
              <Lightbulb sx={{ fontSize: 20, color: '#d97706' }} />
            </div>
            <div className="flex-1">
              <h4 className="font-semibold text-gray-900 mb-2">
                {language === 'hi' ? 'सुझाव' : 'Suggestion'}
              </h4>
              <p className="text-sm text-gray-700 mb-3">{proactiveGuidance.message}</p>
              
              {proactiveGuidance.helpfulLinks.length > 0 && (
                <div className="space-y-2">
                  {proactiveGuidance.helpfulLinks.map((link, index) => (
                    <a
                      key={index}
                      href={link.url}
                      className="block text-sm text-blue-600 hover:text-blue-700 font-medium"
                    >
                      → {link.label}
                    </a>
                  ))}
                </div>
              )}
            </div>
            {proactiveGuidance.dismissible && (
              <button
                onClick={handleDismissGuidance}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X sx={{ fontSize: 20 }} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Recommendations Panel (collapsed by default) */}
      {recommendations.length > 0 && (
        <div className="fixed bottom-6 left-6 bg-white rounded-lg shadow-lg p-4 max-w-xs z-30 hidden group-hover:block">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp sx={{ fontSize: 20, color: '#16a34a' }} />
            <h5 className="font-semibold text-gray-900">
              {language === 'hi' ? 'अगले कदम' : 'Next Steps'}
            </h5>
          </div>
          <ul className="space-y-2">
            {recommendations.slice(0, 3).map((rec, index) => (
              <li key={index} className="flex items-start gap-2 text-sm text-gray-700">
                <span className="text-green-600 font-bold">•</span>
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
