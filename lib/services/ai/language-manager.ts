// @ts-nocheck
/**
 * Language Manager Service for AI Integration
 * Supports all 22 official Indian languages with translation loading and caching
 * Now integrated with AWS Translate for real translation
 * Requirements: 3.1, 3.2, 13.1, 13.2, 2.4, 2.5
 */

import { AWSTranslateClient } from '@/lib/services/aws/translate-client';
import { TranslationCache as AWSTranslationCache } from '@/lib/services/aws/translation-cache';
import { CustomTerminology } from '@/lib/services/aws/custom-terminology';
import { isServiceEnabled } from '@/lib/config/aws-config';

export type ScriptType = 
  | 'devanagari' | 'latin' | 'tamil' | 'bengali' | 'gujarati' 
  | 'gurmukhi' | 'telugu' | 'kannada' | 'malayalam' | 'odia' 
  | 'arabic' | 'assamese' | 'maithili' | 'santali' | 'kashmiri' 
  | 'nepali' | 'sindhi' | 'dogri' | 'konkani' | 'manipuri' | 'bodo';

export type DirectionType = 'ltr' | 'rtl';
export type NumberFormatType = 'indian' | 'western';

export interface LanguageConfig {
  code: string; // ISO 639-1 or ISO 639-3 code
  name: string; // Native script name
  nativeName: string; // English name
  script: ScriptType;
  direction: DirectionType;
  numberFormat: NumberFormatType;
  dateFormat: string;
  currencyFormat: string;
  voiceSupported: boolean;
}

export interface LocalTranslationCache {
  [key: string]: string;
}

export interface UserLanguagePreference {
  userId: string;
  languageCode: string;
  updatedAt: Date;
}

/**
 * All 22 Official Indian Languages Configuration
 */
export const INDIAN_LANGUAGES: LanguageConfig[] = [
  { 
    code: 'hi', 
    name: 'हिन्दी', 
    nativeName: 'Hindi', 
    script: 'devanagari', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'en', 
    name: 'English', 
    nativeName: 'English', 
    script: 'latin', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'bn', 
    name: 'বাংলা', 
    nativeName: 'Bengali', 
    script: 'bengali', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'te', 
    name: 'తెలుగు', 
    nativeName: 'Telugu', 
    script: 'telugu', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'mr', 
    name: 'मराठी', 
    nativeName: 'Marathi', 
    script: 'devanagari', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'ta', 
    name: 'தமிழ்', 
    nativeName: 'Tamil', 
    script: 'tamil', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'gu', 
    name: 'ગુજરાતી', 
    nativeName: 'Gujarati', 
    script: 'gujarati', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'ur', 
    name: 'اردو', 
    nativeName: 'Urdu', 
    script: 'arabic', 
    direction: 'rtl', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'kn', 
    name: 'ಕನ್ನಡ', 
    nativeName: 'Kannada', 
    script: 'kannada', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'ml', 
    name: 'മലയാളം', 
    nativeName: 'Malayalam', 
    script: 'malayalam', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'or', 
    name: 'ଓଡ଼ିଆ', 
    nativeName: 'Odia', 
    script: 'odia', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'pa', 
    name: 'ਪੰਜਾਬੀ', 
    nativeName: 'Punjabi', 
    script: 'gurmukhi', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: true 
  },
  { 
    code: 'as', 
    name: 'অসমীয়া', 
    nativeName: 'Assamese', 
    script: 'assamese', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'mai', 
    name: 'मैथिली', 
    nativeName: 'Maithili', 
    script: 'maithili', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'sat', 
    name: 'ᱥᱟᱱᱛᱟᱲᱤ', 
    nativeName: 'Santali', 
    script: 'santali', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'ks', 
    name: 'कॉशुर', 
    nativeName: 'Kashmiri', 
    script: 'kashmiri', 
    direction: 'rtl', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'ne', 
    name: 'नेपाली', 
    nativeName: 'Nepali', 
    script: 'nepali', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'sd', 
    name: 'سنڌي', 
    nativeName: 'Sindhi', 
    script: 'sindhi', 
    direction: 'rtl', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'doi', 
    name: 'डोगरी', 
    nativeName: 'Dogri', 
    script: 'dogri', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'kok', 
    name: 'कोंकणी', 
    nativeName: 'Konkani', 
    script: 'konkani', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'mni', 
    name: 'মৈতৈলোন্', 
    nativeName: 'Manipuri', 
    script: 'manipuri', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  },
  { 
    code: 'brx', 
    name: 'बड़ो', 
    nativeName: 'Bodo', 
    script: 'bodo', 
    direction: 'ltr', 
    numberFormat: 'indian', 
    dateFormat: 'DD/MM/YYYY', 
    currencyFormat: '₹#,##,###.##', 
    voiceSupported: false 
  }
];

/**
 * Language Manager Class
 * Handles language switching, translation loading, and caching
 * Integrated with AWS Translate for real-time translation
 */
export class LanguageManager {
  private supportedLanguages: Map<string, LanguageConfig>;
  private currentLanguage: string;
  private translations: Map<string, LocalTranslationCache>;
  private userPreferences: Map<string, string>; // userId -> languageCode
  private translationCache: Map<string, Promise<LocalTranslationCache>>;
  private awsTranslateClient: AWSTranslateClient | null;
  private useRealTranslation: boolean;

  constructor() {
    this.supportedLanguages = new Map();
    this.translations = new Map();
    this.userPreferences = new Map();
    this.translationCache = new Map();
    this.currentLanguage = 'en'; // Default to English
    this.awsTranslateClient = null;
    this.useRealTranslation = false;

    // Initialize supported languages map
    INDIAN_LANGUAGES.forEach(lang => {
      this.supportedLanguages.set(lang.code, lang);
    });

    // Initialize AWS Translate if enabled
    this.initializeAWSTranslate();
  }

  /**
   * Initialize AWS Translate client
   * Gracefully handles missing AWS credentials by falling back to local translations
   */
  private initializeAWSTranslate(): void {
    try {
      // Check if service is enabled (this now handles missing credentials gracefully)
      if (isServiceEnabled('translate')) {
        try {
          const cache = new AWSTranslationCache();
          const terminology = new CustomTerminology();
          this.awsTranslateClient = new AWSTranslateClient(cache, terminology);
          this.useRealTranslation = true;
          console.log('AWS Translate initialized successfully');
        } catch (clientError) {
          // If client creation fails, fall back to local translations
          console.warn('Failed to create AWS Translate client, using fallback:', clientError);
          this.useRealTranslation = false;
        }
      } else {
        // Service is disabled or credentials are missing - use fallback
        this.useRealTranslation = false;
      }
    } catch (error) {
      // Catch any unexpected errors and use fallback
      console.warn('Failed to initialize AWS Translate, using fallback:', error);
      this.useRealTranslation = false;
    }
  }

  /**
   * Switch to a different language
   * @param languageCode - ISO language code
   * @param userId - User ID to save preference
   */
  async switchLanguage(languageCode: string, userId?: string): Promise<void> {
    if (!this.supportedLanguages.has(languageCode)) {
      throw new Error(`Language ${languageCode} is not supported`);
    }

    // Load translations if not already loaded
    if (!this.translations.has(languageCode)) {
      await this.loadTranslations(languageCode);
    }

    this.currentLanguage = languageCode;

    // Save user preference if userId provided
    if (userId) {
      await this.saveUserPreference(userId, languageCode);
    }

    // Update document direction for RTL languages
    const langConfig = this.supportedLanguages.get(languageCode);
    if (langConfig && typeof document !== 'undefined') {
      document.documentElement.dir = langConfig.direction;
      document.documentElement.lang = languageCode;
    }
  }

  /**
   * Load translations for a specific language
   * @param languageCode - ISO language code
   */
  private async loadTranslations(languageCode: string): Promise<void> {
    // Check if already loading
    if (this.translationCache.has(languageCode)) {
      await this.translationCache.get(languageCode);
      return;
    }

    // Create loading promise
    const loadingPromise = this.fetchTranslations(languageCode);
    this.translationCache.set(languageCode, loadingPromise);

    try {
      const translations = await loadingPromise;
      this.translations.set(languageCode, translations);
    } catch (error) {
      this.translationCache.delete(languageCode);
      throw error;
    }
  }

  /**
   * Fetch translations from the server or local files
   * @param languageCode - ISO language code
   */
  private async fetchTranslations(languageCode: string): Promise<LocalTranslationCache> {
    try {
      // Try to load from messages directory
      const response = await fetch(`/messages/${languageCode}.json`);
      
      if (!response.ok) {
        // Fallback to English if translation file not found
        console.warn(`Translation file for ${languageCode} not found, falling back to English`);
        const fallbackResponse = await fetch('/messages/en.json');
        return await fallbackResponse.json();
      }

      return await response.json();
    } catch (error) {
      console.error(`Error loading translations for ${languageCode}:`, error);
      // Return empty object as fallback
      return {};
    }
  }

  /**
   * Translate a key to the current language
   * @param key - Translation key
   * @param params - Optional parameters for interpolation
   */
  translate(key: string, params?: Record<string, any>): string {
    const translations = this.translations.get(this.currentLanguage);
    
    if (!translations || !translations[key]) {
      // Fallback to English
      const englishTranslations = this.translations.get('en');
      if (englishTranslations && englishTranslations[key]) {
        return this.interpolate(englishTranslations[key], params);
      }
      // Return key if no translation found
      return key;
    }

    return this.interpolate(translations[key], params);
  }

  /**
   * Translate text using AWS Translate (real-time translation)
   * @param text - Text to translate
   * @param targetLanguage - Target language code
   * @param sourceLanguage - Source language code (defaults to current language)
   */
  async translateText(
    text: string,
    targetLanguage: string,
    sourceLanguage?: string
  ): Promise<string> {
    const source = sourceLanguage || this.currentLanguage;

    // If AWS Translate is available and enabled, use it
    if (this.useRealTranslation && this.awsTranslateClient) {
      try {
        const result = await this.awsTranslateClient.translate({
          text,
          sourceLanguage: source,
          targetLanguage,
          useCache: true,
        });
        return result.translatedText;
      } catch (error) {
        console.error('AWS Translate error, falling back to mock:', error);
      }
    }

    // Fallback: return original text
    return text;
  }

  /**
   * Translate multiple texts in batch
   * @param texts - Array of texts to translate
   * @param targetLanguage - Target language code
   * @param sourceLanguage - Source language code (defaults to current language)
   */
  async translateBatch(
    texts: string[],
    targetLanguage: string,
    sourceLanguage?: string
  ): Promise<string[]> {
    const source = sourceLanguage || this.currentLanguage;

    // If AWS Translate is available and enabled, use it
    if (this.useRealTranslation && this.awsTranslateClient) {
      try {
        const result = await this.awsTranslateClient.translateBatch({
          texts,
          sourceLanguage: source,
          targetLanguage,
        });
        return result.translations;
      } catch (error) {
        console.error('AWS Translate batch error, falling back to mock:', error);
      }
    }

    // Fallback: return original texts
    return texts;
  }

  /**
   * Translate document or long text
   * @param text - Long text to translate
   * @param targetLanguage - Target language code
   * @param sourceLanguage - Source language code (defaults to current language)
   */
  async translateDocument(
    text: string,
    targetLanguage: string,
    sourceLanguage?: string
  ): Promise<string> {
    const source = sourceLanguage || this.currentLanguage;

    // If AWS Translate is available and enabled, use it
    if (this.useRealTranslation && this.awsTranslateClient) {
      try {
        const result = await this.awsTranslateClient.translateDocument(
          text,
          source,
          targetLanguage
        );
        return result.translatedText;
      } catch (error) {
        console.error('AWS Translate document error, falling back to mock:', error);
      }
    }

    // Fallback: return original text
    return text;
  }

  /**
   * Get translation statistics
   */
  async getTranslationStatistics() {
    if (this.useRealTranslation && this.awsTranslateClient) {
      return await this.awsTranslateClient.getStatistics();
    }
    return null;
  }

  /**
   * Check if real translation is enabled
   */
  isRealTranslationEnabled(): boolean {
    return this.useRealTranslation;
  }

  /**
   * Interpolate parameters into translation string
   * @param template - Translation template with {{param}} placeholders
   * @param params - Parameters to interpolate
   */
  private interpolate(template: string, params?: Record<string, any>): string {
    if (!params) return template;

    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return params[key] !== undefined ? String(params[key]) : match;
    });
  }

  /**
   * Format number according to locale
   * @param value - Number to format
   * @param locale - Optional locale override
   */
  formatNumber(value: number, locale?: string): string {
    const langCode = locale || this.currentLanguage;
    const langConfig = this.supportedLanguages.get(langCode);

    if (!langConfig) {
      return value.toString();
    }

    if (langConfig.numberFormat === 'indian') {
      // Indian number format: 1,00,000 (lakhs and crores)
      return this.formatIndianNumber(value);
    } else {
      // Western format: 100,000
      return value.toLocaleString('en-US');
    }
  }

  /**
   * Format number in Indian style (lakhs, crores)
   * @param value - Number to format
   */
  private formatIndianNumber(value: number): string {
    const parts = value.toString().split('.');
    const integerPart = parts[0];
    const decimalPart = parts[1] ? '.' + parts[1] : '';

    // Indian grouping: last 3 digits, then groups of 2
    const lastThree = integerPart.slice(-3);
    const remaining = integerPart.slice(0, -3);
    
    if (remaining.length > 0) {
      const formatted = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
      return formatted + decimalPart;
    }
    
    return integerPart + decimalPart;
  }

  /**
   * Format currency according to locale
   * @param value - Amount to format
   * @param locale - Optional locale override
   */
  formatCurrency(value: number, locale?: string): string {
    const langCode = locale || this.currentLanguage;
    const formattedNumber = this.formatNumber(value, langCode);
    return `₹${formattedNumber}`;
  }

  /**
   * Format date according to locale
   * @param date - Date to format
   * @param locale - Optional locale override
   */
  formatDate(date: Date, locale?: string): string {
    const langCode = locale || this.currentLanguage;
    const langConfig = this.supportedLanguages.get(langCode);

    if (!langConfig) {
      return date.toLocaleDateString();
    }

    // Format according to configured date format (DD/MM/YYYY for Indian locales)
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();

    return `${day}/${month}/${year}`;
  }

  /**
   * Get user's preferred language
   * @param userId - User ID
   */
  getUserLanguage(userId: string): string {
    return this.userPreferences.get(userId) || this.currentLanguage;
  }

  /**
   * Save user's language preference
   * @param userId - User ID
   * @param languageCode - ISO language code
   */
  async saveUserPreference(userId: string, languageCode: string): Promise<void> {
    if (!this.supportedLanguages.has(languageCode)) {
      throw new Error(`Language ${languageCode} is not supported`);
    }

    this.userPreferences.set(userId, languageCode);

    // Persist to localStorage for client-side
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`user_language_${userId}`, languageCode);
    }

    // TODO: Persist to database via API call
    // await fetch('/api/user/preferences', {
    //   method: 'POST',
    //   body: JSON.stringify({ userId, languageCode })
    // });
  }

  /**
   * Load user's language preference
   * @param userId - User ID
   */
  async loadUserPreference(userId: string): Promise<string | null> {
    // Try localStorage first
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(`user_language_${userId}`);
      if (stored && this.supportedLanguages.has(stored)) {
        this.userPreferences.set(userId, stored);
        return stored;
      }
    }

    // TODO: Load from database via API call
    // const response = await fetch(`/api/user/preferences/${userId}`);
    // const data = await response.json();
    // return data.languageCode;

    return null;
  }

  /**
   * Get current language configuration
   */
  getCurrentLanguageConfig(): LanguageConfig | undefined {
    return this.supportedLanguages.get(this.currentLanguage);
  }

  /**
   * Get all supported languages
   */
  getSupportedLanguages(): LanguageConfig[] {
    return Array.from(this.supportedLanguages.values());
  }

  /**
   * Get languages with voice support
   */
  getVoiceSupportedLanguages(): LanguageConfig[] {
    return Array.from(this.supportedLanguages.values()).filter(
      lang => lang.voiceSupported
    );
  }

  /**
   * Check if a language is supported
   */
  isLanguageSupported(languageCode: string): boolean {
    return this.supportedLanguages.has(languageCode);
  }

  /**
   * Get current language code
   */
  getCurrentLanguage(): string {
    return this.currentLanguage;
  }

  /**
   * Preload translations for multiple languages
   * @param languageCodes - Array of language codes to preload
   */
  async preloadTranslations(languageCodes: string[]): Promise<void> {
    const promises = languageCodes
      .filter(code => this.supportedLanguages.has(code))
      .map(code => this.loadTranslations(code));

    await Promise.all(promises);
  }
}

// Export singleton instance
export const languageManager = new LanguageManager();

// Export default
export default languageManager;
