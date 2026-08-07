// @ts-nocheck
/**
 * Business Phrase Dictionary for Hindi and English
 * 
 * Comprehensive dictionary of common business phrases in Hindi, English, and Hinglish
 * Maps phrases to system actions with fuzzy matching support
 * 
 * Requirements: 3.1, 3.2
 */

export interface BusinessPhrase {
  intent: string;
  action: string;
  patterns: string[];
  variations: string[];
  requiredEntities?: string[];
  optionalEntities?: string[];
  examples: {
    hi: string[];
    en: string[];
    hinglish: string[];
  };
  responses: {
    hi: string;
    en: string;
    hinglish: string;
  };
  category: string;
}

// ============================================================================
// Business Phrase Categories
// ============================================================================

export const PHRASE_CATEGORIES = {
  INVENTORY: 'inventory',
  SALES: 'sales',
  PURCHASE: 'purchase',
  FINANCE: 'finance',
  CUSTOMER: 'customer',
  REPORTS: 'reports',
  GST: 'gst',
  GENERAL: 'general'
} as const;

// ============================================================================
// Comprehensive Business Phrase Dictionary
// ============================================================================

export const BUSINESS_PHRASE_DICTIONARY: Record<string, BusinessPhrase> = {
  // ========== INVENTORY MANAGEMENT ==========
  
  check_inventory: {
    intent: 'check_inventory',
    action: 'getInventoryLevels',
    category: PHRASE_CATEGORIES.INVENTORY,
    patterns: [
      'kitna stock hai',
      'stock check karo',
      'what is my stock',
      'show stock',
      'inventory dikhao',
      'maal kitna hai',
      'stock level',
      'available stock',
      'stock status'
    ],
    variations: [
      'stock dekho',
      'inventory check',
      'maal check karo',
      'stock ka hisab',
      'available maal',
      'stock available hai'
    ],
    examples: {
      hi: ['kitna stock hai', 'maal kitna hai', 'stock dikhao'],
      en: ['what is my stock', 'show stock', 'check inventory'],
      hinglish: ['stock check karo', 'maal kitna hai', 'inventory dikhao']
    },
    responses: {
      hi: 'Stock level dikhaya ja raha hai',
      en: 'Showing stock levels',
      hinglish: 'Stock level dikha raha hun'
    }
  },

  low_stock_alert: {
    intent: 'low_stock_alert',
    action: 'getLowStockProducts',
    category: PHRASE_CATEGORIES.INVENTORY,
    patterns: [
      'low stock',
      'kam stock',
      'stock kam hai',
      'reorder needed',
      'stock khatam hone wala',
      'which items low',
      'kaunsa maal kam hai'
    ],
    variations: [
      'stock finish hone wala',
      'reorder karna hai',
      'kam stock products',
      'low inventory'
    ],
    examples: {
      hi: ['kam stock dikhao', 'kaunsa maal kam hai', 'stock khatam hone wala'],
      en: ['show low stock', 'which items are low', 'reorder needed'],
      hinglish: ['low stock dikhao', 'kam stock products', 'reorder karna hai']
    },
    responses: {
      hi: 'Kam stock wale products dikhaye ja rahe hain',
      en: 'Showing low stock products',
      hinglish: 'Low stock products dikha raha hun'
    }
  },

  product_search: {
    intent: 'product_search',
    action: 'searchProduct',
    category: PHRASE_CATEGORIES.INVENTORY,
    patterns: [
      'product dhundo',
      'find product',
      'search product',
      'product kahan hai',
      'maal dhundo',
      'item search'
    ],
    variations: [
      'product find karo',
      'maal kahan hai',
      'item dhundo'
    ],
    requiredEntities: ['product'],
    examples: {
      hi: ['product dhundo', 'maal kahan hai'],
      en: ['find product', 'search product'],
      hinglish: ['product dhundo', 'item search karo']
    },
    responses: {
      hi: 'Product dhundha ja raha hai',
      en: 'Searching for product',
      hinglish: 'Product search kar raha hun'
    }
  },

  // ========== SALES & BILLING ==========

  create_invoice: {
    intent: 'create_invoice',
    action: 'createInvoice',
    category: PHRASE_CATEGORIES.SALES,
    patterns: [
      'bill banao',
      'invoice banao',
      'create bill',
      'new invoice',
      'bill bana do',
      'invoice create',
      'naya bill',
      'billing karo'
    ],
    variations: [
      'bill tayar karo',
      'invoice tayar karo',
      'bill generate',
      'new bill banao'
    ],
    optionalEntities: ['customer', 'amount'],
    examples: {
      hi: ['bill banao', 'naya bill banao', 'invoice tayar karo'],
      en: ['create invoice', 'new bill', 'generate invoice'],
      hinglish: ['bill banao', 'invoice create karo', 'naya bill']
    },
    responses: {
      hi: 'Bill bana raha hun',
      en: 'Creating invoice',
      hinglish: 'Bill bana raha hun'
    }
  },

  today_sales: {
    intent: 'today_sales',
    action: 'getTodaySales',
    category: PHRASE_CATEGORIES.SALES,
    patterns: [
      'aaj ka sale',
      'today sales',
      'aaj kitna bika',
      'today revenue',
      'aaj ka business',
      'daily sales',
      'aaj ka total'
    ],
    variations: [
      'aaj kitna hua',
      'today ka business',
      'aaj ki kamai',
      'today earnings'
    ],
    examples: {
      hi: ['aaj ka sale dikhao', 'aaj kitna bika', 'aaj ka business'],
      en: ['show today sales', 'today revenue', 'daily sales'],
      hinglish: ['aaj ka sale dikhao', 'today sales', 'aaj kitna hua']
    },
    responses: {
      hi: 'Aaj ka sale dikhaya ja raha hai',
      en: 'Showing today\'s sales',
      hinglish: 'Aaj ka sale dikha raha hun'
    }
  },

  monthly_sales: {
    intent: 'monthly_sales',
    action: 'getMonthlySales',
    category: PHRASE_CATEGORIES.SALES,
    patterns: [
      'is mahine ka sale',
      'monthly sales',
      'month ka business',
      'this month revenue',
      'mahine ka total',
      'monthly report'
    ],
    variations: [
      'mahine ka sale',
      'this month sales',
      'monthly business',
      'month ki kamai'
    ],
    examples: {
      hi: ['is mahine ka sale', 'mahine ka total', 'mahine ki kamai'],
      en: ['monthly sales', 'this month revenue', 'month sales'],
      hinglish: ['is mahine ka sale', 'monthly sales dikhao', 'month ka business']
    },
    responses: {
      hi: 'Is mahine ka sale dikhaya ja raha hai',
      en: 'Showing monthly sales',
      hinglish: 'Monthly sales dikha raha hun'
    }
  },

  // ========== PURCHASE & PROCUREMENT ==========

  create_purchase_order: {
    intent: 'create_purchase_order',
    action: 'createPurchaseOrder',
    category: PHRASE_CATEGORIES.PURCHASE,
    patterns: [
      'maal mangao',
      'order karo',
      'purchase order',
      'po banao',
      'supplier se mangao',
      'stock order',
      'maal order karo'
    ],
    variations: [
      'purchase karo',
      'supplier ko order do',
      'maal mangwao',
      'po create'
    ],
    requiredEntities: ['product', 'quantity'],
    optionalEntities: ['supplier'],
    examples: {
      hi: ['maal mangao', 'supplier se mangao', 'maal order karo'],
      en: ['create purchase order', 'order from supplier', 'place order'],
      hinglish: ['maal mangao', 'po banao', 'order karo']
    },
    responses: {
      hi: 'Purchase order bana raha hun',
      en: 'Creating purchase order',
      hinglish: 'Purchase order bana raha hun'
    }
  },

  supplier_list: {
    intent: 'supplier_list',
    action: 'getSupplierList',
    category: PHRASE_CATEGORIES.PURCHASE,
    patterns: [
      'supplier list',
      'all suppliers',
      'supplier dikhao',
      'vendor list',
      'suppliers kaun hain'
    ],
    variations: [
      'sabhi suppliers',
      'supplier names',
      'vendor dikhao'
    ],
    examples: {
      hi: ['supplier list dikhao', 'sabhi suppliers', 'suppliers kaun hain'],
      en: ['show supplier list', 'all suppliers', 'vendor list'],
      hinglish: ['supplier list dikhao', 'all suppliers', 'vendor list']
    },
    responses: {
      hi: 'Supplier list dikhaya ja raha hai',
      en: 'Showing supplier list',
      hinglish: 'Supplier list dikha raha hun'
    }
  },

  // ========== FINANCE & PAYMENTS ==========

  record_payment: {
    intent: 'record_payment',
    action: 'recordPayment',
    category: PHRASE_CATEGORIES.FINANCE,
    patterns: [
      'payment record karo',
      'payment mila',
      'record payment',
      'paisa aaya',
      'payment received',
      'cash mila',
      'payment entry'
    ],
    variations: [
      'payment dalo',
      'paisa record karo',
      'payment add karo',
      'cash received'
    ],
    requiredEntities: ['customer', 'amount'],
    optionalEntities: ['payment_method'],
    examples: {
      hi: ['payment record karo', 'paisa aaya', 'payment mila'],
      en: ['record payment', 'payment received', 'add payment'],
      hinglish: ['payment record karo', 'paisa aaya', 'payment entry']
    },
    responses: {
      hi: 'Payment record kar raha hun',
      en: 'Recording payment',
      hinglish: 'Payment record kar raha hun'
    }
  },

  check_credit: {
    intent: 'check_credit',
    action: 'getCreditAccounts',
    category: PHRASE_CATEGORIES.FINANCE,
    patterns: [
      'udhar khata',
      'credit accounts',
      'udhar list',
      'credit dikhao',
      'who owes money',
      'kaun udhar pe hai',
      'pending credit'
    ],
    variations: [
      'udhar wale customers',
      'credit customers',
      'baki wale',
      'outstanding customers'
    ],
    examples: {
      hi: ['udhar khata dikhao', 'kaun udhar pe hai', 'baki wale customers'],
      en: ['show credit accounts', 'who owes money', 'credit customers'],
      hinglish: ['udhar khata dikhao', 'credit accounts', 'kaun udhar pe hai']
    },
    responses: {
      hi: 'Udhar khata dikhaya ja raha hai',
      en: 'Showing credit accounts',
      hinglish: 'Credit accounts dikha raha hun'
    }
  },

  check_dues: {
    intent: 'check_dues',
    action: 'getPendingPayments',
    category: PHRASE_CATEGORIES.FINANCE,
    patterns: [
      'baki',
      'pending payments',
      'due amount',
      'kitna baki hai',
      'outstanding',
      'payment pending',
      'dues dikhao'
    ],
    variations: [
      'pending dues',
      'baki payments',
      'outstanding amount',
      'kitna lena hai'
    ],
    optionalEntities: ['customer'],
    examples: {
      hi: ['baki kitna hai', 'kitna lena hai', 'dues dikhao'],
      en: ['show pending payments', 'outstanding amount', 'dues'],
      hinglish: ['baki kitna hai', 'pending payments', 'dues dikhao']
    },
    responses: {
      hi: 'Baki payments dikhaye ja rahe hain',
      en: 'Showing pending payments',
      hinglish: 'Pending payments dikha raha hun'
    }
  },

  check_accounts: {
    intent: 'check_accounts',
    action: 'getAccountSummary',
    category: PHRASE_CATEGORIES.FINANCE,
    patterns: [
      'jama kharch',
      'jama-kharch',
      'accounts',
      'ledger',
      'khata',
      'income expense',
      'profit loss',
      'hisab kitab'
    ],
    variations: [
      'account summary',
      'financial summary',
      'khata dikhao',
      'accounts summary'
    ],
    examples: {
      hi: ['jama kharch dikhao', 'khata dikhao', 'hisab kitab'],
      en: ['show accounts', 'account summary', 'ledger'],
      hinglish: ['jama kharch dikhao', 'accounts summary', 'khata dikhao']
    },
    responses: {
      hi: 'Jama kharch dikhaya ja raha hai',
      en: 'Showing account summary',
      hinglish: 'Account summary dikha raha hun'
    }
  },

  profit_report: {
    intent: 'profit_report',
    action: 'getProfitReport',
    category: PHRASE_CATEGORIES.FINANCE,
    patterns: [
      'profit kitna hai',
      'munafa',
      'profit report',
      'earnings',
      'kitna kamaya',
      'profit loss',
      'munafa nuksan'
    ],
    variations: [
      'profit dikhao',
      'kitni kamai hui',
      'earnings report',
      'profit summary'
    ],
    examples: {
      hi: ['profit kitna hai', 'munafa dikhao', 'kitna kamaya'],
      en: ['show profit', 'profit report', 'earnings'],
      hinglish: ['profit kitna hai', 'munafa dikhao', 'profit report']
    },
    responses: {
      hi: 'Profit report dikhaya ja raha hai',
      en: 'Showing profit report',
      hinglish: 'Profit report dikha raha hun'
    }
  },

  // ========== CUSTOMER MANAGEMENT ==========

  customer_balance: {
    intent: 'customer_balance',
    action: 'getCustomerBalance',
    category: PHRASE_CATEGORIES.CUSTOMER,
    patterns: [
      'customer ka balance',
      'customer balance',
      'kitna baki hai',
      'customer dues',
      'customer ka udhar',
      'customer outstanding'
    ],
    variations: [
      'customer ka baki',
      'customer pending',
      'customer ka lena dena'
    ],
    requiredEntities: ['customer'],
    examples: {
      hi: ['customer ka balance', 'kitna baki hai', 'customer ka udhar'],
      en: ['customer balance', 'customer dues', 'customer outstanding'],
      hinglish: ['customer ka balance', 'customer dues', 'kitna baki hai']
    },
    responses: {
      hi: 'Customer ka balance dikhaya ja raha hai',
      en: 'Showing customer balance',
      hinglish: 'Customer balance dikha raha hun'
    }
  },

  customer_list: {
    intent: 'customer_list',
    action: 'getCustomerList',
    category: PHRASE_CATEGORIES.CUSTOMER,
    patterns: [
      'customer list',
      'all customers',
      'customer dikhao',
      'sabhi customers',
      'customer names',
      'party list'
    ],
    variations: [
      'customers kaun hain',
      'customer directory',
      'party names'
    ],
    examples: {
      hi: ['customer list dikhao', 'sabhi customers', 'party list'],
      en: ['show customer list', 'all customers', 'customer directory'],
      hinglish: ['customer list dikhao', 'all customers', 'party list']
    },
    responses: {
      hi: 'Customer list dikhaya ja raha hai',
      en: 'Showing customer list',
      hinglish: 'Customer list dikha raha hun'
    }
  },

  add_customer: {
    intent: 'add_customer',
    action: 'addCustomer',
    category: PHRASE_CATEGORIES.CUSTOMER,
    patterns: [
      'customer add karo',
      'new customer',
      'customer banao',
      'add party',
      'naya customer',
      'customer create'
    ],
    variations: [
      'customer dalo',
      'new party add',
      'customer register'
    ],
    requiredEntities: ['customer'],
    optionalEntities: ['phone', 'email'],
    examples: {
      hi: ['customer add karo', 'naya customer banao', 'party add karo'],
      en: ['add customer', 'new customer', 'create customer'],
      hinglish: ['customer add karo', 'new customer', 'party add']
    },
    responses: {
      hi: 'Customer add kar raha hun',
      en: 'Adding customer',
      hinglish: 'Customer add kar raha hun'
    }
  },

  // ========== PRODUCT QUERIES ==========

  product_price: {
    intent: 'product_price',
    action: 'getProductPrice',
    category: PHRASE_CATEGORIES.INVENTORY,
    patterns: [
      'price kitna hai',
      'product price',
      'kitne ka hai',
      'rate kya hai',
      'price check',
      'rate dikhao'
    ],
    variations: [
      'price kya hai',
      'kitne mein milta hai',
      'rate check',
      'price batao'
    ],
    requiredEntities: ['product'],
    examples: {
      hi: ['price kitna hai', 'rate kya hai', 'kitne ka hai'],
      en: ['what is the price', 'product price', 'check price'],
      hinglish: ['price kitna hai', 'rate kya hai', 'price check']
    },
    responses: {
      hi: 'Price dikhaya ja raha hai',
      en: 'Showing price',
      hinglish: 'Price dikha raha hun'
    }
  },

  // ========== GST & TAX ==========

  gst_summary: {
    intent: 'gst_summary',
    action: 'getGSTSummary',
    category: PHRASE_CATEGORIES.GST,
    patterns: [
      'gst summary',
      'tax summary',
      'gst kitna hai',
      'tax report',
      'gst return',
      'gst details'
    ],
    variations: [
      'gst dikhao',
      'tax dikhao',
      'gst report',
      'tax details'
    ],
    examples: {
      hi: ['gst summary dikhao', 'gst kitna hai', 'tax report'],
      en: ['show gst summary', 'gst report', 'tax summary'],
      hinglish: ['gst summary dikhao', 'gst kitna hai', 'tax report']
    },
    responses: {
      hi: 'GST summary dikhaya ja raha hai',
      en: 'Showing GST summary',
      hinglish: 'GST summary dikha raha hun'
    }
  },

  // ========== GENERAL QUERIES ==========

  help: {
    intent: 'help',
    action: 'showHelp',
    category: PHRASE_CATEGORIES.GENERAL,
    patterns: [
      'help',
      'madad',
      'kya kar sakte ho',
      'what can you do',
      'commands',
      'kaise use karein'
    ],
    variations: [
      'help me',
      'madad chahiye',
      'guide karo',
      'how to use'
    ],
    examples: {
      hi: ['madad chahiye', 'kya kar sakte ho', 'kaise use karein'],
      en: ['help', 'what can you do', 'how to use'],
      hinglish: ['help chahiye', 'kya kar sakte ho', 'guide karo']
    },
    responses: {
      hi: 'Main aapki madad kar sakta hun. Aap mujhse stock check, bill banane, payment record karne jaise kaam karwa sakte hain.',
      en: 'I can help you with checking stock, creating bills, recording payments, and more.',
      hinglish: 'Main aapki help kar sakta hun. Stock check, bill banane, payment record karne jaise kaam kar sakta hun.'
    }
  }
};

// ============================================================================
// Fuzzy Matching Utilities
// ============================================================================

export class BusinessPhraseMatcher {
  /**
   * Find best matching phrase for input text
   */
  findBestMatch(text: string): { phrase: BusinessPhrase; confidence: number } | null {
    let bestMatch: { phrase: BusinessPhrase; confidence: number } | null = null;

    for (const phrase of Object.values(BUSINESS_PHRASE_DICTIONARY)) {
      const confidence = this.calculateMatchConfidence(text, phrase);
      
      if (confidence > 0.6 && (!bestMatch || confidence > bestMatch.confidence)) {
        bestMatch = { phrase, confidence };
      }
    }

    return bestMatch;
  }

  /**
   * Calculate match confidence for a phrase
   */
  private calculateMatchConfidence(text: string, phrase: BusinessPhrase): number {
    const normalizedText = text.toLowerCase().trim();
    let maxScore = 0;

    // Check exact matches in patterns
    for (const pattern of phrase.patterns) {
      if (normalizedText === pattern.toLowerCase()) {
        return 1.0;
      }
      
      const score = this.fuzzyMatch(normalizedText, pattern.toLowerCase());
      maxScore = Math.max(maxScore, score);
    }

    // Check variations
    for (const variation of phrase.variations) {
      const score = this.fuzzyMatch(normalizedText, variation.toLowerCase());
      maxScore = Math.max(maxScore, score * 0.95); // Slightly lower confidence for variations
    }

    return maxScore;
  }

  /**
   * Fuzzy match two strings
   */
  private fuzzyMatch(str1: string, str2: string): number {
    const words1 = new Set(str1.split(/\s+/));
    const words2 = new Set(str2.split(/\s+/));
    
    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);
    
    return union.size > 0 ? intersection.size / union.size : 0;
  }

  /**
   * Get phrases by category
   */
  getPhrasesByCategory(category: string): BusinessPhrase[] {
    return Object.values(BUSINESS_PHRASE_DICTIONARY)
      .filter(phrase => phrase.category === category);
  }

  /**
   * Get all intents
   */
  getAllIntents(): string[] {
    return Object.values(BUSINESS_PHRASE_DICTIONARY)
      .map(phrase => phrase.intent);
  }

  /**
   * Get phrase by intent
   */
  getPhraseByIntent(intent: string): BusinessPhrase | undefined {
    return Object.values(BUSINESS_PHRASE_DICTIONARY)
      .find(phrase => phrase.intent === intent);
  }
}

// Export singleton instance
export const phraseMatcher = new BusinessPhraseMatcher();
