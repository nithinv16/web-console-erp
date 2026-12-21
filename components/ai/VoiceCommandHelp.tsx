'use client';

/**
 * Voice Command Help Component
 * 
 * Displays available voice commands and their descriptions.
 * Helps users understand what they can say.
 * 
 * Requirements: 18.1, 18.6
 */

import React, { useState, useEffect } from 'react';
import { voiceInterface, VoiceCommand } from '@/lib/services/ai/voice-interface';

export interface VoiceCommandHelpProps {
  isOpen: boolean;
  onClose: () => void;
  language?: string;
}

/**
 * Voice Command Help Overlay
 * Shows available voice commands to users
 */
export const VoiceCommandHelp: React.FC<VoiceCommandHelpProps> = ({
  isOpen,
  onClose,
  language = 'hi-IN'
}) => {
  const [commands, setCommands] = useState<Array<{ key: string; command: VoiceCommand }>>([]);

  // Load available commands
  useEffect(() => {
    const registeredCommands = voiceInterface.getRegisteredCommands();
    const commandList = Array.from(registeredCommands.entries())
      .map(([key, command]) => ({ key, command }))
      .filter(({ command }) => command.languages.includes(language));
    
    setCommands(commandList);
  }, [language]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black bg-opacity-50 transition-opacity"
        onClick={onClose}
      ></div>

      {/* Modal */}
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
          {/* Header */}
          <div className="bg-blue-500 text-white px-6 py-4 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <svg
                className="w-6 h-6"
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
              <h2 className="text-xl font-semibold">
                {language === 'hi-IN' ? 'आवाज़ कमांड' : 'Voice Commands'}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="text-white hover:text-gray-200 transition-colors"
              aria-label="Close"
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          {/* Content */}
          <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
            {/* Instructions */}
            <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="flex items-start space-x-3">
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
                    d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <div className="flex-1">
                  <h3 className="font-semibold text-blue-900 mb-1">
                    {language === 'hi-IN' ? 'कैसे उपयोग करें' : 'How to Use'}
                  </h3>
                  <p className="text-sm text-blue-800">
                    {language === 'hi-IN' 
                      ? 'माइक्रोफ़ोन बटन पर क्लिक करें और नीचे दिए गए किसी भी कमांड को बोलें। आप हिंदी या अंग्रेजी में बोल सकते हैं।'
                      : 'Click the microphone button and speak any of the commands below. You can speak in Hindi or English.'
                    }
                  </p>
                </div>
              </div>
            </div>

            {/* Commands List */}
            <div className="space-y-3">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">
                {language === 'hi-IN' ? 'उपलब्ध कमांड' : 'Available Commands'}
              </h3>

              {commands.length === 0 ? (
                <p className="text-gray-500 text-center py-8">
                  {language === 'hi-IN' 
                    ? 'कोई कमांड उपलब्ध नहीं है'
                    : 'No commands available'
                  }
                </p>
              ) : (
                commands.map(({ key, command }) => (
                  <div
                    key={key}
                    className="p-4 bg-gray-50 rounded-lg border border-gray-200 hover:border-blue-300 transition-colors"
                  >
                    <div className="flex items-start space-x-3">
                      <div className="flex-shrink-0 w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                        <svg
                          className="w-5 h-5 text-blue-600"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 5l7 7-7 7"
                          />
                        </svg>
                      </div>
                      <div className="flex-1">
                        <h4 className="font-semibold text-gray-900 mb-1">
                          {command.description}
                        </h4>
                        <div className="flex flex-wrap gap-2 mt-2">
                          {getCommandExamples(key, language).map((example, index) => (
                            <span
                              key={index}
                              className="inline-flex items-center px-3 py-1 bg-white border border-gray-300 rounded-full text-sm text-gray-700"
                            >
                              <svg
                                className="w-4 h-4 mr-1.5 text-gray-400"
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
                              &quot;{example}&quot;
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Tips */}
            <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
              <div className="flex items-start space-x-3">
                <svg
                  className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
                  />
                </svg>
                <div className="flex-1">
                  <h3 className="font-semibold text-green-900 mb-1">
                    {language === 'hi-IN' ? 'सुझाव' : 'Tips'}
                  </h3>
                  <ul className="text-sm text-green-800 space-y-1">
                    <li>
                      {language === 'hi-IN'
                        ? '• स्पष्ट और धीरे बोलें'
                        : '• Speak clearly and at a moderate pace'
                      }
                    </li>
                    <li>
                      {language === 'hi-IN'
                        ? '• शांत वातावरण में उपयोग करें'
                        : '• Use in a quiet environment for best results'
                      }
                    </li>
                    <li>
                      {language === 'hi-IN'
                        ? '• आप हिंदी और अंग्रेजी मिला कर भी बोल सकते हैं'
                        : '• You can mix Hindi and English (Hinglish)'
                      }
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="bg-gray-50 px-6 py-4 flex justify-end">
            <button
              onClick={onClose}
              className="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              {language === 'hi-IN' ? 'बंद करें' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Get example phrases for a command
 */
function getCommandExamples(commandKey: string, language: string): string[] {
  const examples: Record<string, { hi: string[]; en: string[] }> = {
    bill_banao: {
      hi: ['बिल बनाओ', 'नया बिल'],
      en: ['Create invoice', 'New bill']
    },
    stock_check: {
      hi: ['कितना स्टॉक है', 'स्टॉक चेक करो'],
      en: ['Check stock', 'What is my stock']
    },
    aaj_ka_sale: {
      hi: ['आज का सेल', 'आज की बिक्री'],
      en: ['Today sales', 'Show today\'s sales']
    },
    payment_record: {
      hi: ['पेमेंट रिकॉर्ड करो', 'भुगतान दर्ज करें'],
      en: ['Record payment', 'Add payment']
    },
    customer_list: {
      hi: ['ग्राहक सूची', 'कस्टमर लिस्ट'],
      en: ['Customer list', 'Show customers']
    }
  };

  const commandExamples = examples[commandKey];
  if (!commandExamples) return [];

  return language === 'hi-IN' ? commandExamples.hi : commandExamples.en;
}

export default VoiceCommandHelp;
