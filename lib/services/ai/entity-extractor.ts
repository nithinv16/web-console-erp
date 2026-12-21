// @ts-nocheck
/**
 * Entity Extraction System for Hindi and English
 * 
 * Extracts entities like products, customers, amounts, dates from text
 * Supports Hindi, English, and Hinglish
 * 
 * Requirements: 3.2, 3.4
 */

export type EntityType = 
  | 'product' 
  | 'customer' 
  | 'amount' 
  | 'quantity'
  | 'date' 
  | 'time'
  | 'phone'
  | 'email'
  | 'gstin'
  | 'invoice_number'
  | 'payment_method';

export interface ExtractedEntity {
  type: EntityType;
  value: any;
  raw: string;
  confidence: number;
  startIndex: number;
  endIndex: number;
}

export interface EntityPattern {
  type: EntityType;
  pattern: RegExp;
  extractor: (match: RegExpMatchArray) => any;
  normalizer?: (value: any) => any;
}

// ============================================================================
// Entity Patterns
// ============================================================================

export const ENTITY_PATTERNS: EntityPattern[] = [
  // Amount patterns (Indian and Western formats)
  {
    type: 'amount',
    pattern: /(?:₹|rs\.?|rupees?)\s*(\d+(?:,\d{2})*(?:,\d{3})?(?:\.\d{2})?)/gi,
    extractor: (match) => parseFloat(match[1].replace(/,/g, '')),
    normalizer: (value) => Math.round(value * 100) / 100
  },
  {
    type: 'amount',
    pattern: /(\d+(?:,\d{2})*(?:,\d{3})?(?:\.\d{2})?)\s*(?:₹|rs\.?|rupees?)/gi,
    extractor: (match) => parseFloat(match[1].replace(/,/g, '')),
    normalizer: (value) => Math.round(value * 100) / 100
  },

  // Quantity patterns
  {
    type: 'quantity',
    pattern: /(\d+)\s*(?:pieces?|pcs?|units?|boxes?|kg|liters?|dozen)/gi,
    extractor: (match) => parseInt(match[1]),
  },

  // Phone number patterns (Indian)
  {
    type: 'phone',
    pattern: /(?:\+91|0)?[6-9]\d{9}/g,
    extractor: (match) => match[0].replace(/\D/g, ''),
    normalizer: (value) => value.length === 10 ? value : value.slice(-10)
  },

  // Email patterns
  {
    type: 'email',
    pattern: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    extractor: (match) => match[0].toLowerCase()
  },

  // GSTIN patterns
  {
    type: 'gstin',
    // Case-insensitive: the query pipeline lower-cases text before extraction.
    pattern: /\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\b/gi,
    extractor: (match) => match[0].toUpperCase()
  },

  // Invoice number patterns: "invoice 123", "bill no. INV/2627/000123", "inv#A-17".
  // The number must contain a digit, so ordinary words after "bill"/"invoice"
  // ("bill banao", "invoice bhejo") are not taken as invoice numbers.
  {
    type: 'invoice_number',
    pattern: /\b(?:invoice|bill|inv)\b(?:\s*(?:no\.?|number|num)\b)?[\s#:.-]*([A-Z0-9][A-Z0-9\/-]*)/gi,
    extractor: (match) => {
      const value = match[1].replace(/[\/-]+$/, '');
      if (!/\d/.test(value)) throw new Error('not an invoice number');
      return value.toUpperCase();
    }
  },
  // GST-style document numbers on their own: INV/2627/000123, CN/2627/000007, AB12/2627/00042
  {
    type: 'invoice_number',
    pattern: /\b([A-Z][A-Z0-9]{1,3}\/\d{4}\/\d{3,})\b/gi,
    extractor: (match) => match[1].toUpperCase()
  },

  // Date patterns (DD/MM/YYYY, DD-MM-YYYY)
  {
    type: 'date',
    pattern: /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/g,
    extractor: (match) => {
      const day = parseInt(match[1]);
      const month = parseInt(match[2]) - 1;
      const year = parseInt(match[3]);
      const fullYear = year < 100 ? 2000 + year : year;
      return new Date(fullYear, month, day);
    }
  },

  // Payment method patterns
  {
    type: 'payment_method',
    pattern: /\b(cash|card|upi|cheque|neft|rtgs|imps|online)\b/gi,
    extractor: (match) => match[1].toLowerCase()
  }
];

// ============================================================================
// Hindi Number Words
// ============================================================================

const HINDI_NUMBERS: Record<string, number> = {
  // Basic numbers
  'ek': 1, 'do': 2, 'teen': 3, 'char': 4, 'paanch': 5,
  'chhe': 6, 'saat': 7, 'aath': 8, 'nau': 9, 'das': 10,
  
  // Tens
  'bees': 20, 'tees': 30, 'chalis': 40, 'pachas': 50,
  'saath': 60, 'sattar': 70, 'assi': 80, 'nabbe': 90,
  
  // Hundreds and thousands
  'sau': 100, 'hazaar': 1000, 'hazar': 1000,
  'lakh': 100000, 'crore': 10000000, 'karod': 10000000
};

// ============================================================================
// Relative Date Keywords
// ============================================================================

const RELATIVE_DATES: Record<string, (base: Date) => Date> = {
  // Hindi
  'aaj': (base) => base,
  'kal': (base) => {
    const date = new Date(base);
    date.setDate(date.getDate() - 1);
    return date;
  },
  'parso': (base) => {
    const date = new Date(base);
    date.setDate(date.getDate() - 2);
    return date;
  },
  
  // English
  'today': (base) => base,
  'yesterday': (base) => {
    const date = new Date(base);
    date.setDate(date.getDate() - 1);
    return date;
  },
  'tomorrow': (base) => {
    const date = new Date(base);
    date.setDate(date.getDate() + 1);
    return date;
  }
};

// ============================================================================
// Customer names
// ============================================================================

/** Words that introduce a customer name: "customer Ramesh", "grahak Suresh Kumar". */
const CUSTOMER_MARKERS = /\b(?:customer|grahak|party)\b\s+/gi;

/** Words that end a customer name (Hindi postpositions and query words). */
const CUSTOMER_NAME_STOP_WORDS = new Set([
  'ka', 'ki', 'ke', 'ko', 'se', 'ne', 'par', 'pe', 'me', 'mein', 'hai', 'hain', 'kya', 'kitna',
  'balance', 'baki', 'baaki', 'udhar', 'dues', 'due', 'outstanding', 'ledger', 'statement', 'account',
  'payment', 'payments', 'bill', 'bills', 'invoice', 'invoices', 'order', 'orders', 'details', 'detail',
  'list', 'check', 'karo', 'kar', 'dikhao', 'batao', 'bhejo', 'send', 'show', 'add', 'new', 'naya',
  'the', 'a', 'an', 'is', 'of', 'for', 'to', 'has', 'have', 'with', 'and', 'or', 'ka.', 'please',
]);

const MAX_CUSTOMER_NAME_WORDS = 3;

// ============================================================================
// Entity Extractor Class
// ============================================================================
export class EntityExtractor {
  /**
   * Extract all entities from text
   */
  extractEntities(
    text: string,
    language: 'hi' | 'en' | 'hinglish' = 'en',
    options: { originalText?: string } = {}
  ): ExtractedEntity[] {
    const entities: ExtractedEntity[] = [];

    // Customer names keep the user's casing, so read them from the original text
    // when the caller extracts from a normalised (lower-cased) copy.
    entities.push(...this.extractCustomers(options.originalText ?? text));
    // Extract using patterns
    for (const pattern of ENTITY_PATTERNS) {
      const matches = this.extractWithPattern(text, pattern);
      entities.push(...matches);
    }

    // Extract Hindi number words
    if (language === 'hi' || language === 'hinglish') {
      const hindiNumbers = this.extractHindiNumbers(text);
      entities.push(...hindiNumbers);
    }

    // Extract relative dates
    const relativeDates = this.extractRelativeDates(text);
    entities.push(...relativeDates);

    // Remove duplicates and sort by confidence
    return this.deduplicateEntities(entities);
  }

  /**
   * Extract entities using a specific pattern
   */
  private extractWithPattern(text: string, pattern: EntityPattern): ExtractedEntity[] {
    const entities: ExtractedEntity[] = [];
    const matches = text.matchAll(pattern.pattern);

    for (const match of matches) {
      try {
        let value = pattern.extractor(match);
        
        // Apply normalizer if available
        if (pattern.normalizer) {
          value = pattern.normalizer(value);
        }

        entities.push({
          type: pattern.type,
          value,
          raw: match[0],
          confidence: 0.9,
          startIndex: match.index || 0,
          endIndex: (match.index || 0) + match[0].length
        });
      } catch (error) {
        // Skip invalid matches
        continue;
      }
    }

    return entities;
  }

  /**
   * Extract customer names following "customer" / "grahak" / "party", up to the first
   * postposition or query word: "customer Ramesh ka balance" -> "Ramesh".
   */
  extractCustomers(text: string): ExtractedEntity[] {
    const entities: ExtractedEntity[] = [];
    CUSTOMER_MARKERS.lastIndex = 0;
    let marker: RegExpExecArray | null;
    while ((marker = CUSTOMER_MARKERS.exec(text)) !== null) {
      const start = marker.index + marker[0].length;
      const words: string[] = [];
      const wordRe = /[^\s,?!]+/g;
      wordRe.lastIndex = start;
      let end = start;
      let word: RegExpExecArray | null;
      while ((word = wordRe.exec(text)) !== null && words.length < MAX_CUSTOMER_NAME_WORDS) {
        // stop at a gap that is not plain whitespace (punctuation between words)
        if (!/^\s*$/.test(text.slice(end, word.index))) break;
        const token = word[0].replace(/[.:;]+$/, '');
        if (!/^[\p{L}][\p{L}\p{M}.'&-]*$/u.test(token) || CUSTOMER_NAME_STOP_WORDS.has(token.toLowerCase())) break;
        words.push(token);
        end = word.index + token.length;
      }
      if (words.length > 0) {
        const value = words.join(' ');
        if (value.length >= 2) {
          entities.push({
            type: 'customer',
            value,
            raw: text.slice(start, end),
            confidence: 0.8,
            startIndex: start,
            endIndex: end,
          });
        }
      }
    }
    return entities;
  }

  /**
   * Extract Hindi number words
   */
  private extractHindiNumbers(text: string): ExtractedEntity[] {
    const entities: ExtractedEntity[] = [];
    const words = text.toLowerCase().split(/\s+/);
    
    let currentNumber = 0;
    let currentRaw = '';
    let startIndex = 0;

    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      
      if (HINDI_NUMBERS[word]) {
        if (currentNumber === 0) {
          startIndex = text.toLowerCase().indexOf(word);
        }
        
        currentRaw += (currentRaw ? ' ' : '') + word;
        const value = HINDI_NUMBERS[word];
        
        // Handle multipliers (lakh, crore)
        if (value >= 100000) {
          currentNumber = (currentNumber || 1) * value;
        } else if (value >= 100) {
          currentNumber = (currentNumber || 0) + value;
        } else {
          currentNumber = (currentNumber || 0) + value;
        }
      } else if (currentNumber > 0) {
        // End of number sequence
        entities.push({
          type: 'amount',
          value: currentNumber,
          raw: currentRaw,
          confidence: 0.85,
          startIndex,
          endIndex: startIndex + currentRaw.length
        });
        
        currentNumber = 0;
        currentRaw = '';
      }
    }

    // Handle last number if exists
    if (currentNumber > 0) {
      entities.push({
        type: 'amount',
        value: currentNumber,
        raw: currentRaw,
        confidence: 0.85,
        startIndex,
        endIndex: startIndex + currentRaw.length
      });
    }

    return entities;
  }

  /**
   * Extract relative dates
   */
  private extractRelativeDates(text: string): ExtractedEntity[] {
    const entities: ExtractedEntity[] = [];
    const lowerText = text.toLowerCase();
    const baseDate = new Date();

    for (const [keyword, dateFunc] of Object.entries(RELATIVE_DATES)) {
      const index = lowerText.indexOf(keyword);
      if (index !== -1) {
        entities.push({
          type: 'date',
          value: dateFunc(baseDate),
          raw: keyword,
          confidence: 0.95,
          startIndex: index,
          endIndex: index + keyword.length
        });
      }
    }

    return entities;
  }

  /**
   * Remove duplicate entities
   */
  private deduplicateEntities(entities: ExtractedEntity[]): ExtractedEntity[] {
    const seen = new Set<string>();
    const unique: ExtractedEntity[] = [];

    // Sort by confidence (highest first)
    entities.sort((a, b) => b.confidence - a.confidence);

    for (const entity of entities) {
      const key = `${entity.type}:${entity.startIndex}:${entity.endIndex}`;
      // Two patterns can find the same value in overlapping spans ("bill no. INV/2627/1"
      // and "INV/2627/1"); keep one.
      const overlapsSameValue = unique.some(
        other =>
          other.type === entity.type &&
          String(other.value) === String(entity.value) &&
          other.startIndex < entity.endIndex &&
          entity.startIndex < other.endIndex
      );
      if (!seen.has(key) && !overlapsSameValue) {
        seen.add(key);
        unique.push(entity);
      }
    }

    // Sort by position in text
    return unique.sort((a, b) => a.startIndex - b.startIndex);
  }

  /**
   * Extract entities of a specific type
   */
  extractEntitiesByType(text: string, type: EntityType, language: 'hi' | 'en' | 'hinglish' = 'en'): ExtractedEntity[] {
    const allEntities = this.extractEntities(text, language);
    return allEntities.filter(e => e.type === type);
  }

  /**
   * Normalize entity value
   */
  normalizeEntity(entity: ExtractedEntity): ExtractedEntity {
    switch (entity.type) {
      case 'amount':
      case 'quantity':
        return {
          ...entity,
          value: typeof entity.value === 'number' 
            ? Math.round(entity.value * 100) / 100 
            : entity.value
        };
      
      case 'phone':
        return {
          ...entity,
          value: entity.value.toString().replace(/\D/g, '').slice(-10)
        };
      
      case 'email':
        return {
          ...entity,
          value: entity.value.toLowerCase()
        };
      
      case 'gstin':
      case 'invoice_number':
        return {
          ...entity,
          value: entity.value.toUpperCase()
        };
      
      default:
        return entity;
    }
  }

  /**
   * Validate entity value
   */
  validateEntity(entity: ExtractedEntity): boolean {
    switch (entity.type) {
      case 'amount':
      case 'quantity':
        return typeof entity.value === 'number' && entity.value > 0;
      
      case 'phone':
        return /^[6-9]\d{9}$/.test(entity.value.toString());
      
      case 'email':
        return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(entity.value);
      
      case 'gstin':
        return /^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/.test(entity.value);
      
      case 'date':
        return entity.value instanceof Date && !isNaN(entity.value.getTime());
      
      default:
        return true;
    }
  }

  /**
   * Get entity value with fallback
   */
  getEntityValue(entities: ExtractedEntity[], type: EntityType, defaultValue?: any): any {
    const entity = entities.find(e => e.type === type);
    return entity ? entity.value : defaultValue;
  }

  /**
   * Get all entity values of a type
   */
  getAllEntityValues(entities: ExtractedEntity[], type: EntityType): any[] {
    return entities
      .filter(e => e.type === type)
      .map(e => e.value);
  }
}

// Export singleton instance
export const entityExtractor = new EntityExtractor();
