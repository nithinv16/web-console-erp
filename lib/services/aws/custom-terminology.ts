// @ts-nocheck
/**
 * Custom Terminology Manager
 * 
 * Manages business-specific terms that should not be translated
 * Protects terms before translation and restores them after
 * 
 * Requirements: 2.4, 2.5
 */

export interface TerminologyEntry {
  term: string;
  description: string;
  category: 'business' | 'technical' | 'legal' | 'cultural';
  languages: string[]; // Languages where this term should be protected
}

export interface ProtectionResult {
  protectedText: string;
  placeholders: Map<string, string>;
}

/**
 * Custom Terminology Manager
 * Handles protection and restoration of business-specific terms
 */
export class CustomTerminology {
  private terminology: Map<string, TerminologyEntry>;
  private placeholderPrefix = '__TERM_';
  private placeholderSuffix = '__';

  constructor() {
    this.terminology = new Map();
    this.initializeDefaultTerminology();
  }

  /**
   * Initialize default business terminology
   */
  private initializeDefaultTerminology(): void {
    const defaultTerms: TerminologyEntry[] = [
      // Business terms
      {
        term: 'udhar khata',
        description: 'Credit account ledger',
        category: 'business',
        languages: ['hi', 'en'],
      },
      {
        term: 'baki',
        description: 'Outstanding balance',
        category: 'business',
        languages: ['hi', 'en'],
      },
      {
        term: 'jama-kharch',
        description: 'Income and expenses',
        category: 'business',
        languages: ['hi', 'en'],
      },
      {
        term: 'hisab-kitab',
        description: 'Accounting/bookkeeping',
        category: 'business',
        languages: ['hi', 'en'],
      },
      {
        term: 'lena-dena',
        description: 'Transactions/dealings',
        category: 'business',
        languages: ['hi', 'en'],
      },

      // Technical/Legal terms
      {
        term: 'GSTIN',
        description: 'GST Identification Number',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'HSN',
        description: 'Harmonized System of Nomenclature',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'SAC',
        description: 'Services Accounting Code',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'PAN',
        description: 'Permanent Account Number',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'TAN',
        description: 'Tax Deduction Account Number',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'TDS',
        description: 'Tax Deducted at Source',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'IGST',
        description: 'Integrated Goods and Services Tax',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'CGST',
        description: 'Central Goods and Services Tax',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'SGST',
        description: 'State Goods and Services Tax',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'e-way bill',
        description: 'Electronic way bill for goods movement',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'e-invoice',
        description: 'Electronic invoice',
        category: 'legal',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },

      // Product/Inventory terms
      {
        term: 'SKU',
        description: 'Stock Keeping Unit',
        category: 'technical',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'ERP',
        description: 'Enterprise Resource Planning',
        category: 'technical',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'CRM',
        description: 'Customer Relationship Management',
        category: 'technical',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'POS',
        description: 'Point of Sale',
        category: 'technical',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },

      // Cultural/Festival terms
      {
        term: 'Diwali',
        description: 'Festival of lights',
        category: 'cultural',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'Holi',
        description: 'Festival of colors',
        category: 'cultural',
        languages: ['hi', 'en', 'ta', 'te', 'mr', 'gu', 'bn'],
      },
      {
        term: 'Eid',
        description: 'Islamic festival',
        category: 'cultural',
        languages: ['hi', 'en', 'ur'],
      },
      {
        term: 'Pongal',
        description: 'Tamil harvest festival',
        category: 'cultural',
        languages: ['ta', 'en'],
      },
      {
        term: 'Onam',
        description: 'Kerala harvest festival',
        category: 'cultural',
        languages: ['ml', 'en'],
      },
    ];

    defaultTerms.forEach(entry => {
      this.terminology.set(entry.term.toLowerCase(), entry);
    });
  }

  /**
   * Add custom terminology entry
   */
  addTerm(entry: TerminologyEntry): void {
    this.terminology.set(entry.term.toLowerCase(), entry);
  }

  /**
   * Add multiple terminology entries
   */
  addTerms(entries: TerminologyEntry[]): void {
    entries.forEach(entry => this.addTerm(entry));
  }

  /**
   * Remove terminology entry
   */
  removeTerm(term: string): void {
    this.terminology.delete(term.toLowerCase());
  }

  /**
   * Get all terminology entries
   */
  getAllTerms(): TerminologyEntry[] {
    return Array.from(this.terminology.values());
  }

  /**
   * Get terms by category
   */
  getTermsByCategory(category: TerminologyEntry['category']): TerminologyEntry[] {
    return this.getAllTerms().filter(entry => entry.category === category);
  }

  /**
   * Protect terminology in text before translation
   * Replaces terms with placeholders
   */
  protect(text: string): ProtectionResult {
    let protectedText = text;
    const placeholders = new Map<string, string>();
    let placeholderIndex = 0;

    // Sort terms by length (longest first) to handle overlapping terms
    const sortedTerms = Array.from(this.terminology.keys()).sort(
      (a, b) => b.length - a.length
    );

    for (const term of sortedTerms) {
      // Create case-insensitive regex
      const regex = new RegExp(`\\b${this.escapeRegex(term)}\\b`, 'gi');
      const matches = protectedText.match(regex);

      if (matches) {
        matches.forEach(match => {
          const placeholder = `${this.placeholderPrefix}${placeholderIndex}${this.placeholderSuffix}`;
          placeholders.set(placeholder, match);
          protectedText = protectedText.replace(match, placeholder);
          placeholderIndex++;
        });
      }
    }

    return {
      protectedText,
      placeholders,
    };
  }

  /**
   * Restore terminology in translated text
   * Replaces placeholders with original terms
   */
  restore(translatedText: string, placeholders: Map<string, string>): string {
    let restoredText = translatedText;

    placeholders.forEach((originalTerm, placeholder) => {
      restoredText = restoredText.replace(
        new RegExp(this.escapeRegex(placeholder), 'g'),
        originalTerm
      );
    });

    return restoredText;
  }

  /**
   * Escape special regex characters
   */
  private escapeRegex(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Check if a term is protected
   */
  isTermProtected(term: string): boolean {
    return this.terminology.has(term.toLowerCase());
  }

  /**
   * Get term information
   */
  getTermInfo(term: string): TerminologyEntry | undefined {
    return this.terminology.get(term.toLowerCase());
  }

  /**
   * Export terminology to CSV format for AWS Translate Custom Terminology
   */
  exportToCSV(): string {
    const lines: string[] = ['en,hi,ta,te,mr,gu,bn,ur,kn,ml']; // Header with language codes

    this.terminology.forEach(entry => {
      // For AWS Translate, we keep the term same across all languages
      const row = [
        entry.term,
        entry.term,
        entry.term,
        entry.term,
        entry.term,
        entry.term,
        entry.term,
        entry.term,
        entry.term,
        entry.term,
      ];
      lines.push(row.join(','));
    });

    return lines.join('\n');
  }

  /**
   * Import terminology from CSV
   */
  importFromCSV(csv: string): void {
    const lines = csv.split('\n');
    const header = lines[0].split(',');

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',');
      if (values.length > 0 && values[0]) {
        const term = values[0].trim();
        
        // Create entry if it doesn't exist
        if (!this.terminology.has(term.toLowerCase())) {
          this.addTerm({
            term,
            description: `Imported term: ${term}`,
            category: 'business',
            languages: header,
          });
        }
      }
    }
  }

  /**
   * Clear all custom terminology
   */
  clear(): void {
    this.terminology.clear();
    this.initializeDefaultTerminology();
  }

  /**
   * Get terminology count
   */
  getTermCount(): number {
    return this.terminology.size;
  }
}
