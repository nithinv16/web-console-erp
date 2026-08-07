// @ts-nocheck
/**
 * Regional Language Support for OCR
 * 
 * Handles translation and extraction of invoice data in regional Indian languages.
 * Supports Hindi, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, and more.
 * 
 * Task: 21.6 - Support regional languages
 * Requirements: 22.5
 */

import { ExtractedInvoiceData } from './invoice-data-extractor';

export interface LanguageDetectionResult {
  language: string;
  languageCode: string;
  confidence: number;
  script: string;
}

export interface TranslationResult {
  originalText: string;
  translatedText: string;
  sourceLanguage: string;
  targetLanguage: string;
  confidence: number;
}

export interface RegionalOCROptions {
  detectLanguage?: boolean;
  translateToEnglish?: boolean;
  preserveOriginal?: boolean;
  supportedLanguages?: string[];
}

/**
 * Supported Indian languages for OCR
 */
export const SUPPORTED_INDIAN_LANGUAGES = {
  'hi': { name: 'Hindi', script: 'Devanagari', tesseractCode: 'hin' },
  'bn': { name: 'Bengali', script: 'Bengali', tesseractCode: 'ben' },
  'te': { name: 'Telugu', script: 'Telugu', tesseractCode: 'tel' },
  'ta': { name: 'Tamil', script: 'Tamil', tesseractCode: 'tam' },
  'mr': { name: 'Marathi', script: 'Devanagari', tesseractCode: 'mar' },
  'gu': { name: 'Gujarati', script: 'Gujarati', tesseractCode: 'guj' },
  'kn': { name: 'Kannada', script: 'Kannada', tesseractCode: 'kan' },
  'ml': { name: 'Malayalam', script: 'Malayalam', tesseractCode: 'mal' },
  'pa': { name: 'Punjabi', script: 'Gurmukhi', tesseractCode: 'pan' },
  'or': { name: 'Odia', script: 'Odia', tesseractCode: 'ori' },
  'as': { name: 'Assamese', script: 'Bengali', tesseractCode: 'asm' },
  'ur': { name: 'Urdu', script: 'Arabic', tesseractCode: 'urd' },
  'en': { name: 'English', script: 'Latin', tesseractCode: 'eng' },
};

/**
 * Regional Language Support Service
 */
export class RegionalLanguageSupport {
  private translationCache: Map<string, TranslationResult> = new Map();
  private languageDetectionCache: Map<string, LanguageDetectionResult> = new Map();

  /**
   * Detect language from text
   */
  async detectLanguage(text: string): Promise<LanguageDetectionResult> {
    // Check cache
    const cacheKey = this.getCacheKey(text);
    if (this.languageDetectionCache.has(cacheKey)) {
      return this.languageDetectionCache.get(cacheKey)!;
    }

    // Detect script first
    const script = this.detectScript(text);
    
    // Detect language based on script and character patterns
    const languageCode = this.detectLanguageFromScript(text, script);
    
    const result: LanguageDetectionResult = {
      language: SUPPORTED_INDIAN_LANGUAGES[languageCode]?.name || 'Unknown',
      languageCode,
      confidence: this.calculateLanguageConfidence(text, languageCode),
      script,
    };

    // Cache result
    this.languageDetectionCache.set(cacheKey, result);

    return result;
  }

  /**
   * Detect script from text
   */
  private detectScript(text: string): string {
    const scriptPatterns = {
      'Devanagari': /[\u0900-\u097F]/,
      'Bengali': /[\u0980-\u09FF]/,
      'Telugu': /[\u0C00-\u0C7F]/,
      'Tamil': /[\u0B80-\u0BFF]/,
      'Gujarati': /[\u0A80-\u0AFF]/,
      'Gurmukhi': /[\u0A00-\u0A7F]/,
      'Kannada': /[\u0C80-\u0CFF]/,
      'Malayalam': /[\u0D00-\u0D7F]/,
      'Odia': /[\u0B00-\u0B7F]/,
      'Arabic': /[\u0600-\u06FF]/,
      'Latin': /[A-Za-z]/,
    };

    for (const [script, pattern] of Object.entries(scriptPatterns)) {
      if (pattern.test(text)) {
        return script;
      }
    }

    return 'Unknown';
  }

  /**
   * Detect language from script and patterns
   */
  private detectLanguageFromScript(text: string, script: string): string {
    // Map script to possible languages
    const scriptToLanguages: Record<string, string[]> = {
      'Devanagari': ['hi', 'mr'],
      'Bengali': ['bn', 'as'],
      'Telugu': ['te'],
      'Tamil': ['ta'],
      'Gujarati': ['gu'],
      'Gurmukhi': ['pa'],
      'Kannada': ['kn'],
      'Malayalam': ['ml'],
      'Odia': ['or'],
      'Arabic': ['ur'],
      'Latin': ['en'],
    };

    const possibleLanguages = scriptToLanguages[script] || ['en'];

    // If only one possibility, return it
    if (possibleLanguages.length === 1) {
      return possibleLanguages[0];
    }

    // For Devanagari, distinguish between Hindi and Marathi
    if (script === 'Devanagari') {
      // Marathi-specific characters
      if (/[\u0950\u0951]/.test(text)) {
        return 'mr';
      }
      return 'hi'; // Default to Hindi
    }

    // For Bengali script, distinguish between Bengali and Assamese
    if (script === 'Bengali') {
      // Assamese-specific characters
      if (/[\u09F0\u09F1]/.test(text)) {
        return 'as';
      }
      return 'bn'; // Default to Bengali
    }

    return possibleLanguages[0];
  }

  /**
   * Calculate language detection confidence
   */
  private calculateLanguageConfidence(text: string, languageCode: string): number {
    const language = SUPPORTED_INDIAN_LANGUAGES[languageCode];
    if (!language) return 0;

    // Count characters matching the detected script
    const scriptPattern = this.getScriptPattern(language.script);
    const matches = text.match(scriptPattern);
    const matchCount = matches ? matches.length : 0;
    const totalChars = text.replace(/\s/g, '').length;

    if (totalChars === 0) return 0;

    const confidence = matchCount / totalChars;
    return Math.min(confidence, 1.0);
  }

  /**
   * Get regex pattern for script
   */
  private getScriptPattern(script: string): RegExp {
    const patterns: Record<string, RegExp> = {
      'Devanagari': /[\u0900-\u097F]/g,
      'Bengali': /[\u0980-\u09FF]/g,
      'Telugu': /[\u0C00-\u0C7F]/g,
      'Tamil': /[\u0B80-\u0BFF]/g,
      'Gujarati': /[\u0A80-\u0AFF]/g,
      'Gurmukhi': /[\u0A00-\u0A7F]/g,
      'Kannada': /[\u0C80-\u0CFF]/g,
      'Malayalam': /[\u0D00-\u0D7F]/g,
      'Odia': /[\u0B00-\u0B7F]/g,
      'Arabic': /[\u0600-\u06FF]/g,
      'Latin': /[A-Za-z]/g,
    };

    return patterns[script] || /./g;
  }

  /**
   * Translate text to English
   */
  async translateToEnglish(text: string, sourceLanguage?: string): Promise<TranslationResult> {
    // Check cache
    const cacheKey = `${sourceLanguage || 'auto'}_${this.getCacheKey(text)}`;
    if (this.translationCache.has(cacheKey)) {
      return this.translationCache.get(cacheKey)!;
    }

    // Detect source language if not provided
    if (!sourceLanguage) {
      const detection = await this.detectLanguage(text);
      sourceLanguage = detection.languageCode;
    }

    // If already in English, return as-is
    if (sourceLanguage === 'en') {
      return {
        originalText: text,
        translatedText: text,
        sourceLanguage: 'en',
        targetLanguage: 'en',
        confidence: 1.0,
      };
    }

    // Translate using available translation service
    const translatedText = await this.performTranslation(text, sourceLanguage, 'en');

    const result: TranslationResult = {
      originalText: text,
      translatedText,
      sourceLanguage,
      targetLanguage: 'en',
      confidence: 0.9, // Adjust based on translation service
    };

    // Cache result
    this.translationCache.set(cacheKey, result);

    return result;
  }

  /**
   * Perform actual translation
   * This is a placeholder - integrate with Google Translate API, AWS Translate, or similar
   */
  private async performTranslation(
    text: string,
    sourceLanguage: string,
    targetLanguage: string
  ): Promise<string> {
    // TODO: Integrate with translation API
    // For now, return original text with a note
    // In production, use Google Cloud Translation API or AWS Translate

    // Check if translation API is configured
    if (process.env.GOOGLE_TRANSLATE_API_KEY) {
      return this.translateWithGoogle(text, sourceLanguage, targetLanguage);
    } else if (process.env.AWS_TRANSLATE_ENABLED === 'true') {
      return this.translateWithAWS(text, sourceLanguage, targetLanguage);
    }

    // Fallback: return original text
    console.warn('No translation service configured. Returning original text.');
    return text;
  }

  /**
   * Translate using Google Cloud Translation API
   */
  private async translateWithGoogle(
    text: string,
    sourceLanguage: string,
    targetLanguage: string
  ): Promise<string> {
    try {
      // Import Google Translate dynamically
      const { Translate } = await import('@google-cloud/translate').catch(() => {
        throw new Error('Google Cloud Translate SDK not installed. Run: npm install @google-cloud/translate');
      });

      const translate = new Translate({
        key: process.env.GOOGLE_TRANSLATE_API_KEY,
      });

      const [translation] = await translate.translate(text, {
        from: sourceLanguage,
        to: targetLanguage,
      });

      return translation;
    } catch (error) {
      console.error('Google Translate error:', error);
      return text;
    }
  }

  /**
   * Translate using AWS Translate
   */
  private async translateWithAWS(
    text: string,
    sourceLanguage: string,
    targetLanguage: string
  ): Promise<string> {
    try {
      // Import AWS Translate dynamically
      const { TranslateClient, TranslateTextCommand } = await import('@aws-sdk/client-translate').catch(() => {
        throw new Error('AWS Translate SDK not installed. Run: npm install @aws-sdk/client-translate');
      });

      const client = new TranslateClient({
        region: process.env.AWS_REGION || 'ap-south-1',
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
        },
      });

      const command = new TranslateTextCommand({
        Text: text,
        SourceLanguageCode: sourceLanguage,
        TargetLanguageCode: targetLanguage,
      });

      const response = await client.send(command);
      return response.TranslatedText || text;
    } catch (error) {
      console.error('AWS Translate error:', error);
      return text;
    }
  }

  /**
   * Extract invoice data with regional language support
   */
  async extractWithLanguageSupport(
    rawText: string,
    options: RegionalOCROptions = {}
  ): Promise<{
    data: ExtractedInvoiceData;
    language: LanguageDetectionResult;
    translation?: TranslationResult;
  }> {
    const {
      detectLanguage = true,
      translateToEnglish = true,
      preserveOriginal = true,
    } = options;

    // Detect language
    const language = detectLanguage ? await this.detectLanguage(rawText) : {
      language: 'English',
      languageCode: 'en',
      confidence: 1.0,
      script: 'Latin',
    };

    // Translate if needed
    let translation: TranslationResult | undefined;
    let textToProcess = rawText;

    if (translateToEnglish && language.languageCode !== 'en') {
      translation = await this.translateToEnglish(rawText, language.languageCode);
      textToProcess = translation.translatedText;
    }

    // Extract data from translated text
    const { invoiceDataExtractor } = await import('./invoice-data-extractor');
    const data = invoiceDataExtractor.extract(textToProcess);

    // If preserving original, add original language fields
    if (preserveOriginal && translation) {
      (data as any).originalLanguage = language.languageCode;
      (data as any).originalText = rawText;
    }

    return {
      data,
      language,
      translation,
    };
  }

  /**
   * Get Tesseract language codes for multi-language OCR
   */
  getTesseractLanguages(detectedLanguage?: string): string {
    if (detectedLanguage && SUPPORTED_INDIAN_LANGUAGES[detectedLanguage]) {
      const lang = SUPPORTED_INDIAN_LANGUAGES[detectedLanguage];
      return `${lang.tesseractCode}+eng`; // Always include English
    }

    // Default: Hindi + English
    return 'hin+eng';
  }

  /**
   * Get cache key for text
   */
  private getCacheKey(text: string): string {
    // Simple hash function for caching
    let hash = 0;
    for (let i = 0; i < Math.min(text.length, 100); i++) {
      const char = text.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return hash.toString(36);
  }

  /**
   * Clear caches
   */
  clearCaches(): void {
    this.translationCache.clear();
    this.languageDetectionCache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    translationCacheSize: number;
    languageDetectionCacheSize: number;
  } {
    return {
      translationCacheSize: this.translationCache.size,
      languageDetectionCacheSize: this.languageDetectionCache.size,
    };
  }
}

// Export singleton instance
export const regionalLanguageSupport = new RegionalLanguageSupport();
