// @ts-nocheck
/**
 * AWS Polly Client
 * 
 * Provides text-to-speech functionality using AWS Polly.
 * Supports neural voices for Indian languages.
 * 
 * Requirements: 2.6, 2.7
 */

import {
  PollyClient,
  SynthesizeSpeechCommand,
  DescribeVoicesCommand,
  Voice,
  Engine,
  OutputFormat,
  TextType,
} from '@aws-sdk/client-polly';
import { getAWSConfig } from '@/lib/config/aws-config';

export interface PollyConfig {
  language: string;
  voiceId?: string;
  engine?: 'standard' | 'neural';
  rate?: number;
  pitch?: number;
  volume?: number;
}

export interface SynthesisResult {
  audioData: ArrayBuffer;
  format: string;
  voiceId: string;
}

/**
 * AWS Polly Client
 * Handles text-to-speech conversion using AWS Polly
 */
export class AWSPollyClient {
  private client: PollyClient;
  private voiceCache: Map<string, Voice[]> = new Map();
  
  // Voice mapping for Indian languages
  private voiceMap: Record<string, string> = {
    'hi': 'Aditi',      // Hindi female voice
    'hi-IN': 'Aditi',
    'en': 'Kajal',      // Indian English female voice
    'en-IN': 'Kajal',
    'ta': 'Kajal',      // Use English voice for Tamil (limited support)
    'ta-IN': 'Kajal',
    'te': 'Kajal',      // Use English voice for Telugu
    'te-IN': 'Kajal',
    'mr': 'Aditi',      // Use Hindi voice for Marathi
    'mr-IN': 'Aditi',
    'bn': 'Aditi',      // Use Hindi voice for Bengali
    'bn-IN': 'Aditi',
    'gu': 'Aditi',      // Use Hindi voice for Gujarati
    'gu-IN': 'Aditi',
  };

  constructor() {
    const config = getAWSConfig();
    this.client = new PollyClient({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  /**
   * Synthesize speech from text
   */
  async synthesizeSpeech(
    text: string,
    config: PollyConfig
  ): Promise<SynthesisResult> {
    try {
      const voiceId = config.voiceId || this.getVoiceId(config.language);
      const engine = config.engine || 'neural';
      
      // Apply SSML for rate, pitch, and volume if specified
      const ssmlText = this.applySSML(text, config);
      const textType: TextType = config.rate || config.pitch || config.volume ? 'ssml' : 'text';

      const command = new SynthesizeSpeechCommand({
        Text: ssmlText,
        TextType: textType,
        OutputFormat: 'mp3' as OutputFormat,
        VoiceId: voiceId as any,
        Engine: engine as Engine,
        LanguageCode: this.getLanguageCode(config.language) as any,
      });

      const response = await this.client.send(command);

      if (!response.AudioStream) {
        throw new Error('No audio stream received from Polly');
      }

      // Convert stream to ArrayBuffer
      const audioData = await this.streamToArrayBuffer(response.AudioStream);

      return {
        audioData,
        format: 'mp3',
        voiceId,
      };
    } catch (error) {
      console.error('Speech synthesis error:', error);
      throw error;
    }
  }

  /**
   * Synthesize speech and return as base64
   */
  async synthesizeSpeechBase64(
    text: string,
    config: PollyConfig
  ): Promise<string> {
    const result = await this.synthesizeSpeech(text, config);
    return this.arrayBufferToBase64(result.audioData);
  }

  /**
   * Synthesize speech and return as blob URL
   */
  async synthesizeSpeechBlobUrl(
    text: string,
    config: PollyConfig
  ): Promise<string> {
    const result = await this.synthesizeSpeech(text, config);
    const blob = new Blob([result.audioData], { type: 'audio/mpeg' });
    return URL.createObjectURL(blob);
  }

  /**
   * Get available voices for a language
   */
  async getVoicesForLanguage(languageCode: string): Promise<Voice[]> {
    try {
      // Check cache first
      if (this.voiceCache.has(languageCode)) {
        return this.voiceCache.get(languageCode)!;
      }

      const command = new DescribeVoicesCommand({
        LanguageCode: this.getLanguageCode(languageCode) as any,
      });

      const response = await this.client.send(command);
      const voices = response.Voices || [];

      // Cache the result
      this.voiceCache.set(languageCode, voices);

      return voices;
    } catch (error) {
      console.error('Error fetching voices:', error);
      return [];
    }
  }

  /**
   * Apply SSML tags for prosody control
   */
  private applySSML(text: string, config: PollyConfig): string {
    if (!config.rate && !config.pitch && !config.volume) {
      return text;
    }

    let ssml = '<speak>';
    
    const prosodyAttrs: string[] = [];
    if (config.rate) {
      prosodyAttrs.push(`rate="${this.formatRate(config.rate)}"`);
    }
    if (config.pitch) {
      prosodyAttrs.push(`pitch="${this.formatPitch(config.pitch)}"`);
    }
    if (config.volume) {
      prosodyAttrs.push(`volume="${this.formatVolume(config.volume)}"`);
    }

    if (prosodyAttrs.length > 0) {
      ssml += `<prosody ${prosodyAttrs.join(' ')}>`;
      ssml += text;
      ssml += '</prosody>';
    } else {
      ssml += text;
    }

    ssml += '</speak>';
    return ssml;
  }

  /**
   * Format rate for SSML (0.5 to 2.0 -> "50%" to "200%")
   */
  private formatRate(rate: number): string {
    const percentage = Math.round(rate * 100);
    return `${percentage}%`;
  }

  /**
   * Format pitch for SSML (0.5 to 2.0 -> "-50%" to "+100%")
   */
  private formatPitch(pitch: number): string {
    const percentage = Math.round((pitch - 1) * 100);
    return percentage >= 0 ? `+${percentage}%` : `${percentage}%`;
  }

  /**
   * Format volume for SSML (0.0 to 1.0 -> "silent" to "x-loud")
   */
  private formatVolume(volume: number): string {
    if (volume === 0) return 'silent';
    if (volume <= 0.2) return 'x-soft';
    if (volume <= 0.4) return 'soft';
    if (volume <= 0.6) return 'medium';
    if (volume <= 0.8) return 'loud';
    return 'x-loud';
  }

  /**
   * Convert stream to ArrayBuffer
   */
  private async streamToArrayBuffer(stream: any): Promise<ArrayBuffer> {
    const chunks: Uint8Array[] = [];
    
    for await (const chunk of stream) {
      chunks.push(chunk);
    }

    const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
    const result = new Uint8Array(totalLength);
    
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }

    return result.buffer;
  }

  /**
   * Convert ArrayBuffer to base64
   */
  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  /**
   * Get voice ID for language
   */
  private getVoiceId(language: string): string {
    return this.voiceMap[language] || 'Kajal';
  }

  /**
   * Get AWS language code
   */
  private getLanguageCode(language: string): string {
    const codeMap: Record<string, string> = {
      'hi': 'hi-IN',
      'hi-IN': 'hi-IN',
      'en': 'en-IN',
      'en-IN': 'en-IN',
      'ta': 'en-IN', // Fallback to English
      'ta-IN': 'en-IN',
      'te': 'en-IN',
      'te-IN': 'en-IN',
      'mr': 'hi-IN', // Fallback to Hindi
      'mr-IN': 'hi-IN',
      'bn': 'hi-IN',
      'bn-IN': 'hi-IN',
      'gu': 'hi-IN',
      'gu-IN': 'hi-IN',
    };

    return codeMap[language] || 'en-IN';
  }

  /**
   * Get supported languages
   */
  getSupportedLanguages(): string[] {
    return Object.keys(this.voiceMap);
  }

  /**
   * Check if language is supported
   */
  isLanguageSupported(language: string): boolean {
    return language in this.voiceMap;
  }

  /**
   * Get available voice IDs
   */
  getAvailableVoiceIds(): string[] {
    return Array.from(new Set(Object.values(this.voiceMap)));
  }
}

// Export singleton instance
let pollyClient: AWSPollyClient | null = null;

export function getPollyClient(): AWSPollyClient {
  if (!pollyClient) {
    pollyClient = new AWSPollyClient();
  }
  return pollyClient;
}

export default AWSPollyClient;
