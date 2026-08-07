// @ts-nocheck
/**
 * Simplified Accounting Service
 * 
 * Provides simplified accounting functionality for non-accountants using plain language
 * terms in Hindi and English. Auto-categorizes expenses and provides easy-to-understand
 * financial summaries.
 * 
 * Requirements: 15.1, 15.2
 */

// Simplified transaction types using everyday language
export interface SimplifiedTransaction {
  id: string;
  type: 'maal_khareed' | 'maal_becha' | 'kiraya' | 'bijli_pani' | 'salary' | 'transport' | 'bank_charges' | 'other';
  amount: number;
  description: string;
  date: Date;
  category: string;
  categoryHindi: string;
  categoryEnglish: string;
}

// Simplified report structure
export interface SimplifiedReport {
  title: string;
  titleHindi: string;
  summary: string;
  summaryHindi: string;
  metrics: SimplifiedMetric[];
  visualData?: any;
}

export interface SimplifiedMetric {
  label: string;
  labelHindi: string;
  value: number;
  formatted: string;
  trend?: 'up' | 'down' | 'stable';
  trendPercentage?: number;
}

// Category configuration
export interface CategoryConfig {
  en: string;
  hi: string;
  icon: string;
  keywords: string[];
  keywordsHindi: string[];
}

// Simplified categories mapping
const SIMPLE_CATEGORIES: Record<string, CategoryConfig> = {
  'maal_khareed': {
    en: 'Purchases',
    hi: 'माल खरीद',
    icon: 'shopping-cart',
    keywords: ['purchase', 'buy', 'bought', 'supplier', 'stock', 'inventory', 'goods'],
    keywordsHindi: ['खरीद', 'माल', 'सप्लायर', 'स्टॉक']
  },
  'maal_becha': {
    en: 'Sales',
    hi: 'माल बेचा',
    icon: 'trending-up',
    keywords: ['sale', 'sold', 'revenue', 'customer', 'invoice', 'bill'],
    keywordsHindi: ['बिक्री', 'बेचा', 'ग्राहक', 'बिल']
  },
  'kiraya': {
    en: 'Rent',
    hi: 'किराया',
    icon: 'home',
    keywords: ['rent', 'lease', 'rental', 'premises', 'shop', 'office'],
    keywordsHindi: ['किराया', 'दुकान', 'ऑफिस']
  },
  'bijli_pani': {
    en: 'Utilities',
    hi: 'बिजली-पानी',
    icon: 'zap',
    keywords: ['electricity', 'water', 'utility', 'power', 'bill', 'gas'],
    keywordsHindi: ['बिजली', 'पानी', 'गैस']
  },
  'salary': {
    en: 'Salaries',
    hi: 'वेतन',
    icon: 'users',
    keywords: ['salary', 'wage', 'payroll', 'employee', 'staff', 'payment'],
    keywordsHindi: ['वेतन', 'तनख्वाह', 'कर्मचारी']
  },
  'transport': {
    en: 'Transportation',
    hi: 'ट्रांसपोर्ट',
    icon: 'truck',
    keywords: ['transport', 'delivery', 'freight', 'shipping', 'vehicle', 'fuel', 'petrol', 'diesel'],
    keywordsHindi: ['ट्रांसपोर्ट', 'डिलीवरी', 'पेट्रोल', 'डीजल']
  },
  'bank_charges': {
    en: 'Bank Charges',
    hi: 'बैंक चार्ज',
    icon: 'credit-card',
    keywords: ['bank', 'charge', 'fee', 'interest', 'loan', 'credit'],
    keywordsHindi: ['बैंक', 'चार्ज', 'ब्याज']
  },
  'other': {
    en: 'Other Expenses',
    hi: 'अन्य खर्च',
    icon: 'more-horizontal',
    keywords: ['other', 'miscellaneous', 'misc', 'expense'],
    keywordsHindi: ['अन्य', 'खर्च']
  }
};

// Plain language terms
const PLAIN_LANGUAGE = {
  profit: { hi: 'आपका मुनाफा', en: 'Your profit' },
  loss: { hi: 'आपका नुकसान', en: 'Your loss' },
  due: { hi: 'बाकी', en: 'Outstanding' },
  paid: { hi: 'चुकाया', en: 'Paid' },
  revenue: { hi: 'कुल बिक्री', en: 'Total sales' },
  expenses: { hi: 'कुल खर्च', en: 'Total expenses' },
  balance: { hi: 'बैलेंस', en: 'Balance' },
  cash: { hi: 'नकद', en: 'Cash' },
  credit: { hi: 'उधार', en: 'Credit' }
};

/**
 * Simplified Accounting Service
 * Provides accounting functionality in plain language for non-accountants
 */
export class SimplifiedAccounting {
  private categoryMapping: Map<string, string>;

  constructor() {
    this.categoryMapping = new Map();
    this.initializeCategoryMapping();
  }

  /**
   * Initialize category mapping for quick lookups
   */
  private initializeCategoryMapping(): void {
    for (const [key, config] of Object.entries(SIMPLE_CATEGORIES)) {
      // Map English keywords
      config.keywords.forEach(keyword => {
        this.categoryMapping.set(keyword.toLowerCase(), key);
      });
      // Map Hindi keywords
      config.keywordsHindi.forEach(keyword => {
        this.categoryMapping.set(keyword.toLowerCase(), key);
      });
    }
  }

  /**
   * Auto-categorize an expense based on description
   * Requirement 15.2: Auto-categorize expenses
   */
  async categorizeExpense(description: string): Promise<string> {
    try {
      const descLower = description.toLowerCase();
      
      // Check for keyword matches
      for (const [keyword, category] of Array.from(this.categoryMapping.entries())) {
        if (descLower.includes(keyword)) {
          return category;
        }
      }

      // Default to 'other' if no match found
      return 'other';
    } catch (error) {
      console.error('Error categorizing expense:', error);
      return 'other';
    }
  }

  /**
   * Get category details
   */
  getCategoryDetails(categoryKey: string): CategoryConfig | null {
    return SIMPLE_CATEGORIES[categoryKey] || null;
  }

  /**
   * Get all available categories
   */
  getAllCategories(): Record<string, CategoryConfig> {
    return SIMPLE_CATEGORIES;
  }

  /**
   * Generate a simple financial summary in plain language
   * Requirement 15.1: Use plain language terms
   */
  async generateSimpleSummary(
    period: string,
    language: 'hi' | 'en',
    data: {
      revenue: number;
      expenses: number;
      profit: number;
      cashBalance: number;
      outstandingReceivables: number;
      outstandingPayables: number;
    }
  ): Promise<SimplifiedReport> {
    try {
      const isProfit = data.profit >= 0;
      
      // Generate summary text
      const summaryEn = isProfit
        ? `Your profit this ${period} is ₹${this.formatCurrency(data.profit)}. You earned ₹${this.formatCurrency(data.revenue)} and spent ₹${this.formatCurrency(data.expenses)}.`
        : `Your loss this ${period} is ₹${this.formatCurrency(Math.abs(data.profit))}. You earned ₹${this.formatCurrency(data.revenue)} but spent ₹${this.formatCurrency(data.expenses)}.`;

      const summaryHi = isProfit
        ? `इस ${this.translatePeriod(period, 'hi')} आपका मुनाफा ₹${this.formatCurrency(data.profit)} है। आपने ₹${this.formatCurrency(data.revenue)} कमाए और ₹${this.formatCurrency(data.expenses)} खर्च किए।`
        : `इस ${this.translatePeriod(period, 'hi')} आपका नुकसान ₹${this.formatCurrency(Math.abs(data.profit))} है। आपने ₹${this.formatCurrency(data.revenue)} कमाए लेकिन ₹${this.formatCurrency(data.expenses)} खर्च किए।`;

      const metrics: SimplifiedMetric[] = [
        {
          label: PLAIN_LANGUAGE.revenue.en,
          labelHindi: PLAIN_LANGUAGE.revenue.hi,
          value: data.revenue,
          formatted: `₹${this.formatCurrency(data.revenue)}`
        },
        {
          label: PLAIN_LANGUAGE.expenses.en,
          labelHindi: PLAIN_LANGUAGE.expenses.hi,
          value: data.expenses,
          formatted: `₹${this.formatCurrency(data.expenses)}`
        },
        {
          label: isProfit ? PLAIN_LANGUAGE.profit.en : 'Loss',
          labelHindi: isProfit ? PLAIN_LANGUAGE.profit.hi : 'नुकसान',
          value: data.profit,
          formatted: `₹${this.formatCurrency(Math.abs(data.profit))}`
        },
        {
          label: PLAIN_LANGUAGE.cash.en,
          labelHindi: PLAIN_LANGUAGE.cash.hi,
          value: data.cashBalance,
          formatted: `₹${this.formatCurrency(data.cashBalance)}`
        },
        {
          label: 'Money to Receive',
          labelHindi: 'मिलने वाला पैसा',
          value: data.outstandingReceivables,
          formatted: `₹${this.formatCurrency(data.outstandingReceivables)}`
        },
        {
          label: 'Money to Pay',
          labelHindi: 'देने वाला पैसा',
          value: data.outstandingPayables,
          formatted: `₹${this.formatCurrency(data.outstandingPayables)}`
        }
      ];

      return {
        title: `Business Summary - ${period}`,
        titleHindi: `व्यापार सारांश - ${this.translatePeriod(period, 'hi')}`,
        summary: summaryEn,
        summaryHindi: summaryHi,
        metrics
      };
    } catch (error) {
      console.error('Error generating simple summary:', error);
      throw error;
    }
  }

  /**
   * Calculate and explain profit margin in simple terms
   */
  async calculateProfitMargin(
    revenue: number,
    cost: number,
    language: 'hi' | 'en'
  ): Promise<{ margin: number; explanation: string }> {
    try {
      const profit = revenue - cost;
      const margin = revenue > 0 ? (profit / revenue) * 100 : 0;

      const explanationEn = margin > 0
        ? `For every ₹100 you sell, you keep ₹${margin.toFixed(2)} as profit after paying all costs.`
        : `You are selling at a loss. For every ₹100 you sell, you lose ₹${Math.abs(margin).toFixed(2)}.`;

      const explanationHi = margin > 0
        ? `हर ₹100 की बिक्री पर, सभी खर्च निकालने के बाद आपको ₹${margin.toFixed(2)} मुनाफा मिलता है।`
        : `आप घाटे में बेच रहे हैं। हर ₹100 की बिक्री पर आपको ₹${Math.abs(margin).toFixed(2)} का नुकसान हो रहा है।`;

      return {
        margin,
        explanation: language === 'hi' ? explanationHi : explanationEn
      };
    } catch (error) {
      console.error('Error calculating profit margin:', error);
      throw error;
    }
  }

  /**
   * Explain break-even point in simple terms
   */
  async explainBreakEven(
    fixedCosts: number,
    variableCostPerUnit: number,
    pricePerUnit: number,
    language: 'hi' | 'en'
  ): Promise<string> {
    try {
      const contributionMargin = pricePerUnit - variableCostPerUnit;
      
      if (contributionMargin <= 0) {
        return language === 'hi'
          ? 'आपकी बिक्री कीमत बहुत कम है। आप हर यूनिट पर घाटा कर रहे हैं।'
          : 'Your selling price is too low. You are losing money on every unit sold.';
      }

      const breakEvenUnits = Math.ceil(fixedCosts / contributionMargin);
      const breakEvenRevenue = breakEvenUnits * pricePerUnit;

      const explanationEn = `You need to sell ${breakEvenUnits} units (worth ₹${this.formatCurrency(breakEvenRevenue)}) to cover all your costs. After that, every sale is pure profit.`;
      
      const explanationHi = `आपको अपने सभी खर्च निकालने के लिए ${breakEvenUnits} यूनिट (₹${this.formatCurrency(breakEvenRevenue)} की बिक्री) बेचनी होगी। उसके बाद हर बिक्री शुद्ध मुनाफा है।`;

      return language === 'hi' ? explanationHi : explanationEn;
    } catch (error) {
      console.error('Error explaining break-even:', error);
      throw error;
    }
  }

  /**
   * Translate accounting term to plain language
   */
  translateAccountingTerm(term: string, language: 'hi' | 'en'): string {
    const termLower = term.toLowerCase();
    
    // Check if term exists in plain language mapping
    for (const [key, translations] of Object.entries(PLAIN_LANGUAGE)) {
      if (key === termLower) {
        return translations[language];
      }
    }

    // Return original term if no translation found
    return term;
  }

  /**
   * Format currency in Indian format
   */
  private formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0
    }).format(amount);
  }

  /**
   * Translate period to Hindi
   */
  private translatePeriod(period: string, language: 'hi' | 'en'): string {
    if (language === 'en') return period;

    const periodMap: Record<string, string> = {
      'month': 'महीने',
      'week': 'हफ्ते',
      'day': 'दिन',
      'year': 'साल',
      'quarter': 'तिमाही'
    };

    return periodMap[period.toLowerCase()] || period;
  }

  /**
   * Get expense breakdown by category
   */
  async getExpenseBreakdown(
    transactions: SimplifiedTransaction[],
    language: 'hi' | 'en'
  ): Promise<{ category: string; categoryLabel: string; amount: number; percentage: number }[]> {
    try {
      const categoryTotals = new Map<string, number>();
      let totalExpenses = 0;

      // Calculate totals per category
      transactions.forEach(transaction => {
        if (transaction.type !== 'maal_becha') { // Exclude sales
          const current = categoryTotals.get(transaction.type) || 0;
          categoryTotals.set(transaction.type, current + transaction.amount);
          totalExpenses += transaction.amount;
        }
      });

      // Convert to array with percentages
      const breakdown = Array.from(categoryTotals.entries()).map(([category, amount]) => {
        const config = SIMPLE_CATEGORIES[category];
        return {
          category,
          categoryLabel: language === 'hi' ? config.hi : config.en,
          amount,
          percentage: totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0
        };
      });

      // Sort by amount descending
      breakdown.sort((a, b) => b.amount - a.amount);

      return breakdown;
    } catch (error) {
      console.error('Error getting expense breakdown:', error);
      throw error;
    }
  }

  /**
   * Generate simple cash flow statement
   */
  async generateCashFlowStatement(
    openingBalance: number,
    cashIn: number,
    cashOut: number,
    language: 'hi' | 'en'
  ): Promise<SimplifiedReport> {
    try {
      const closingBalance = openingBalance + cashIn - cashOut;
      const netCashFlow = cashIn - cashOut;

      const summaryEn = netCashFlow >= 0
        ? `You started with ₹${this.formatCurrency(openingBalance)}, received ₹${this.formatCurrency(cashIn)}, and paid ₹${this.formatCurrency(cashOut)}. You now have ₹${this.formatCurrency(closingBalance)} in cash.`
        : `You started with ₹${this.formatCurrency(openingBalance)}, received ₹${this.formatCurrency(cashIn)}, but paid ₹${this.formatCurrency(cashOut)}. You now have ₹${this.formatCurrency(closingBalance)} in cash.`;

      const summaryHi = netCashFlow >= 0
        ? `आपके पास शुरू में ₹${this.formatCurrency(openingBalance)} थे, ₹${this.formatCurrency(cashIn)} मिले, और ₹${this.formatCurrency(cashOut)} दिए। अब आपके पास ₹${this.formatCurrency(closingBalance)} नकद हैं।`
        : `आपके पास शुरू में ₹${this.formatCurrency(openingBalance)} थे, ₹${this.formatCurrency(cashIn)} मिले, लेकिन ₹${this.formatCurrency(cashOut)} दिए। अब आपके पास ₹${this.formatCurrency(closingBalance)} नकद हैं।`;

      const metrics: SimplifiedMetric[] = [
        {
          label: 'Opening Cash',
          labelHindi: 'शुरुआती नकद',
          value: openingBalance,
          formatted: `₹${this.formatCurrency(openingBalance)}`
        },
        {
          label: 'Cash Received',
          labelHindi: 'नकद मिला',
          value: cashIn,
          formatted: `₹${this.formatCurrency(cashIn)}`,
          trend: 'up'
        },
        {
          label: 'Cash Paid',
          labelHindi: 'नकद दिया',
          value: cashOut,
          formatted: `₹${this.formatCurrency(cashOut)}`,
          trend: 'down'
        },
        {
          label: 'Closing Cash',
          labelHindi: 'अंतिम नकद',
          value: closingBalance,
          formatted: `₹${this.formatCurrency(closingBalance)}`
        }
      ];

      return {
        title: 'Cash Flow Statement',
        titleHindi: 'नकद प्रवाह विवरण',
        summary: summaryEn,
        summaryHindi: summaryHi,
        metrics
      };
    } catch (error) {
      console.error('Error generating cash flow statement:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const simplifiedAccounting = new SimplifiedAccounting();
