# Simplified Accounting System

## Overview

The Simplified Accounting System provides accounting functionality in plain Hindi and English language for non-accountants. It avoids technical jargon and uses everyday terms that MSME owners understand.

## Features

### 1. Auto-Categorization
- Automatically categorizes expenses into simple categories
- Uses everyday terms like "माल खरीद" (Purchases), "किराया" (Rent), "बिजली-पानी" (Utilities)
- Supports both Hindi and English keywords

### 2. Plain Language Reports
- Profit & Loss reports in simple language
- Balance Sheet explained without jargon
- Cash Flow statements with visual explanations
- Insights and recommendations in plain language

### 3. Financial Glossary
- Simple explanations of accounting terms
- Examples from user's actual business
- Available in Hindi and English
- Contextual help for every term

### 4. Deadline Reminders
- GST filing reminders with step-by-step guidance
- TDS payment reminders
- Invoice and payment due reminders
- Daily summary of upcoming deadlines

## Components

### SimplifiedAccounting Service
Main service for simplified accounting operations.

```typescript
import { simplifiedAccounting } from '@/lib/services/ai/simplified-accounting';

// Auto-categorize an expense
const category = await simplifiedAccounting.categorizeExpense('Electricity bill payment');

// Generate simple summary
const summary = await simplifiedAccounting.generateSimpleSummary('month', 'hi', {
  revenue: 100000,
  expenses: 70000,
  profit: 30000,
  cashBalance: 50000,
  outstandingReceivables: 20000,
  outstandingPayables: 15000
});

// Calculate profit margin with explanation
const margin = await simplifiedAccounting.calculateProfitMargin(100000, 70000, 'hi');
console.log(margin.explanation); // "हर ₹100 की बिक्री पर..."
```

### PlainLanguageReports Service
Generates financial reports in simple language.

```typescript
import { plainLanguageReports } from '@/lib/services/ai/plain-language-reports';

// Generate Profit & Loss report
const plReport = await plainLanguageReports.generateProfitLossReport(
  {
    revenue: 100000,
    expenses: 70000,
    profit: 30000,
    revenueByCategory: [...],
    expensesByCategory: [...]
  },
  'month',
  'hi'
);

// Generate Balance Sheet
const bsReport = await plainLanguageReports.generateBalanceSheetReport(
  {
    assets: 200000,
    liabilities: 80000,
    equity: 120000,
    cash: 50000,
    inventory: 100000,
    receivables: 50000,
    payables: 80000
  },
  'hi'
);

// Generate Cash Flow report
const cfReport = await plainLanguageReports.generateCashFlowReport(
  50000,  // opening cash
  80000,  // cash received
  60000,  // cash paid
  'month',
  'hi'
);
```

### FinancialGlossary Service
Provides explanations of financial terms.

```typescript
import { financialGlossary } from '@/lib/services/ai/financial-glossary';

// Get term explanation
const term = financialGlossary.getTermExplanation('profit', 'hi');
console.log(term.simpleExplanationHindi); // "सभी खर्च निकालने के बाद जो पैसा बचता है"

// Search for terms
const results = financialGlossary.searchTerms('मुनाफा');

// Get contextual example with user's data
const example = financialGlossary.generateContextualExample(
  'profit',
  { revenue: 100000, expenses: 70000 },
  'hi'
);

// Get all basic terms
const basicTerms = financialGlossary.getTermsByCategory('basic');
```

### DeadlineReminders Service
Manages financial and compliance deadlines.

```typescript
import { deadlineReminders } from '@/lib/services/ai/deadline-reminders';

// Generate reminder for a deadline
const reminder = deadlineReminders.generateReminder(
  {
    id: '1',
    type: 'gst_filing',
    title: 'GST Return Filing',
    titleHindi: 'जीएसटी रिटर्न भरना',
    dueDate: new Date('2024-01-20'),
    description: 'File GSTR-3B for December',
    descriptionHindi: 'दिसंबर के लिए GSTR-3B भरें',
    priority: 'critical',
    status: 'pending'
  },
  'hi'
);

// Get upcoming deadlines
const upcoming = deadlineReminders.getUpcomingDeadlines(allDeadlines, 30);

// Get overdue deadlines
const overdue = deadlineReminders.getOverdueDeadlines(allDeadlines);

// Generate daily summary
const summary = deadlineReminders.generateDailySummary(allDeadlines, 'hi');
```

## Simple Categories

The system uses these simple categories instead of accounting terms:

| Category | English | Hindi | Icon |
|----------|---------|-------|------|
| maal_khareed | Purchases | माल खरीद | shopping-cart |
| maal_becha | Sales | माल बेचा | trending-up |
| kiraya | Rent | किराया | home |
| bijli_pani | Utilities | बिजली-पानी | zap |
| salary | Salaries | वेतन | users |
| transport | Transportation | ट्रांसपोर्ट | truck |
| bank_charges | Bank Charges | बैंक चार्ज | credit-card |
| other | Other Expenses | अन्य खर्च | more-horizontal |

## Plain Language Terms

Instead of accounting jargon, we use:

| Accounting Term | Plain English | Plain Hindi |
|----------------|---------------|-------------|
| Profit | Your profit | आपका मुनाफा |
| Loss | Your loss | आपका नुकसान |
| Outstanding | Due | बाकी |
| Paid | Paid | चुकाया |
| Revenue | Total sales | कुल बिक्री |
| Expenses | Total expenses | कुल खर्च |
| Balance | Balance | बैलेंस |
| Cash | Cash | नकद |
| Credit | Credit | उधार |

## Report Insights

Reports automatically generate insights in simple language:

**Profit & Loss Insights:**
- ✓ Excellent! Your profit margin is very healthy.
- ⚠ Low profit margin. Try to reduce costs or increase prices.
- ⚠ You are making a loss. Review your costs urgently.

**Balance Sheet Insights:**
- ✓ Good cash position. You can handle emergencies.
- ⚠ Low cash. Try to collect payments faster.
- ⚠ Too much money stuck in stock. Try to sell faster.

**Cash Flow Insights:**
- ✓ Great! You are collecting more than you are paying.
- ⚠ Your cash is reducing fast. Control expenses.
- ⚠ Negative cash! You need money urgently.

## Deadline Types

The system handles these deadline types:

1. **GST Filing** - Step-by-step guidance for filing returns
2. **TDS Payment** - Instructions for paying TDS
3. **Payment Due** - Reminders for supplier payments
4. **Invoice Due** - Follow-up for customer payments
5. **Tax Payment** - General tax payment reminders

## Step-by-Step Guidance

Each deadline comes with clear action steps:

**Example: GST Filing Steps**
1. Go to Reports → GST Reports
2. Review your sales and purchases
3. Click "Generate GSTR-1" or "Generate GSTR-3B"
4. Review the return and click "File Return"
5. Pay any tax due

## Integration

### With Other AI Services

```typescript
// Use with Language Manager for multilingual support
import { languageManager } from '@/lib/services/ai/language-manager';

const userLanguage = languageManager.getUserLanguage(userId);
const summary = await simplifiedAccounting.generateSimpleSummary(
  'month',
  userLanguage,
  data
);

// Use with Notification Manager for deadline alerts
import { notificationManager } from '@/lib/services/ai/notification-manager';

const reminder = deadlineReminders.generateReminder(deadline, 'hi');
await notificationManager.sendNotification({
  type: 'reminder',
  priority: 'high',
  title: reminder.deadline.titleHindi,
  message: reminder.messageHindi,
  channels: ['app', 'whatsapp']
});
```

## Best Practices

1. **Always use user's preferred language** - Check user settings before generating reports
2. **Provide context** - Use actual business data in examples
3. **Keep it simple** - Avoid technical terms, use everyday language
4. **Visual explanations** - Include charts and graphs in reports
5. **Actionable insights** - Every insight should suggest what to do
6. **Step-by-step guidance** - Break down complex tasks into simple steps

## Requirements Fulfilled

- ✅ **15.1**: Use plain language terms (Hindi/English)
- ✅ **15.2**: Auto-categorize expenses
- ✅ **15.3**: Generate summaries in simple terms
- ✅ **15.4**: Use visual explanations
- ✅ **15.5**: Provide simple explanations with examples
- ✅ **15.6**: Send reminders in simple language with step-by-step guidance

## Future Enhancements

1. Voice-based report generation
2. Video tutorials for each deadline type
3. AI-powered expense categorization learning
4. Personalized financial advice
5. Integration with accounting software (Tally, etc.)
