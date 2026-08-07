// @ts-nocheck
/**
 * AWS Translate Client for Real Translation
 * 
 * Provides translation services using AWS Translate for all 22 Indian languages
 * with caching and custom terminology support.
 * 
 * Requirements: 2.4, 2.5
 */

import { 
  TranslateClient, 
  TranslateTextCommand,
  TranslateTextCommandInput,
  TranslateTextCommandOutput
} from '@aws-sdk/client-translate';
import { getAWSConfig, getAWSCredentials, getAWSRegion } from '@/lib/config/aws-config';
import { TranslationCache } from '@/lib/services/aws/translation-cache';
import { CustomTerminology } from '@/lib/services/aws/custom-terminology';

export interface TranslationRequest {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
  terminology?: string;
  useCache?: boolean;
}

export interface TranslationResponse {
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  cached: boolean;
  cost: number;
}

export interface BatchTranslationRequest {
  texts: string[];
  sourceLanguage: string;
  targetLanguage: string;
  terminology?: string;
}

export interface BatchTranslationResponse {
  translations: string[];
  sourceLanguage: string;
  targetLanguage: string;
  totalCost: number;
  cacheHits: number;
}

/**
 * AWS Translate Service Client
 * Handles translation with caching and custom terminology
 */
export class AWSTranslateClient {
  private client: TranslateClient;
  private cache: TranslationCache;
  private terminology: CustomTerminology;
  private enabled: boolean;

  // Cost per character (approximate AWS Translate pricing)
  private readonly COST_PER_CHARACTER = 0.000015; // $15 per million characters

  constructor(cache: TranslationCache, terminology: CustomTerminology) {
    const credentials = getAWSCredentials();
    const region = getAWSRegion();
    
    this.client = new TranslateClient({
      region,
      credentials,
    });

    this.cache = cache;
    this.terminology = terminology;
    
    const config = getAWSConfig();
    this.enabled = config.services.translate;
  }

  /**
   * Translate text from source to target language
   */
  async translate(request: TranslationRequest): Promise<TranslationResponse> {
    const useCache = request.useCache !== false;

    // Check cache first if enabled
    if (useCache) {
      const cached = await this.cache.get(
        request.text,
        request.sourceLanguage,
        request.targetLanguage
      );

      if (cached) {
        return {
          translatedText: cached,
          sourceLanguage: request.sourceLanguage,
          targetLanguage: request.targetLanguage,
          cached: true,
          cost: 0,
        };
      }
    }

    // If service is disabled, return original text
    if (!this.enabled) {
      console.warn('AWS Translate is disabled, returning original text');
      return {
        translatedText: request.text,
        sourceLanguage: request.sourceLanguage,
        targetLanguage: request.targetLanguage,
        cached: false,
        cost: 0,
      };
    }

    // Protect custom terminology before translation
    const { protectedText, placeholders } = this.terminology.protect(request.text);

    // Prepare translation command
    const input: TranslateTextCommandInput = {
      Text: protectedText,
      SourceLanguageCode: this.mapLanguageCode(request.sourceLanguage),
      TargetLanguageCode: this.mapLanguageCode(request.targetLanguage),
    };

    // Add custom terminology if specified
    if (request.terminology) {
      input.TerminologyNames = [request.terminology];
    }

    try {
      const command = new TranslateTextCommand(input);
      const response: TranslateTextCommandOutput = await this.client.send(command);

      // Restore custom terminology
      const translatedText = this.terminology.restore(
        response.TranslatedText || '',
        placeholders
      );

      // Calculate cost
      const cost = request.text.length * this.COST_PER_CHARACTER;

      // Cache the result
      if (useCache) {
        await this.cache.set(
          request.text,
          request.sourceLanguage,
          request.targetLanguage,
          translatedText,
          cost
        );
      }

      return {
        translatedText,
        sourceLanguage: response.SourceLanguageCode || request.sourceLanguage,
        targetLanguage: response.TargetLanguageCode || request.targetLanguage,
        cached: false,
        cost,
      };
    } catch (error) {
      console.error('AWS Translate error:', error);
      
      // Fallback to original text on error
      return {
        translatedText: request.text,
        sourceLanguage: request.sourceLanguage,
        targetLanguage: request.targetLanguage,
        cached: false,
        cost: 0,
      };
    }
  }

  /**
   * Translate multiple texts in batch for efficiency
   */
  async translateBatch(request: BatchTranslationRequest): Promise<BatchTranslationResponse> {
    const translations: string[] = [];
    let totalCost = 0;
    let cacheHits = 0;

    // Process translations in parallel with concurrency limit
    const BATCH_SIZE = 10;
    for (let i = 0; i < request.texts.length; i += BATCH_SIZE) {
      const batch = request.texts.slice(i, i + BATCH_SIZE);
      
      const batchPromises = batch.map(text =>
        this.translate({
          text,
          sourceLanguage: request.sourceLanguage,
          targetLanguage: request.targetLanguage,
          terminology: request.terminology,
          useCache: true,
        })
      );

      const batchResults = await Promise.all(batchPromises);
      
      batchResults.forEach(result => {
        translations.push(result.translatedText);
        totalCost += result.cost;
        if (result.cached) {
          cacheHits++;
        }
      });
    }

    return {
      translations,
      sourceLanguage: request.sourceLanguage,
      targetLanguage: request.targetLanguage,
      totalCost,
      cacheHits,
    };
  }

  /**
   * Translate document or long text with chunking
   */
  async translateDocument(
    text: string,
    sourceLanguage: string,
    targetLanguage: string
  ): Promise<TranslationResponse> {
    // AWS Translate has a 5000 byte limit per request
    const MAX_CHUNK_SIZE = 4500; // Leave some buffer

    if (text.length <= MAX_CHUNK_SIZE) {
      return this.translate({
        text,
        sourceLanguage,
        targetLanguage,
      });
    }

    // Split into chunks at sentence boundaries
    const chunks = this.splitIntoChunks(text, MAX_CHUNK_SIZE);
    
    // Translate each chunk
    const chunkResults = await this.translateBatch({
      texts: chunks,
      sourceLanguage,
      targetLanguage,
    });

    // Combine results
    const translatedText = chunkResults.translations.join(' ');
    
    return {
      translatedText,
      sourceLanguage,
      targetLanguage,
      cached: false,
      cost: chunkResults.totalCost,
    };
  }

  /**
   * Split text into chunks at sentence boundaries
   */
  private splitIntoChunks(text: string, maxSize: number): string[] {
    const chunks: string[] = [];
    const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
    
    let currentChunk = '';
    
    for (const sentence of sentences) {
      if ((currentChunk + sentence).length <= maxSize) {
        currentChunk += sentence;
      } else {
        if (currentChunk) {
          chunks.push(currentChunk.trim());
        }
        currentChunk = sentence;
      }
    }
    
    if (currentChunk) {
      chunks.push(currentChunk.trim());
    }
    
    return chunks;
  }

  /**
   * Map internal language codes to AWS Translate language codes
   */
  private mapLanguageCode(code: string): string {
    const languageMap: Record<string, string> = {
      'hi': 'hi',      // Hindi
      'en': 'en',      // English
      'bn': 'bn',      // Bengali
      'te': 'te',      // Telugu
      'mr': 'mr',      // Marathi
      'ta': 'ta',      // Tamil
      'gu': 'gu',      // Gujarati
      'ur': 'ur',      // Urdu
      'kn': 'kn',      // Kannada
      'ml': 'ml',      // Malayalam
      'or': 'or',      // Odia (Oriya)
      'pa': 'pa',      // Punjabi
      'as': 'as',      // Assamese
      'mai': 'hi',     // Maithili -> Hindi (not directly supported)
      'sat': 'hi',     // Santali -> Hindi (not directly supported)
      'ks': 'ur',      // Kashmiri -> Urdu (not directly supported)
      'ne': 'ne',      // Nepali
      'sd': 'sd',      // Sindhi
      'doi': 'hi',     // Dogri -> Hindi (not directly supported)
      'kok': 'mr',     // Konkani -> Marathi (not directly supported)
      'mni': 'bn',     // Manipuri -> Bengali (not directly supported)
      'brx': 'hi',     // Bodo -> Hindi (not directly supported)
    };

    return languageMap[code] || code;
  }

  /**
   * Get supported languages for AWS Translate
   */
  getSupportedLanguages(): string[] {
    return [
      'hi', 'en', 'bn', 'te', 'mr', 'ta', 'gu', 'ur',
      'kn', 'ml', 'or', 'pa', 'as', 'ne', 'sd'
    ];
  }

  /**
   * Check if a language pair is supported
   */
  isLanguagePairSupported(sourceLanguage: string, targetLanguage: string): boolean {
    const supported = this.getSupportedLanguages();
    const sourceMapped = this.mapLanguageCode(sourceLanguage);
    const targetMapped = this.mapLanguageCode(targetLanguage);
    
    return supported.includes(sourceMapped) && supported.includes(targetMapped);
  }

  /**
   * Get translation statistics
   */
  async getStatistics() {
    return this.cache.getStatistics();
  }

  /**
   * Clear translation cache
   */
  async clearCache() {
    await this.cache.clear();
  }
}
