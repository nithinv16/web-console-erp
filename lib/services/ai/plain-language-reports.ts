// @ts-nocheck
/**
 * Plain Language Reports Service
 * 
 * Generates financial reports in simple, easy-to-understand language
 * avoiding accounting jargon. Includes visual explanations.
 * 
 * Requirements: 15.3, 15.4
 */

import { SimplifiedAccounting, SimplifiedReport, SimplifiedMetric } from './simplified-accounting';

export interface VisualReport {
  title: string;
  titleHindi: string;
  summary: string;
  summaryHindi: string;
  sections: ReportSection[];
  charts: ChartData[];
  insights: string[];
  insightsHindi: string[];
}

export interface ReportSection {
  heading: string;
  headingHindi: string;
  content: string;
  contentHindi: string;
  metrics?: SimplifiedMetric[];
  icon?: string;
}

export interface ChartData {
  type: 'bar' | 'pie' | 'line' | 'donut';
  title: string;
  titleHindi: string;
  data: any[];
  labels: string[];
  labelsHindi: string[];
}

export interface ProfitLossData {
  revenue: number;
  expenses: number;
  profit: number;
  revenueByCategory: { category: string; amount: number }[];
  expensesByCategory: { category: string; amount: number }[];
}

export interface BalanceSheetData {
  assets: number;
  liabilities: number;
  equity: number;
  cash: number;
  inventory: number;
  receivables: number;
  payables: number;
}

/**
 * Plain Language Reports Service
 * Generates reports in simple Hindi/English avoiding jargon
 */
export class PlainLanguageReports {
  private simplifiedAccounting: SimplifiedAccounting;

  constructor() {
    this.simplifiedAccounting = new SimplifiedAccounting();
  }

  /**
   * Generate Profit & Loss report in plain language
   * Requirement 15.3: Generate summaries in simple terms
   */
  async generateProfitLossReport(
    data: ProfitLossData,
    period: string,
    language: 'hi' | 'en'
  ): Promise<VisualReport> {
    const isProfit = data.profit >= 0;
    const profitPercentage = data.revenue > 0 ? (data.profit / data.revenue) * 100 : 0;

    // Main summary
    const summaryEn = isProfit
      ? `Good news! You made a profit of ₹${this.formatCurrency(data.profit)} this ${period}. That's ${profitPercentage.toFixed(1)}% of your sales. You earned ₹${this.formatCurrency(data.revenue)} and spent ₹${this.formatCurrency(data.expenses)}.`
      : `You had a loss of ₹${this.formatCurrency(Math.abs(data.profit))} this ${period}. You earned ₹${this.formatCurrency(data.revenue)} but spent ₹${this.formatCurrency(data.expenses)}. Let's look at where you can reduce costs.`;

    const summaryHi = isProfit
      ? `अच्छी खबर! इस ${this.translatePeriod(period)} आपको ₹${this.formatCurrency(data.profit)} का मुनाफा हुआ। यह आपकी बिक्री का ${profitPercentage.toFixed(1)}% है। आपने ₹${this.formatCurrency(data.revenue)} कमाए और ₹${this.formatCurrency(data.expenses)} खर्च किए।`
      : `इस ${this.translatePeriod(period)} आपको ₹${this.formatCurrency(Math.abs(data.profit))} का नुकसान हुआ। आपने ₹${this.formatCurrency(data.revenue)} कमाए लेकिन ₹${this.formatCurrency(data.expenses)} खर्च किए। देखते हैं कहाँ खर्च कम कर सकते हैं।`;

    // Sections
    const sections: ReportSection[] = [
      {
        heading: 'What You Earned',
        headingHindi: 'आपने क्या कमाया',
        content: `You sold goods worth ₹${this.formatCurrency(data.revenue)} this ${period}.`,
        contentHindi: `इस ${this.translatePeriod(period)} आपने ₹${this.formatCurrency(data.revenue)} का माल बेचा।`,
        icon: 'trending-up',
        metrics: [
          {
            label: 'Total Sales',
            labelHindi: 'कुल बिक्री',
            value: data.revenue,
            formatted: `₹${this.formatCurrency(data.revenue)}`
          }
        ]
      },
      {
        heading: 'What You Spent',
        headingHindi: 'आपने क्या खर्च किया',
        content: `Your total expenses were ₹${this.formatCurrency(data.expenses)} this ${period}.`,
        contentHindi: `इस ${this.translatePeriod(period)} आपका कुल खर्च ₹${this.formatCurrency(data.expenses)} था।`,
        icon: 'trending-down',
        metrics: [
          {
            label: 'Total Expenses',
            labelHindi: 'कुल खर्च',
            value: data.expenses,
            formatted: `₹${this.formatCurrency(data.expenses)}`
          }
        ]
      },
      {
        heading: isProfit ? 'Your Profit' : 'Your Loss',
        headingHindi: isProfit ? 'आपका मुनाफा' : 'आपका नुकसान',
        content: isProfit
          ? `After paying all expenses, you kept ₹${this.formatCurrency(data.profit)} as profit.`
          : `After paying all expenses, you had a loss of ₹${this.formatCurrency(Math.abs(data.profit))}.`,
        contentHindi: isProfit
          ? `सभी खर्च निकालने के बाद, आपको ₹${this.formatCurrency(data.profit)} मुनाफा मिला।`
          : `सभी खर्च निकालने के बाद, आपको ₹${this.formatCurrency(Math.abs(data.profit))} का नुकसान हुआ।`,
        icon: isProfit ? 'check-circle' : 'alert-circle',
        metrics: [
          {
            label: isProfit ? 'Profit' : 'Loss',
            labelHindi: isProfit ? 'मुनाफा' : 'नुकसान',
            value: Math.abs(data.profit),
            formatted: `₹${this.formatCurrency(Math.abs(data.profit))}`
          }
        ]
      }
    ];

    // Charts
    const charts: ChartData[] = [
      {
        type: 'pie',
        title: 'Where Your Money Went',
        titleHindi: 'आपका पैसा कहाँ गया',
        data: data.expensesByCategory.map(e => e.amount),
        labels: data.expensesByCategory.map(e => e.category),
        labelsHindi: data.expensesByCategory.map(e => this.translateCategory(e.category, 'hi'))
      }
    ];

    // Insights
    const insights = this.generateProfitLossInsights(data, language);

    return {
      title: `Profit & Loss Report - ${period}`,
      titleHindi: `लाभ-हानि रिपोर्ट - ${this.translatePeriod(period)}`,
      summary: summaryEn,
      summaryHindi: summaryHi,
      sections,
      charts,
      insights: insights.en,
      insightsHindi: insights.hi
    };
  }

  /**
   * Generate Balance Sheet in plain language
   * Requirement 15.4: Use visual explanations
   */
  async generateBalanceSheetReport(
    data: BalanceSheetData,
    language: 'hi' | 'en'
  ): Promise<VisualReport> {
    const netWorth = data.assets - data.liabilities;

    // Main summary
    const summaryEn = netWorth >= 0
      ? `Your business is worth ₹${this.formatCurrency(netWorth)}. You own things worth ₹${this.formatCurrency(data.assets)} and owe ₹${this.formatCurrency(data.liabilities)}.`
      : `Your business owes more than it owns. You own things worth ₹${this.formatCurrency(data.assets)} but owe ₹${this.formatCurrency(data.liabilities)}.`;

    const summaryHi = netWorth >= 0
      ? `आपके व्यापार की कीमत ₹${this.formatCurrency(netWorth)} है। आपके पास ₹${this.formatCurrency(data.assets)} की चीजें हैं और ₹${this.formatCurrency(data.liabilities)} का कर्ज है।`
      : `आपके व्यापार पर जितना है उससे ज्यादा कर्ज है। आपके पास ₹${this.formatCurrency(data.assets)} की चीजें हैं लेकिन ₹${this.formatCurrency(data.liabilities)} का कर्ज है।`;

    // Sections
    const sections: ReportSection[] = [
      {
        heading: 'What You Own',
        headingHindi: 'आपके पास क्या है',
        content: `You have ₹${this.formatCurrency(data.cash)} in cash, ₹${this.formatCurrency(data.inventory)} in stock, and ₹${this.formatCurrency(data.receivables)} that customers owe you.`,
        contentHindi: `आपके पास ₹${this.formatCurrency(data.cash)} नकद, ₹${this.formatCurrency(data.inventory)} का स्टॉक, और ₹${this.formatCurrency(data.receivables)} जो ग्राहक देने वाले हैं।`,
        icon: 'package',
        metrics: [
          {
            label: 'Cash in Hand',
            labelHindi: 'हाथ में नकद',
            value: data.cash,
            formatted: `₹${this.formatCurrency(data.cash)}`
          },
          {
            label: 'Stock Value',
            labelHindi: 'स्टॉक की कीमत',
            value: data.inventory,
            formatted: `₹${this.formatCurrency(data.inventory)}`
          },
          {
            label: 'Money to Receive',
            labelHindi: 'मिलने वाला पैसा',
            value: data.receivables,
            formatted: `₹${this.formatCurrency(data.receivables)}`
          }
        ]
      },
      {
        heading: 'What You Owe',
        headingHindi: 'आप पर क्या कर्ज है',
        content: `You need to pay ₹${this.formatCurrency(data.payables)} to suppliers and others.`,
        contentHindi: `आपको सप्लायर और दूसरों को ₹${this.formatCurrency(data.payables)} देने हैं।`,
        icon: 'credit-card',
        metrics: [
          {
            label: 'Money to Pay',
            labelHindi: 'देने वाला पैसा',
            value: data.payables,
            formatted: `₹${this.formatCurrency(data.payables)}`
          }
        ]
      },
      {
        heading: 'Your Business Worth',
        headingHindi: 'आपके व्यापार की कीमत',
        content: netWorth >= 0
          ? `After paying all debts, your business is worth ₹${this.formatCurrency(netWorth)}.`
          : `Your business needs ₹${this.formatCurrency(Math.abs(netWorth))} to clear all debts.`,
        contentHindi: netWorth >= 0
          ? `सभी कर्ज चुकाने के बाद, आपके व्यापार की कीमत ₹${this.formatCurrency(netWorth)} है।`
          : `सभी कर्ज चुकाने के लिए आपके व्यापार को ₹${this.formatCurrency(Math.abs(netWorth))} की जरूरत है।`,
        icon: 'briefcase',
        metrics: [
          {
            label: 'Net Worth',
            labelHindi: 'कुल संपत्ति',
            value: netWorth,
            formatted: `₹${this.formatCurrency(Math.abs(netWorth))}`
          }
        ]
      }
    ];

    // Charts
    const charts: ChartData[] = [
      {
        type: 'donut',
        title: 'What You Own',
        titleHindi: 'आपके पास क्या है',
        data: [data.cash, data.inventory, data.receivables],
        labels: ['Cash', 'Stock', 'Receivables'],
        labelsHindi: ['नकद', 'स्टॉक', 'मिलने वाला']
      }
    ];

    // Insights
    const insights = this.generateBalanceSheetInsights(data, language);

    return {
      title: 'Balance Sheet',
      titleHindi: 'बैलेंस शीट',
      summary: summaryEn,
      summaryHindi: summaryHi,
      sections,
      charts,
      insights: insights.en,
      insightsHindi: insights.hi
    };
  }

  /**
   * Generate Cash Flow report in plain language
   */
  async generateCashFlowReport(
    openingCash: number,
    cashReceived: number,
    cashPaid: number,
    period: string,
    language: 'hi' | 'en'
  ): Promise<VisualReport> {
    const closingCash = openingCash + cashReceived - cashPaid;
    const netChange = cashReceived - cashPaid;

    const summaryEn = netChange >= 0
      ? `Your cash increased by ₹${this.formatCurrency(netChange)} this ${period}. You started with ₹${this.formatCurrency(openingCash)} and now have ₹${this.formatCurrency(closingCash)}.`
      : `Your cash decreased by ₹${this.formatCurrency(Math.abs(netChange))} this ${period}. You started with ₹${this.formatCurrency(openingCash)} and now have ₹${this.formatCurrency(closingCash)}.`;

    const summaryHi = netChange >= 0
      ? `इस ${this.translatePeriod(period)} आपका नकद ₹${this.formatCurrency(netChange)} बढ़ा। आपके पास शुरू में ₹${this.formatCurrency(openingCash)} थे और अब ₹${this.formatCurrency(closingCash)} हैं।`
      : `इस ${this.translatePeriod(period)} आपका नकद ₹${this.formatCurrency(Math.abs(netChange))} घटा। आपके पास शुरू में ₹${this.formatCurrency(openingCash)} थे और अब ₹${this.formatCurrency(closingCash)} हैं।`;

    const sections: ReportSection[] = [
      {
        heading: 'Cash Movement',
        headingHindi: 'नकद का लेन-देन',
        content: `You received ₹${this.formatCurrency(cashReceived)} and paid ₹${this.formatCurrency(cashPaid)} this ${period}.`,
        contentHindi: `इस ${this.translatePeriod(period)} आपको ₹${this.formatCurrency(cashReceived)} मिले और ₹${this.formatCurrency(cashPaid)} दिए।`,
        icon: 'arrow-right-left',
        metrics: [
          {
            label: 'Cash Received',
            labelHindi: 'नकद मिला',
            value: cashReceived,
            formatted: `₹${this.formatCurrency(cashReceived)}`,
            trend: 'up'
          },
          {
            label: 'Cash Paid',
            labelHindi: 'नकद दिया',
            value: cashPaid,
            formatted: `₹${this.formatCurrency(cashPaid)}`,
            trend: 'down'
          }
        ]
      }
    ];

    const charts: ChartData[] = [
      {
        type: 'bar',
        title: 'Cash In vs Cash Out',
        titleHindi: 'आया बनाम गया',
        data: [cashReceived, cashPaid],
        labels: ['Received', 'Paid'],
        labelsHindi: ['मिला', 'दिया']
      }
    ];

    const insights = this.generateCashFlowInsights(openingCash, cashReceived, cashPaid, closingCash, language);

    return {
      title: `Cash Flow Report - ${period}`,
      titleHindi: `नकद प्रवाह रिपोर्ट - ${this.translatePeriod(period)}`,
      summary: summaryEn,
      summaryHindi: summaryHi,
      sections,
      charts,
      insights: insights.en,
      insightsHindi: insights.hi
    };
  }

  /**
   * Generate insights for Profit & Loss
   */
  private generateProfitLossInsights(data: ProfitLossData, language: 'hi' | 'en'): { en: string[]; hi: string[] } {
    const insights = { en: [] as string[], hi: [] as string[] };
    const profitMargin = data.revenue > 0 ? (data.profit / data.revenue) * 100 : 0;

    // Profit margin insight
    if (profitMargin > 20) {
      insights.en.push('✓ Excellent! Your profit margin is very healthy.');
      insights.hi.push('✓ बहुत बढ़िया! आपका मुनाफा बहुत अच्छा है।');
    } else if (profitMargin > 10) {
      insights.en.push('✓ Good profit margin. Keep it up!');
      insights.hi.push('✓ अच्छा मुनाफा। ऐसे ही चलते रहें!');
    } else if (profitMargin > 0) {
      insights.en.push('⚠ Low profit margin. Try to reduce costs or increase prices.');
      insights.hi.push('⚠ कम मुनाफा। खर्च कम करें या कीमत बढ़ाएं।');
    } else {
      insights.en.push('⚠ You are making a loss. Review your costs urgently.');
      insights.hi.push('⚠ आपको नुकसान हो रहा है। अपने खर्च तुरंत देखें।');
    }

    // Expense insights
    if (data.expensesByCategory.length > 0) {
      const topExpense = data.expensesByCategory[0];
      const expensePercentage = data.expenses > 0 ? (topExpense.amount / data.expenses) * 100 : 0;
      
      if (expensePercentage > 40) {
        insights.en.push(`⚠ ${topExpense.category} is your biggest expense (${expensePercentage.toFixed(0)}%). Look for ways to reduce it.`);
        insights.hi.push(`⚠ ${this.translateCategory(topExpense.category, 'hi')} आपका सबसे बड़ा खर्च है (${expensePercentage.toFixed(0)}%)। इसे कम करने के तरीके खोजें।`);
      }
    }

    return insights;
  }

  /**
   * Generate insights for Balance Sheet
   */
  private generateBalanceSheetInsights(data: BalanceSheetData, language: 'hi' | 'en'): { en: string[]; hi: string[] } {
    const insights = { en: [] as string[], hi: [] as string[] };

    // Cash position
    const cashRatio = data.assets > 0 ? (data.cash / data.assets) * 100 : 0;
    if (cashRatio < 10) {
      insights.en.push('⚠ Low cash. Try to collect payments faster.');
      insights.hi.push('⚠ कम नकद। पेमेंट जल्दी लेने की कोशिश करें।');
    } else if (cashRatio > 30) {
      insights.en.push('✓ Good cash position. You can handle emergencies.');
      insights.hi.push('✓ अच्छा नकद। आप इमरजेंसी संभाल सकते हैं।');
    }

    // Inventory
    const inventoryRatio = data.assets > 0 ? (data.inventory / data.assets) * 100 : 0;
    if (inventoryRatio > 60) {
      insights.en.push('⚠ Too much money stuck in stock. Try to sell faster.');
      insights.hi.push('⚠ स्टॉक में बहुत पैसा फंसा है। जल्दी बेचने की कोशिश करें।');
    }

    // Receivables
    if (data.receivables > data.cash * 2) {
      insights.en.push('⚠ Customers owe you a lot. Follow up on payments.');
      insights.hi.push('⚠ ग्राहक आपको बहुत देने वाले हैं। पेमेंट के लिए फॉलो करें।');
    }

    return insights;
  }

  /**
   * Generate insights for Cash Flow
   */
  private generateCashFlowInsights(
    opening: number,
    received: number,
    paid: number,
    closing: number,
    language: 'hi' | 'en'
  ): { en: string[]; hi: string[] } {
    const insights = { en: [] as string[], hi: [] as string[] };

    if (closing < opening * 0.5) {
      insights.en.push('⚠ Your cash is reducing fast. Control expenses.');
      insights.hi.push('⚠ आपका नकद तेजी से कम हो रहा है। खर्च कंट्रोल करें।');
    }

    if (closing < 0) {
      insights.en.push('⚠ Negative cash! You need money urgently.');
      insights.hi.push('⚠ नकद माइनस में! आपको तुरंत पैसे की जरूरत है।');
    }

    if (received > paid * 1.5) {
      insights.en.push('✓ Great! You are collecting more than you are paying.');
      insights.hi.push('✓ बढ़िया! आप जितना दे रहे हैं उससे ज्यादा ले रहे हैं।');
    }

    return insights;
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
  private translatePeriod(period: string): string {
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
   * Translate category
   */
  private translateCategory(category: string, language: 'hi' | 'en'): string {
    // This would use the category mapping from SimplifiedAccounting
    // For now, return as-is
    return category;
  }
}

// Export singleton instance
export const plainLanguageReports = new PlainLanguageReports();
