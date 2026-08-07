'use client';

/**
 * Voice Button Component
 * 
 * Provides a button for voice input with visual feedback during recording.
 * Supports Hindi and English voice commands with AWS Transcribe integration.
 * 
 * Requirements: 18.1, 18.6, 2.6, 2.7
 */

import React, { useState, useEffect, useCallback } from 'react';
import { voiceInterface, VoiceRecognitionResult } from '@/lib/services/ai/voice-interface';
import { getVoiceService, VoiceRecognitionResult as AWSVoiceResult } from '@/lib/services/aws/voice-service-real';

export interface VoiceButtonProps {
  onTranscript?: (transcript: string, isFinal: boolean) => void;
  onError?: (error: Error) => void;
  language?: string;
  continuous?: boolean;
  className?: string;
  size?: 'small' | 'medium' | 'large';
  showTranscript?: boolean;
}

/**
 * Voice Button Component
 * Provides voice input functionality with visual feedback
 */
export const VoiceButton: React.FC<VoiceButtonProps> = ({
  onTranscript,
  onError,
  language = 'hi-IN',
  continuous = false,
  className = '',
  size = 'medium',
  showTranscript = true
}) => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isSupported, setIsSupported] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [useAWS, setUseAWS] = useState(false);
  const [voiceService, setVoiceService] = useState<any>(null);

  // Initialize voice service
  useEffect(() => {
    try {
      // Try to get AWS voice service (will fallback to mock if not enabled)
      const service = getVoiceService();
      setVoiceService(service);
      
      // Check if it's the real AWS service
      setUseAWS(service && typeof service.startListening === 'function');
      
      // Fallback to mock if AWS not available
      if (!service || !service.startListening) {
        setVoiceService(voiceInterface);
        setUseAWS(false);
      }
      
      setIsSupported(true);
    } catch (error) {
      console.warn('AWS voice service not available, using mock:', error);
      setVoiceService(voiceInterface);
      setUseAWS(false);
      setIsSupported(voiceInterface.isRecognitionSupported());
    }
  }, []);

  // Setup voice interface callbacks
  useEffect(() => {
    if (!voiceService) return;

    if (useAWS) {
      // AWS service doesn't use callbacks in the same way
      // Callbacks are passed to startListening
      voiceService.setLanguage(language);
    } else {
      // Mock service uses callbacks
      voiceService.setCallbacks({
        onResult: (result: VoiceRecognitionResult) => {
          setTranscript(result.transcript);
          if (onTranscript) {
            onTranscript(result.transcript, result.isFinal);
          }
          if (result.isFinal && !continuous) {
            setIsListening(false);
          }
        },
        onError: (err: Error) => {
          setError(err.message);
          setIsListening(false);
          if (onError) {
            onError(err);
          }
        },
        onEnd: () => {
          setIsListening(false);
        }
      });

      voiceService.setLanguage(language);
    }
  }, [voiceService, useAWS, onTranscript, onError, language, continuous]);

  // Handle voice button click
  const handleVoiceClick = useCallback(async () => {
    if (!voiceService) return;

    try {
      setError(null);
      
      if (isListening) {
        // Stop listening
        await voiceService.stopListening();
        setIsListening(false);
      } else {
        // Start listening
        setTranscript('');
        
        if (useAWS) {
          // AWS service
          await voiceService.startListening(
            {
              language,
              continuous,
              interimResults: true,
              sampleRate: 16000,
            },
            (result: AWSVoiceResult) => {
              setTranscript(result.transcript);
              if (onTranscript) {
                onTranscript(result.transcript, result.isFinal);
              }
              if (result.isFinal && !continuous) {
                setIsListening(false);
              }
            },
            (err: Error) => {
              setError(err.message);
              setIsListening(false);
              if (onError) {
                onError(err);
              }
            }
          );
        } else {
          // Mock service
          await voiceService.startListening({
            language,
            continuous,
            interimResults: true,
            maxAlternatives: 3
          });
        }
        
        setIsListening(true);
      }
    } catch (err) {
      const error = err as Error;
      setError(error.message);
      setIsListening(false);
      if (onError) {
        onError(error);
      }
    }
  }, [voiceService, useAWS, isListening, language, continuous, onTranscript, onError]);

  // Get button size classes
  const getSizeClasses = () => {
    switch (size) {
      case 'small':
        return 'w-10 h-10 text-sm';
      case 'large':
        return 'w-16 h-16 text-2xl';
      default:
        return 'w-12 h-12 text-lg';
    }
  };

  // If not supported, show message
  if (!isSupported) {
    return (
      <div className="text-sm text-gray-500">
        Voice input not supported in this browser
      </div>
    );
  }

  return (
    <div className={`voice-button-container ${className}`}>
      {/* Voice Button */}
      <button
        onClick={handleVoiceClick}
        className={`
          ${getSizeClasses()}
          rounded-full
          flex items-center justify-center
          transition-all duration-200
          focus:outline-none focus:ring-2 focus:ring-offset-2
          ${isListening 
            ? 'bg-red-500 hover:bg-red-600 focus:ring-red-500 animate-pulse' 
            : 'bg-blue-500 hover:bg-blue-600 focus:ring-blue-500'
          }
          text-white
          shadow-lg
          disabled:opacity-50 disabled:cursor-not-allowed
        `}
        aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
        title={isListening ? 'Click to stop' : 'Click to speak'}
      >
        {isListening ? (
          // Microphone active icon
          <svg
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
            />
          </svg>
        ) : (
          // Microphone icon
          <svg
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
            />
          </svg>
        )}
      </button>

      {/* Visual feedback */}
      {isListening && (
        <div className="mt-2 flex items-center justify-center space-x-1">
          <div className="w-2 h-2 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
          <div className="w-2 h-2 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
          <div className="w-2 h-2 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
        </div>
      )}

      {/* Transcript display */}
      {showTranscript && transcript && (
        <div className="mt-3 p-3 bg-gray-100 rounded-lg text-sm text-gray-700">
          <div className="flex items-start space-x-2">
            <svg
              className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
              />
            </svg>
            <p className="flex-1">{transcript}</p>
          </div>
        </div>
      )}

      {/* Error display */}
      {error && (
        <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <div className="flex items-start space-x-2">
            <svg
              className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="flex-1">{error}</p>
          </div>
        </div>
      )}

      {/* Listening indicator text */}
      {isListening && (
        <p className="mt-2 text-sm text-gray-600 text-center">
          {language === 'hi-IN' ? 'सुन रहा हूँ...' : 'Listening...'}
        </p>
      )}
    </div>
  );
};

export default VoiceButton;
