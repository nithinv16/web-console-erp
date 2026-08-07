// @ts-nocheck
/**
 * Hindi-English NLP Engine for Voice and Text Queries
 * 
 * Provides natural language processing capabilities for Hindi, English, and Hinglish
 * Supports intent classification, entity extraction, and action execution
 * 
 * Requirements: 3.1, 3.2, 3.3, 3.4
 */

import { RuleBasedAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';
import { QueryProcessor, ProcessedQuery } from './query-processor';
import { EntityExtractor } from './entity-extractor';
import { BusinessPhraseMatcher } from './business-phrase-dictionary';

// ============================================================================
// Types and Interfaces
// ============================================================================

export type Language = 'hi' | 'en' | 'hinglish';

export interface NLPQuery {
  text: string;
  language?: Language;
  context?: Record<string, any>;
  userId?: string;
}

export interface NLPResponse {
  intent: string;
  entities: Record<string, any>;
  action: string;
  confidence: number;
  response: string;
  language: Language;
}

export interface Intent {
  name: string;
  patterns: string[];
  action: string;
  requiredEntities?: string[];
  examples: string[];
}

export interface Entity {
  type: string;
  value: any;
  raw: string;
  confidence: number;
}

export interface ConversationState {
  userId: string;
  lastIntent?: string;
  lastEntities?: Record<string, any>;
  context: Record<string, any>;
  timestamp: Date;
}

// ============================================================================
// Business Phrase Dictionary
// ============================================================================

export const BUSINESS_PHRASES: Record<string, Intent> = {
  // Inventory queries
  'check_inventory': {
    name: 'check_inventory',
    action: 'getInventoryLevels',
    patterns: [
      'kitna stock hai',
      'stock check karo',
      'what is my stock',
      'show stock',
      'inventory dikhao',
      'maal kitna hai',
      'stock level',
      'available stock'
    ],
    examples: ['kitna stock hai', 'what is my stock', 'stock dikhao']
  },

  // Credit and dues
  'check_credit': {
    name: 'check_credit',
    action: 'getCreditAccounts',
    patterns: [
      'udhar khata',
      'credit accounts',
      'udhar list',
      'credit dikhao',
      'who owes money',
      'kaun udhar pe hai'
    ],
    examples: ['udhar khata dikhao', 'credit accounts', 'kaun udhar pe hai']
  },

  'check_dues': {
    name: 'check_dues',
    action: 'getPendingPayments',
    patterns: [
      'baki',
      'pending payments',
      'due amount',
      'kitna baki hai',
      'outstanding',
      'payment pending'
    ],
    examples: ['baki kitna hai', 'pending payments', 'outstanding dikhao']
  },

  // Accounting
  'check_accounts': {
    name: 'check_accounts',
    action: 'getAccountSummary',
    patterns: [
      'jama kharch',
      'jama-kharch',
      'accounts',
      'ledger',
      'khata',
      'income expense',
      'profit loss'
    ],
    examples: ['jama kharch dikhao', 'accounts summary', 'khata dikhao']
  },

  // Purchase orders
  'create_purchase_order': {
    name: 'create_purchase_order',
    action: 'createPurchaseOrder',
    patterns: [
      'maal mangao',
      'order karo',
      'purchase order',
      'po banao',
      'supplier se mangao',
      'stock order'
    ],
    requiredEntities: ['product', 'quantity'],
    examples: ['maal mangao', 'purchase order banao', 'supplier se order karo']
  },

  // Invoice creation
  'create_invoice': {
    name: 'create_invoice',
    action: 'createInvoice',
    patterns: [
      'bill banao',
      'invoice banao',
      'create bill',
      'new invoice',
      'bill bana do',
      'invoice create'
    ],
    requiredEntities: ['customer'],
    examples: ['bill banao', 'create invoice', 'new bill']
  },

  // Payment recording
  'record_payment': {
    name: 'record_payment',
    action: 'recordPayment',
    patterns: [
      'payment record karo',
      'payment mila',
      'record payment',
      'paisa aaya',
      'payment received',
      'cash mila'
    ],
    requiredEntities: ['customer', 'amount'],
    examples: ['payment record karo', 'paisa aaya', 'record payment']
  },

  // Sales queries
  'today_sales': {
    name: 'today_sales',
    action: 'getTodaySales',
    patterns: [
      'aaj ka sale',
      'today sales',
      'aaj kitna bika',
      'today revenue',
      'aaj ka business',
      'daily sales'
    ],
    examples: ['aaj ka sale dikhao', 'today sales', 'aaj kitna bika']
  },

  'monthly_sales': {
    name: 'monthly_sales',
    action: 'getMonthlySales',
    patterns: [
      'is mahine ka sale',
      'monthly sales',
      'month ka business',
      'this month revenue',
      'mahine ka total'
    ],
    examples: ['is mahine ka sale', 'monthly sales', 'month ka business']
  },

  // Customer queries
  'customer_balance': {
    name: 'customer_balance',
    action: 'getCustomerBalance',
    patterns: [
      'customer ka balance',
      'customer balance',
      'kitna baki hai',
      'customer dues',
      'customer ka udhar'
    ],
    requiredEntities: ['customer'],
    examples: ['customer ka balance', 'kitna baki hai', 'customer dues']
  },

  'customer_list': {
    name: 'customer_list',
    action: 'getCustomerList',
    patterns: [
      'customer list',
      'all customers',
      'customer dikhao',
      'sabhi customers',
      'customer names'
    ],
    examples: ['customer list dikhao', 'all customers', 'sabhi customers']
  },

  // Product queries
  'product_price': {
    name: 'product_price',
    action: 'getProductPrice',
    patterns: [
      'price kitna hai',
      'product price',
      'kitne ka hai',
      'rate kya hai',
      'price check'
    ],
    requiredEntities: ['product'],
    examples: ['price kitna hai', 'product price', 'rate kya hai']
  },

  'low_stock': {
    name: 'low_stock',
    action: 'getLowStockProducts',
    patterns: [
      'low stock',
      'kam stock',
      'stock kam hai',
      'reorder needed',
      'stock khatam hone wala'
    ],
    examples: ['low stock dikhao', 'kam stock products', 'reorder needed']
  },

  // Reports
  'profit_report': {
    name: 'profit_report',
    action: 'getProfitReport',
    patterns: [
      'profit kitna hai',
      'munafa',
      'profit report',
      'earnings',
      'kitna kamaya'
    ],
    examples: ['profit kitna hai', 'munafa dikhao', 'profit report']
  },

  // GST queries
  'gst_summary': {
    name: 'gst_summary',
    action: 'getGSTSummary',
    patterns: [
      'gst summary',
      'tax summary',
      'gst kitna hai',
      'tax report',
      'gst return'
    ],
    examples: ['gst summary dikhao', 'tax summary', 'gst kitna hai']
  }
};

// ============================================================================
// Hindi-English NLP Engine
// ============================================================================

export class HindiNLPEngine extends RuleBasedAIService {
  private queryProcessor: QueryProcessor;
  private entityExtractor: EntityExtractor;
  private phraseMatcher: BusinessPhraseMatcher;
  private conversationContext: Map<string, ConversationState>;
  private intentCache: Map<string, { intent: string; confidence: number }>;

  constructor() {
    super({
      serviceName: 'HindiNLPEngine',
      modelType: 'nlp',
      enableLogging: true,
      enableMonitoring: true,
      fallbackEnabled: true
    });
    this.queryProcessor = new QueryProcessor();
    this.entityExtractor = new EntityExtractor();
    this.phraseMatcher = new BusinessPhraseMatcher();
    this.conversationContext = new Map();
    this.intentCache = new Map();
  }

  /**
   * Initialize the NLP engine (required by base class)
   */
  protected async initialize(): Promise<void> {
    // Rule-based NLP doesn't need model loading
    this.isInitialized = true;
  }

  /**
   * Execute NLP processing (required by base class)
   */
  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    const query = input.data as NLPQuery;
    const result = await this.processQuery(query);
    
    return {
      prediction: result,
      confidence: result.confidence,
      metadata: {
        intent: result.intent,
        language: result.language,
        action: result.action
      }
    };
  }

  /**
   * Fallback when processing fails (required by base class)
   */
  protected async fallback(input: AIPredictionInput, error: Error): Promise<AIPredictionOutput> {
    const query = input.data as NLPQuery;
    const language = query.language || 'en';
    
    const fallbackResponses: Record<Language, string> = {
      hi: 'Maaf kijiye, kuch galat ho gaya. Kripya phir se try karein.',
      en: 'Sorry, something went wrong. Please try again.',
      hinglish: 'Sorry, kuch problem hai. Please phir se try karein.'
    };

    return {
      prediction: {
        intent: 'error',
        entities: {},
        action: 'none',
        confidence: 0,
        response: fallbackResponses[language],
        language
      },
      confidence: 0,
      metadata: {
        error: error.message,
        fallbackUsed: true
      }
    };
  }

  /**
   * Process a natural language query using the complete pipeline
   */
  async processQuery(query: NLPQuery): Promise<NLPResponse> {
    try {
      // Use the query processor for complete pipeline
      const processed = await this.queryProcessor.processQuery({
        text: query.text,
        userId: query.userId,
        language: query.language,
        context: query.context
      });

      return {
        intent: processed.intent,
        entities: processed.entities,
        action: processed.action,
        confidence: processed.intentConfidence,
        response: processed.response,
        language: processed.detectedLanguage
      };
    } catch (error) {
      this.handleError(error as Error, 'processQuery');
      throw error;
    }
  }

  /**
   * Classify intent using rule-based and ML approaches
   */
  private async classifyIntent(
    text: string,
    language: Language
  ): Promise<{ intent: string; confidence: number }> {
    // Check cache first
    const cacheKey = `${text}_${language}`;
    if (this.intentCache.has(cacheKey)) {
      return this.intentCache.get(cacheKey)!;
    }

    // Rule-based matching for common phrases (fast, works offline)
    const ruleBasedResult = this.ruleBasedIntentMatching(text);
    if (ruleBasedResult.confidence > 0.8) {
      this.intentCache.set(cacheKey, ruleBasedResult);
      return ruleBasedResult;
    }

    // ML-based classification for complex queries
    // For now, use enhanced rule-based with fuzzy matching
    const mlResult = this.mlBasedIntentClassification(text, language);
    
    this.intentCache.set(cacheKey, mlResult);
    return mlResult;
  }

  /**
   * Rule-based intent matching using pattern matching
   */
  private ruleBasedIntentMatching(text: string): { intent: string; confidence: number } {
    let bestMatch = { intent: 'unknown', confidence: 0 };

    for (const [intentName, intentData] of Object.entries(BUSINESS_PHRASES)) {
      for (const pattern of intentData.patterns) {
        const similarity = this.calculateSimilarity(text, pattern);
        if (similarity > bestMatch.confidence) {
          bestMatch = { intent: intentName, confidence: similarity };
        }
      }
    }

    return bestMatch;
  }

  /**
   * ML-based intent classification (enhanced rule-based for now)
   */
  private mlBasedIntentClassification(
    text: string,
    language: Language
  ): { intent: string; confidence: number } {
    // Extract keywords
    const keywords = this.extractKeywords(text);
    
    // Score each intent based on keyword matches
    const scores: Record<string, number> = {};
    
    for (const [intentName, intentData] of Object.entries(BUSINESS_PHRASES)) {
      let score = 0;
      
      // Check pattern matches with fuzzy matching
      for (const pattern of intentData.patterns) {
        const patternKeywords = this.extractKeywords(pattern);
        const matchCount = keywords.filter(kw => 
          patternKeywords.some(pk => this.fuzzyMatch(kw, pk))
        ).length;
        
        if (matchCount > 0) {
          score += matchCount / patternKeywords.length;
        }
      }
      
      scores[intentName] = score;
    }

    // Find best match
    const bestIntent = Object.entries(scores).reduce((best, [intent, score]) => 
      score > best.score ? { intent, score } : best,
      { intent: 'unknown', score: 0 }
    );

    return {
      intent: bestIntent.intent,
      confidence: Math.min(bestIntent.score, 1.0)
    };
  }

  /**
   * Extract entities from text
   */
  private async extractEntities(
    text: string,
    intent: string,
    language: Language
  ): Promise<Record<string, any>> {
    const entities: Record<string, any> = {};

    // Extract numbers (amounts, quantities)
    const numbers = this.extractNumbers(text);
    if (numbers.length > 0) {
      entities.amount = numbers[0];
      entities.quantity = numbers[0];
    }

    // Extract dates
    const dates = this.extractDates(text);
    if (dates.length > 0) {
      entities.date = dates[0];
    }

    // Extract product names (simple keyword extraction)
    const products = this.extractProducts(text);
    if (products.length > 0) {
      entities.product = products[0];
    }

    // Extract customer names (simple keyword extraction)
    const customers = this.extractCustomers(text);
    if (customers.length > 0) {
      entities.customer = customers[0];
    }

    return entities;
  }

  /**
   * Extract numbers from text (supports Indian and Western formats)
   */
  private extractNumbers(text: string): number[] {
    const numbers: number[] = [];
    
    // Match numbers with Indian formatting (lakhs, crores)
    const patterns = [
      /(\d+(?:,\d{2})*(?:,\d{3}))/g,  // Indian format: 1,23,456
      /(\d+(?:,\d{3})*)/g,             // Western format: 123,456
      /(\d+\.?\d*)/g                   // Simple numbers: 123.45
    ];

    for (const pattern of patterns) {
      const matches = text.match(pattern);
      if (matches) {
        for (const match of matches) {
          const num = parseFloat(match.replace(/,/g, ''));
          if (!isNaN(num)) {
            numbers.push(num);
          }
        }
      }
    }

    return numbers;
  }

  /**
   * Extract dates from text
   */
  private extractDates(text: string): Date[] {
    const dates: Date[] = [];
    const today = new Date();

    // Handle relative dates
    if (/aaj|today/i.test(text)) {
      dates.push(today);
    } else if (/kal|yesterday/i.test(text)) {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      dates.push(yesterday);
    } else if (/is mahine|this month/i.test(text)) {
      dates.push(new Date(today.getFullYear(), today.getMonth(), 1));
    }

    // Handle absolute dates (DD/MM/YYYY)
    const datePattern = /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/g;
    const matches = text.matchAll(datePattern);
    
    for (const match of matches) {
      const day = parseInt(match[1]);
      const month = parseInt(match[2]) - 1;
      const year = parseInt(match[3]);
      const fullYear = year < 100 ? 2000 + year : year;
      
      dates.push(new Date(fullYear, month, day));
    }

    return dates;
  }

  /**
   * Extract product names from text
   */
  private extractProducts(text: string): string[] {
    // This is a simplified version - in production, this would query the product database
    const products: string[] = [];
    
    // Look for common product indicators
    const productIndicators = ['product', 'item', 'maal', 'saman'];
    
    for (const indicator of productIndicators) {
      const regex = new RegExp(`${indicator}\\s+([\\w\\s]+?)(?:\\s|$)`, 'i');
      const match = text.match(regex);
      if (match) {
        products.push(match[1].trim());
      }
    }

    return products;
  }

  /**
   * Extract customer names from text
   */
  private extractCustomers(text: string): string[] {
    // This is a simplified version - in production, this would query the customer database
    const customers: string[] = [];
    
    // Look for common customer indicators
    const customerIndicators = ['customer', 'client', 'party', 'grahak'];
    
    for (const indicator of customerIndicators) {
      const regex = new RegExp(`${indicator}\\s+([\\w\\s]+?)(?:\\s|$)`, 'i');
      const match = text.match(regex);
      if (match) {
        customers.push(match[1].trim());
      }
    }

    return customers;
  }

  /**
   * Detect language of text
   */
  private detectLanguage(text: string): Language {
    // Check for Devanagari script (Hindi)
    if (/[\u0900-\u097F]/.test(text)) {
      return 'hi';
    }

    // Check for common Hindi words in Roman script (Hinglish)
    const hindiWords = ['hai', 'ka', 'ke', 'ki', 'ko', 'se', 'me', 'aur', 'kya', 'kitna'];
    const words = text.toLowerCase().split(/\s+/);
    const hindiWordCount = words.filter(w => hindiWords.includes(w)).length;
    
    if (hindiWordCount > words.length * 0.2) {
      return 'hinglish';
    }

    return 'en';
  }

  /**
   * Normalize text for processing
   */
  private normalizeText(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/[?!.]/g, '');
  }

  /**
   * Normalize Hinglish text to standard form
   */
  private normalizeHinglish(text: string): string {
    const replacements: Record<string, string> = {
      'karo': 'karo',
      'kro': 'karo',
      'kr': 'kar',
      'dikhao': 'dikhao',
      'dikha': 'dikhao',
      'banao': 'banao',
      'bana': 'banao',
      'kitna': 'kitna',
      'kitne': 'kitna'
    };

    let normalized = text;
    for (const [from, to] of Object.entries(replacements)) {
      normalized = normalized.replace(new RegExp(`\\b${from}\\b`, 'gi'), to);
    }

    return normalized;
  }

  /**
   * Extract keywords from text
   */
  private extractKeywords(text: string): string[] {
    // Remove stop words
    const stopWords = new Set([
      'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'but',
      'hai', 'ka', 'ke', 'ki', 'ko', 'se', 'me', 'aur', 'kya'
    ]);

    return text
      .toLowerCase()
      .split(/\s+/)
      .filter(word => word.length > 2 && !stopWords.has(word));
  }

  /**
   * Calculate similarity between two strings
   */
  private calculateSimilarity(str1: string, str2: string): number {
    const words1 = new Set(this.extractKeywords(str1));
    const words2 = new Set(this.extractKeywords(str2));
    
    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);
    
    return union.size > 0 ? intersection.size / union.size : 0;
  }

  /**
   * Fuzzy match two strings
   */
  private fuzzyMatch(str1: string, str2: string): boolean {
    // Simple Levenshtein distance check
    const maxDistance = Math.max(str1.length, str2.length) * 0.3;
    return this.levenshteinDistance(str1, str2) <= maxDistance;
  }

  /**
   * Calculate Levenshtein distance
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  /**
   * Get action for intent
   */
  private getActionForIntent(intent: string): string {
    return BUSINESS_PHRASES[intent]?.action || 'unknown';
  }

  /**
   * Generate response in user's language
   */
  private generateResponse(
    intent: string,
    entities: Record<string, any>,
    language: Language
  ): string {
    const responses: Record<string, Record<Language, string>> = {
      check_inventory: {
        hi: 'Stock level dikhaya ja raha hai',
        en: 'Showing stock levels',
        hinglish: 'Stock level dikha raha hun'
      },
      check_credit: {
        hi: 'Udhar khata dikhaya ja raha hai',
        en: 'Showing credit accounts',
        hinglish: 'Credit accounts dikha raha hun'
      },
      create_invoice: {
        hi: 'Bill bana raha hun',
        en: 'Creating invoice',
        hinglish: 'Bill bana raha hun'
      },
      today_sales: {
        hi: 'Aaj ka sale dikhaya ja raha hai',
        en: 'Showing today\'s sales',
        hinglish: 'Aaj ka sale dikha raha hun'
      },
      unknown: {
        hi: 'Maaf kijiye, main samajh nahi paya. Kripya phir se kahiye',
        en: 'Sorry, I didn\'t understand. Please try again',
        hinglish: 'Sorry, samajh nahi aaya. Please phir se try karein'
      }
    };

    return responses[intent]?.[language] || responses.unknown[language];
  }

  /**
   * Get conversation context for user
   */
  private getConversationContext(userId: string): ConversationState {
    if (!this.conversationContext.has(userId)) {
      this.conversationContext.set(userId, {
        userId,
        context: {},
        timestamp: new Date()
      });
    }
    return this.conversationContext.get(userId)!;
  }

  /**
   * Update conversation context
   */
  private updateConversationContext(
    userId: string,
    intent: string,
    entities: Record<string, any>
  ): void {
    const context = this.getConversationContext(userId);
    context.lastIntent = intent;
    context.lastEntities = entities;
    context.timestamp = new Date();
    
    // Merge entities into context
    context.context = { ...context.context, ...entities };
  }

  /**
   * Execute action based on intent
   */
  async executeAction(action: string, entities: Record<string, any>): Promise<any> {
    // This will be implemented to call actual ERP functions
    // For now, return a placeholder
    return {
      action,
      entities,
      status: 'pending_implementation',
      message: 'Action execution will be implemented in integration phase'
    };
  }

  /**
   * Clear conversation context for user
   */
  clearContext(userId: string): void {
    this.conversationContext.delete(userId);
  }

  /**
   * Get all supported intents
   */
  getSupportedIntents(): Intent[] {
    return Object.values(BUSINESS_PHRASES);
  }

  /**
   * Get examples for an intent
   */
  getIntentExamples(intentName: string): string[] {
    return BUSINESS_PHRASES[intentName]?.examples || [];
  }
}

// Export singleton instance
export const nlpEngine = new HindiNLPEngine();
