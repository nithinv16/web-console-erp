// @ts-nocheck
/**
 * AWS Transcribe Client
 * 
 * Provides speech-to-text functionality using AWS Transcribe.
 * Supports real-time streaming transcription for Indian languages.
 * 
 * Requirements: 2.6, 2.7
 */

// Note: AWS Transcribe Streaming requires @aws-sdk/client-transcribe-streaming package
// For now, we'll use a simplified implementation that works with the installed package
// TODO: Install @aws-sdk/client-transcribe-streaming for full streaming support

// Temporary type definitions until streaming package is installed
type TranscriptResultStream = any;
type AudioStream = any;

import { TranscribeClient } from '@aws-sdk/client-transcribe';
import { getAWSConfig } from '@/lib/config/aws-config';

export interface TranscribeConfig {
  language: string;
  sampleRate?: number;
  enablePartialResults?: boolean;
}

export interface TranscriptionResult {
  transcript: string;
  confidence: number;
  isPartial: boolean;
  startTime?: number;
  endTime?: number;
}

export interface TranscriptionSegment {
  text: string;
  confidence: number;
  startTime: number;
  endTime: number;
}

/**
 * AWS Transcribe Client
 * Handles speech-to-text conversion using AWS Transcribe
 */
export class AWSTranscribeClient {
  private client: TranscribeClient;
  private languageCodeMap: Record<string, string> = {
    'hi': 'hi-IN',
    'hi-IN': 'hi-IN',
    'en': 'en-IN',
    'en-IN': 'en-IN',
    'ta': 'ta-IN',
    'ta-IN': 'ta-IN',
    'te': 'te-IN',
    'te-IN': 'te-IN',
    'mr': 'mr-IN',
    'mr-IN': 'mr-IN',
    'bn': 'bn-IN',
    'bn-IN': 'bn-IN',
    'gu': 'gu-IN',
    'gu-IN': 'gu-IN',
  };

  constructor() {
    const config = getAWSConfig();
    this.client = new TranscribeClient({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  /**
   * Transcribe audio stream in real-time
   * 
   * NOTE: This requires @aws-sdk/client-transcribe-streaming package
   * Install with: npm install @aws-sdk/client-transcribe-streaming
   * 
   * For now, this will throw an error directing to install the package
   */
  async transcribeStream(
    audioStream: AsyncIterable<Uint8Array>,
    config: TranscribeConfig,
    onResult: (result: TranscriptionResult) => void,
    onError?: (error: Error) => void
  ): Promise<void> {
    const error = new Error(
      'AWS Transcribe Streaming requires @aws-sdk/client-transcribe-streaming package. ' +
      'Install with: npm install @aws-sdk/client-transcribe-streaming'
    );
    
    console.error('Transcription error:', error);
    if (onError) {
      onError(error);
    }
    throw error;
    
    // TODO: Uncomment when package is installed
    /*
    try {
      const languageCode = this.getLanguageCode(config.language);
      const sampleRate = config.sampleRate || 16000;

      const command = new StartStreamTranscriptionCommand({
        LanguageCode: languageCode,
        MediaSampleRateHertz: sampleRate,
        MediaEncoding: 'pcm',
        AudioStream: this.createAudioStream(audioStream),
        EnablePartialResultsStabilization: config.enablePartialResults ?? true,
        PartialResultsStability: 'medium',
      });

      const response = await this.client.send(command);

      if (response.TranscriptResultStream) {
        await this.processTranscriptStream(
          response.TranscriptResultStream,
          onResult,
          onError
        );
      }
    } catch (error) {
      console.error('Transcription error:', error);
      if (onError) {
        onError(error as Error);
      }
      throw error;
    }
    */
  }

  /**
   * Transcribe audio buffer (non-streaming)
   */
  async transcribeAudio(
    audioBuffer: Uint8Array,
    config: TranscribeConfig
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      let fullTranscript = '';

      const audioStream = this.bufferToAsyncIterable(audioBuffer);

      this.transcribeStream(
        audioStream,
        config,
        (result) => {
          if (!result.isPartial) {
            fullTranscript = result.transcript;
          }
        },
        (error) => {
          reject(error);
        }
      )
        .then(() => {
          resolve(fullTranscript);
        })
        .catch(reject);
    });
  }

  /**
   * Process transcript result stream
   */
  private async processTranscriptStream(
    stream: AsyncIterable<TranscriptResultStream>,
    onResult: (result: TranscriptionResult) => void,
    onError?: (error: Error) => void
  ): Promise<void> {
    try {
      for await (const event of stream) {
        if (event.TranscriptEvent) {
          const results = event.TranscriptEvent.Transcript?.Results || [];

          for (const result of results) {
            if (!result.Alternatives || result.Alternatives.length === 0) {
              continue;
            }

            const alternative = result.Alternatives[0];
            const transcript = alternative.Transcript || '';
            const isPartial = result.IsPartial ?? true;

            // Calculate average confidence
            const items = alternative.Items || [];
            const confidence = items.length > 0
              ? items.reduce((sum: number, item: any) => sum + (item.Confidence || 0), 0) / items.length
              : 0;

            // Get timing information
            const startTime = result.StartTime;
            const endTime = result.EndTime;

            onResult({
              transcript,
              confidence,
              isPartial,
              startTime,
              endTime,
            });
          }
        }
      }
    } catch (error) {
      console.error('Error processing transcript stream:', error);
      if (onError) {
        onError(error as Error);
      }
    }
  }

  /**
   * Create audio stream for AWS Transcribe
   */
  private async *createAudioStream(
    audioStream: AsyncIterable<Uint8Array>
  ): AsyncIterable<AudioStream> {
    for await (const chunk of audioStream) {
      yield { AudioEvent: { AudioChunk: chunk } };
    }
  }

  /**
   * Convert buffer to async iterable
   */
  private async *bufferToAsyncIterable(buffer: Uint8Array): AsyncIterable<Uint8Array> {
    const chunkSize = 1024 * 8; // 8KB chunks
    for (let i = 0; i < buffer.length; i += chunkSize) {
      yield buffer.slice(i, i + chunkSize);
    }
  }

  /**
   * Get AWS language code from locale
   */
  private getLanguageCode(language: string): string {
    const code = this.languageCodeMap[language];
    if (!code) {
      console.warn(`Language ${language} not supported, defaulting to en-IN`);
      return 'en-IN';
    }
    return code;
  }

  /**
   * Get supported languages
   */
  getSupportedLanguages(): string[] {
    return Object.keys(this.languageCodeMap);
  }

  /**
   * Check if language is supported
   */
  isLanguageSupported(language: string): boolean {
    return language in this.languageCodeMap;
  }
}

// Export singleton instance
let transcribeClient: AWSTranscribeClient | null = null;

export function getTranscribeClient(): AWSTranscribeClient {
  if (!transcribeClient) {
    transcribeClient = new AWSTranscribeClient();
  }
  return transcribeClient;
}

export default AWSTranscribeClient;
