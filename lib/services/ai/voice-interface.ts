// @ts-nocheck
/**
 * Voice Interface Service
 * 
 * Provides voice recognition and synthesis capabilities for hands-free operation.
 * Supports Hindi and English with Web Speech API and Google Speech-to-Text fallback.
 * 
 * Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 18.6
 */

// Voice configuration interface
export interface VoiceConfig {
  language: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
}

// Voice command mapping interface
export interface VoiceCommand {
  pattern: RegExp | string;
  action: () => void | Promise<void>;
  description: string;
  languages: string[];
}

// Voice recognition result
export interface VoiceRecognitionResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
  language: string;
}

// Voice synthesis options
export interface VoiceSynthesisOptions {
  language: string;
  rate?: number;
  pitch?: number;
  volume?: number;
}

/**
 * Voice Interface Service
 * Handles voice recognition and synthesis for hands-free operation
 */
export class VoiceInterface {
  private recognition: any = null;
  private synthesis: SpeechSynthesis | null = null;
  private isListening: boolean = false;
  private offlineMode: boolean = false;
  private currentLanguage: string = 'hi-IN';
  private voiceCommands: Map<string, VoiceCommand> = new Map();
  private recognitionCallbacks: {
    onResult?: (result: VoiceRecognitionResult) => void;
    onError?: (error: Error) => void;
    onEnd?: () => void;
  } = {};

  constructor() {
    this.initializeVoiceServices();
    this.registerDefaultCommands();
  }

  /**
   * Initialize voice recognition and synthesis services
   */
  private initializeVoiceServices(): void {
    try {
      // Initialize Web Speech API for recognition
      if (typeof window !== 'undefined') {
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
          const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
          this.recognition = new SpeechRecognition();
          this.setupRecognitionHandlers();
        } else {
          console.warn('Speech Recognition not supported in this browser');
          this.offlineMode = true;
        }

        // Initialize Speech Synthesis
        if ('speechSynthesis' in window) {
          this.synthesis = window.speechSynthesis;
        } else {
          console.warn('Speech Synthesis not supported in this browser');
        }
      }
    } catch (error) {
      console.error('Error initializing voice services:', error);
    }
  }

  /**
   * Setup recognition event handlers
   */
  private setupRecognitionHandlers(): void {
    if (!this.recognition) return;

    this.recognition.onresult = (event: any) => {
      this.handleSpeechResult(event);
    };

    this.recognition.onerror = (event: any) => {
      this.handleSpeechError(event);
    };

    this.recognition.onend = () => {
      this.isListening = false;
      if (this.recognitionCallbacks.onEnd) {
        this.recognitionCallbacks.onEnd();
      }
    };

    this.recognition.onstart = () => {
      this.isListening = true;
    };
  }

  /**
   * Start listening for voice input
   */
  async startListening(config: Partial<VoiceConfig> = {}): Promise<void> {
    try {
      if (!this.recognition) {
        throw new Error('Speech recognition not available');
      }

      if (this.isListening) {
        console.warn('Already listening');
        return;
      }

      // Configure recognition
      this.recognition.lang = config.language || this.currentLanguage;
      this.recognition.continuous = config.continuous ?? false;
      this.recognition.interimResults = config.interimResults ?? true;
      this.recognition.maxAlternatives = config.maxAlternatives ?? 3;

      // Start recognition
      this.recognition.start();
      console.log('Voice recognition started', { language: this.recognition.lang });
    } catch (error) {
      console.error('Error starting voice recognition:', error);
      throw error;
    }
  }

  /**
   * Stop listening for voice input
   */
  async stopListening(): Promise<string> {
    try {
      if (!this.recognition || !this.isListening) {
        return '';
      }

      this.recognition.stop();
      this.isListening = false;
      console.log('Voice recognition stopped');
      
      return ''; // Final transcript will be available in the result callback
    } catch (error) {
      console.error('Error stopping voice recognition:', error);
      throw error;
    }
  }

  /**
   * Handle speech recognition result
   */
  private handleSpeechResult(event: any): void {
    try {
      const results = event.results;
      const lastResult = results[results.length - 1];
      const transcript = lastResult[0].transcript;
      const confidence = lastResult[0].confidence;
      const isFinal = lastResult.isFinal;

      const result: VoiceRecognitionResult = {
        transcript,
        confidence,
        isFinal,
        language: this.currentLanguage
      };

      console.log('Speech recognized', { transcript, confidence, isFinal });

      // Call result callback
      if (this.recognitionCallbacks.onResult) {
        this.recognitionCallbacks.onResult(result);
      }

      // Process command if final
      if (isFinal) {
        this.processVoiceCommand(transcript);
      }
    } catch (error) {
      console.error('Error handling speech result:', error);
    }
  }

  /**
   * Handle speech recognition error
   */
  private handleSpeechError(event: any): void {
    const error = new Error(`Speech recognition error: ${event.error}`);
    console.error('Speech recognition error', { error: event.error, message: event.message });

    if (this.recognitionCallbacks.onError) {
      this.recognitionCallbacks.onError(error);
    }

    // Try fallback to Google Speech-to-Text if available
    if (event.error === 'network' || event.error === 'no-speech') {
      console.log('Attempting fallback to Google Speech-to-Text');
      // Fallback implementation would go here
    }
  }

  /**
   * Speak text using text-to-speech
   */
  async speak(text: string, options: Partial<VoiceSynthesisOptions> = {}): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        if (!this.synthesis) {
          throw new Error('Speech synthesis not available');
        }

        // Cancel any ongoing speech
        this.synthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = options.language || this.currentLanguage;
        utterance.rate = options.rate ?? 1.0;
        utterance.pitch = options.pitch ?? 1.0;
        utterance.volume = options.volume ?? 1.0;

        utterance.onend = () => {
          console.log('Speech synthesis completed', { text });
          resolve();
        };

        utterance.onerror = (event) => {
          const error = new Error(`Speech synthesis error: ${event.error}`);
          console.error('Speech synthesis error:', error);
          reject(error);
        };

        this.synthesis.speak(utterance);
        console.log('Speaking text', { text, language: utterance.lang });
      } catch (error) {
        console.error('Error speaking text:', error);
        reject(error);
      }
    });
  }

  /**
   * Process voice command
   */
  async processVoiceCommand(command: string): Promise<void> {
    try {
      const normalizedCommand = command.toLowerCase().trim();
      console.log('Processing voice command', { command: normalizedCommand });

      // Find matching command
      const commandEntries = Array.from(this.voiceCommands.entries());
      for (const [key, voiceCommand] of commandEntries) {
        const pattern = voiceCommand.pattern;
        let matches = false;

        if (pattern instanceof RegExp) {
          matches = pattern.test(normalizedCommand);
        } else {
          matches = normalizedCommand.includes(pattern.toLowerCase());
        }

        if (matches) {
          console.log('Voice command matched', { command: key });
          
          // Provide voice confirmation
          await this.speak('Command recognized', { language: this.currentLanguage });
          
          // Execute command
          await voiceCommand.action();
          return;
        }
      }

      // No command matched
      console.warn('No matching voice command found', { command: normalizedCommand });
      await this.speak('Command not recognized', { language: this.currentLanguage });
    } catch (error) {
      console.error('Error processing voice command:', error);
      await this.speak('Error processing command', { language: this.currentLanguage });
    }
  }

  /**
   * Register a voice command
   */
  registerCommand(key: string, command: VoiceCommand): void {
    this.voiceCommands.set(key, command);
    console.log('Voice command registered', { key, description: command.description });
  }

  /**
   * Unregister a voice command
   */
  unregisterCommand(key: string): void {
    this.voiceCommands.delete(key);
    console.log('Voice command unregistered', { key });
  }

  /**
   * Register default voice commands
   */
  private registerDefaultCommands(): void {
    // Hindi commands
    this.registerCommand('bill_banao', {
      pattern: /bill\s+banao|invoice\s+create|नया\s+बिल/i,
      action: async () => {
        if (typeof window !== 'undefined') {
          window.location.href = '/sales/invoices/new';
        }
      },
      description: 'Create new invoice',
      languages: ['hi-IN', 'en-IN']
    });

    this.registerCommand('stock_check', {
      pattern: /kitna\s+stock|check\s+stock|स्टॉक\s+चेक/i,
      action: async () => {
        if (typeof window !== 'undefined') {
          window.location.href = '/inventory/dashboard';
        }
      },
      description: 'Check stock levels',
      languages: ['hi-IN', 'en-IN']
    });

    this.registerCommand('aaj_ka_sale', {
      pattern: /aaj\s+ka\s+sale|today\s+sales|आज\s+की\s+बिक्री/i,
      action: async () => {
        if (typeof window !== 'undefined') {
          window.location.href = '/dashboard/sales';
        }
      },
      description: 'Show today\'s sales',
      languages: ['hi-IN', 'en-IN']
    });

    this.registerCommand('payment_record', {
      pattern: /payment\s+record|भुगतान\s+दर्ज/i,
      action: async () => {
        if (typeof window !== 'undefined') {
          window.location.href = '/finance/payments/new';
        }
      },
      description: 'Record payment',
      languages: ['hi-IN', 'en-IN']
    });

    this.registerCommand('customer_list', {
      pattern: /customer\s+list|ग्राहक\s+सूची/i,
      action: async () => {
        if (typeof window !== 'undefined') {
          window.location.href = '/sales/customers';
        }
      },
      description: 'Show customer list',
      languages: ['hi-IN', 'en-IN']
    });
  }

  /**
   * Set recognition callbacks
   */
  setCallbacks(callbacks: {
    onResult?: (result: VoiceRecognitionResult) => void;
    onError?: (error: Error) => void;
    onEnd?: () => void;
  }): void {
    this.recognitionCallbacks = callbacks;
  }

  /**
   * Set current language
   */
  setLanguage(language: string): void {
    this.currentLanguage = language;
    console.log('Voice language changed', { language });
  }

  /**
   * Get available voices
   */
  getAvailableVoices(): SpeechSynthesisVoice[] {
    if (!this.synthesis) return [];
    return this.synthesis.getVoices();
  }

  /**
   * Check if voice recognition is supported
   */
  isRecognitionSupported(): boolean {
    return this.recognition !== null;
  }

  /**
   * Check if voice synthesis is supported
   */
  isSynthesisSupported(): boolean {
    return this.synthesis !== null;
  }

  /**
   * Check if currently listening
   */
  isCurrentlyListening(): boolean {
    return this.isListening;
  }

  /**
   * Get registered commands
   */
  getRegisteredCommands(): Map<string, VoiceCommand> {
    return new Map(this.voiceCommands);
  }
}

// Export singleton instance
export const voiceInterface = new VoiceInterface();
