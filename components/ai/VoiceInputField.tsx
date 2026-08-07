'use client';

/**
 * Voice Input Field Component
 * 
 * Text input field with integrated voice input capability using AWS Transcribe.
 * Allows users to type or speak to fill the field.
 * 
 * Requirements: 18.1, 18.2, 2.6, 2.7
 */

import React, { useState, useRef, useEffect } from 'react';
import { voiceInterface, VoiceRecognitionResult } from '@/lib/services/ai/voice-interface';
import { getVoiceService, VoiceRecognitionResult as AWSVoiceResult } from '@/lib/services/aws/voice-service-real';

export interface VoiceInputFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  language?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  type?: 'text' | 'number' | 'email' | 'tel';
}

/**
 * Voice Input Field Component
 * Text input with voice input capability
 */
export const VoiceInputField: React.FC<VoiceInputFieldProps> = ({
  value,
  onChange,
  placeholder,
  label,
  language = 'hi-IN',
  className = '',
  disabled = false,
  required = false,
  type = 'text'
}) => {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [useAWS, setUseAWS] = useState(false);
  const [voiceService, setVoiceService] = useState<any>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Initialize voice service
  useEffect(() => {
    try {
      const service = getVoiceService();
      setVoiceService(service);
      setUseAWS(service && typeof service.startListening === 'function');
      
      if (!service || !service.startListening) {
        setVoiceService(voiceInterface);
        setUseAWS(false);
      }
    } catch (error) {
      console.warn('AWS voice service not available, using mock:', error);
      setVoiceService(voiceInterface);
      setUseAWS(false);
    }
  }, []);

  // Setup voice interface callbacks
  useEffect(() => {
    if (!voiceService || useAWS) return;

    // Only set callbacks for mock service
    voiceService.setCallbacks({
      onResult: (result: VoiceRecognitionResult) => {
        if (result.isFinal) {
          onChange(value + ' ' + result.transcript);
          setInterimTranscript('');
        } else {
          setInterimTranscript(result.transcript);
        }
      },
      onError: (error: Error) => {
        console.error('Voice input error:', error);
        setIsListening(false);
        setInterimTranscript('');
      },
      onEnd: () => {
        setIsListening(false);
        setInterimTranscript('');
      }
    });

    voiceService.setLanguage(language);
  }, [voiceService, useAWS, value, onChange, language]);

  // Handle voice button click
  const handleVoiceClick = async () => {
    if (!voiceService) return;

    try {
      if (isListening) {
        await voiceService.stopListening();
        setIsListening(false);
      } else {
        setInterimTranscript('');
        
        if (useAWS) {
          // AWS service
          await voiceService.startListening(
            {
              language,
              continuous: false,
              interimResults: true,
              sampleRate: 16000,
            },
            (result: AWSVoiceResult) => {
              if (result.isFinal) {
                onChange(value + ' ' + result.transcript);
                setInterimTranscript('');
              } else {
                setInterimTranscript(result.transcript);
              }
            },
            (error: Error) => {
              console.error('Voice input error:', error);
              setIsListening(false);
              setInterimTranscript('');
            }
          );
        } else {
          // Mock service
          await voiceService.startListening({
            language,
            continuous: false,
            interimResults: true,
            maxAlternatives: 1
          });
        }
        
        setIsListening(true);
      }
    } catch (error) {
      console.error('Failed to toggle voice input:', error);
      setIsListening(false);
    }
  };

  // Handle text input change
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange(e.target.value);
  };

  // Display value (combine actual value with interim transcript)
  const displayValue = interimTranscript 
    ? `${value} ${interimTranscript}`.trim()
    : value;

  return (
    <div className={`voice-input-field ${className}`}>
      {/* Label */}
      {label && (
        <label className="block text-sm font-medium text-gray-700 mb-1">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}

      {/* Input container */}
      <div className="relative">
        {/* Text input */}
        <input
          ref={inputRef}
          type={type}
          value={displayValue}
          onChange={handleInputChange}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          className={`
            w-full px-4 py-2 pr-12
            border border-gray-300 rounded-lg
            focus:ring-2 focus:ring-blue-500 focus:border-transparent
            disabled:bg-gray-100 disabled:cursor-not-allowed
            ${interimTranscript ? 'text-gray-500 italic' : 'text-gray-900'}
            transition-colors
          `}
        />

        {/* Voice button */}
        {voiceService && !disabled && (
          <button
            type="button"
            onClick={handleVoiceClick}
            className={`
              absolute right-2 top-1/2 -translate-y-1/2
              w-8 h-8 rounded-full
              flex items-center justify-center
              transition-all duration-200
              focus:outline-none focus:ring-2 focus:ring-offset-2
              ${isListening
                ? 'bg-red-500 hover:bg-red-600 focus:ring-red-500 animate-pulse'
                : 'bg-blue-500 hover:bg-blue-600 focus:ring-blue-500'
              }
              text-white
            `}
            aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
            title={isListening ? 'Click to stop' : 'Click to speak'}
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
              />
            </svg>
          </button>
        )}
      </div>

      {/* Listening indicator */}
      {isListening && (
        <div className="mt-1 flex items-center space-x-2 text-sm text-red-600">
          <div className="flex space-x-1">
            <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
            <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
            <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
          </div>
          <span>{language === 'hi-IN' ? 'सुन रहा हूँ...' : 'Listening...'}</span>
        </div>
      )}
    </div>
  );
};

export default VoiceInputField;
