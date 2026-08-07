// @ts-nocheck
/**
 * Financial Glossary Service
 * 
 * Provides simple explanations of accounting and financial terms
 * with examples from user's business context.
 * 
 * Requirement 15.5
 */

export interface FinancialTerm {
  term: string;
  termHindi: string;
  simpleExplanation: string;
  simpleExplanationHindi: string;
  detailedExplanation: string;
  detailedExplanationHindi: string;
  example: string;
  exampleHindi: string;
  relatedTerms: string[];
  category: 'basic' | 'intermediate' | 'advanced';
}

export interface ContextualExample {
  term: string;
  businessContext: {
    revenue?: number;
    expenses?: number;
    assets?: number;
    liabilities?: number;
    inventory?: number;
  };
  example: string;
  exampleHindi: string;
}

/**
 * Financial Glossary Service
 * Explains accounting terms in simple language with business examples
 */
export class FinancialGlossary {
  private glossary: Map<string, FinancialTerm>;

  constructor() {
    this.glossary = new Map();
    this.initializeGlossary();
  }

  /**
   * Initialize the glossary with common financial terms
   */
  private initializeGlossary(): void {
    const terms: FinancialTerm[] = [
      {
        term: 'Profit',
        termHindi: 'मुनाफा / लाभ',
        simpleExplanation: 'Money you keep after paying all costs',
        simpleExplanationHindi: 'सभी खर्च निकालने के बाद जो पैसा बचता है',
        detailedExplanation: 'Profit is what remains when you subtract all your business expenses from your total sales. If you sell goods for ₹100 and it cost you ₹70 to buy and sell them, your profit is ₹30.',
        detailedExplanationHindi: 'मुनाफा वह है जो आपकी कुल बिक्री से सभी खर्च निकालने के बाद बचता है। अगर आप ₹100 का माल बेचते हैं और उसे खरीदने और बेचने में ₹70 खर्च होते हैं, तो आपका मुनाफा ₹30 है।',
        example: 'You sold items for ₹10,000. Your costs were ₹7,000. Your profit is ₹3,000.',
        exampleHindi: 'आपने ₹10,000 का माल बेचा। आपका खर्च ₹7,000 था। आपका मुनाफा ₹3,000 है।',
        relatedTerms: ['Revenue', 'Expenses', 'Profit Margin'],
        category: 'basic'
      },
      {
        term: 'Revenue',
        termHindi: 'आय / बिक्री',
        simpleExplanation: 'Total money you earn from selling',
        simpleExplanationHindi: 'बेचने से मिलने वाला कुल पैसा',
        detailedExplanation: 'Revenue is the total amount of money you receive from selling your products or services, before deducting any costs. It\'s also called "sales" or "turnover".',
        detailedExplanationHindi: 'आय वह कुल रकम है जो आपको अपने उत्पाद या सेवाएं बेचने से मिलती है, किसी भी खर्च को निकालने से पहले। इसे "बिक्री" या "टर्नओवर" भी कहते हैं।',
        example: 'If you sold 100 items at ₹50 each, your revenue is ₹5,000.',
        exampleHindi: 'अगर आपने 100 चीजें ₹50 में बेचीं, तो आपकी आय ₹5,000 है।',
        relatedTerms: ['Sales', 'Turnover', 'Income'],
        category: 'basic'
      },
      {
        term: 'Expenses',
        termHindi: 'खर्च / व्यय',
        simpleExplanation: 'Money you spend to run your business',
        simpleExplanationHindi: 'व्यापार चलाने में खर्च होने वाला पैसा',
        detailedExplanation: 'Expenses are all the costs you incur to run your business - buying stock, paying rent, electricity, salaries, transportation, etc.',
        detailedExplanationHindi: 'खर्च वे सभी लागतें हैं जो आपको अपना व्यापार चलाने में होती हैं - माल खरीदना, किराया, बिजली, वेतन, ट्रांसपोर्ट आदि।',
        example: 'Rent ₹5,000 + Electricity ₹1,000 + Stock ₹20,000 = Total expenses ₹26,000',
        exampleHindi: 'किराया ₹5,000 + बिजली ₹1,000 + माल ₹20,000 = कुल खर्च ₹26,000',
        relatedTerms: ['Costs', 'Overheads', 'Operating Expenses'],
        category: 'basic'
      },
      {
        term: 'Profit Margin',
        termHindi: 'मुनाफे का प्रतिशत',
        simpleExplanation: 'How much profit you make on each ₹100 of sales',
        simpleExplanationHindi: 'हर ₹100 की बिक्री पर कितना मुनाफा',
        detailedExplanation: 'Profit margin shows what percentage of your sales is profit. If you sell for ₹100 and make ₹20 profit, your profit margin is 20%.',
        detailedExplanationHindi: 'मुनाफे का प्रतिशत बताता है कि आपकी बिक्री का कितना प्रतिशत मुनाफा है। अगर आप ₹100 में बेचते हैं और ₹20 मुनाफा कमाते हैं, तो आपका मुनाफा प्रतिशत 20% है।',
        example: 'Sales ₹50,000, Profit ₹10,000. Profit Margin = (10,000/50,000) × 100 = 20%',
        exampleHindi: 'बिक्री ₹50,000, मुनाफा ₹10,000। मुनाफा प्रतिशत = (10,000/50,000) × 100 = 20%',
        relatedTerms: ['Gross Margin', 'Net Margin'],
        category: 'intermediate'
      },
      {
        term: 'Assets',
        termHindi: 'संपत्ति / एसेट',
        simpleExplanation: 'Things your business owns that have value',
        simpleExplanationHindi: 'आपके व्यापार की कीमती चीजें',
        detailedExplanation: 'Assets are everything your business owns - cash, stock, equipment, money customers owe you, etc. These are valuable things that can be converted to money.',
        detailedExplanationHindi: 'संपत्ति वह सब कुछ है जो आपके व्यापार के पास है - नकद, स्टॉक, उपकरण, ग्राहकों से मिलने वाला पैसा आदि। ये कीमती चीजें हैं जिन्हें पैसे में बदला जा सकता है।',
        example: 'Cash ₹10,000 + Stock ₹50,000 + Customers owe ₹20,000 = Total assets ₹80,000',
        exampleHindi: 'नकद ₹10,000 + स्टॉक ₹50,000 + ग्राहक देने वाले ₹20,000 = कुल संपत्ति ₹80,000',
        relatedTerms: ['Current Assets', 'Fixed Assets', 'Inventory'],
        category: 'intermediate'
      },
      {
        term: 'Liabilities',
        termHindi: 'देनदारी / कर्ज',
        simpleExplanation: 'Money you owe to others',
        simpleExplanationHindi: 'आप पर दूसरों का कर्ज',
        detailedExplanation: 'Liabilities are amounts you need to pay to others - suppliers, bank loans, pending bills, etc. These are your business debts.',
        detailedExplanationHindi: 'देनदारी वे रकमें हैं जो आपको दूसरों को देनी हैं - सप्लायर, बैंक लोन, बाकी बिल आदि। ये आपके व्यापार के कर्ज हैं।',
        example: 'Supplier dues ₹30,000 + Bank loan ₹50,000 = Total liabilities ₹80,000',
        exampleHindi: 'सप्लायर को देना ₹30,000 + बैंक लोन ₹50,000 = कुल देनदारी ₹80,000',
        relatedTerms: ['Payables', 'Debt', 'Loan'],
        category: 'intermediate'
      },
      {
        term: 'Cash Flow',
        termHindi: 'नकद प्रवाह',
        simpleExplanation: 'Money coming in and going out',
        simpleExplanationHindi: 'पैसा आना और जाना',
        detailedExplanation: 'Cash flow tracks actual money movement - cash you receive and cash you pay out. Positive cash flow means more money coming in than going out.',
        detailedExplanationHindi: 'नकद प्रवाह असली पैसे की आवाजाही को ट्रैक करता है - आपको मिलने वाला नकद और आपके द्वारा दिया जाने वाला नकद। पॉजिटिव कैश फ्लो का मतलब है जितना जा रहा है उससे ज्यादा आ रहा है।',
        example: 'Received ₹40,000, Paid ₹30,000. Cash flow = +₹10,000 (positive)',
        exampleHindi: 'मिला ₹40,000, दिया ₹30,000। कैश फ्लो = +₹10,000 (पॉजिटिव)',
        relatedTerms: ['Cash In', 'Cash Out', 'Working Capital'],
        category: 'intermediate'
      },
      {
        term: 'Break-even',
        termHindi: 'ब्रेक-ईवन / बराबरी',
        simpleExplanation: 'Point where you don\'t make profit or loss',
        simpleExplanationHindi: 'वह बिंदु जहां न मुनाफा है न नुकसान',
        detailedExplanation: 'Break-even is when your total sales exactly equal your total costs. You\'re not making profit, but not losing money either. Sales above this point give you profit.',
        detailedExplanationHindi: 'ब्रेक-ईवन वह है जब आपकी कुल बिक्री आपके कुल खर्च के बराबर हो। आपको न मुनाफा हो रहा है, न नुकसान। इस बिंदु से ऊपर की बिक्री मुनाफा देती है।',
        example: 'Fixed costs ₹10,000. You earn ₹50 profit per item. Break-even = 200 items (₹10,000 ÷ ₹50)',
        exampleHindi: 'फिक्स्ड खर्च ₹10,000। हर चीज पर ₹50 मुनाफा। ब्रेक-ईवन = 200 चीजें (₹10,000 ÷ ₹50)',
        relatedTerms: ['Fixed Costs', 'Variable Costs', 'Contribution Margin'],
        category: 'advanced'
      },
      {
        term: 'Working Capital',
        termHindi: 'कार्यशील पूंजी',
        simpleExplanation: 'Money available to run daily business',
        simpleExplanationHindi: 'रोज का व्यापार चलाने के लिए उपलब्ध पैसा',
        detailedExplanation: 'Working capital is the money you have available for day-to-day operations. It\'s calculated as Current Assets minus Current Liabilities.',
        detailedExplanationHindi: 'कार्यशील पूंजी वह पैसा है जो आपके पास रोज के काम के लिए उपलब्ध है। यह चालू संपत्ति माइनस चालू देनदारी से निकाला जाता है।',
        example: 'Current assets ₹1,00,000 - Current liabilities ₹60,000 = Working capital ₹40,000',
        exampleHindi: 'चालू संपत्ति ₹1,00,000 - चालू देनदारी ₹60,000 = कार्यशील पूंजी ₹40,000',
        relatedTerms: ['Current Assets', 'Current Liabilities', 'Liquidity'],
        category: 'advanced'
      },
      {
        term: 'Inventory',
        termHindi: 'स्टॉक / इन्वेंटरी',
        simpleExplanation: 'Goods you have for selling',
        simpleExplanationHindi: 'बेचने के लिए रखा माल',
        detailedExplanation: 'Inventory is all the stock you have - finished goods ready to sell, raw materials, or work in progress. It\'s money tied up in goods.',
        detailedExplanationHindi: 'इन्वेंटरी वह सारा स्टॉक है जो आपके पास है - बेचने के लिए तैयार माल, कच्चा माल, या बनने वाला माल। यह माल में फंसा पैसा है।',
        example: 'You have 500 items worth ₹100 each. Your inventory value is ₹50,000.',
        exampleHindi: 'आपके पास 500 चीजें हैं जिनकी कीमत ₹100 है। आपकी इन्वेंटरी की कीमत ₹50,000 है।',
        relatedTerms: ['Stock', 'Goods', 'Inventory Turnover'],
        category: 'basic'
      },
      {
        term: 'Receivables',
        termHindi: 'प्राप्य / मिलने वाला',
        simpleExplanation: 'Money customers owe you',
        simpleExplanationHindi: 'ग्राहक आपको देने वाले हैं',
        detailedExplanation: 'Receivables (or Debtors) are amounts customers owe you for goods sold on credit. This is money you will receive in the future.',
        detailedExplanationHindi: 'प्राप्य (या देनदार) वे रकमें हैं जो ग्राहक आपको उधार पर बेचे गए माल के लिए देने वाले हैं। यह पैसा आपको भविष्य में मिलेगा।',
        example: 'You sold goods worth ₹20,000 on credit. Your receivables are ₹20,000.',
        exampleHindi: 'आपने ₹20,000 का माल उधार पर बेचा। आपका प्राप्य ₹20,000 है।',
        relatedTerms: ['Debtors', 'Accounts Receivable', 'Credit Sales'],
        category: 'intermediate'
      },
      {
        term: 'Payables',
        termHindi: 'देय / देने वाला',
        simpleExplanation: 'Money you owe to suppliers',
        simpleExplanationHindi: 'आप सप्लायर को देने वाले हैं',
        detailedExplanation: 'Payables (or Creditors) are amounts you owe to suppliers for goods purchased on credit. This is money you need to pay in the future.',
        detailedExplanationHindi: 'देय (या लेनदार) वे रकमें हैं जो आप सप्लायर को उधार पर खरीदे गए माल के लिए देने वाले हैं। यह पैसा आपको भविष्य में देना है।',
        example: 'You bought goods worth ₹30,000 on credit. Your payables are ₹30,000.',
        exampleHindi: 'आपने ₹30,000 का माल उधार पर खरीदा। आपका देय ₹30,000 है।',
        relatedTerms: ['Creditors', 'Accounts Payable', 'Credit Purchases'],
        category: 'intermediate'
      },
      {
        term: 'GST',
        termHindi: 'जीएसटी',
        simpleExplanation: 'Tax you collect and pay to government',
        simpleExplanationHindi: 'टैक्स जो आप लेते हैं और सरकार को देते हैं',
        detailedExplanation: 'GST (Goods and Services Tax) is a tax on sales. You collect it from customers and pay it to the government. You can also claim back GST you paid on purchases.',
        detailedExplanationHindi: 'जीएसटी (माल और सेवा कर) बिक्री पर लगने वाला टैक्स है। आप इसे ग्राहकों से लेते हैं और सरकार को देते हैं। आप खरीद पर दिया गया जीएसटी भी वापस ले सकते हैं।',
        example: 'You sell for ₹100 + 18% GST = ₹118. You collect ₹18 GST and pay it to government.',
        exampleHindi: 'आप ₹100 + 18% जीएसटी = ₹118 में बेचते हैं। आप ₹18 जीएसटी लेते हैं और सरकार को देते हैं।',
        relatedTerms: ['CGST', 'SGST', 'IGST', 'Input Tax Credit'],
        category: 'basic'
      }
    ];

    terms.forEach(term => {
      this.glossary.set(term.term.toLowerCase(), term);
    });
  }

  /**
   * Get explanation for a financial term
   */
  getTermExplanation(term: string, language: 'hi' | 'en' = 'en'): FinancialTerm | null {
    const termData = this.glossary.get(term.toLowerCase());
    return termData || null;
  }

  /**
   * Search for terms
   */
  searchTerms(query: string): FinancialTerm[] {
    const queryLower = query.toLowerCase();
    const results: FinancialTerm[] = [];

    this.glossary.forEach(term => {
      if (
        term.term.toLowerCase().includes(queryLower) ||
        term.termHindi.includes(query) ||
        term.simpleExplanation.toLowerCase().includes(queryLower) ||
        term.simpleExplanationHindi.includes(query)
      ) {
        results.push(term);
      }
    });

    return results;
  }

  /**
   * Get all terms by category
   */
  getTermsByCategory(category: 'basic' | 'intermediate' | 'advanced'): FinancialTerm[] {
    const results: FinancialTerm[] = [];
    this.glossary.forEach(term => {
      if (term.category === category) {
        results.push(term);
      }
    });
    return results;
  }

  /**
   * Get contextual example using user's business data
   */
  generateContextualExample(term: string, businessContext: any, language: 'hi' | 'en' = 'en'): string {
    const termData = this.glossary.get(term.toLowerCase());
    if (!termData) return '';

    // Generate examples based on actual business data
    switch (term.toLowerCase()) {
      case 'profit':
        if (businessContext.revenue && businessContext.expenses) {
          const profit = businessContext.revenue - businessContext.expenses;
          return language === 'hi'
            ? `आपके व्यापार में: बिक्री ₹${this.formatCurrency(businessContext.revenue)}, खर्च ₹${this.formatCurrency(businessContext.expenses)}, इसलिए मुनाफा ₹${this.formatCurrency(profit)} है।`
            : `In your business: Sales ₹${this.formatCurrency(businessContext.revenue)}, Expenses ₹${this.formatCurrency(businessContext.expenses)}, so Profit is ₹${this.formatCurrency(profit)}.`;
        }
        break;

      case 'profit margin':
        if (businessContext.revenue && businessContext.profit) {
          const margin = (businessContext.profit / businessContext.revenue) * 100;
          return language === 'hi'
            ? `आपके व्यापार में: हर ₹100 की बिक्री पर आपको ₹${margin.toFixed(2)} मुनाफा मिलता है।`
            : `In your business: For every ₹100 of sales, you make ₹${margin.toFixed(2)} profit.`;
        }
        break;

      case 'working capital':
        if (businessContext.assets && businessContext.liabilities) {
          const wc = businessContext.assets - businessContext.liabilities;
          return language === 'hi'
            ? `आपके व्यापार में: आपके पास रोज के काम के लिए ₹${this.formatCurrency(wc)} उपलब्ध हैं।`
            : `In your business: You have ₹${this.formatCurrency(wc)} available for daily operations.`;
        }
        break;
    }

    // Return default example if no context available
    return language === 'hi' ? termData.exampleHindi : termData.example;
  }

  /**
   * Get all terms
   */
  getAllTerms(): FinancialTerm[] {
    return Array.from(this.glossary.values());
  }

  /**
   * Format currency
   */
  private formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0
    }).format(amount);
  }
}

// Export singleton instance
export const financialGlossary = new FinancialGlossary();
