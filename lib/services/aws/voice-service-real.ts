// @ts-nocheck
/**
 * Real AWS Voice Service
 * 
 * Integrates AWS Transcribe and Polly for production voice capabilities.
 * Replaces mock voice interface with real AWS services.
 * 
 * Requirements: 2.6, 2.7
 */

import { getTranscribeClient, TranscriptionResult } from './transcribe-client';
import { getPollyClient, PollyConfig } from './polly-client';
import { getFeatureFlag } from '@/lib/utils/feature-flags';

export interface VoiceServiceConfig {
  language: string;
  continuous?: boolean;
  interimResults?: boolean;
  sampleRate?: number;
}

export interface VoiceRecognitionResult {
  transcript: string;
  confidence: number;
  isFinal: boolean;
  language: string;
}

export interface VoiceSynthesisOptions {
  language: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  voiceId?: string;
}

/**
 * Real AWS Voice Service
 * Production implementation using AWS Transcribe and Polly
 */
export class RealAWSVoiceService {
  private transcribeClient = getTranscribeClient();
  private pollyClient = getPollyClient();
  private isTranscribing = false;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private audioWorkletNode: AudioWorkletNode | null = null;
  private currentLanguage = 'hi-IN';

  /**
   * Start listening for voice input using AWS Transcribe
   */
  async startListening(
    config: VoiceServiceConfig,
    onResult: (result: VoiceRecognitionResult) => void,
    onError?: (error: Error) => void
  ): Promise<void> {
    try {
      if (this.isTranscribing) {
        console.warn('Already transcribing');
        return;
      }

      this.currentLanguage = config.language || 'hi-IN';
      this.isTranscribing = true;

      // Get microphone access
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: config.sampleRate || 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      // Create audio context
      this.audioContext = new AudioContext({
        sampleRate: config.sampleRate || 16000,
      });

      // Create audio stream from microphone
      const audioStream = this.createAudioStream(this.mediaStream);

      // Start transcription
      await this.transcribeClient.transcribeStream(
        audioStream,
        {
          language: config.language,
          sampleRate: config.sampleRate || 16000,
          enablePartialResults: config.interimResults ?? true,
        },
        (result: TranscriptionResult) => {
          onResult({
            transcript: result.transcript,
            confidence: result.confidence,
            isFinal: !result.isPartial,
            language: this.currentLanguage,
          });

          // Auto-stop if not continuous and result is final
          if (!config.continuous && !result.isPartial) {
            this.stopListening();
          }
        },
        onError
      );
    } catch (error) {
      console.error('Error starting voice recognition:', error);
      this.isTranscribing = false;
      if (onError) {
        onError(error as Error);
      }
      throw error;
    }
  }

  /**
   * Stop listening for voice input
   */
  async stopListening(): Promise<void> {
    try {
      this.isTranscribing = false;

      // Stop media stream
      if (this.mediaStream) {
        this.mediaStream.getTracks().forEach(track => track.stop());
        this.mediaStream = null;
      }

      // Close audio context
      if (this.audioContext) {
        await this.audioContext.close();
        this.audioContext = null;
      }

      // Clean up audio worklet
      if (this.audioWorkletNode) {
        this.audioWorkletNode.disconnect();
        this.audioWorkletNode = null;
      }

      console.log('Voice recognition stopped');
    } catch (error) {
      console.error('Error stopping voice recognition:', error);
      throw error;
    }
  }

  /**
   * Speak text using AWS Polly
   */
  async speak(text: string, options: Partial<VoiceSynthesisOptions> = {}): Promise<void> {
    try {
      const config: PollyConfig = {
        language: options.language || this.currentLanguage,
        rate: options.rate,
        pitch: options.pitch,
        volume: options.volume,
        voiceId: options.voiceId,
        engine: 'neural', // Use neural engine for better quality
      };

      // Synthesize speech
      const result = await this.pollyClient.synthesizeSpeech(text, config);

      // Play audio
      await this.playAudio(result.audioData);

      console.log('Speech synthesis completed', { text, language: config.language });
    } catch (error) {
      console.error('Error speaking text:', error);
      throw error;
    }
  }

  /**
   * Create audio stream from media stream
   */
  private async *createAudioStream(
    mediaStream: MediaStream
  ): AsyncIterable<Uint8Array> {
    if (!this.audioContext) {
      throw new Error('Audio context not initialized');
    }

    const source = this.audioContext.createMediaStreamSource(mediaStream);
    const processor = this.audioContext.createScriptProcessor(4096, 1, 1);

    const audioQueue: Uint8Array[] = [];
    let resolveNext: ((value: Uint8Array) => void) | null = null;

    processor.onaudioprocess = (event) => {
      const inputData = event.inputBuffer.getChannelData(0);
      
      // Convert Float32Array to Int16Array (PCM)
      const pcmData = new Int16Array(inputData.length);
      for (let i = 0; i < inputData.length; i++) {
        const s = Math.max(-1, Math.min(1, inputData[i]));
        pcmData[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      }

      const uint8Data = new Uint8Array(pcmData.buffer);
      
      if (resolveNext) {
        resolveNext(uint8Data);
        resolveNext = null;
      } else {
        audioQueue.push(uint8Data);
      }
    };

    source.connect(processor);
    processor.connect(this.audioContext.destination);

    try {
      while (this.isTranscribing) {
        if (audioQueue.length > 0) {
          yield audioQueue.shift()!;
        } else {
          yield await new Promise<Uint8Array>((resolve) => {
            resolveNext = resolve;
          });
        }
      }
    } finally {
      processor.disconnect();
      source.disconnect();
    }
  }

  /**
   * Play audio from ArrayBuffer
   */
  private async playAudio(audioData: ArrayBuffer): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const audio = new Audio();
        const blob = new Blob([audioData], { type: 'audio/mpeg' });
        const url = URL.createObjectURL(blob);

        audio.src = url;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        audio.onerror = (error) => {
          URL.revokeObjectURL(url);
          reject(error);
        };

        audio.play();
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Check if currently listening
   */
  isListening(): boolean {
    return this.isTranscribing;
  }

  /**
   * Set current language
   */
  setLanguage(language: string): void {
    this.currentLanguage = language;
  }

  /**
   * Get current language
   */
  getLanguage(): string {
    return this.currentLanguage;
  }

  /**
   * Get supported languages
   */
  getSupportedLanguages(): string[] {
    return this.transcribeClient.getSupportedLanguages();
  }

  /**
   * Check if language is supported
   */
  isLanguageSupported(language: string): boolean {
    return this.transcribeClient.isLanguageSupported(language);
  }

  /**
   * Get available voices
   */
  async getAvailableVoices(language: string): Promise<any[]> {
    return await this.pollyClient.getVoicesForLanguage(language);
  }
}

/**
 * Voice Service Selector
 * Chooses between real AWS service and mock based on feature flags
 */
export class VoiceServiceSelector {
  private realService: RealAWSVoiceService;
  private mockService: any; // Import from existing voice-interface.ts

  constructor() {
    this.realService = new RealAWSVoiceService();
  }

  /**
   * Get appropriate voice service based on feature flags
   */
  getService(tenantId?: string, userId?: string): RealAWSVoiceService | any {
    // Check if AWS voice services are enabled (transcribe and polly)
    const transcribeEnabled = getFeatureFlag('transcribe');
    const pollyEnabled = getFeatureFlag('polly');
    
    if (transcribeEnabled && pollyEnabled) {
      return this.realService;
    }

    // Fallback to mock service
    if (!this.mockService) {
      // Lazy load mock service
      const { voiceInterface } = require('@/lib/services/ai/voice-interface');
      this.mockService = voiceInterface;
    }

    return this.mockService;
  }

  /**
   * Get real AWS service (for testing/admin)
   */
  getRealService(): RealAWSVoiceService {
    return this.realService;
  }
}

// Export singleton instance
let voiceServiceSelector: VoiceServiceSelector | null = null;

export function getVoiceService(tenantId?: string, userId?: string): RealAWSVoiceService | any {
  if (!voiceServiceSelector) {
    voiceServiceSelector = new VoiceServiceSelector();
  }
  return voiceServiceSelector.getService(tenantId, userId);
}

export default RealAWSVoiceService;
