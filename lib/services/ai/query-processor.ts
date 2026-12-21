/**
 * Query Processing Pipeline
 * 
 * Complete pipeline for processing natural language queries:
 * 1. Language detection and normalization
 * 2. Intent classification
 * 3. Entity extraction
 * 4. Action execution
 * 5. Response generation
 * 
 * Supports both mock (rule-based) and real (AWS Bedrock) NLP engines
 * 
 * Requirements: 3.1, 3.2, 3.3, 3.4
 */

import { EntityExtractor, ExtractedEntity } from './entity-extractor';
import { BusinessPhraseMatcher, BUSINESS_PHRASE_DICTIONARY } from './business-phrase-dictionary';

// Real NLP engine (optional, loaded dynamically)
/** Politeness / command words that carry no intent ("check karo", "please batao"). */
const INTENT_FILLER_WORDS = ['check', 'karo', 'kar', 'please', 'plz', 'batao', 'bata', 'zara', 'jara', 'abhi'];

let RealNLPEngine: any = null;
let realNLPInstance: any = null;

export type Language = 'hi' | 'en' | 'hinglish';

export interface QueryInput {
  text: string;
  userId?: string;
  language?: Language;
  context?: Record<string, any>;
}

export interface ProcessedQuery {
  // Input
  originalText: string;
  normalizedText: string;
  detectedLanguage: Language;
  
  // Intent
  intent: string;
  intentConfidence: number;
  
  // Entities
  entities: Record<string, any>;
  extractedEntities: ExtractedEntity[];
  
  // Action
  action: string;
  actionParams: Record<string, any>;
  
  // Response
  response: string;
  suggestions?: string[];
  
  // Metadata
  processingTime: number;
  timestamp: Date;
}

export interface QueryContext {
  userId: string;
  conversationHistory: ProcessedQuery[];
  userPreferences: {
    language: Language;
    timezone: string;
  };
  sessionData: Record<string, any>;
}

// ============================================================================
// Query Preprocessing
// ============================================================================

export class QueryPreprocessor {
  /**
   * Detect language from text
   */
  detectLanguage(text: string): Language {
    // Check for Devanagari script (Hindi)
    if (/[\u0900-\u097F]/.test(text)) {
      return 'hi';
    }

    // Check for common Hindi words in Roman script (Hinglish)
    const hindiWords = [
      'hai', 'ka', 'ke', 'ki', 'ko', 'se', 'me', 'aur', 'kya', 'kitna',
      'karo', 'dikhao', 'banao', 'aaj', 'kal', 'maal', 'udhar', 'baki'
    ];
    
    const words = text.toLowerCase().split(/\s+/);
    const hindiWordCount = words.filter(w => hindiWords.includes(w)).length;
    
    if (hindiWordCount > words.length * 0.15) {
      return 'hinglish';
    }

    return 'en';
  }

  /**
   * Normalize text for processing
   */
  normalizeText(text: string, language: Language): string {
    let normalized = text
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/[?!.]+$/, ''); // Remove trailing punctuation

    // Normalize Hinglish variations
    if (language === 'hinglish' || language === 'hi') {
      normalized = this.normalizeHinglish(normalized);
    }

    return normalized;
  }

  /**
   * Normalize Hinglish text
   */
  private normalizeHinglish(text: string): string {
    const replacements: Record<string, string> = {
      // Common variations
      'kro': 'karo',
      'kr': 'kar',
      'dikha': 'dikhao',
      'bana': 'banao',
      'kitne': 'kitna',
      'kaise': 'kaise',
      
      // Spelling variations
      'hain': 'hai',
      'hein': 'hai',
      'hoon': 'hun',
      
      // Common typos
      'stok': 'stock',
      'bil': 'bill',
      'paymnt': 'payment'
    };

    let normalized = text;
    for (const [from, to] of Object.entries(replacements)) {
      const regex = new RegExp(`\\b${from}\\b`, 'gi');
      normalized = normalized.replace(regex, to);
    }

    return normalized;
  }

  /**
   * Extract keywords from text
   */
  extractKeywords(text: string): string[] {
    const stopWords = new Set([
      // English
      'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'but',
      'in', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'this', 'that',
      
      // Hindi/Hinglish
      'hai', 'ka', 'ke', 'ki', 'ko', 'se', 'me', 'aur', 'kya', 'ye', 'wo'
    ]);

    return text
      .toLowerCase()
      .split(/\s+/)
      .filter(word => word.length > 2 && !stopWords.has(word));
  }

  /**
   * Clean and prepare text
   */
  cleanText(text: string): string {
    return text
      .replace(/[^\w\s\u0900-\u097F₹]/g, ' ') // Keep alphanumeric, Hindi chars, and ₹
      .replace(/\s+/g, ' ')
      .trim();
  }
}

// ============================================================================
// Query Processor
// ============================================================================

export class QueryProcessor {
  private preprocessor: QueryPreprocessor;
  private entityExtractor: EntityExtractor;
  private phraseMatcher: BusinessPhraseMatcher;
  private contextStore: Map<string, QueryContext>;
  private useRealNLP: boolean = false;

  constructor() {
    this.preprocessor = new QueryPreprocessor();
    this.entityExtractor = new EntityExtractor();
    this.phraseMatcher = new BusinessPhraseMatcher();
    this.contextStore = new Map();
    
    // Check if real NLP should be used
    this.useRealNLP = process.env.ENABLE_AWS_BEDROCK === 'true';
  }

  /**
   * Initialize real NLP engine (lazy loading)
   */
  private async initializeRealNLP(): Promise<void> {
    if (!RealNLPEngine && this.useRealNLP) {
      try {
        // Dynamically import real NLP engine
        const { createRealNLPEngine } = await import('../aws/nlp-engine-real');
        const { AICacheManager } = await import('../aws/ai-cache-manager');
        const { AICostTracker } = await import('../aws/ai-cost-tracker');
        
        // Create instances
        const cache = new AICacheManager();
        const costTracker = new AICostTracker();
        
        realNLPInstance = createRealNLPEngine(cache, costTracker);
        RealNLPEngine = true;
        
        console.log('[QueryProcessor] Real NLP engine initialized');
      } catch (error) {
        console.error('[QueryProcessor] Failed to initialize real NLP engine:', error);
        this.useRealNLP = false;
      }
    }
  }

  /**
   * Process a natural language query through the complete pipeline
   */
  async processQuery(input: QueryInput): Promise<ProcessedQuery> {
    const startTime = Date.now();

    try {
      // Check if we should use real NLP
      if (this.useRealNLP) {
        await this.initializeRealNLP();
        
        if (realNLPInstance) {
          return await this.processWithRealNLP(input, startTime);
        }
      }

      // Fallback to rule-based processing
      return await this.processWithRuleBasedNLP(input, startTime);
    } catch (error) {
      console.error('Query processing error:', error);
      throw error;
    }
  }

  /**
   * Process query using real AWS Bedrock NLP
   */
  private async processWithRealNLP(input: QueryInput, startTime: number): Promise<ProcessedQuery> {
    try {
      // Use real NLP engine
      const nlpResult = await realNLPInstance.processQuery({
        text: input.text,
        language: input.language,
        context: input.context,
        userId: input.userId,
      });

      // Extract entities
      const extractedEntities = this.entityExtractor.extractEntities(
        input.text,
        nlpResult.language
      );

      // Merge NLP entities with extracted entities
      const entities = {
        ...this.entitiesToObject(extractedEntities),
        ...nlpResult.entities,
      };

      // Enhance with context
      if (input.userId) {
        const context = this.getContext(input.userId);
        this.enhanceWithContext(entities, context);
      }

      // Prepare action params
      const actionParams = this.prepareActionParams(nlpResult.intent, entities, input.context);

      // Generate suggestions
      const suggestions = this.generateSuggestions(nlpResult.intent, entities, nlpResult.language);

      // Create processed query
      const processedQuery: ProcessedQuery = {
        originalText: input.text,
        normalizedText: input.text.toLowerCase().trim(),
        detectedLanguage: nlpResult.language,
        intent: nlpResult.intent,
        intentConfidence: nlpResult.confidence,
        entities,
        extractedEntities,
        action: nlpResult.action,
        actionParams,
        response: nlpResult.response,
        suggestions,
        processingTime: Date.now() - startTime,
        timestamp: new Date(),
      };

      // Update context
      if (input.userId) {
        this.updateContext(input.userId, processedQuery);
      }

      return processedQuery;
    } catch (error) {
      console.error('[QueryProcessor] Real NLP failed, falling back to rule-based:', error);
      // Fallback to rule-based
      return await this.processWithRuleBasedNLP(input, startTime);
    }
  }

  /**
   * Process query using rule-based NLP (original implementation)
   */
  private async processWithRuleBasedNLP(input: QueryInput, startTime: number): Promise<ProcessedQuery> {
    // Step 1: Preprocessing
    const detectedLanguage = input.language || this.preprocessor.detectLanguage(input.text);
    const cleanedText = this.preprocessor.cleanText(input.text);
    const normalizedText = this.preprocessor.normalizeText(cleanedText, detectedLanguage);

    // Step 2: Entity Extraction. Uses the original text: cleanText() strips '/', '.', '@'
    // (breaking invoice numbers, dates and emails) and normalizeText() lower-cases names.
    // The patterns are case-insensitive.
    const extractedEntities = this.entityExtractor.extractEntities(input.text, detectedLanguage);
    const entities = this.entitiesToObject(extractedEntities);

    // Step 3: Intent Classification (names and filler words are ignored on a second pass)
    const { intent, confidence } = await this.classifyIntent(normalizedText, detectedLanguage, extractedEntities);

    // Step 4: Context Enhancement
    if (input.userId) {
      const context = this.getContext(input.userId);
      this.enhanceWithContext(entities, context);
    }

    // Step 5: Action Determination
    const action = this.determineAction(intent, entities);
    const actionParams = this.prepareActionParams(intent, entities, input.context);

    // Step 6: Response Generation
    const response = this.generateResponse(intent, entities, detectedLanguage);
    const suggestions = this.generateSuggestions(intent, entities, detectedLanguage);

    // Step 7: Update Context
    const processedQuery: ProcessedQuery = {
      originalText: input.text,
      normalizedText,
      detectedLanguage,
      intent,
      intentConfidence: confidence,
      entities,
      extractedEntities,
      action,
      actionParams,
      response,
      suggestions,
      processingTime: Date.now() - startTime,
      timestamp: new Date()
    };

    if (input.userId) {
      this.updateContext(input.userId, processedQuery);
    }

    return processedQuery;
  }

  /**
   * Classify intent from normalized text
   */
  private async classifyIntent(
    text: string,
    language: Language,
    entities: ExtractedEntity[] = []
  ): Promise<{ intent: string; confidence: number }> {
    // Use phrase matcher for intent classification
    const match = this.phraseMatcher.findBestMatch(text);

    if (match && match.confidence > 0.6) {
      return {
        intent: match.phrase.intent,
        confidence: match.confidence
      };
    }

    // Second pass: drop customer names and filler words ("customer Ramesh ka balance
    // check karo" -> "customer ka balance") and match again, slightly less confident.
    const names = entities
      .filter(e => e.type === 'customer' && typeof e.value === 'string')
      .flatMap(e => String(e.value).toLowerCase().split(/\s+/));
    const ignored = new Set([...names, ...INTENT_FILLER_WORDS]);
    const reduced = text
      .split(/\s+/)
      .filter(word => word && !ignored.has(word))
      .join(' ');
    if (reduced && reduced !== text) {
      const retry = this.phraseMatcher.findBestMatch(reduced);
      if (retry && retry.confidence > 0.6) {
        return {
          intent: retry.phrase.intent,
          confidence: Math.round(retry.confidence * 0.95 * 100) / 100
        };
      }
    }
    // Fallback to unknown intent
    return {
      intent: 'unknown',
      confidence: 0.0
    };
  }

  /**
   * Convert extracted entities array to object
   */
  private entitiesToObject(entities: ExtractedEntity[]): Record<string, any> {
    const result: Record<string, any> = {};

    for (const entity of entities) {
      // If multiple entities of same type, store as array
      if (result[entity.type]) {
        if (Array.isArray(result[entity.type])) {
          result[entity.type].push(entity.value);
        } else {
          result[entity.type] = [result[entity.type], entity.value];
        }
      } else {
        result[entity.type] = entity.value;
      }
    }

    return result;
  }

  /**
   * Enhance entities with context
   */
  private enhanceWithContext(entities: Record<string, any>, context: QueryContext): void {
    // Add context data if entities are missing
    if (!entities.customer && context.sessionData.lastCustomer) {
      entities.customer = context.sessionData.lastCustomer;
    }

    if (!entities.product && context.sessionData.lastProduct) {
      entities.product = context.sessionData.lastProduct;
    }

    // Use user preferences
    if (context.userPreferences.timezone) {
      entities.timezone = context.userPreferences.timezone;
    }
  }

  /**
   * Determine action from intent and entities
   */
  private determineAction(intent: string, entities: Record<string, any>): string {
    const phrase = this.phraseMatcher.getPhraseByIntent(intent);
    return phrase?.action || 'unknown';
  }

  /**
   * Prepare action parameters
   */
  private prepareActionParams(
    intent: string,
    entities: Record<string, any>,
    context?: Record<string, any>
  ): Record<string, any> {
    return {
      intent,
      ...entities,
      ...context
    };
  }

  /**
   * Generate response in user's language
   */
  private generateResponse(
    intent: string,
    entities: Record<string, any>,
    language: Language
  ): string {
    const phrase = this.phraseMatcher.getPhraseByIntent(intent);

    if (phrase) {
      let response = phrase.responses[language];

      // Replace entity placeholders
      for (const [key, value] of Object.entries(entities)) {
        response = response.replace(`{${key}}`, String(value));
      }

      return response;
    }

    // Fallback responses
    const fallbackResponses: Record<Language, string> = {
      hi: 'Maaf kijiye, main samajh nahi paya. Kripya phir se kahiye.',
      en: 'Sorry, I didn\'t understand. Please try again.',
      hinglish: 'Sorry, samajh nahi aaya. Please phir se try karein.'
    };

    return fallbackResponses[language];
  }

  /**
   * Generate suggestions for next actions
   */
  private generateSuggestions(
    intent: string,
    entities: Record<string, any>,
    language: Language
  ): string[] {
    const suggestions: string[] = [];

    // Context-based suggestions
    if (intent === 'check_inventory' && entities.product) {
      suggestions.push(
        language === 'hi' ? 'Reorder karna hai?' :
        language === 'hinglish' ? 'Reorder karna hai?' :
        'Need to reorder?'
      );
    }

    if (intent === 'today_sales') {
      suggestions.push(
        language === 'hi' ? 'Is mahine ka sale dikhao' :
        language === 'hinglish' ? 'Monthly sales dikhao' :
        'Show monthly sales'
      );
    }

    if (intent === 'check_dues' && entities.customer) {
      suggestions.push(
        language === 'hi' ? 'Reminder bhejo' :
        language === 'hinglish' ? 'Reminder send karo' :
        'Send reminder'
      );
    }

    return suggestions;
  }

  /**
   * Get or create context for user
   */
  private getContext(userId: string): QueryContext {
    if (!this.contextStore.has(userId)) {
      this.contextStore.set(userId, {
        userId,
        conversationHistory: [],
        userPreferences: {
          language: 'en',
          timezone: 'Asia/Kolkata'
        },
        sessionData: {}
      });
    }
    return this.contextStore.get(userId)!;
  }

  /**
   * Update context with processed query
   */
  private updateContext(userId: string, query: ProcessedQuery): void {
    const context = this.getContext(userId);

    // Add to conversation history (keep last 10)
    context.conversationHistory.push(query);
    if (context.conversationHistory.length > 10) {
      context.conversationHistory.shift();
    }

    // Update session data
    if (query.entities.customer) {
      context.sessionData.lastCustomer = query.entities.customer;
    }
    if (query.entities.product) {
      context.sessionData.lastProduct = query.entities.product;
    }

    // Update language preference
    context.userPreferences.language = query.detectedLanguage;
  }

  /**
   * Clear context for user
   */
  clearContext(userId: string): void {
    this.contextStore.delete(userId);
  }

  /**
   * Get conversation history
   */
  getConversationHistory(userId: string): ProcessedQuery[] {
    const context = this.getContext(userId);
    return context.conversationHistory;
  }

  /**
   * Execute action (placeholder for integration)
   */
  async executeAction(action: string, params: Record<string, any>): Promise<any> {
    // This will be implemented to call actual ERP functions
    console.log(`Executing action: ${action}`, params);
    
    return {
      action,
      params,
      status: 'pending_implementation',
      message: 'Action execution will be implemented in integration phase'
    };
  }

  /**
   * Enable or disable real NLP engine
   */
  setUseRealNLP(enabled: boolean): void {
    this.useRealNLP = enabled;
    console.log(`[QueryProcessor] Real NLP ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Check if real NLP is enabled
   */
  isRealNLPEnabled(): boolean {
    return this.useRealNLP && realNLPInstance !== null;
  }

  /**
   * Get NLP engine status
   */
  getNLPEngineStatus(): {
    type: 'real' | 'mock';
    enabled: boolean;
    initialized: boolean;
  } {
    return {
      type: this.useRealNLP ? 'real' : 'mock',
      enabled: this.useRealNLP,
      initialized: realNLPInstance !== null,
    };
  }
}

// Export singleton instance
export const queryProcessor = new QueryProcessor();
